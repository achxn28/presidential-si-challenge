import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useEffect, useId, useRef, useState } from "react";
import type { Interval } from "./types";

export interface Series {
  key: string;
  name: string;
  color: string;
  values: Interval[];
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const tidy = (v: number) =>
  Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : String(+v.toFixed(1));

/** Lines with 95% intervals, end labels, a crosshair and a table with every value. */
export function LineChart(props: {
  x: number[];
  xName: string;
  xLabel: (v: number) => string;
  yName: string;
  series: Series[];
  digits?: number;
  fromZero?: boolean;
  height?: number;
}) {
  const { x, xName, xLabel, yName, series, digits = 1, fromZero = true, height = 300 } = props;
  const [box, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  const pad = { top: 14, right: width < 480 ? 104 : 148, bottom: 44, left: 52 };
  const all = series.flatMap((s) => s.values);
  const low = fromZero ? 0 : Math.min(...all.map((v) => v.low));
  const sx = scaleLinear([x[0], x.at(-1)!], [pad.left, width - pad.right]);
  const sy = scaleLinear([low, Math.max(...all.map((v) => v.high))], [height - pad.bottom, pad.top]).nice(5);
  const path = line<Interval>((_, i) => sx(x[i]), (v) => sy(v.mean));
  const band = area<Interval>((_, i) => sx(x[i]), (v) => sy(v.low), (v) => sy(v.high));

  // End labels are pushed apart just enough to be readable.
  const labels = series
    .map((s) => ({ s, y: sy(s.values.at(-1)!.mean) }))
    .sort((p, q) => p.y - q.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 17);
  const over = labels.length ? labels.at(-1)!.y - (height - pad.bottom + 4) : 0;
  if (over > 0) for (const l of labels) l.y -= over;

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
          {x.map((v) => (
            <text key={v} x={sx(v)} y={height - pad.bottom + 18} textAnchor="middle">{xLabel(v)}</text>
          ))}
          <text x={(pad.left + width - pad.right) / 2} y={height - 5} textAnchor="middle">{xName}</text>
          {at !== null && (
            <line x1={sx(x[at])} x2={sx(x[at])} y1={pad.top} y2={height - pad.bottom} className="cross" />
          )}
          {series.map((s) => (
            <path key={s.key} d={band(s.values)!} fill={s.color} opacity={0.13} />
          ))}
          {series.map((s) => (
            <path key={s.key} d={path(s.values)!} stroke={s.color} className="line" />
          ))}
          {series.map((s) =>
            s.values.map((v, i) => (
              <circle key={`${s.key}${i}`} cx={sx(x[i])} cy={sy(v.mean)} r={at === i ? 5 : 3.5} fill={s.color} className="dot" />
            )),
          )}
          {labels.map(({ s, y }) => (
            <g key={s.key}>
              <line
                x1={width - pad.right + 6} y1={sy(s.values.at(-1)!.mean)}
                x2={width - pad.right + 16} y2={y} stroke={s.color} strokeWidth="1.5"
              />
              <text x={width - pad.right + 20} y={y} dy="0.35em" className="end">{s.name}</text>
            </g>
          ))}
        </svg>
        {at !== null && (
          <div
            className="tip"
            style={sx(x[at]) > width / 2 ? { right: width - sx(x[at]) + 12 } : { left: sx(x[at]) + 12 }}
          >
            <b>{xLabel(x[at])}</b>
            {[...series]
              .sort((p, q) => q.values[at].mean - p.values[at].mean)
              .map((s) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} /> {s.name}
                  <em>{s.values[at].mean.toFixed(digits)}</em>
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

const range = (v: Interval, digits: number) =>
  `${v.mean.toFixed(digits)} (${v.low.toFixed(digits)} to ${v.high.toFixed(digits)})`;

export function Numbers({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <details className="numbers">
      <summary>Table of values, with 95% intervals</summary>
      <div className="scroll">
        <table>
          <thead>
            <tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>
                <th scope="row">{r[0]}</th>
                {r.slice(1).map((c, i) => <td key={i}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** One metric across policies. Whiskers are 95% intervals. */
export function Bars(props: {
  title: string;
  unit: string;
  digits: number;
  rows: { key: string; name: string; color: string; value: Interval }[];
}) {
  const { title, unit, digits, rows } = props;
  const most = Math.max(...rows.map((r) => r.value.high), 1e-9);
  return (
    <figure className="bars">
      <figcaption>
        {title} <span>{unit}</span>
      </figcaption>
      {rows.map((r) => (
        <div key={r.key} className="bar-row">
          <span className="bar-name">{r.name}</span>
          <span className="bar-track">
            <i style={{ width: `${(100 * r.value.mean) / most}%`, background: r.color }} />
            <u
              style={{
                left: `${(100 * r.value.low) / most}%`,
                width: `${(100 * (r.value.high - r.value.low)) / most}%`,
              }}
            />
          </span>
          <b>{r.value.mean.toFixed(digits)}</b>
        </div>
      ))}
    </figure>
  );
}
