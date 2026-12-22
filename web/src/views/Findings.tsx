import { type ReactNode, useState } from "react";
import { Bars } from "../charts/Bars";
import { Gains, type Quitting } from "../charts/Gains";
import { LineChart, type Series } from "../charts/LineChart";
import { loadResult } from "../lib/data";
import { useLoaded } from "../lib/loaded";
import { RULE_COLOR } from "../lib/look";
import type { Interval, Meta, MetricKey, RuleKey, Summary } from "../lib/types";
import { Numbers } from "../ui/Numbers";
import { PageHead, Problem } from "../ui/Page";
import { Segmented } from "../ui/Segmented";

interface Compare {
  fleets: number;
  policies: Summary;
}
interface Sweep {
  levels: number[];
  cases: Summary;
}
interface KeepingUp {
  hindsight_setting: string;
  gw: number[];
  monthly: Record<string, number[]>;
  cases: Record<string, Record<"strain_gwh" | "added_peak_gw" | "bill_per_mwh", Interval>>;
}
interface Forecast {
  levels: number[];
  methods: Record<string, Record<string, { by_lead: number[]; average: Interval }>>;
}
interface Parts {
  one_rule_settings: Record<string, { sharpness: number; pace: number }>;
  cases: Summary;
}
interface Results {
  compare: Compare;
  adoption: Sweep;
  keeping: KeepingUp;
  forecast: Forecast;
  parts: Parts;
  quitting: Quitting;
}

const ORDER: RuleKey[] = ["none", "greenest", "calmest", "fixed", "learned", "limited", "shared"];

const load = async (): Promise<Results> => {
  const [compare, adoption, keeping, forecast, parts, quitting] = await Promise.all([
    loadResult<Compare>("compare"),
    loadResult<Sweep>("adoption"),
    loadResult<KeepingUp>("keeping_up"),
    loadResult<Forecast>("forecast"),
    loadResult<Parts>("parts"),
    loadResult<Quitting>("quitting"),
  ]);
  return { compare, adoption, keeping, forecast, parts, quitting };
};

export function Findings({ meta }: { meta: Meta }) {
  const { value, error } = useLoaded(load, "findings");
  return (
    <main>
      <PageHead title="Shifting AI work helps the grid only when companies don’t all move at once.">
        Strategies were tuned or trained on July 2024 to June 2025. The numbers here come from the
        following year, which played no part in training, averaged over simulated sets of 24 companies.
      </PageHead>
      {error && <Problem>Results could not be loaded ({error}).</Problem>}
      {!error && !value && <p>Loading results…</p>}
      {value && <Body meta={meta} {...value} />}
    </main>
  );
}

const less = (now: number, before: number) => `${Math.round(100 * (1 - now / before))}%`;
const more = (now: number, before: number) => `${Math.round(100 * (now / before - 1))}%`;
const exact = (v: number): Interval => ({ mean: v, low: v, high: v });

function Body({ meta, compare, adoption, keeping, forecast, parts, quitting }: { meta: Meta } & Results) {
  const [leadGw, setLeadGw] = useState(90);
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
  const miss = (method: string) => forecast.methods[method][String(leadGw)];
  const year = (key: string) => keeping.cases[key].bill_per_mwh.mean;
  const over = (now: number, before: number) =>
    `${Math.abs(100 * (now / before - 1)).toFixed(0)}% ${now < before ? "less" : "more"}`;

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
        <p>
          On their own, the companies still cause a sudden jump now and then, up to{" "}
          {p.learned.worst_swing_gw.mean.toFixed(1)} GW in one hour. A ramp limit set by the grid
          operator brings that down to {p.limited.worst_swing_gw.mean.toFixed(1)} GW.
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
        title="Rivals can be predicted from public data"
        chart={
          <>
            <Segmented
              name="lead-gw"
              legend="New AI load"
              value={leadGw}
              options={forecast.levels.map((l) => ({ value: l, label: `${l} GW` }))}
              change={setLeadGw}
            />
            <LineChart
              x={miss("public").by_lead.map((_, h) => h)}
              xName="Hours ahead"
              xLabel={String}
              yName="Average miss for one grid, GW"
              series={[
                { key: "public", name: "Public forecast", color: RULE_COLOR.none },
                { key: "remembered", name: "Usual surprise", color: RULE_COLOR.fixed },
                { key: "predicted", name: "Crowd forecast", color: RULE_COLOR.learned },
              ].map((s) => ({ ...s, values: miss(s.key).by_lead.map(exact) }))}
            />
          </>
        }
      >
        <p>
          Nobody shares plans, but every company reads the same public forecast and wants the same quiet
          hours. The crowd forecast learns that pattern. At {leadGw} GW it misses by{" "}
          {miss("predicted").average.mean.toFixed(1)} GW per grid on average, against{" "}
          {miss("public").average.mean.toFixed(1)} GW for the public forecast.
        </p>
        <p>
          Simply remembering the usual surprise at each hour gets most of the way, with a miss of{" "}
          {miss("remembered").average.mean.toFixed(1)} GW.
        </p>
      </Finding>

      <Finding
        title="Learning pays off when conditions change"
        chart={
          <LineChart
            x={keeping.gw}
            xName="AI load that month, GW"
            xLabel={(v) => v.toFixed(0)}
            yName="Cost above shared plans, dollars per MWh"
            series={[
              { key: "asleep", name: "Learning off", color: RULE_COLOR.none },
              { key: "fixed", name: "Best fixed rule", color: RULE_COLOR.fixed },
              { key: "learned", name: "CarbonMesh", color: RULE_COLOR.learned },
            ].map((s) => ({
              ...s,
              values: keeping.monthly[s.key].map((v, m) => exact(v - keeping.monthly.shared[m])),
            }))}
          />
        }
      >
        <p>
          AI load triples from 30 to 90 GW during one unseen year, and nobody retunes anything. Over the
          year CarbonMesh costs {over(year("learned"), year("fixed"))} than the best fixed rule from the
          start of the year, and {over(year("learned"), year("asleep"))} than the same companies with
          their learning switched off.
        </p>
        <p>
          We also tried all twelve fixed settings on that year and kept the cheapest, which no real
          company could do in advance. It cost ${year("hindsight").toFixed(1)} per MWh, and CarbonMesh cost $
          {year("learned").toFixed(1)}.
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

      <section className="limits">
        <h2>What did not work, and what this cannot show</h2>
        <div>
          <p>
            <b>When AI load holds steady, learning adds little.</b> At 30 GW, one fixed rule tuned by
            someone who can see every company costs ${p.fixed.bill_per_mwh.mean.toFixed(2)} per MWh and
            CarbonMesh costs ${p.learned.bill_per_mwh.mean.toFixed(2)}. The fixed rule also has a smaller
            worst swing, {p.fixed.worst_swing_gw.mean.toFixed(1)} GW against{" "}
            {p.learned.worst_swing_gw.mean.toFixed(1)}.
          </p>
          <p>
            <b>One gentle rule for everybody is hard to beat.</b> At 90 GW, making every company use the
            same gentle setting with the crowd forecast costs $
            {parts.cases["one_rule|90"].bill_per_mwh.mean.toFixed(1)} per MWh, against $
            {parts.cases["full|90"].bill_per_mwh.mean.toFixed(1)} when each learns for itself. Somebody
            would have to enforce it, since every company we tested gained by breaking a gentle rule.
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
