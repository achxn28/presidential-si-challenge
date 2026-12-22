import type { ReactNode } from "react";
import { Bars, LineChart, Numbers, type Series } from "./Charts";
import { useLoaded } from "./clock";
import { loadResult } from "./data";
import { RULE_COLOR } from "./look";
import type { Interval, Meta, MetricKey, RuleKey, Summary } from "./types";

interface Compare {
  fleets: number;
  policies: Summary;
  learned_vs_percent: Record<string, Partial<Record<MetricKey, Interval>>>;
}
interface Sweep {
  levels: number[];
  cases: Summary;
}
interface Quitting {
  gentle_rule: Interval & { gains_percent: number[] };
  learned: Interval & { gains_percent: number[] };
}

const ORDER: RuleKey[] = ["none", "greenest", "calmest", "fixed", "learned", "shared"];

export function Findings({ meta }: { meta: Meta }) {
  const compare = useLoaded(() => loadResult<Compare>("compare"), "compare");
  const adoption = useLoaded(() => loadResult<Sweep>("adoption"), "adoption");
  const growth = useLoaded(() => loadResult<Sweep>("growth"), "growth");
  const charge = useLoaded(() => loadResult<Sweep>("charge"), "charge");
  const retune = useLoaded(() => loadResult<{ cases: Summary }>("retune"), "retune");
  const quitting = useLoaded(() => loadResult<Quitting>("quitting"), "quitting");
  const all = [compare, adoption, growth, retune, charge, quitting];
  const error = all.find((x) => x.error)?.error;
  const ready = all.every((x) => x.value);

  return (
    <main>
      <header className="intro">
        <h1>What a year of real grid data says about 24 rivals who cannot talk.</h1>
        <p>
          Habits were tuned or learned on July 2024 to June 2025. Every number here comes from the
          following year, which played no part in training. Averages are over simulated sets of 24
          companies, with 95% intervals.
        </p>
      </header>
      {error && <p className="problem" role="alert">Results could not be loaded ({error}).</p>}
      {!error && !ready && <p>Loading results…</p>}
      {ready && (
        <Body
          meta={meta}
          compare={compare.value!}
          adoption={adoption.value!}
          growth={growth.value!}
          retune={retune.value!}
          charge={charge.value!}
          quitting={quitting.value!}
        />
      )}
    </main>
  );
}

const less = (now: number, before: number) => `${Math.round(100 * (1 - now / before))}%`;
const more = (now: number, before: number) => `${Math.round(100 * (now / before - 1))}%`;
const dollars = (v: number) => `$${v.toFixed(0)}`;

function Body(props: {
  meta: Meta;
  compare: Compare;
  adoption: Sweep;
  growth: Sweep;
  retune: { cases: Summary };
  charge: Sweep;
  quitting: Quitting;
}) {
  const { meta, compare, adoption, growth, retune, charge, quitting } = props;
  const p = compare.policies;
  const name = (key: RuleKey) => meta.rules.find((r) => r.key === key)!.name;
  const lines = (sweep: Sweep, rules: RuleKey[], metric: MetricKey): Series[] =>
    rules.map((r) => ({
      key: r,
      name: name(r),
      color: RULE_COLOR[r],
      values: sweep.levels.map((l) => sweep.cases[`${r}|${l}`][metric]),
    }));
  const bars = (metric: MetricKey, scale = 1) =>
    ORDER.map((r) => {
      const v = p[r][metric];
      return {
        key: r,
        name: name(r),
        color: RULE_COLOR[r],
        value: { mean: v.mean * scale, low: v.low * scale, high: v.high * scale },
      };
    });
  const at = (sweep: Sweep, rule: RuleKey, level: number, metric: MetricKey) =>
    sweep.cases[`${rule}|${level}`][metric].mean;
  const top = growth.levels.at(-1)!;
  const tuned = retune.cases[`fixed|${top}`];

  return (
    <>
      <Finding title="Chasing the cleanest grid strains it more than doing nothing">
        <Words>
          <p>
            When all 24 companies send work wherever power is greenest, grid strain rises{" "}
            {more(p.greenest.strain_gwh.mean, p.none.strain_gwh.mean)} above never shifting at all.
            Carbon does fall, by {less(p.greenest.co2_kg_per_mwh.mean, p.none.co2_kg_per_mwh.mean)}.
          </p>
          <p>
            CarbonMesh cuts strain {less(p.learned.strain_gwh.mean, p.none.strain_gwh.mean)} and new
            peaks {less(p.learned.added_peak_gw.mean, p.none.added_peak_gw.mean)}, with a much
            smaller carbon saving of{" "}
            {less(p.learned.co2_kg_per_mwh.mean, p.none.co2_kg_per_mwh.mean)}. In this model, relief
            for the grid and the lowest carbon are different goals.
          </p>
        </Words>
        <div>
          <div className="small-multiples">
            <Bars title="Grid strain" unit="TWh in a year" digits={1} rows={bars("strain_gwh", 0.001)} />
            <Bars title="New peak" unit="GW above records" digits={1} rows={bars("added_peak_gw")} />
            <Bars title="Typical swing" unit="GW per hour, all grids" digits={1} rows={bars("typical_swing_gw")} />
            <Bars title="Carbon" unit="kg per MWh used" digits={0} rows={bars("co2_kg_per_mwh")} />
          </div>
          <Numbers
            head={["Habit", "Strain, GWh", "New peak, GW", "Worst swing, GW/h", "Typical swing, GW/h", "Carbon, kg/MWh", "Bill, $/MWh"]}
            rows={ORDER.map((r) => [
              name(r),
              ...(
                [["strain_gwh", 0], ["added_peak_gw", 2], ["worst_swing_gw", 2], ["typical_swing_gw", 2], ["co2_kg_per_mwh", 1], ["bill_per_mwh", 2]] as [MetricKey, number][]
              ).map(([k, d]) => {
                const v = p[r][k];
                return `${v.mean.toFixed(d)} (${v.low.toFixed(d)} to ${v.high.toFixed(d)})`;
              }),
            ])}
          />
        </div>
      </Finding>

      <Finding title="A good idea for one company goes bad when everyone has it">
        <Words>
          <p>
            Swings grow as more companies copy the same habit. With everyone following the
            least-strained forecast, AI load moves{" "}
            {at(adoption, "calmest", 1, "typical_swing_gw").toFixed(1)} GW between hours on average.
            With CarbonMesh it moves {at(adoption, "learned", 1, "typical_swing_gw").toFixed(1)} GW.
          </p>
        </Words>
        <LineChart
          x={adoption.levels}
          xName="Share of companies that shift work"
          xLabel={(v) => `${Math.round(100 * v)}%`}
          yName="Typical swing in AI load, GW per hour"
          series={lines(adoption, ["greenest", "calmest", "learned"], "typical_swing_gw")}
        />
      </Finding>

      <Finding title="More AI makes the habit matter more">
        <Words>
          <p>
            At {top} GW of new AI, never shifting would push grids{" "}
            {at(growth, "none", top, "added_peak_gw").toFixed(0)} GW past their records. CarbonMesh
            brings that to {at(growth, "learned", top, "added_peak_gw").toFixed(0)} GW, against{" "}
            {at(growth, "calmest", top, "added_peak_gw").toFixed(0)} GW when everyone rushes to the
            least-strained grid.
          </p>
          <p>
            Private learning has a limit. A fixed rule retuned for {top} GW by a central planner does
            better still, at {tuned.added_peak_gw.mean.toFixed(0)} GW. Coordination is worth more as
            AI grows, and either way the country still needs new supply.
          </p>
        </Words>
        <LineChart
          x={growth.levels}
          xName="Average new AI load, GW"
          xLabel={String}
          yName="New peak, GW above grid records"
          series={lines(growth, ["none", "greenest", "calmest", "learned"], "added_peak_gw")}
        />
      </Finding>

      <Finding title="Nobody gains much by breaking away">
        <Words>
          <p>
            A habit only lasts if selfish companies keep it. We let one company at a time try all 12
            habits while its rivals stayed put. Under a very gentle shared rule, the best cheater
            cut its bill by {quitting.gentle_rule.mean.toFixed(1)}% on average. Once every company
            had learned its own habit, that fell to {quitting.learned.mean.toFixed(1)}%.
          </p>
        </Words>
        <Gains quitting={quitting} />
      </Finding>

      <Finding title="A swing charge calms the learners, without telling them how">
        <Words>
          <p>
            Private bills barely notice sudden jumps, so learned companies still cause some. When the
            grid charges for each jump, retrained companies cut their typical swing from{" "}
            {charge.cases["0"].typical_swing_gw.mean.toFixed(1)} to{" "}
            {charge.cases["100"].typical_swing_gw.mean.toFixed(1)} GW per hour. Strain hardly moves.
          </p>
        </Words>
        <LineChart
          x={charge.levels}
          xName="Swing charge, dollars per MW of change"
          xLabel={dollars}
          yName="Swing in AI load, GW per hour"
          series={(["worst_swing_gw", "typical_swing_gw"] as const).map((m, i) => ({
            key: m,
            name: i ? "Typical" : "Worst",
            color: i ? RULE_COLOR.learned : RULE_COLOR.calmest,
            values: charge.levels.map((l) => charge.cases[String(l)][m]),
          }))}
        />
      </Finding>

      <Finding title="What did not work, and what we cannot say">
        <div className="limits">
          <p>
            <b>Learning did not beat good tuning.</b> A single fixed rule, tuned by someone who can
            see every company, ties CarbonMesh on cost ($
            {p.fixed.bill_per_mwh.mean.toFixed(2)} against ${p.learned.bill_per_mwh.mean.toFixed(2)}{" "}
            per MWh) and has a smaller worst swing ({p.fixed.worst_swing_gw.mean.toFixed(1)} against{" "}
            {p.learned.worst_swing_gw.mean.toFixed(1)} GW per hour). CarbonMesh gets there with no
            tuner and no agreement. At {top} GW, retuning puts the fixed rule ahead.
          </p>
          <p>
            <b>Most companies learned one habit, not many.</b> Each could choose differently in 36
            situations. About three quarters of the choices came out the same.
          </p>
          <p>
            <b>The companies are invented.</b> Their sizes, sites and flexibility are assumptions.
            The model has no power lines inside a region, no price markets and no network limits.
            Results say which habits are safer, not how many blackouts would be avoided.
          </p>
        </div>
      </Finding>
    </>
  );
}

function Finding({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="finding">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
const Words = ({ children }: { children: ReactNode }) => <div className="words">{children}</div>;

/** One dot per company tested. */
function Gains({ quitting }: { quitting: Quitting }) {
  const rows = [
    { name: "Gentle shared rule", ...quitting.gentle_rule, color: RULE_COLOR.none },
    { name: "Learned habits", ...quitting.learned, color: RULE_COLOR.learned },
  ];
  const most = Math.ceil(Math.max(...rows.flatMap((r) => r.gains_percent)));
  const ticks = Array.from({ length: most + 1 }, (_, i) => i).filter((i) => most < 8 || i % 2 === 0);
  return (
    <div className="gains">
      <p className="axis-name">How much one company could cut its bill by switching</p>
      {rows.map((r) => (
        <div key={r.name} className="gain-row">
          <span>{r.name}</span>
          <div role="img" aria-label={`Average ${r.mean.toFixed(1)}%, each dot is one company`}>
            {ticks.map((t) => (
              <u key={t} style={{ left: `${(100 * t) / most}%` }} />
            ))}
            {r.gains_percent.map((g, i) => (
              <i
                key={i}
                title={`${g.toFixed(1)}%`}
                style={{ left: `${(100 * Math.max(0, g)) / most}%`, background: r.color }}
              />
            ))}
            <b style={{ left: `${(100 * r.mean) / most}%` }}>{r.mean.toFixed(1)}%</b>
          </div>
        </div>
      ))}
      <div className="gain-row scale">
        <span />
        <div>
          {ticks.map((t) => (
            <em key={t} style={{ left: `${(100 * t) / most}%` }}>{t}%</em>
          ))}
        </div>
      </div>
    </div>
  );
}
