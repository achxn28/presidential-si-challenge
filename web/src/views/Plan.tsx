import { useEffect, useState } from "react";
import { Slots } from "../charts/Slots";
import { type Source, loadAdvice, loadResult } from "../lib/data";
import { day, hourOfDay } from "../lib/look";
import { useLoaded } from "../lib/loaded";
import { inWords } from "../lib/run";
import type { Advice, Meta, PlanKey, PlanRequest, ScenarioKey } from "../lib/types";
import { PageHead, Problem } from "../ui/Page";
import { Segmented } from "../ui/Segmented";

const PLANS: { key: PlanKey; name: string }[] = [
  { key: "now", name: "Run it now, at home" },
  { key: "greenest", name: "Chase the greenest hours" },
  { key: "learned", name: "CarbonMesh" },
];

function start(meta: Meta, key: string, scenario: ScenarioKey): PlanRequest {
  const { key: _, name: __, ...job } = meta.examples.find((e) => e.key === key)!;
  return { ...job, scenario, hour: meta.example_hour[scenario] };
}

export function Plan({ meta, source, scenario }: { meta: Meta; source: Source; scenario: ScenarioKey }) {
  const [example, setExample] = useState<string | null>("training");
  const [job, setJob] = useState(() => start(meta, "training", scenario));
  const [asked, ask] = useState(job);
  const [shown, show] = useState<PlanKey>("learned");
  const change = (next: Partial<PlanRequest>) => {
    setExample(null);
    setJob((j) => ({ ...j, ...next }));
  };
  // Wait for typing and dragging to settle before asking the simulator.
  useEffect(() => {
    const timer = window.setTimeout(() => ask(job), 350);
    return () => window.clearTimeout(timer);
  }, [job]);
  const recorded = example && asked.hour === meta.example_hour[asked.scenario] ? `${asked.scenario}-${example}` : null;
  const advice = useLoaded(() => loadAdvice(asked, recorded), JSON.stringify(asked));

  const tested = useLoaded(() => loadResult<Tested>("planning"), "planning").value?.all;

  const pick = (key: string) => {
    setExample(key);
    setJob(start(meta, key, job.scenario));
  };
  const now = Date.parse(`${meta.scenarios.find((s) => s.key === job.scenario)!.start}Z`) / 1000 + 3600 * job.hour;
  const flip = (key: string) =>
    change({ sites: job.sites.includes(key) ? job.sites.filter((s) => s !== key) : [...job.sites, key] });

  return (
    <main className="plan">
      <PageHead title="When and where should this job run?">
        You are a company with one job and a few data centers. CarbonMesh reads the public forecast,
        predicts where your rivals will go, and spreads the job over what is left.
      </PageHead>
      <div className="planner">
        <form onSubmit={(e) => e.preventDefault()} aria-label="Your job">
          <Segmented
            name="example"
            legend="Start from an example"
            value={example ?? ""}
            options={meta.examples.map((e) => ({ value: e.key, label: e.name }))}
            change={pick}
          />
          <Segmented
            name="plan-week"
            legend="Week to plan in"
            value={job.scenario}
            options={meta.scenarios.map((s) => ({ value: s.key, label: s.name }))}
            change={(s) => (example ? setJob(start(meta, example, s)) : change({ scenario: s }))}
          />
          {source !== "recorded" && (
            <>
              <Amount label="It is now" says={`${day(now)}, ${hourOfDay(now)}`} value={job.hour} min={0} max={144} step={1} change={(hour) => change({ hour })} />
              <Amount label="Work to do" unit="GWh" value={job.energy_gwh} min={0.2} max={12} step={0.2} change={(energy_gwh) => change({ energy_gwh })} />
              <Amount label="Most power at one site" unit="GW" value={job.site_limit_gw} min={0.1} max={2} step={0.1} change={(site_limit_gw) => change({ site_limit_gw })} />
              <Amount label="Must finish within" unit="hours" value={job.deadline} min={1} max={24} step={1} change={(deadline) => change({ deadline })} />
              <label className="field">
                <span>The work is in</span>
                <select
                  value={job.home}
                  onChange={(e) => change({ home: e.target.value, sites: [...new Set([...job.sites, e.target.value])] })}
                >
                  {meta.regions.map((r) => (
                    <option key={r.key} value={r.key}>{r.name}</option>
                  ))}
                </select>
              </label>
              <fieldset className="sites">
                <legend>It may also run in</legend>
                {meta.regions.filter((r) => r.key !== job.home).map((r) => (
                  <label key={r.key}>
                    <input type="checkbox" checked={job.sites.includes(r.key)} onChange={() => flip(r.key)} />
                    {r.name}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {source === "recorded" && (
            <p className="fine">
              The simulator is offline right now, so this page shows recorded advice for the examples.
            </p>
          )}
        </form>

        <div className="advice" aria-busy={advice.loading}>
          {advice.error && <Problem>No plan: {advice.error}</Problem>}
          {!advice.value && !advice.error && <p>Simulating the week, then planning the job…</p>}
          {advice.value && (
            <div className={advice.error || advice.loading ? "stale" : ""}>
              <Answer meta={meta} advice={advice.value} />
              <Compare plans={advice.value} shown={shown} show={show} />
              <Slots meta={meta} advice={advice.value} plan={shown} />
              <button type="button" className="quiet" onClick={() => save(meta, advice.value!, shown)}>
                Download this schedule (CSV)
              </button>
              {tested && (
                <p className="fine">
                  We planned {tested.jobs.toLocaleString("en-US")} jobs across a year the companies never
                  trained on. CarbonMesh’s plans cost ${tested.learned.cost.toFixed(0)} per MWh on average,
                  against ${tested.now.cost.toFixed(0)} for running at once and $
                  {tested.greenest.cost.toFixed(0)} for the greenest hours. They cost more than running at
                  once in {tested.now.learned_dearer_percent.toFixed(0)}% of cases.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Amount(props: {
  label: string; unit?: string; says?: string; value: number; min: number; max: number; step: number;
  change: (value: number) => void;
}) {
  const { label, unit, says, value, change, ...range } = props;
  return (
    <label className="field">
      <span>
        {label} <b>{says ?? `${+value.toFixed(1)} ${unit}`}</b>
      </span>
      <input type="range" {...range} value={value} onChange={(e) => change(Number(e.target.value))} />
    </label>
  );
}

const total = (gw: number[][]) => gw.flat().reduce((a, b) => a + b, 0);

interface Tested {
  all: { jobs: number } & Record<PlanKey, { cost: number; learned_dearer_percent: number }>;
}

/** The advice in words, using only numbers the planner returned. */
function Answer({ meta, advice }: { meta: Meta; advice: Advice }) {
  const keys = meta.regions.map((r) => r.key);
  const name = (key: string) => inWords(meta.regions[keys.indexOf(key)].name);
  const { gw } = advice.plans.learned;
  const all = total(gw);
  const { home, sites } = advice.request;
  const regions = keys.map((key, r) => ({ key, r, share: gw.reduce((a, row) => a + row[r], 0) / all }))
    .filter((x) => x.share >= 0.01)
    .sort((a, b) => b.share - a.share);
  const [first] = regions;
  const away = 1 - (regions.find((x) => x.key === home)?.share ?? 0);
  const early = gw.slice(0, 6).flat().reduce((a, b) => a + b, 0) / all;
  const h = keys.indexOf(home);
  const top = advice.expected_share.map((row) => row[h]);
  const peak = top.indexOf(Math.max(...top.slice(0, advice.request.deadline)));
  const crowd = advice.crowd[peak][h];
  return (
    <div className="answer">
      <h2>
        {advice.run_now
          ? `Run it now, in ${name(home)}. We don’t expect shifting to save anything.`
          : regions.length === 1
          ? `Keep it in ${name(first.key)} and spread it over the quieter hours.`
          : first.key === home
            ? `Keep ${percent(first.share)} in ${name(home)} and send the rest away.`
            : `Send ${away > 0.99 ? "all" : percent(away)} of it away, mostly to ${name(first.key)}.`}
      </h2>
      <p>
        {capital(name(home))} should be busiest at {hourOfDay(advice.time[peak])} on {day(advice.time[peak])}, at{" "}
        {percent(top[peak])} of its record.{" "}
        {Math.abs(crowd) >= 0.1 &&
          `That is ${Math.abs(crowd).toFixed(1)} GW ${crowd > 0 ? "more" : "less"} than the public forecast says, going by how recent days turned out. `}
        {early < 0.01 ? "Nothing" : percent(early)} runs in the first six hours
        {sites.length > 1 && regions.length > 1 && `, and ${regions.length} grids share the job`}.
      </p>
    </div>
  );
}
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const percent = (share: number) => `${Math.round(100 * share)}%`;

function Compare({ plans, shown, show }: { plans: Advice; shown: PlanKey; show: (key: PlanKey) => void }) {
  const best = Math.min(...PLANS.map((p) => plans.plans[p.key].real_cost));
  return (
    <div>
      <p className="fine" id="options">
        What each choice would really have cost, once the day had played out
      </p>
      <div className="scroll">
        <table className="options" aria-labelledby="options">
          <thead>
            <tr>
              <th scope="col">Choice</th>
              <th scope="col">Cost per MWh</th>
              <th scope="col">Added strain</th>
              <th scope="col">Carbon per MWh</th>
              <th scope="col">Busiest grid used</th>
              <th scope="col">Done in</th>
            </tr>
          </thead>
          <tbody>
            {PLANS.map(({ key, name }) => {
              const p = plans.plans[key];
              return (
                <tr key={key} className={key === shown ? "on" : ""}>
                  <th scope="row">
                    <label>
                      <input type="radio" name="shown" checked={key === shown} onChange={() => show(key)} />
                      {name}
                    </label>
                  </th>
                  <td>{p.real_cost === best ? <b>${p.real_cost.toFixed(0)}</b> : `$${p.real_cost.toFixed(0)}`}</td>
                  <td>{p.strain_mwh.toLocaleString("en-US", { maximumFractionDigits: 0 })} MWh</td>
                  <td>{p.co2_kg_per_mwh.toFixed(0)} kg</td>
                  <td>{percent(p.worst_share)} of record</td>
                  <td>{p.done_in} h</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function save(meta: Meta, advice: Advice, plan: PlanKey) {
  const rows = [["hour_utc", ...meta.regions.map((r) => `${r.name} GW`)].join(",")];
  advice.plans[plan].gw.forEach((row, h) => {
    // Times mark the end of each hour, as the federal data does.
    rows.push([new Date(1000 * (advice.time[h] - 3600)).toISOString(), ...row].join(","));
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
  link.download = `carbonmesh-${plan}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
