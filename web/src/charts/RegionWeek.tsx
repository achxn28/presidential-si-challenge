import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { INK, QUIET, RULE_COLOR, day, isMidnight } from "../lib/look";
import { ruleName } from "../lib/run";
import { spread, useWidth } from "../lib/size";
import type { Meta, RuleKey, Run } from "../lib/types";
import { Playhead } from "./Playhead";

const HEIGHT = 300;

/** Why a grid is strained: its demand over the week against the most it has ever served. */
export function RegionWeek(props: { meta: Meta; runs: Run[]; rules: RuleKey[]; region: number }) {
  const { meta, runs, rules, region } = props;
  const [box, width] = useWidth(1100);
  const { name, record } = meta.regions[region];
  const others = runs[0].others.map((row) => row[region]);
  const totals = runs.map((run) => run.ai.map((row, h) => row[region] + others[h]));
  const all = [...others, ...totals.flat(), record];

  const pad = { top: 16, right: width < 560 ? 108 : 150, bottom: 28, left: 44 };
  const x = scaleLinear([0, others.length - 1], [pad.left, width - pad.right]);
  const y = scaleLinear([Math.min(...all), Math.max(...all)], [HEIGHT - pad.bottom, pad.top]).nice(4);
  const path = line<number>((_, h) => x(h), (v) => y(v));

  const lines = [
    { name: "Without new AI", color: QUIET, values: others, thin: true },
    ...totals.map((values, i) => ({
      name: ruleName(meta, rules[i]),
      color: RULE_COLOR[rules[i]],
      values,
      thin: false,
    })),
  ];
  const labels = spread(
    [
      { name: "Record demand", color: INK, y: y(record), from: y(record) },
      ...lines.map((l) => ({ ...l, y: y(l.values.at(-1)!), from: y(l.values.at(-1)!) })),
    ],
    HEIGHT - pad.bottom,
  );
  const peak = (values: number[]) => `${Math.round((100 * Math.max(...values)) / record)}%`;

  return (
    <div className="chart" ref={box}>
      <p className="axis-name">Demand in {name}, GW</p>
      <div className="plot">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Demand in ${name} over the week. Highest point as a share of the record: ${lines
            .map((l) => `${l.name} ${peak(l.values)}`)
            .join(", ")}.`}
        >
          {y.ticks(4).map((v) => (
            <g key={v}>
              <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} className="rule" />
              <text x={pad.left - 8} y={y(v)} dy="0.35em" textAnchor="end">{v}</text>
            </g>
          ))}
          {runs[0].time.map((t, h) =>
            isMidnight(t) && x(h) < width - pad.right - 30 ? (
              <text key={t} x={x(h)} y={HEIGHT - 6}>
                {width > 900 ? day(t) : day(t).split(",")[0]}
              </text>
            ) : null,
          )}
          <line x1={pad.left} x2={width - pad.right} y1={y(record)} y2={y(record)} className="record" />
          {lines.map((l, i) => (
            <path
              key={i}
              d={path(l.values)!}
              className="line"
              stroke={l.color}
              strokeWidth={l.thin ? 1.3 : 2.2}
            />
          ))}
          {labels.map((l, i) => (
            <g key={i}>
              <line
                x1={width - pad.right + 4} y1={l.from} x2={width - pad.right + 14} y2={l.y}
                stroke={l.color} strokeWidth="1.5"
              />
              <text x={width - pad.right + 18} y={l.y} dy="0.35em" className="end">{l.name}</text>
            </g>
          ))}
        </svg>
        <Playhead hours={others.length} left={pad.left} right={pad.right} bottom={pad.bottom} />
      </div>
    </div>
  );
}
