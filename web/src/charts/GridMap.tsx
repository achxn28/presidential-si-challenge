import { useCallback, useEffect, useMemo, useRef } from "react";
import { clock, useDraw, useHour } from "../lib/clock";
import { PLACE, VIEW, allStates, arcBetween, regionShape, stateBorders, type Arc } from "../lib/geography";
import { AI, INK, LAND, strainColor } from "../lib/look";
import { loadOf } from "../lib/run";
import { sharp, useWidth } from "../lib/size";
import type { Meta, Run } from "../lib/types";

interface Props {
  meta: Meta;
  run: Run;
  label: string;
  chosen: number;
  choose: (region: number) => void;
}

const PARTICLE_GW = 0.09; // one dot per 90 MW being moved, at 30 GW of AI load
const TRIP = 2.4; // hours of playback a dot takes to cross

/** The country at one moment: land colored by strain, discs sized by AI load, dots for moving work. */
export function GridMap({ meta, run, label, chosen, choose }: Props) {
  const [box, width] = useWidth(590);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hour = useHour();
  const { regions } = meta;

  const shapes = useMemo(() => regions.map(regionShape), [regions]);
  const places = useMemo(() => regions.map((r) => PLACE[r.key]), [regions]);
  const arcs = useMemo<Arc[][]>(
    () => places.map((a) => places.map((b) => arcBetween(a, b))),
    [places],
  );
  // Area is proportional to GW, and the scale follows total AI load so discs always fit.
  const scale = useMemo(() => 34 / Math.sqrt(Math.max(...run.capacity)), [run]);

  const draw = useCallback(() => {
    const surface = sharp(canvas.current);
    if (!surface) return;
    const { context } = surface;
    const zoom = surface.width / VIEW.width;
    context.scale(zoom, zoom);
    context.translate(-VIEW.x, -VIEW.y);

    const now = Math.min(clock.now, run.time.length - 1.001);
    const h = Math.floor(now);
    const part = now - h;
    const unit = PARTICLE_GW * (run.request.ai_gw / 30);

    for (const [from, to, gw] of run.flows[h]) {
      const arc = arcs[from][to];
      context.strokeStyle = AI;
      context.globalAlpha = 0.16;
      context.lineWidth = 1 + (3.2 * gw) / unit / 12;
      context.stroke(arc.d);
      context.globalAlpha = 1;
      context.fillStyle = AI;
      const dots = Math.max(1, Math.min(26, Math.round(gw / unit)));
      const offset = (from * 0.37 + to * 0.61) % 1;
      for (let i = 0; i < dots; i++) {
        const [x, y] = arc.at((now / TRIP + i / dots + offset) % 1);
        context.beginPath();
        context.arc(x, y, 2.3, 0, 7);
        context.fill();
      }
    }

    context.textAlign = "center";
    context.textBaseline = "middle";
    places.forEach(({ x, y }, r) => {
      const load = run.ai[h][r] * (1 - part) + run.ai[h + 1][r] * part;
      const limit = scale * Math.sqrt(run.capacity[r]);
      const radius = scale * Math.sqrt(load);
      context.beginPath();
      context.arc(x, y, limit, 0, 7);
      context.fillStyle = "rgba(255,255,255,0.8)";
      context.fill();
      context.lineWidth = 1.2;
      context.strokeStyle = INK;
      context.stroke();
      context.beginPath();
      context.arc(x, y, Math.min(radius, limit - 0.6), 0, 7);
      context.fillStyle = AI;
      context.fill();
      if (radius * zoom > 7.5) {
        context.fillStyle = "#fff";
        const pixels = Math.min(15, Math.max(10.5, radius * zoom * 0.8));
        context.font = `600 ${pixels / zoom}px "Barlow Condensed", sans-serif`;
        context.fillText(load.toFixed(load < 10 ? 1 : 0), x, y + 0.5);
      }
    });
  }, [arcs, places, run, scale]);

  useDraw(box, draw);
  useEffect(() => void document.fonts.ready.then(draw), [draw]);

  const loads = regions.map((_, i) => loadOf(meta, run, hour, i));
  // Type keeps its size on screen however wide the map is, so small maps show fewer words.
  const unit = VIEW.width / width;
  const small = width < 470;
  const size = (small ? 12.5 : 14) * unit;
  const view = `${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`;
  return (
    <div className="map" ref={box}>
      <svg
        viewBox={view}
        role="img"
        aria-label={`${label}. ${regions
          .map((r, i) => `${r.name} at ${Math.round(100 * loads[i])}% of record demand`)
          .join(", ")}.`}
      >
        <path d={allStates} className="land-other" />
        {shapes.map((d, i) => (
          <path
            key={regions[i].key}
            d={d}
            className="land"
            fill={strainColor(loads[i]) ?? LAND}
            onClick={() => choose(i)}
          >
            <title>{`${regions[i].name}: show its week`}</title>
          </path>
        ))}
        <path d={stateBorders} className="borders" />
        {shapes.map((d, i) => (
          <path key={regions[i].key} d={d} className="region-edge" />
        ))}
        <path d={shapes[chosen]} className="region-chosen" />
      </svg>
      <canvas ref={canvas} aria-hidden="true" />
      <svg viewBox={view} className="places" aria-hidden="true" fontSize={size}>
        {regions.map((r, i) => {
          const { x, y, label: [dx, dy], anchor, onLand } = places[i];
          const strained = loads[i] >= 0.85;
          const fill = onLand ? (strainColor(loads[i]) ?? LAND) : "#fff";
          return (
            <text
              key={r.key}
              x={x + dx}
              y={y + dy}
              textAnchor={anchor}
              stroke={fill}
              strokeWidth={size / 4}
              fill={onLand && loads[i] >= 0.95 ? "#fff" : INK}
            >
              {(!small || strained) && <tspan>{r.name}</tspan>}
              {(!small || strained) && (
                <tspan x={x + dx} dy="1.08em" className="load">
                  {Math.round(100 * loads[i])}%{small ? "" : " of record"}
                </tspan>
              )}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
