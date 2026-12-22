import { clock } from "../lib/clock";
import { RULE_COLOR, show } from "../lib/look";
import { ruleName, worstSwing } from "../lib/run";
import type { Meta, Metrics, RuleKey, Run } from "../lib/types";

const METRICS: { key: keyof Metrics; name: string; unit: string; help: string }[] = [
  { key: "strain_gwh", name: "Grid strain", unit: "GWh", help: "Energy drawn above 90% of record demand" },
  { key: "added_peak_gw", name: "New peak", unit: "GW", help: "How far grids went past their records" },
  { key: "worst_swing_gw", name: "Worst swing", unit: "GW in one hour", help: "Biggest jump in AI load on one grid" },
  { key: "co2_kg_per_mwh", name: "Carbon", unit: "kg per MWh", help: "Average for the power AI used" },
];

/** Both strategies on the same four measures, for the whole week. */
export function Score({ meta, runs, rules }: { meta: Meta; runs: Run[]; rules: RuleKey[] }) {
  return (
    <section className="score" aria-label="Totals for the week">
      {METRICS.map(({ key, name, unit, help }) => {
        const values = runs.map((r) => r.metrics[key]);
        const most = Math.max(...values, 1e-9);
        const swing = key === "worst_swing_gw" && runs[values.indexOf(most)];
        return (
          <div key={key}>
            <h3>
              {name} <span>{unit}</span>
            </h3>
            {values.map((value, i) => (
              <p key={i}>
                <span>{ruleName(meta, rules[i])}</span>
                <span className="track">
                  <i style={{ width: `${(100 * value) / most}%`, background: RULE_COLOR[rules[i]] }} />
                </span>
                <b>{show(value, value >= 20 ? 0 : 1)}</b>
              </p>
            ))}
            <small>
              {help}
              {swing && (
                <>
                  {" "}
                  <button type="button" onClick={() => (clock.pause(), clock.seek(worstSwing(swing).hour))}>
                    Go to it
                  </button>
                </>
              )}
            </small>
          </div>
        );
      })}
    </section>
  );
}
