import { useCallback, useEffect, useRef } from "react";
import { clock, useDraw } from "./clock";
import { AI, LINE, QUIET, day, isMidnight, strainColor } from "./look";
import type { Meta, Run } from "./types";

const ROW = 21;
const FOOT = 20;

/** The whole week at a glance: one row per grid. Blue is AI load, warm color is strain. */
export function WeekStrip({ meta, run, label }: { meta: Meta; run: Run; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const hours = run.time.length;
  const height = meta.regions.length * ROW + FOOT;

  const paint = useCallback(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = surface.clientWidth;
    surface.width = Math.round(width * ratio);
    surface.height = Math.round(height * ratio);
    context.scale(ratio, ratio);
    const step = width / (hours - 1);
    meta.regions.forEach((region, r) => {
      const top = r * ROW;
      const bottom = top + ROW - 3;
      context.fillStyle = "#d9dcd8";
      context.fillRect(0, top, width, ROW - 3);
      for (let h = 0; h < hours - 1; h++) {
        const color = strainColor((run.others[h][r] + run.ai[h][r]) / region.record);
        if (!color) continue;
        context.fillStyle = color;
        context.fillRect(h * step, top, step + 0.6, ROW - 3);
      }
      const y = (h: number) => bottom - (ROW - 4) * Math.min(1, run.ai[h][r] / run.capacity[r]);
      context.beginPath();
      context.moveTo(0, bottom);
      for (let h = 0; h < hours; h++) context.lineTo(h * step, y(h));
      context.lineTo(width, bottom);
      context.closePath();
      context.fillStyle = AI;
      context.globalAlpha = 0.13;
      context.fill();
      context.globalAlpha = 1;
      context.beginPath();
      for (let h = 0; h < hours; h++) context.lineTo(h * step, y(h));
      context.lineWidth = 1.4;
      context.strokeStyle = AI;
      context.stroke();
    });
    context.font = '500 13px "Barlow Condensed", sans-serif';
    context.textBaseline = "bottom";
    run.time.forEach((time, h) => {
      if (!isMidnight(time)) return;
      context.fillStyle = LINE;
      context.fillRect(h * step, 0, 1, height - FOOT + 4);
      if ((hours - h) * step > 52) {
        context.fillStyle = QUIET;
        const text = width > 520 ? day(time) : day(time).split(",")[0];
        context.fillText(text, h * step + 4, height);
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

  const move = useCallback(() => {
    if (head.current) head.current.style.left = `${(100 * clock.now) / (hours - 1)}%`;
  }, [hours]);
  useDraw(box, move);

  const seek = (event: React.PointerEvent<HTMLDivElement>) => {
    const area = event.currentTarget.getBoundingClientRect();
    clock.seek(((event.clientX - area.left) / area.width) * (hours - 1));
  };

  return (
    <div className="strip">
      <ol className="strip-names" aria-hidden="true">
        {meta.regions.map((r) => (
          <li key={r.key}>{r.name}</li>
        ))}
      </ol>
      <div
        ref={box}
        className="strip-plot"
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={`Time in the week, ${label}`}
        aria-valuemin={0}
        aria-valuemax={hours - 1}
        aria-valuenow={Math.floor(clock.now)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seek(e);
        }}
        onPointerMove={(e) => e.buttons && seek(e)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -24, PageUp: 24 }[e.key];
          if (!by) return;
          e.preventDefault();
          clock.seek(Math.floor(clock.now) + by);
        }}
      >
        <canvas ref={canvas} />
        <div className="playhead" ref={head} />
      </div>
    </div>
  );
}
