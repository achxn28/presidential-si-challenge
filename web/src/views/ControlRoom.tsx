import { useEffect, useMemo, useRef, useState } from "react";
import { GridMap } from "../charts/GridMap";
import { RegionWeek } from "../charts/RegionWeek";
import { Score } from "../charts/Score";
import { Timeline } from "../charts/Timeline";
import { ROW, WeekStrip } from "../charts/WeekStrip";
import { AI_LEVELS, type Settings } from "../lib/address";
import { clock, useHour, useSpeed } from "../lib/clock";
import { RECORDED, loadRun, type Source } from "../lib/data";
import { useLoaded } from "../lib/loaded";
import { RULE_COLOR, STRAIN_KEY, day, hourOfDay } from "../lib/look";
import { headline, hottest, ruleName, worstSwing } from "../lib/run";
import type { Meta, RuleKey, Run, RunRequest } from "../lib/types";
import { PageHead, Problem } from "../ui/Page";
import { PlayButton } from "../ui/PlayButton";
import { Segmented } from "../ui/Segmented";
import { Slider } from "../ui/Slider";

export function ControlRoom(props: {
  meta: Meta;
  source: Source;
  settings: Settings;
  openAt: number | null;
  change: (next: Partial<Settings>) => void;
}) {
  const { meta, source, openAt, change } = props;
  const live = source !== "recorded";
  // Recorded runs exist only for the default sliders, so a shared link cannot ask for others.
  const settings = live ? props.settings : { ...props.settings, ...RECORDED };
  const { left, right, ...shared } = settings;
  const rules = [left, right];
  const ask = (rule: RuleKey): RunRequest => ({ ...shared, rule });
  const a = useLoaded(() => loadRun(ask(left)), JSON.stringify(ask(left)));
  const b = useLoaded(() => loadRun(ask(right)), JSON.stringify(ask(right)));
  const runs = useMemo(() => (a.value && b.value ? [a.value, b.value] : null), [a.value, b.value]);
  const loading = a.loading || b.loading;

  const [picked, pick] = useState<number | null>(null);
  const [side, setSide] = useState(1); // phones show one map at a time
  const opened = useRef("");

  // Open each week just before its biggest jump, so the first picture says something.
  useEffect(() => {
    if (!a.value || a.loading || opened.current === settings.scenario) return;
    const first = opened.current === "";
    opened.current = settings.scenario;
    clock.pause();
    if (first && openAt !== null) return clock.seek(openAt);
    clock.seek(worstSwing(a.value).hour - 5);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) clock.play();
  }, [a.value, a.loading, openAt, settings.scenario]);
  useEffect(() => () => clock.pause(), []);

  const error = a.error ?? b.error;
  const region = picked ?? (runs ? hottest(meta, runs[0]) : 0);
  const week = meta.scenarios.find((s) => s.key === settings.scenario)!;

  return (
    <main className="room" data-side={side}>
      <PageHead title={runs ? headline(left, right, runs[0], runs[1]) : "Simulating the week"}>
        24 simulated AI companies share nine real U.S. grids. Both maps replay the same week with the
        same work, and the only difference is the strategy every company follows.
      </PageHead>

      <div className="controls">
        <Segmented
          name="scenario"
          legend="Week"
          value={settings.scenario}
          options={meta.scenarios.map((s) => ({ value: s.key, label: s.name }))}
          change={(scenario) => change({ scenario })}
        />
        <Segmented
          name="ai"
          legend="New AI load"
          value={settings.ai_gw}
          options={AI_LEVELS.map((gw) => ({ value: gw, label: `${gw} GW` }))}
          change={(ai_gw) => change({ ai_gw })}
        />
        {live && (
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
        )}
      </div>

      {error && <Problem>That run could not be loaded ({error}). Choose another setting or reload.</Problem>}

      <Segmented
        name="side"
        className="side"
        legend="Map to show"
        hideLegend
        value={side}
        options={[0, 1].map((i) => ({ value: i, label: ruleName(meta, rules[i]) }))}
        change={setSide}
      />
      <div className={`pair ${loading && runs ? "stale" : ""}`} aria-busy={loading}>
        {rules.map((rule, i) => (
          <section key={i} className="panel">
            <Strategy
              meta={meta}
              id={i ? "right" : "left"}
              rule={rule}
              pick={(r) => change(i ? { right: r } : { left: r })}
            />
            {runs ? (
              <GridMap
                meta={meta}
                run={runs[i]}
                label={ruleName(meta, rule)}
                chosen={region}
                choose={pick}
              />
            ) : (
              <div className="map" />
            )}
          </section>
        ))}
      </div>

      {runs && (
        <>
          <Key />
          <Score meta={meta} runs={runs} rules={rules} />
          <Transport meta={meta} runs={runs} rules={rules} />

          <section className="block">
            <header>
              <h2>{meta.regions[region].name}, hour by hour</h2>
              <p>
                {week.summary} Choose a grid here or on a map.
              </p>
              <Segmented
                name="region"
                legend="Grid"
                hideLegend
                value={region}
                options={meta.regions.map((r, i) => ({ value: i, label: r.name }))}
                change={pick}
              />
            </header>
            <RegionWeek meta={meta} runs={runs} rules={rules} region={region} />
          </section>

          <section className="block">
            <header>
              <h2>All nine grids</h2>
              <p>
                Blue is AI load, as a share of what the data centers there can draw. The band below
                it shows strain in the same colors as the maps.
              </p>
            </header>
            <div className="week-grid">
              <ol style={{ lineHeight: `${ROW}px` }}>
                {meta.regions.map((r) => (
                  <li key={r.key}>{r.name}</li>
                ))}
              </ol>
              {runs.map((run, i) => (
                <div key={i} className="panel">
                  <h3>{ruleName(meta, rules[i])}</h3>
                  <WeekStrip meta={meta} run={run} label={ruleName(meta, rules[i])} />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
      {!live && (
        <p className="fine">
          The simulator is offline, so this page shows recorded runs. If you{" "}
          <a href="https://github.com/achxn28/presidential-si-challenge#run-it">run the simulator yourself</a>, you
          can also change how many companies shift work and how much of it can wait.
        </p>
      )}
    </main>
  );
}

function Strategy(props: { meta: Meta; id: string; rule: RuleKey; pick: (rule: RuleKey) => void }) {
  const { meta, id, rule, pick } = props;
  return (
    <div className="strategy">
      <i style={{ background: RULE_COLOR[rule] }} />
      <label className="hidden" htmlFor={`strategy-${id}`}>
        Strategy on the {id} map
      </label>
      <select id={`strategy-${id}`} value={rule} onChange={(e) => pick(e.target.value as RuleKey)}>
        {meta.rules.map((r) => (
          <option key={r.key} value={r.key}>
            {r.name}
          </option>
        ))}
      </select>
      <p>{meta.rules.find((r) => r.key === rule)!.summary}</p>
    </div>
  );
}

function Transport({ meta, runs, rules }: { meta: Meta; runs: Run[]; rules: RuleKey[] }) {
  const time = runs[0].time[useHour()];
  return (
    <div className="transport">
      <PlayButton />
      <p className="when">
        <b>{day(time)}</b> {hourOfDay(time)}
        <small> Central</small>
      </p>
      <Timeline meta={meta} runs={runs} names={rules.map((r) => ruleName(meta, r))} />
      <Segmented
        name="speed"
        className="speed"
        legend="Playback speed"
        hideLegend
        value={useSpeed()}
        options={[
          { value: 2, label: "Slow" },
          { value: 4, label: "Normal" },
          { value: 12, label: "Fast" },
        ]}
        change={(speed) => clock.setSpeed(speed)}
      />
    </div>
  );
}

function Key() {
  return (
    <div className="key">
      <ul aria-label="Colors: demand as a share of the grid’s record">
        <li>Demand, share of record</li>
        {STRAIN_KEY.map((k) => (
          <li key={k.label}>
            <i style={{ background: k.color }} /> {k.label}
          </li>
        ))}
      </ul>
      <p>
        <i className="disc" /> AI load in GW, and its limit
      </p>
      <p>
        <i className="dots" /> Work moving between grids
      </p>
    </div>
  );
}
