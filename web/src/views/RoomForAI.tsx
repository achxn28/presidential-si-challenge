import { useState } from "react";
import { LineChart, type Series } from "../charts/LineChart";
import { loadResult } from "../lib/data";
import { useLoaded } from "../lib/loaded";
import { RULE_COLOR } from "../lib/look";
import type { Interval, Meta, MetricKey, RuleKey, Summary } from "../lib/types";
import { PageHead, Problem } from "../ui/Page";
import { Segmented } from "../ui/Segmented";

interface Growth {
  levels: number[];
  ramp_limit: number;
  cases: Summary;
  room: Record<"strain_gwh" | "added_peak_gw", Record<string, Interval>>;
  past_record_gw: Record<string, number[]>;
}
interface Limit {
  levels: number[];
  cases: Summary;
}
const SHOWN: RuleKey[] = ["none", "calmest", "fixed", "learned", "limited"];
const MEASURES = {
  strain_gwh: { label: "Grid strain", axis: "Grid strain, GWh in twelve weeks", noun: "strain" },
  added_peak_gw: { label: "New peaks", axis: "Demand above old records, GW, all grids", noun: "new peak demand" },
} as const;
type Measure = keyof typeof MEASURES;

/** For someone deciding how much AI a grid can take before it needs new supply. */
export function RoomForAI({ meta }: { meta: Meta }) {
  const growth = useLoaded(() => loadResult<Growth>("growth"), "growth");
  const limit = useLoaded(() => loadResult<Limit>("limit"), "limit");
  const error = growth.error ?? limit.error;
  const room = growth.value?.room.strain_gwh.learned.mean;
  return (
    <main className="growth">
      <PageHead
        title={
          room
            ? `The same grid could take about ${Math.round(room)} GW of new AI instead of 30, with no more strain.`
            : "How much AI can the grid take?"
        }
      >
        The starting point is 30 GW of new AI that never shifts its work. We raised the load and looked
        for the level where each strategy causes as much trouble as that. All twelve weeks tested are
        from the year the companies never trained on.
      </PageHead>
      {error && <Problem>Results could not be loaded ({error}).</Problem>}
      {!error && !(growth.value && limit.value) && <p>Loading results…</p>}
      {growth.value && limit.value && <Body meta={meta} growth={growth.value} limit={limit.value} />}
    </main>
  );
}

function Body({ meta, growth, limit }: { meta: Meta; growth: Growth; limit: Limit }) {
  const [measure, setMeasure] = useState<Measure>("strain_gwh");
  const [gw, setGw] = useState(60);
  const name = (key: RuleKey) => meta.rules.find((r) => r.key === key)!.name;
  const { noun, axis } = MEASURES[measure];
  const budget = growth.cases["none|30"][measure].mean;
  const series: Series[] = SHOWN.map((r) => ({
    key: r,
    name: name(r),
    color: RULE_COLOR[r],
    values: growth.levels.map((l) => growth.cases[`${r}|${l}`][measure]),
  }));
  const past = SHOWN.map((r) => growth.past_record_gw[`${r}|${gw}`]);
  const most = Math.max(...past.flat(), 0.1);
  const order = meta.regions.map((_, i) => i).sort((a, b) => past[0][b] - past[0][a]);

  return (
    <>
      <section className="room-top">
        <div>
          <Segmented
            name="measure"
            legend="Measure of trouble"
            value={measure}
            options={(Object.keys(MEASURES) as Measure[]).map((m) => ({ value: m, label: MEASURES[m].label }))}
            change={setMeasure}
          />
          <table className="fits">
            <caption>
              AI load that causes the same {noun} as 30 GW with no shifting
            </caption>
            <tbody>
              {SHOWN.map((r) => {
                const v = growth.room[measure][r];
                return (
                  <tr key={r}>
                    <th scope="row">
                      <i style={{ background: RULE_COLOR[r] }} /> {name(r)}
                    </th>
                    <td>
                      <b>{v.mean.toFixed(0)}</b> GW
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="fine">
            A strategy below 30 GW makes matters worse than not shifting at all.
          </p>
        </div>
        <LineChart
          x={growth.levels}
          xName="New AI load, GW on average"
          xLabel={String}
          yName={axis}
          series={series}
          mark={{ y: budget, label: "30 GW, no shifting" }}
        />
      </section>

      <section className="block">
        <header>
          <h2>Where new supply would be needed first</h2>
          <p>
            Highest demand above each grid’s record, in GW. Zero means the grid stayed within what it has
            already served.
          </p>
          <Segmented
            name="gw"
            legend="New AI load"
            value={gw}
            options={growth.levels.map((l) => ({ value: l, label: `${l} GW` }))}
            change={setGw}
          />
        </header>
        <div className="scroll">
          <table className="past">
            <thead>
              <tr>
                <th scope="col">Grid</th>
                {SHOWN.map((r) => (
                  <th key={r} scope="col">{name(r)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {order.map((i) => (
                <tr key={meta.regions[i].key}>
                  <th scope="row">{meta.regions[i].name}</th>
                  {past.map((column, k) => (
                    <td key={SHOWN[k]}>
                      <span>
                        <i style={{ width: `${(100 * column[i]) / most}%`, background: RULE_COLOR[SHOWN[k]] }} />
                      </span>
                      {column[i].toFixed(1)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="sum">
                <th scope="row">All nine</th>
                {past.map((column, k) => (
                  <td key={SHOWN[k]}>{column.reduce((a, b) => a + b, 0).toFixed(1)}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <RampLimit limit={limit} chosen={growth.ramp_limit} />
    </>
  );
}

const ROWS: [MetricKey, string, number][] = [
  ["strain_gwh", "Strain, GWh", 0],
  ["added_peak_gw", "New peak, GW", 1],
  ["worst_swing_gw", "Worst swing, GW per hour", 1],
  ["bill_per_mwh", "Companies’ bill, $ per MWh", 1],
];

function RampLimit({ limit, chosen }: { limit: Limit; chosen: number }) {
  const [gw, setGw] = useState(90);
  return (
    <section className="block">
      <header>
        <h2>One rule a grid operator could set</h2>
        <p>
          A ramp limit caps how much of a data center’s capacity its shifted work may add or drop in one
          hour. An operator can write it into a connection agreement and check it from the meter, without
          seeing anyone’s plans. Companies retrained under each limit.
        </p>
        <Segmented
          name="limit-gw"
          legend="New AI load"
          value={gw}
          options={[30, 90].map((l) => ({ value: l, label: `${l} GW` }))}
          change={setGw}
        />
      </header>
      <div className="scroll">
        <table className="past plain">
          <thead>
            <tr>
              <th scope="col">Limit per hour</th>
              {ROWS.map(([key, label]) => (
                <th key={key} scope="col">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {limit.levels.map((x) => (
              <tr key={x} className={x === chosen ? "on" : ""}>
                <th scope="row">
                  {x === 1 ? "None" : `${Math.round(100 * x)}% of capacity`}
                  {x === chosen && <small> used in this project</small>}
                </th>
                {ROWS.map(([key, , digits]) => (
                  <td key={key}>
                    {limit.cases[`${x === 1 ? "1.0" : x}|${gw}`][key].mean.toLocaleString("en-US", {
                      minimumFractionDigits: digits,
                      maximumFractionDigits: digits,
                    })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
