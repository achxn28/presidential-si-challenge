import type { Interval } from "../lib/types";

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
