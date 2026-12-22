import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useId, useState } from "react";
import { spread, useWidth } from "../lib/size";
import type { Interval } from "../lib/types";
import { Numbers } from "../ui/Numbers";

export interface Series {
  key: string;
  name: string;
  color: string;
  values: (Interval | undefined)[]; // undefined where this case was not run
}

const tidy = (v: number) =>
  Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : String(+v.toFixed(1));

type Point = { x: number; v: Interval; i: number };

/** Lines with 95% intervals, end labels, a crosshair and a table with every value. */
export function LineChart(props: {
  x: number[];
  xName: string;
  xLabel: (v: number) => string;
  yName: string;
  series: Series[];
  /** A level to compare the lines against. */
  mark?: { y: number; label: string };
}) {
  const { x, xName, xLabel, yName, series, mark } = props;
  const digits = 1;
  const height = 310;
  const [box, wide] = useWidth();
  const width = Math.max(280, wide);
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  const every = Math.ceil((x.length * 46) / (width - 180)); // keep tick labels from touching
  const longest = Math.max(...series.map((s) => s.name.length), mark?.label.length ?? 0);
  const pad = { top: 14, right: Math.max(width < 480 ? 96 : 156, 24 + 6.7 * longest), bottom: 44, left: 52 };
  const most = Math.max(...series.flatMap((s) => s.values.map((v) => v?.high ?? 0)), mark?.y ?? 0);
  const known = (s: Series) => s.values.flatMap((v, i) => (v ? [{ x: x[i], v, i }] : []));
  const sx = scaleLinear([x[0], x.at(-1)!], [pad.left, width - pad.right]);
  const sy = scaleLinear([0, most], [height - pad.bottom, pad.top]).nice(5);
  const path = line<Point>((p) => sx(p.x), (p) => sy(p.v.mean));
  const band = area<Point>((p) => sx(p.x), (p) => sy(p.v.low), (p) => sy(p.v.high));

  const last = (s: Series) => sy(known(s).at(-1)!.v.mean);
  const ends = series.map((s) => ({ key: s.key, name: s.name, color: s.color, from: last(s), y: last(s) }));
  if (mark) ends.push({ key: "mark", name: mark.label, color: "var(--ink)", from: sy(mark.y), y: sy(mark.y) });
  const labels = spread(ends, height - pad.bottom + 4);

  const nearest = (px: number) =>
    x.reduce((best, v, i) => (Math.abs(sx(v) - px) < Math.abs(sx(x[best]) - px) ? i : best), 0);

  return (
    <div className="chart" ref={box}>
      <p className="axis-name">{yName}</p>
      <div className="plot">
        <svg
          width={width}
          height={height}
          role="img"
          aria-labelledby={id}
          tabIndex={0}
          onPointerMove={(e) => setAt(nearest(e.nativeEvent.offsetX))}
          onPointerLeave={() => setAt(null)}
          onFocus={() => setAt(x.length - 1)}
          onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (by) setAt((i) => Math.min(x.length - 1, Math.max(0, (i ?? 0) + by)));
          }}
        >
          <title id={id}>{`${yName} by ${xName}. Values are in the table below.`}</title>
          {sy.ticks(5).map((v) => (
            <g key={v}>
              <line x1={pad.left} x2={width - pad.right} y1={sy(v)} y2={sy(v)} className="rule" />
              <text x={pad.left - 8} y={sy(v)} dy="0.35em" textAnchor="end">{tidy(v)}</text>
            </g>
          ))}
          {x.map((v, i) =>
            i % every === 0 ? (
              <text key={v} x={sx(v)} y={height - pad.bottom + 21} textAnchor="middle">{xLabel(v)}</text>
            ) : null,
          )}
          {mark && (
            <line x1={pad.left} x2={width - pad.right} y1={sy(mark.y)} y2={sy(mark.y)} className="record" />
          )}
          <text x={(pad.left + width - pad.right) / 2} y={height - 5} textAnchor="middle">{xName}</text>
          {at !== null && (
            <line x1={sx(x[at])} x2={sx(x[at])} y1={pad.top} y2={height - pad.bottom} className="cross" />
          )}
          {series.map((s) => (
            <path key={s.key} d={band(known(s))!} fill={s.color} opacity={0.13} />
          ))}
          {series.map((s) => (
            <path key={s.key} d={path(known(s))!} stroke={s.color} strokeWidth="2.2" className="line" />
          ))}
          {series.map((s) =>
            known(s).map(({ x: at_, v, i }) => (
              <circle key={`${s.key}${i}`} cx={sx(at_)} cy={sy(v.mean)} r={at === i ? 5.5 : 4} fill={s.color} className="dot" />
            )),
          )}
          {labels.map(({ key, name, color, from, y }) => (
            <g key={key}>
              <line
                x1={width - pad.right + 6} y1={from}
                x2={width - pad.right + 16} y2={y} stroke={color} strokeWidth="1.5"
              />
              <text x={width - pad.right + 20} y={y} dy="0.35em" className="end">{name}</text>
            </g>
          ))}
        </svg>
        {at !== null && (
          <div
            className="tip"
            style={sx(x[at]) > width / 2 ? { right: width - sx(x[at]) + 12 } : { left: sx(x[at]) + 12 }}
          >
            <b>{xLabel(x[at])}</b>
            {series
              .flatMap((s) => (s.values[at] ? [{ s, mean: s.values[at].mean }] : []))
              .sort((p, q) => q.mean - p.mean)
              .map(({ s, mean }) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} /> {s.name}
                  <em>{mean.toFixed(digits)}</em>
                </span>
              ))}
          </div>
        )}
      </div>
      <Numbers
        head={[xName, ...series.map((s) => s.name)]}
        rows={x.map((v, i) => [xLabel(v), ...series.map((s) => range(s.values[i], digits))])}
      />
    </div>
  );
}

const range = (v: Interval | undefined, digits: number) =>
  !v ? "not run" : v.low === v.high ? v.mean.toFixed(digits) : `${v.mean.toFixed(digits)} (${v.low.toFixed(digits)} to ${v.high.toFixed(digits)})`;
