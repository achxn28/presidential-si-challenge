import { scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { AI, INK, day, isMidnight, signed } from "../lib/look";
import { useWidth } from "../lib/size";
import type { Meta, Run } from "../lib/types";
import { Playhead } from "./Playhead";

const HEIGHT = 230;

/** The crowd forecast against what happened. Zero is the forecast everybody can read. */
export function CrowdWeek({ meta, run, region }: { meta: Meta; run: Run; region: number }) {
  const [box, width] = useWidth(1100);
  const real = run.surprise.map((row) => row[region]);
  const expected = run.crowd.map((row) => row[region]);
  const pad = { top: 12, right: 12, bottom: 28, left: 48 };
  const x = scaleLinear([0, real.length - 1], [pad.left, width - pad.right]);
  const all = [...real, ...expected, 0];
  const y = scaleLinear([Math.min(...all), Math.max(...all)], [HEIGHT - pad.bottom, pad.top]).nice(4);
  const path = line<number>((_, h) => x(h), (v) => y(v));
  const miss = (guess: (h: number) => number) =>
    real.reduce((sum, v, h) => sum + Math.abs(v - guess(h)), 0) / real.length;
  const [ours, publics] = [miss((h) => expected[h]), miss(() => 0)];
  return (
    <div className="chart" ref={box}>
      <ul className="legend">
        <li><i style={{ background: AI }} /> Crowd forecast, {meta.limits.lead} hours ahead</li>
        <li><i style={{ background: INK }} /> What happened</li>
        <li><i className="dash" /> Public forecast</li>
      </ul>
      <div className="plot">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Demand above or below the public forecast in ${meta.regions[region].name}. The crowd forecast misses by ${ours.toFixed(1)} GW on average, the public forecast by ${publics.toFixed(1)} GW.`}
        >
          {y.ticks(4).map((v) => (
            <g key={v}>
              <line x1={pad.left} x2={width - pad.right} y1={y(v)} y2={y(v)} className="rule" />
              <text x={pad.left - 8} y={y(v)} dy="0.35em" textAnchor="end">{signed(v, 0)}</text>
            </g>
          ))}
          {run.time.map((t, h) =>
            isMidnight(t) && x(h) < width - 40 ? (
              <text key={t} x={x(h)} y={HEIGHT - 6}>{width > 900 ? day(t) : day(t).split(",")[0]}</text>
            ) : null,
          )}
          <line x1={pad.left} x2={width - pad.right} y1={y(0)} y2={y(0)} className="record" />
          <path d={path(real)!} className="line" stroke={INK} strokeWidth="1.5" />
          <path d={path(expected)!} className="line" stroke={AI} strokeWidth="2.4" />
        </svg>
        <Playhead hours={real.length} left={pad.left} right={pad.right} bottom={pad.bottom} />
      </div>
      <p className="fine">
        This week in {meta.regions[region].name}, the crowd forecast missed by {ours.toFixed(1)} GW on
        average and the public forecast by {publics.toFixed(1)} GW. Vertical scale is GW above or below
        the public forecast.
      </p>
    </div>
  );
}
