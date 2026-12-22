import { useCallback, useEffect, useRef } from "react";
import { clock, useHour } from "../lib/clock";
import { LAND, day, hourOfDay, strainColor } from "../lib/look";
import { worstLoads } from "../lib/run";
import { sharp } from "../lib/size";
import type { Meta, Run } from "../lib/types";
import { Playhead } from "./Playhead";

const LANE = 12;

/** The scrubber: one lane per strategy, colored by the most strained grid in that hour. */
export function Timeline({ meta, runs, names }: { meta: Meta; runs: Run[]; names: string[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const hour = useHour();
  const { time } = runs[0];
  const hours = time.length;

  const paint = useCallback(() => {
    const surface = sharp(canvas.current);
    if (!surface) return;
    const step = surface.width / (hours - 1);
    runs.forEach((run, i) =>
      worstLoads(meta, run).forEach((load, h) => {
        surface.context.fillStyle = strainColor(load) ?? LAND;
        surface.context.fillRect(h * step, i * (LANE + 4), step + 0.6, LANE);
      }),
    );
  }, [hours, meta, runs]);
  useEffect(() => {
    paint();
    const observer = new ResizeObserver(paint);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, [paint]);

  return (
    <div className="timeline">
      <ol aria-hidden="true">
        {names.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ol>
      <div
        className="lanes"
        role="slider"
        tabIndex={0}
        aria-label="Hour of the week"
        aria-valuemin={0}
        aria-valuemax={hours - 1}
        aria-valuenow={hour}
        aria-valuetext={`${day(time[hour])}, ${hourOfDay(time[hour])}`}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -24, PageUp: 24 }[e.key];
          if (!by) return;
          e.preventDefault();
          clock.seek(Math.floor(clock.now) + by);
        }}
      >
        <canvas ref={canvas} style={{ height: 2 * LANE + 4 }} />
        <Playhead hours={hours} />
      </div>
    </div>
  );
}
