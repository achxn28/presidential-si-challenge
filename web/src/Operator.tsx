import { useState } from "react";
import { clock, useHour, useLoaded, usePlaying } from "./clock";
import { loadPolicy, loadResult, loadRun } from "./data";
import { LAND, day, hourOfDay, strainColor } from "./look";
import type { Meta, Policy, Run, ScenarioKey } from "./types";

const SHARPNESS = ["Spread wide", "Lean in", "Focus", "Chase"];
const PACE = ["slowly", "steadily", "at once"];
interface Quitting {
  learned: { bill_change_percent: Record<string, number[]> };
}
const SIZE = ["Large company", "Medium company", "Small company"];

export function OperatorView({ meta, scenario }: { meta: Meta; scenario: ScenarioKey }) {
  const [who, setWho] = useState(0);
  const policy = useLoaded(loadPolicy, "policy");
  const request = { scenario, rule: "learned" as const, ai_gw: 30, adoption: 1, flexible: 0.5 };
  const run = useLoaded(() => loadRun(request), JSON.stringify(request));
  const tried = useLoaded(() => loadResult<Quitting>("quitting"), "quitting");
  const problem = policy.error ?? run.error ?? tried.error;
  return (
    <main className="operator">
      <header className="intro">
        <h1>One company, one hour, and everything it is not allowed to know.</h1>
        <p>
          Each CarbonMesh operator decides alone. It never learns what its rivals plan, but it can
          notice when a region keeps coming in busier than forecast.
        </p>
      </header>
      {problem && <p className="problem" role="alert">This view could not be loaded ({problem}).</p>}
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
  const playing = usePlaying();
  const mine = run.operators[who];
  const learned = policy.operators[who];
  const info = meta.operators.find((o) => o.id === mine.id)!;
  const sites = meta.regions.map((r, i) => ({ r, i })).filter(({ i }) => info.capacity[i] > 0);
  const situation = mine.situation[hour];
  const action = mine.action[hour];

  return (
    <>
      <div className="controls">
        <fieldset>
          <legend>Company</legend>
          {policy.operators.map((o, i) => (
            <label key={o.id} className="pick">
              <input type="radio" name="who" checked={i === who} onChange={() => pick(i)} />
              <span>
                {SIZE[i]}, {meta.operators.find((x) => x.id === o.id)!.average_gw.toFixed(1)} GW
              </span>
            </label>
          ))}
        </fieldset>
        <div className="hour-pick">
          <button type="button" className="play small" onClick={clock.toggle}>
            {playing ? "Pause" : "Play"}
          </button>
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
          <h2>What it sees</h2>
          <div className="scroll">
            <table className="sees">
              <thead>
                <tr>
                  <th scope="col">Its sites</th>
                  <th scope="col">Its load now</th>
                  <th scope="col">Forecast</th>
                  <th scope="col">Usual surprise</th>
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
                        {Math.round(100 * forecast)}% of record
                      </td>
                      <td>
                        {crowd >= 0 ? "+" : "−"}
                        {Math.abs(crowd).toFixed(1)} GW
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="fine">
            “Usual surprise” is how far demand has recently landed above or below forecast at this
            hour. Rivals leave their footprint there, mixed in with ordinary forecast error.
          </p>
        </section>

        <section>
          <h2>What it never sees</h2>
          <div className="rivals" role="img" aria-label="23 rival companies, all hidden">
            {Array.from({ length: 23 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <p className="fine">
            23 rivals: their queues, their sites, their plans. An automated test changes one
            company’s private queue and checks that no other company reacts that hour.
          </p>
        </section>

        <section className="decides">
          <h2>
            What it does now: {SHARPNESS[Math.floor(action / 3)].toLowerCase()}, moving{" "}
            {PACE[action % 3]}
          </h2>
          <div className="choice">
            <Alternatives
              change={tried.learned.bill_change_percent[`0|${mine.id}`]}
              action={action}
            />
            <div className="words">
              <p>
                Each cell is a full test: this company used that one habit for twelve weeks while
                its 23 rivals carried on. The number is what happened to its bill.
              </p>
              <p>
                “Spread wide” divides work over many regions and hours. “Chase” sends everything to
                the single best one, which is how every company behaved before training.
              </p>
              <p>{variety(learned.best)}</p>
            </div>
          </div>
          <details className="numbers">
            <summary>Its full table: 36 situations, one choice each</summary>
            <Habit policy={policy} learned={learned} situation={situation} />
          </details>
        </section>
      </div>
    </>
  );
}

function variety(best: number[]) {
  const counts = new Map<number, number>();
  for (const b of best) counts.set(b, (counts.get(b) ?? 0) + 1);
  const [favorite, times] = [...counts].sort((a, b) => b[1] - a[1])[0];
  const habit = `${SHARPNESS[Math.floor(favorite / 3)].toLowerCase()}, ${PACE[favorite % 3]}`;
  return times === best.length
    ? `It could pick a different habit in each of 36 situations. It learned the same one for all of them: ${habit}.`
    : `It could pick a different habit in each of 36 situations. It settled on “${habit}” in ${times} of them.`;
}

/** What each habit would have done to this company's bill. */
function Alternatives({ change, action }: { change: number[]; action: number }) {
  const shade = (v: number) => (v < 1 ? "c0" : v < 4 ? "c1" : v < 10 ? "c2" : "c3");
  return (
    <div className="scroll">
      <table className="alternatives">
        <caption>Change in its bill if it always used one habit</caption>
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
                    {value >= 0.05 ? "+" : value <= -0.05 ? "−" : ""}
                    {Math.abs(value).toFixed(1)}%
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
function Habit(props: {
  policy: Policy;
  learned: Policy["operators"][number];
  situation: number;
}) {
  const { policy, learned, situation } = props;
  const { temptation, crowd, time } = policy.features;
  return (
    <>
      <div className="scroll">
        <table className="habit-table">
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
                        <b>{SHARPNESS[sharp]}</b>
                        <span>{seen < 0.001 ? "hardly ever happens" : PACE[best % 3]}</span>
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
        Darker cells follow the forecast harder. The outlined cell is the situation this hour.
      </p>
    </>
  );
}
