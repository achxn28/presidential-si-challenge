import { useCallback, useRef } from "react";
import { clock, useDraw } from "../lib/clock";

/** A vertical line at the current hour. Drag anywhere on its parent's plot to move it. */
export function Playhead({ hours, left = 0, right = 0, bottom = 0 }: {
  hours: number;
  left?: number;
  right?: number;
  bottom?: number;
}) {
  const area = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const move = useCallback(() => {
    if (line.current) line.current.style.left = `${(100 * clock.now) / (hours - 1)}%`;
  }, [hours]);
  useDraw(area, move);
  const seek = (event: React.PointerEvent<HTMLDivElement>) => {
    const { left: from, width } = event.currentTarget.getBoundingClientRect();
    clock.seek(((event.clientX - from) / width) * (hours - 1));
  };
  return (
    <div
      ref={area}
      className="playhead"
      style={{ left, right, bottom }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e);
      }}
      onPointerMove={(e) => e.buttons && seek(e)}
    >
      <div ref={line} />
    </div>
  );
}
