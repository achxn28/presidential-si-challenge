import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * The playhead, in hours from the start of the week. It lives outside React so the maps can
 * redraw sixty times a second while text only re-renders when the hour changes.
 */
class Clock {
  now = 0;
  playing = false;
  speed = 4; // simulated hours per second
  length = 168;
  private frame = 0;
  private last = 0;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private tell() {
    for (const listener of this.listeners) listener();
  }
  seek(hour: number) {
    this.now = Math.min(this.length - 1.001, Math.max(0, hour));
    this.tell();
  }
  setSpeed(speed: number) {
    this.speed = speed;
    this.tell();
  }
  play() {
    if (this.playing) return;
    if (this.now >= this.length - 1.01) this.now = 0;
    this.playing = true;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.advance);
    this.tell();
  }
  pause() {
    this.playing = false;
    cancelAnimationFrame(this.frame);
    this.tell();
  }
  toggle = () => (this.playing ? this.pause() : this.play());

  private advance = (time: number) => {
    const elapsed = Math.min(0.1, (time - this.last) / 1000);
    this.last = time;
    this.now += elapsed * this.speed;
    if (this.now >= this.length - 1) {
      this.now = this.length - 1.001;
      this.pause();
      return;
    }
    this.tell();
    this.frame = requestAnimationFrame(this.advance);
  };
}

export const clock = new Clock();

export const useHour = () => useSyncExternalStore(clock.subscribe, () => Math.floor(clock.now));
export const usePlaying = () => useSyncExternalStore(clock.subscribe, () => clock.playing);
export const useSpeed = () => useSyncExternalStore(clock.subscribe, () => clock.speed);

/** Calls `draw` now, on every clock change, and whenever the element is resized. */
export function useDraw(element: React.RefObject<HTMLElement | null>, draw: () => void) {
  useEffect(() => {
    draw();
    const stop = clock.subscribe(draw);
    const observer = new ResizeObserver(draw);
    if (element.current) observer.observe(element.current);
    return () => {
      stop();
      observer.disconnect();
    };
  }, [element, draw]);
}

export function useLoaded<T>(load: () => Promise<T>, key: string) {
  const [state, set] = useState<{ value?: T; error?: string; loading: boolean }>({ loading: true });
  useEffect(() => {
    let current = true;
    set((s) => ({ value: s.value, loading: true }));
    load().then(
      (value) => current && set({ value, loading: false }),
      (e: Error) => current && set((s) => ({ value: s.value, error: e.message, loading: false })),
    );
    return () => void (current = false);
    // The key describes everything `load` depends on.
  }, [key]);
  return state;
}
