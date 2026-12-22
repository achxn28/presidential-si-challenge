import { useCallback, useEffect, useMemo, useRef } from "react";
import { clock, useDraw, useHour } from "./clock";
import { PLACE, VIEW, allStates, arcBetween, regionShape, stateBorders, type Arc } from "./geography";
import { AI, INK, LAND, strainColor } from "./look";
import type { Meta, Run } from "./types";

interface Props {
  meta: Meta;
  run: Run;
  label: string;
}

const PARTICLE_GW = 0.09; // one dot per 90 MW being moved, at 30 GW of AI load
const TRIP = 2.4; // hours of playback a dot takes to cross

/** The country at one moment: land colored by strain, discs sized by AI load, dots for moving work. */
export function GridMap({ meta, run, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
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
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (surface.width !== Math.round(width * ratio)) surface.width = Math.round(width * ratio);
    if (surface.height !== Math.round(height * ratio)) surface.height = Math.round(height * ratio);
    const zoom = (width / VIEW.width) * ratio;
    context.setTransform(zoom, 0, 0, zoom, -VIEW.x * zoom, -VIEW.y * zoom);
    context.clearRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);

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
      context.fillStyle = "rgba(255,255,255,0.72)";
      context.fill();
      context.lineWidth = 1.2;
      context.strokeStyle = INK;
      context.stroke();
      context.beginPath();
      context.arc(x, y, Math.min(radius, limit - 0.6), 0, 7);
      context.fillStyle = AI;
      context.fill();
      if (radius > 11.5) {
        context.fillStyle = "#fff";
        context.font = `600 ${radius > 20 ? 21 : 16}px "Barlow Condensed", sans-serif`;
        context.fillText(load.toFixed(load < 10 ? 1 : 0), x, y + 0.5);
      }
    });
  }, [arcs, places, run, scale]);

  useDraw(box, draw);
  useEffect(() => void document.fonts.ready.then(draw), [draw]);

  const loads = regions.map((r, i) => (run.others[hour][i] + run.ai[hour][i]) / r.record);
  return (
    <div className="map" ref={box}>
      <svg
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
        role="img"
        aria-label={`${label}. ${regions
          .map((r, i) => `${r.name} at ${Math.round(100 * loads[i])}% of record demand`)
          .join(", ")}.`}
      >
        <path d={allStates} className="land-other" />
        {shapes.map((d, i) => (
          <path key={regions[i].key} d={d} className="land" fill={strainColor(loads[i]) ?? LAND} />
        ))}
        <path d={stateBorders} className="borders" />
        {shapes.map((d, i) => (
          <path key={regions[i].key} d={d} className="region-edge" />
        ))}
        {regions.map((r, i) => {
          const { x, y, label: [dx, dy], anchor } = places[i];
          return (
            <text key={r.key} x={x + dx} y={y + dy} textAnchor={anchor} className="place">
              <tspan>{r.name}</tspan>
              <tspan x={x + dx} dy="20" className={loads[i] >= 0.9 ? "load hot" : "load"}>
                {Math.round(100 * loads[i])}% of record
              </tspan>
            </text>
          );
        })}
      </svg>
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
