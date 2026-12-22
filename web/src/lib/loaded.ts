import { useEffect, useState } from "react";

/** Loads something, keeping the last value on screen while the next one arrives. */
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
