import type { ReactNode } from "react";
import { Bars } from "../charts/Bars";
import { Gains, type Quitting } from "../charts/Gains";
import { LineChart, type Series } from "../charts/LineChart";
import { loadResult } from "../lib/data";
import { useLoaded } from "../lib/loaded";
import { INK, RULE_COLOR } from "../lib/look";
import type { Interval, Meta, MetricKey, RuleKey, Summary } from "../lib/types";
import { Numbers } from "../ui/Numbers";
import { PageHead, Problem } from "../ui/Page";

interface Compare {
  fleets: number;
  policies: Summary;
  learned_vs_percent: Record<string, Partial<Record<MetricKey, Interval>>>;
}
interface Sweep {
  levels: number[];
  cases: Summary;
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
      <PageHead title="Shifting AI work helps the grid only when companies don’t all move at once.">
        Strategies were tuned or trained on July 2024 to June 2025. The numbers here come from the
        following year, which played no part in training, averaged over simulated sets of 24 companies.
      </PageHead>
      {error && <Problem>Results could not be loaded ({error}).</Problem>}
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

  // The fixed rule was retuned at some levels only. At 30 GW its first tuning is the retuned one.
  const retuned = growth.levels.map((l) =>
    l === 30 ? growth.cases["fixed|30"].added_peak_gw : retune.cases[`fixed|${l}`]?.added_peak_gw,
  );

  return (
    <>
      <Finding
        title="Chasing the greenest grid strains it more than doing nothing"
        chart={
          <>
            <div className="small-multiples">
              <Bars title="Grid strain" unit="TWh in a year" digits={1} rows={bars("strain_gwh", 0.001)} />
              <Bars title="New peak" unit="GW above records" digits={1} rows={bars("added_peak_gw")} />
              <Bars title="Typical swing" unit="GW per hour, all grids" digits={1} rows={bars("typical_swing_gw")} />
              <Bars title="Carbon" unit="kg per MWh used" digits={0} rows={bars("co2_kg_per_mwh")} />
            </div>
            <Numbers
              head={["Strategy", "Strain, GWh", "New peak, GW", "Worst swing, GW/h", "Typical swing, GW/h", "Carbon, kg/MWh", "Bill, $/MWh"]}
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
          </>
        }
      >
        <p>
          When all 24 companies send work wherever power is cleanest, grid strain ends up{" "}
          {more(p.greenest.strain_gwh.mean, p.none.strain_gwh.mean)} higher than if nobody had shifted
          anything, because they all arrive together. Carbon does fall by{" "}
          {less(p.greenest.co2_kg_per_mwh.mean, p.none.co2_kg_per_mwh.mean)}.
        </p>
        <p>
          CarbonMesh cuts strain by {less(p.learned.strain_gwh.mean, p.none.strain_gwh.mean)} and new
          peaks by {less(p.learned.added_peak_gw.mean, p.none.added_peak_gw.mean)}, but saves only{" "}
          {less(p.learned.co2_kg_per_mwh.mean, p.none.co2_kg_per_mwh.mean)} of the carbon. In this
          model, helping the grid and cutting carbon pull in different directions.
        </p>
      </Finding>

      <Finding
        title="A plan that works for one company fails when all of them use it"
        chart={
          <LineChart
            x={adoption.levels}
            xName="Share of companies that shift work"
            xLabel={(v) => `${Math.round(100 * v)}%`}
            yName="Typical swing in AI load, GW per hour"
            series={lines(adoption, ["greenest", "calmest", "learned"], "typical_swing_gw")}
          />
        }
      >
        <p>
          With 10% of companies shifting work, the three strategies look nearly the same. With all of them
          following the least-strained forecast, AI load moves{" "}
          {at(adoption, "calmest", 1, "typical_swing_gw").toFixed(1)} GW from one hour to the next on
          average, compared with {at(adoption, "learned", 1, "typical_swing_gw").toFixed(1)} GW under
          CarbonMesh.
        </p>
      </Finding>

      <Finding
        title="The choice of strategy matters more as AI grows"
        chart={
          <LineChart
            x={growth.levels}
            xName="Average new AI load, GW"
            xLabel={String}
            yName="New peak, GW above grid records"
            series={[
              ...lines(growth, ["none", "greenest", "calmest", "learned"], "added_peak_gw"),
              { key: "retuned", name: "Retuned rule", color: INK, values: retuned },
            ]}
          />
        }
      >
        <p>
          At {top} GW of new AI, never shifting work would push grids{" "}
          {at(growth, "none", top, "added_peak_gw").toFixed(0)} GW past their records. CarbonMesh
          brings that down to {at(growth, "learned", top, "added_peak_gw").toFixed(0)} GW.
        </p>
        <p>
          A single rule that a central planner retunes for each level of AI does better still, at{" "}
          {tuned.added_peak_gw.mean.toFixed(0)} GW, so private learning leaves something on the table
          at that scale. With any of them, the country would still need new supply.
        </p>
      </Finding>

      <Finding title="Few companies would gain much by leaving" chart={<Gains quitting={quitting} />}>
        <p>
          A strategy only lasts if selfish companies stick with it. We let one company at a time try
          all 12 settings while its rivals stayed put. Under a very gentle shared rule, the best switch
          cut its bill by {quitting.gentle_rule.mean.toFixed(1)}% on average. Under CarbonMesh, where
          each company has already found its own setting, it saved{" "}
          {quitting.learned.mean.toFixed(1)}%.
        </p>
      </Finding>

      <Finding
        title="Charging for sudden jumps makes the companies calmer"
        chart={
          <LineChart
            x={charge.levels}
            xName="Charge, dollars per MW of change"
            xLabel={dollars}
            yName="Swing in AI load under CarbonMesh, GW per hour"
            series={(["worst_swing_gw", "typical_swing_gw"] as const).map((m, i) => ({
              key: m,
              name: i ? "Typical" : "Worst",
              color: i ? RULE_COLOR.learned : RULE_COLOR.fixed,
              values: charge.levels.map((l) => charge.cases[String(l)][m]),
            }))}
          />
        }
      >
        <p>
          A company’s own bill barely notices a sudden jump in load, so the trained companies still
          cause some. When we retrained them with a charge of $100 per MW of change, the typical swing
          fell from {charge.cases["0"].typical_swing_gw.mean.toFixed(1)} to{" "}
          {charge.cases["100"].typical_swing_gw.mean.toFixed(1)} GW per hour, and strain rose by about
          1%.
        </p>
      </Finding>

      <section className="limits">
        <h2>What did not work, and what this cannot show</h2>
        <div>
          <p>
            <b>Learning did not beat good tuning.</b> A single fixed rule, tuned by someone who can see
            every company, costs the same (${p.fixed.bill_per_mwh.mean.toFixed(2)} per MWh, against $
            {p.learned.bill_per_mwh.mean.toFixed(2)}) and has a smaller worst swing (
            {p.fixed.worst_swing_gw.mean.toFixed(1)} GW per hour, against{" "}
            {p.learned.worst_swing_gw.mean.toFixed(1)}). CarbonMesh needs no such person, which is its
            main advantage.
          </p>
          <p>
            <b>The companies learned less than we expected.</b> Each could act differently in 36
            situations, and about three quarters of those choices came out the same.
          </p>
          <p>
            <b>The companies are invented.</b> Their sizes, sites and flexibility are our assumptions.
            The model has no power lines inside a region and no real price market, so it can compare
            strategies but cannot say how many blackouts any of them would prevent.
          </p>
        </div>
      </section>
    </>
  );
}

function Finding(props: { title: string; chart: ReactNode; children: ReactNode }) {
  return (
    <section className="finding">
      <div className="words">
        <h2>{props.title}</h2>
        {props.children}
      </div>
      <div>{props.chart}</div>
    </section>
  );
}
