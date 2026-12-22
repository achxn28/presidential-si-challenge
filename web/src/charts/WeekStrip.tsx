import { useCallback, useEffect, useRef } from "react";
import { Playhead } from "./Playhead";
import { AI, LAND, LINE, QUIET, day, isMidnight, strainColor } from "../lib/look";
import { loadOf } from "../lib/run";
import { sharp } from "../lib/size";
import type { Meta, Run } from "../lib/types";

export const ROW = 34;
const PLOT = 21; // AI load, as a share of what the sites can draw
const BAND = 6; // strain, below it
const FOOT = 22;

/** The whole week at a glance, one row per grid: AI load above, strain in the band below. */
export function WeekStrip({ meta, run, label }: { meta: Meta; run: Run; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hours = run.time.length;
  const height = meta.regions.length * ROW + FOOT;

  const paint = useCallback(() => {
    const surface = sharp(canvas.current);
    if (!surface) return;
    const { context, width } = surface;
    const step = width / (hours - 1);
    run.time.forEach((time, h) => {
      if (!isMidnight(time)) return;
      context.fillStyle = LINE;
      context.fillRect(h * step, 0, 1, height - FOOT);
      if ((hours - h) * step < 52) return;
      context.font = '500 14px "Barlow Condensed", sans-serif';
      context.textBaseline = "bottom";
      context.fillStyle = QUIET;
      context.fillText(width > 520 ? day(time) : day(time).split(",")[0], h * step, height);
    });
    meta.regions.forEach((_, r) => {
      const top = r * ROW + 2;
      const floor = top + PLOT;
      const y = (h: number) => floor - PLOT * Math.min(1, run.ai[h][r] / run.capacity[r]);
      context.beginPath();
      context.moveTo(0, floor);
      for (let h = 0; h < hours; h++) context.lineTo(h * step, y(h));
      context.lineTo(width, floor);
      context.closePath();
      context.fillStyle = AI;
      context.globalAlpha = 0.28;
      context.fill();
      context.globalAlpha = 1;
      for (let h = 0; h < hours - 1; h++) {
        context.fillStyle = strainColor(loadOf(meta, run, h, r)) ?? LAND;
        context.fillRect(h * step, floor, step + 0.6, BAND);
      }
    });
  }, [height, hours, meta, run]);

  useEffect(() => {
    paint();
    void document.fonts.ready.then(paint);
    const observer = new ResizeObserver(paint);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [paint]);

  return (
    <div className="strip" style={{ height }}>
      <canvas ref={canvas} role="img" aria-label={`AI load and strain on nine grids, ${label}`} />
      <Playhead hours={hours} bottom={FOOT} />
    </div>
  );
}
