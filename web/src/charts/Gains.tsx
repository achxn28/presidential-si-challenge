import { RULE_COLOR } from "../lib/look";
import type { Interval } from "../lib/types";

export interface Quitting {
  gentle_rule: Interval & { gains_percent: number[] };
  learned: Interval & { gains_percent: number[] };
}

/** One dot per company tested. */
export function Gains({ quitting }: { quitting: Quitting }) {
  const rows = [
    { name: "Gentle shared rule", ...quitting.gentle_rule, color: RULE_COLOR.none },
    { name: "CarbonMesh", ...quitting.learned, color: RULE_COLOR.learned },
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
