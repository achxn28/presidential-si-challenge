import { useEffect, useState } from "react";
import { GridMap } from "./GridMap";
import { WeekStrip } from "./WeekStrip";
import { clock, useHour, useLoaded, usePlaying, useSpeed } from "./clock";
import { loadRun, type Source } from "./data";
import { STRAIN_KEY, day, hourOfDay, percent, show } from "./look";
import type { Meta, Metrics, RuleKey, Run, RunRequest, ScenarioKey } from "./types";

export interface Settings {
  scenario: ScenarioKey;
  left: RuleKey;
  right: RuleKey;
  ai_gw: number;
  adoption: number;
  flexible: number;
}

const READOUTS: { key: keyof Metrics; name: string; unit: string; help: string }[] = [
  { key: "strain_gwh", name: "Grid strain", unit: "GWh", help: "Energy drawn above 90% of a grid's record demand" },
  { key: "added_peak_gw", name: "New peak", unit: "GW", help: "How far grids were pushed past their records, added up" },
  { key: "worst_swing_gw", name: "Worst swing", unit: "GW/h", help: "Largest one-hour change in AI load on a single grid" },
  { key: "co2_kg_per_mwh", name: "Carbon", unit: "kg/MWh", help: "Average emissions of the electricity AI used" },
];

/** The hour and size of the biggest one-hour jump in AI load. */
function worstSwing(run: Run) {
  let best = { hour: 0, region: 0, size: 0 };
  for (let h = 1; h < run.ai.length; h++)
    run.ai[h].forEach((gw, region) => {
      const size = Math.abs(gw - run.ai[h - 1][region]);
      if (size > best.size) best = { hour: h - 1, region, size };
    });
  return best;
}

export function ControlRoom(props: {
  meta: Meta;
  source: Source;
  settings: Settings;
  change: (next: Partial<Settings>) => void;
}) {
  const { meta, source, settings, change } = props;
  const { left, right, ...shared } = settings;
  const ask = (rule: RuleKey): RunRequest => ({ ...shared, rule });
  const a = useLoaded(() => loadRun(ask(left)), JSON.stringify(ask(left)));
  const b = useLoaded(() => loadRun(ask(right)), JSON.stringify(ask(right)));
  const scenario = meta.scenarios.find((s) => s.key === settings.scenario)!;
  const [opened, setOpened] = useState("");

  // Open each scenario just before its most violent moment, so the first picture says something.
  useEffect(() => {
    if (!a.value || a.loading || opened === settings.scenario) return;
    setOpened(settings.scenario);
    clock.pause();
    // A link can name the exact hour: #room?hour=52
    const hour = new URLSearchParams(location.hash.split("?")[1]).get("hour");
    if (hour !== null && opened === "") return clock.seek(Number(hour));
    clock.seek(worstSwing(a.value).hour - 5);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) clock.play();
  }, [a.value, a.loading, opened, settings.scenario]);
  useEffect(() => () => clock.pause(), []);

  const error = a.error ?? b.error;
  return (
    <main className="room">
      <header className="intro">
        <h1>If every AI company chases the same good hour, the grid pays for it.</h1>
        <p>
          24 simulated rival companies run on nine real U.S. grids. Both maps replay the same week
          with the same work. Only the companies’ habit differs.
        </p>
      </header>

      <div className="controls">
        <fieldset>
          <legend>Week</legend>
          {meta.scenarios.map((s) => (
            <label key={s.key} className="pick">
              <input
                type="radio"
                name="scenario"
                checked={s.key === settings.scenario}
                onChange={() => change({ scenario: s.key })}
              />
              <span>{s.name}</span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>New AI load</legend>
          {[30, 60, 90].map((gw) => (
            <label key={gw} className="pick">
              <input
                type="radio"
                name="ai"
                checked={gw === settings.ai_gw}
                onChange={() => change({ ai_gw: gw })}
              />
              <span>{gw} GW</span>
            </label>
          ))}
        </fieldset>
        {source === "live" ? (
          <>
            <Slider
              name="Companies that shift work"
              value={settings.adoption}
              min={0}
              max={1}
              step={0.1}
              commit={(adoption) => change({ adoption })}
            />
            <Slider
              name="Work that can wait"
              value={settings.flexible}
              min={0.1}
              max={0.8}
              step={0.1}
              commit={(flexible) => change({ flexible })}
            />
          </>
        ) : (
          <p className="note">Showing recorded runs. Start the backend to change more settings.</p>
        )}
      </div>

      {error && (
        <p className="problem" role="alert">
          That run could not be loaded ({error}). Check that the backend is running, then try again.
        </p>
      )}

      <div className="pair">
        <Panel meta={meta} side="left" rule={left} state={a} pick={(r) => change({ left: r })} />
        <Panel
          meta={meta}
          side="right"
          rule={right}
          state={b}
          against={a.value}
          pick={(r) => change({ right: r })}
        />
      </div>

      {a.value && <Transport run={a.value} about={scenario.summary} />}

      <div className="pair strips">
        {[a, b].map(
          ({ value }, i) =>
            value && (
              <WeekStrip key={i} meta={meta} run={value} label={ruleName(meta, i ? right : left)} />
            ),
        )}
      </div>
      <Key />
    </main>
  );
}

const ruleName = (meta: Meta, key: RuleKey) => meta.rules.find((r) => r.key === key)!.name;

function Panel(props: {
  meta: Meta;
  side: "left" | "right";
  rule: RuleKey;
  state: { value?: Run; loading: boolean };
  against?: Run;
  pick: (rule: RuleKey) => void;
}) {
  const { meta, side, rule, state, against, pick } = props;
  const chosen = meta.rules.find((r) => r.key === rule)!;
  return (
    <section className="panel" aria-busy={state.loading}>
      <div className="habit">
        <label htmlFor={`habit-${side}`}>Habit</label>
        <select
          id={`habit-${side}`}
          value={rule}
          onChange={(e) => pick(e.target.value as RuleKey)}
        >
          {meta.rules.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </select>
        <p>{chosen.summary}</p>
      </div>
      {state.value ? (
        <div className={state.loading ? "stale" : ""}>
          <GridMap meta={meta} run={state.value} label={chosen.name} />
          <Readouts meta={meta} run={state.value} against={against} />
        </div>
      ) : (
        <div className="map waiting">Simulating the week…</div>
      )}
    </section>
  );
}

function Readouts({ meta, run, against }: { meta: Meta; run: Run; against?: Run }) {
  const worst = worstSwing(run);
  return (
    <dl className="readouts">
      {READOUTS.map(({ key, name, unit, help }) => {
        const value = run.metrics[key];
        const before = against?.metrics[key];
        return (
          <div key={key} title={help}>
            <dt>{name}</dt>
            <dd>
              <b>{show(value, value >= 20 ? 0 : 1)}</b> <span>{unit}</span>
            </dd>
            <dd className="aside">
              {key === "worst_swing_gw" ? (
                <button type="button" onClick={() => clock.seek(worst.hour - 1)}>
                  See it: {meta.regions[worst.region].name}
                </button>
              ) : before !== undefined && before > 0.05 ? (
                `${percent(100 * (value / before - 1))} vs left`
              ) : (
                "whole week"
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function Transport({ run, about }: { run: Run; about: string }) {
  const hour = useHour();
  const playing = usePlaying();
  const speed = useSpeed();
  const time = run.time[Math.min(hour, run.time.length - 1)];
  return (
    <div className="transport">
      <button type="button" className="play" onClick={clock.toggle}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          {playing ? <path d="M4 3h4v14H4zM12 3h4v14h-4z" /> : <path d="M5 2.5v15l12-7.5z" />}
        </svg>
        {playing ? "Pause" : "Play"}
      </button>
      <p className="when">
        <b>{day(time)}</b> <span>{hourOfDay(time)} Central</span>
      </p>
      <fieldset className="speed">
        <legend className="hidden">Speed</legend>
        {[2, 4, 12].map((s) => (
          <label key={s} className="pick">
            <input
              type="radio"
              name="speed"
              checked={s === speed}
              onChange={() => clock.setSpeed(s)}
            />
            <span>{{ 2: "Slow", 4: "Normal", 12: "Fast" }[s]}</span>
          </label>
        ))}
      </fieldset>
      <p className="about">{about}</p>
    </div>
  );
}

function Key() {
  return (
    <div className="key">
      <p>
        <i className="disc" /> AI load in GW, inside a ring showing the most those sites can draw
      </p>
      <p>
        <i className="dots" /> Work being sent to another region
      </p>
      <ul aria-label="Grid demand compared with its record">
        <li>Demand vs. record:</li>
        {STRAIN_KEY.map((k) => (
          <li key={k.label}>
            <i style={{ background: k.color }} /> {k.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Slider(props: {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  commit: (value: number) => void;
}) {
  const { name, value, commit, ...range } = props;
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const done = () => draft !== value && commit(draft);
  return (
    <label className="slider">
      <span>
        {name} <b>{Math.round(100 * draft)}%</b>
      </span>
      <input
        type="range"
        {...range}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={done}
        onKeyUp={done}
        onBlur={done}
      />
    </label>
  );
}
