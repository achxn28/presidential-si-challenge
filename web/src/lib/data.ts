import type { Advice, Meta, PlanRequest, Policy, Run, RunRequest } from "./types";

/**
 * Two sources, one shape. Everything a visitor sees first is a file written ahead of time by
 * `python -m carbonmesh.export`, so pages open at once. The backend runs whatever was not
 * recorded: other slider settings and other jobs. If it is down, the recorded part still works.
 */
export type Source = "checking" | "live" | "recorded";

const base = `${import.meta.env.BASE_URL}data`;

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.json() as Promise<T>;
}

let source: Promise<Source> | undefined;
/** Asking early also wakes a sleeping server before the first slider moves. */
export function findSource(): Promise<Source> {
  source ??= json<{ ok: boolean; trained: boolean }>("/api/health", {
    signal: AbortSignal.timeout(20000),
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

/** Reads the recorded file, and asks the backend if there is none. */
const either = <T,>(live: string, file: string) =>
  json<T>(`${base}/${file}.json`).catch(() => json<T>(live));

export const loadMeta = () => once("meta", () => either<Meta>("/api/meta", "meta"));
export const loadPolicy = () => once("policy", () => either<Policy>("/api/policy", "policy"));
export const loadResult = <T,>(name: string) =>
  once(`result-${name}`, () => either<T>(`/api/results/${name}`, `results/${name}`));

const query = (request: object) =>
  new URLSearchParams(Object.entries(request).map(([k, v]) => [k, String(v)]));

export const RECORDED = { adoption: 1, flexible: 0.5 };

export const loadRun = (request: RunRequest) =>
  once(JSON.stringify(request), () => {
    const live = `/api/runs?${query(request)}`;
    const recorded =
      request.adoption === RECORDED.adoption && request.flexible === RECORDED.flexible;
    return recorded
      ? either<Run>(live, `runs/${request.scenario}-${request.rule}-${request.ai_gw}`)
      : json<Run>(live);
  });

export function loadAdvice(request: PlanRequest, example: string | null): Promise<Advice> {
  const live = () => askPlanner(request);
  return once(`plan-${example ?? JSON.stringify(request)}`, () =>
    example ? json<Advice>(`${base}/plans/${example}.json`).catch(live) : live(),
  );
}

async function askPlanner(request: PlanRequest): Promise<Advice> {
  const response = await fetch("/api/plans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (response.ok) return response.json();
  const { detail } = await response.json().catch(() => ({ detail: null }));
  throw new Error(typeof detail === "string" ? detail : `the planner answered ${response.status}`);
}
