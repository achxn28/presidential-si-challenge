import { useEffect, useState } from "react";
import { CrowdWeek } from "../charts/CrowdWeek";
import { clock, useHour } from "../lib/clock";
import { loadPolicy, loadResult, loadRun } from "../lib/data";
import { useLoaded } from "../lib/loaded";
import { LAND, day, hourOfDay, signed, strainColor } from "../lib/look";
import { worstLoads } from "../lib/run";
import type { Meta, Policy, Run, ScenarioKey } from "../lib/types";
import { PageHead, Problem } from "../ui/Page";
import { PlayButton } from "../ui/PlayButton";
import { Segmented } from "../ui/Segmented";

const SHARPNESS = ["Spread wide", "Lean in", "Focus", "Chase"];
const PACE = ["slowly", "steadily", "at once"];
interface Quitting {
  learned: { bill_change_percent: Record<string, number[]> };
}
const SIZE = ["Large", "Medium", "Small"];

export function Company({ meta, scenario }: { meta: Meta; scenario: ScenarioKey }) {
  const [who, setWho] = useState(0);
  const policy = useLoaded(loadPolicy, "policy");
  const request = { scenario, rule: "learned" as const, ai_gw: 30, adoption: 1, flexible: 0.5 };
  const run = useLoaded(() => loadRun(request), JSON.stringify(request));
  const tried = useLoaded(() => loadResult<Quitting>("quitting"), "quitting");
  // Opened directly, start at the tightest hour of the week instead of its first midnight.
  useEffect(() => {
    if (!run.value || clock.now > 0) return;
    const loads = worstLoads(meta, run.value);
    clock.seek(loads.indexOf(Math.max(...loads)));
  }, [meta, run.value]);
  useEffect(() => () => clock.pause(), []);
  const problem = policy.error ?? run.error ?? tried.error;
  return (
    <main className="company">
      <PageHead title="A CarbonMesh company decides with public data and its own bills.">
        It never learns what its 23 rivals plan. It predicts them, by asking where companies went the
        last time the public forecast looked like this.
      </PageHead>
      {problem && <Problem>This view could not be loaded ({problem}).</Problem>}
      {!problem && !(policy.value && run.value && tried.value) && <p>Loading what the companies learned…</p>}
      {policy.value && run.value && tried.value && (
        <Inside
          meta={meta}
          policy={policy.value}
          run={run.value}
          tried={tried.value}
          who={who}
          pick={setWho}
        />
      )}
    </main>
  );
}

function Inside(props: {
  meta: Meta;
  policy: Policy;
  run: Run;
  tried: Quitting;
  who: number;
  pick: (index: number) => void;
}) {
  const { meta, policy, run, tried, who, pick } = props;
  const hour = Math.min(useHour(), run.time.length - 1);
  const mine = run.operators[who];
  const learned = policy.operators[who];
  const info = meta.operators.find((o) => o.id === mine.id)!;
  const sites = meta.regions.map((r, i) => ({ r, i })).filter(({ i }) => info.capacity[i] > 0);
  const situation = mine.situation[hour];
  const action = mine.action[hour];

  return (
    <>
      <div className="controls">
        <Segmented
          name="who"
          legend="Company"
          value={who}
          options={policy.operators.map((o, i) => ({
            value: i,
            label: `${SIZE[i]}, ${meta.operators.find((x) => x.id === o.id)!.average_gw.toFixed(1)} GW`,
          }))}
          change={pick}
        />
        <div className="hour-pick">
          <PlayButton />
          <label>
            <span>
              <b>{day(run.time[hour])}</b> {hourOfDay(run.time[hour])} Central
            </span>
            <input
              type="range"
              min={0}
              max={run.time.length - 1}
              value={hour}
              onChange={(e) => clock.seek(Number(e.target.value))}
            />
          </label>
        </div>
      </div>

      <div className="inside">
        <section>
          <h2>What it knows this hour</h2>
          <div className="scroll">
            <table className="sees">
              <thead>
                <tr>
                  <th scope="col">Its sites</th>
                  <th scope="col">Its load</th>
                  <th scope="col">Public forecast, share of record</th>
                  <th scope="col">Crowd forecast adds</th>
                </tr>
              </thead>
              <tbody>
                {sites.map(({ r, i }) => {
                  const load = mine.load[hour][i];
                  const usual = 30 * r.ai_share;
                  const forecast = (run.forecast[hour][i] + usual) / r.record;
                  const crowd = run.crowd[hour][i];
                  return (
                    <tr key={r.key}>
                      <th scope="row">{r.name}</th>
                      <td>
                        <span className="meter">
                          <i style={{ width: `${(100 * load) / info.capacity[i]}%` }} />
                        </span>
                        {load.toFixed(2)} GW
                      </td>
                      <td>
                        <i className="chip" style={{ background: strainColor(forecast) ?? LAND }} />
                        {Math.round(100 * forecast)}%
                      </td>
                      <td>
                        {signed(crowd, 1)} GW
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="fine">
            The crowd forecast is how far above or below the public forecast this company expected the
            hour to land, {meta.limits.lead} hours earlier. It mixes rivals with ordinary forecast error.
          </p>
          <p className="fine">
            Rivals’ queues, sites and plans are not in the table because the company cannot see them.
            One of our tests changes a company’s private queue and checks that nobody else reacts.
          </p>
        </section>

        <section>
          <h2>
            What it does: {SHARPNESS[Math.floor(action / 3)].toLowerCase()}, moving {PACE[action % 3]}
          </h2>
          <Alternatives
            change={tried.learned.bill_change_percent[`0|${mine.id}`]}
            action={action}
          />
          <p className="fine">
            “Spread wide” divides work over many regions and hours. “Chase” sends everything to the
            single best one, which is what every company did before training. For each cell, this company
            kept that one setting for twelve weeks while its rivals carried on as usual.
          </p>
        </section>
      </div>

      <Crowd meta={meta} run={run} sites={sites.map(({ i }) => i)} />

      <section className="block">
        <header>
          <h2>Everything it learned</h2>
          <p>{variety(learned.best)}</p>
        </header>
        <Learned policy={policy} learned={learned} situation={situation} />
      </section>
    </>
  );
}

/** The forecast every company builds for itself, checked against what happened. */
function Crowd({ meta, run, sites }: { meta: Meta; run: Run; sites: number[] }) {
  const size = (r: number) => run.surprise.reduce((sum, row) => sum + Math.abs(row[r]), 0);
  const [region, pick] = useState(() => sites.reduce((a, b) => (size(b) > size(a) ? b : a)));
  return (
    <section className="block">
      <header>
        <h2>Its guess about the crowd</h2>
        <p>
          The model uses twelve public numbers for each grid and hour, such as how that grid ranks
          against the others in the forecast. It is corrected every day, using demand anyone can look up.
        </p>
        <Segmented
          name="crowd-region"
          legend="Grid"
          hideLegend
          value={region}
          options={meta.regions.map((r, i) => ({ value: i, label: r.name }))}
          change={pick}
        />
      </header>
      <CrowdWeek meta={meta} run={run} region={region} />
    </section>
  );
}

function variety(best: number[]) {
  const counts = new Map<number, number>();
  for (const b of best) counts.set(b, (counts.get(b) ?? 0) + 1);
  const [favorite, times] = [...counts].sort((a, b) => b[1] - a[1])[0];
  const setting = `“${SHARPNESS[Math.floor(favorite / 3)].toLowerCase()}, moving ${PACE[favorite % 3]}”`;
  return times === best.length
    ? `It could act differently in each of 36 situations, and learned the same thing for all of them: ${setting}.`
    : `It could act differently in each of 36 situations. It settled on ${setting} in ${times} of them.`;
}

/** What each setting would have done to this company's bill. */
function Alternatives({ change, action }: { change: number[]; action: number }) {
  const shade = (v: number) => (v < 1 ? "c0" : v < 4 ? "c1" : v < 10 ? "c2" : "c3");
  return (
    <div className="scroll">
      <table className="alternatives">
        <caption>Change in its bill if it always used one setting</caption>
        <thead>
          <tr>
            <td />
            {PACE.map((p) => (
              <th key={p} scope="col">Moving {p}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SHARPNESS.map((name, s) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {PACE.map((p, k) => {
                const value = change[s * 3 + k];
                return (
                  <td key={p} className={`${shade(value)}${s * 3 + k === action ? " now" : ""}`}>
                    {signed(value, 1)}%
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The whole learned policy: 36 situations, one choice each. */
function Learned(props: {
  policy: Policy;
  learned: Policy["operators"][number];
  situation: number;
}) {
  const { policy, learned, situation } = props;
  const { temptation, crowd, time } = policy.features;
  return (
    <>
      <div className="scroll">
        <table className="learned-table">
          <thead>
            <tr>
              <th scope="col">Gain from shifting</th>
              <th scope="col">Best region is</th>
              {time.map((t) => (
                <th key={t} scope="col">
                  {t[0].toUpperCase() + t.slice(1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {temptation.flatMap((gain, g) =>
              crowd.map((busy, c) => (
                <tr key={`${g}-${c}`} className={c === 0 ? "first" : ""}>
                  {c === 0 && (
                    <th scope="rowgroup" rowSpan={3}>
                      {gain}
                    </th>
                  )}
                  <th scope="row">{busy}</th>
                  {time.map((t, k) => {
                    const state = (g * 3 + c) * 4 + k;
                    const best = learned.best[state];
                    const seen = learned.share[state];
                    const sharp = Math.floor(best / 3);
                    return (
                      <td
                        key={t}
                        className={`s${sharp}${state === situation ? " now" : ""}${seen < 0.001 ? " rare" : ""}`}
                      >
                        {seen < 0.001 ? (
                          "Hardly ever happens"
                        ) : (
                          <>
                            <b>{SHARPNESS[sharp]}</b>, {PACE[best % 3]}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="fine">
        Darker cells follow the forecast more strongly. The outlined cell is this hour’s situation.
      </p>
    </>
  );
}
