import { useEffect, useRef, useState } from "react";

/** The width of an element in pixels, kept up to date. */
export function useWidth(start = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(start);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([e]) => e.contentRect.width && setWidth(e.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Sizes a canvas for sharp drawing and returns a context measured in CSS pixels. */
export function sharp(canvas: HTMLCanvasElement | null) {
  const context = canvas?.getContext("2d");
  if (!canvas || !context || !canvas.clientWidth) return null;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  return { context, width, height };
}

/** Pushes labels apart just enough to be readable, keeping them above `bottom`. */
export function spread<T extends { y: number }>(labels: T[], bottom: number, gap = 17): T[] {
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + gap);
  const over = labels.length ? labels.at(-1)!.y - bottom : 0;
  if (over > 0) {
    labels.at(-1)!.y -= over;
    for (let i = labels.length - 2; i >= 0; i--)
      labels[i].y = Math.min(labels[i].y, labels[i + 1].y - gap);
  }
  return labels;
}
