import type { Meta, Policy, Run, RunRequest } from "./types";

/**
 * Two sources, one shape. With the Python backend running, any settings can be simulated live.
 * Without it, the same payloads are read from files exported by `python -m carbonmesh.export`.
 */
export type Source = "live" | "recorded";

const base = `${import.meta.env.BASE_URL}data`;

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json() as Promise<T>;
}

let source: Promise<Source> | undefined;
export function findSource(): Promise<Source> {
  source ??= json<{ ok: boolean; trained: boolean }>("/api/health", {
    signal: AbortSignal.timeout(1500),
  }).then(
    (h) => (h.ok && h.trained ? "live" : "recorded"),
    () => "recorded" as const,
  );
  return source;
}

const kept = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  let found = kept.get(key) as Promise<T> | undefined;
  if (!found) {
    found = load();
    kept.set(key, found);
    found.catch(() => kept.delete(key));
  }
  return found;
}

/** Asks the backend first, and falls back to the recorded file if it cannot answer. */
async function either<T>(live: string, file: string): Promise<T> {
  const recorded = `${base}/${file}.json`;
  if ((await findSource()) === "recorded") return json<T>(recorded);
  return json<T>(live).catch(() => json<T>(recorded));
}

export const loadMeta = () => once("meta", () => either<Meta>("/api/meta", "meta"));
export const loadPolicy = () => once("policy", () => either<Policy>("/api/policy", "policy"));
export const loadResult = <T,>(name: string) =>
  once(`result-${name}`, () => either<T>(`/api/results/${name}`, `results/${name}`));

export function loadRun(request: RunRequest): Promise<Run> {
  return once(JSON.stringify(request), async () =>
    (await findSource()) === "live"
      ? json<Run>("/api/runs", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(request),
        })
      : json<Run>(`${base}/runs/${request.scenario}-${request.rule}-${request.ai_gw}.json`),
  );
}
