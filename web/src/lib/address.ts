import type { RuleKey, ScenarioKey } from "./types";

export const VIEWS = {
  room: "Control room",
  plan: "Plan a job",
  growth: "Room for AI",
  company: "Inside a company",
  findings: "Findings",
} as const;
export type View = keyof typeof VIEWS;

export interface Settings {
  scenario: ScenarioKey;
  left: RuleKey;
  right: RuleKey;
  ai_gw: number;
  adoption: number;
  flexible: number;
}

const START: Settings = {
  scenario: "winter",
  left: "greenest",
  right: "learned",
  ai_gw: 30,
  adoption: 1,
  flexible: 0.5,
};

const RULES: RuleKey[] = ["none", "greenest", "calmest", "fixed", "learned", "limited", "shared"];
const SCENARIOS: ScenarioKey[] = ["winter", "summer", "spring"];
export const AI_LEVELS = [30, 60, 90];

function oneOf<T>(value: unknown, allowed: T[], otherwise: T): T {
  return allowed.includes(value as T) ? (value as T) : otherwise;
}
function between(text: string | null, low: number, high: number, otherwise: number) {
  const value = text === null || text === "" ? NaN : Number(text);
  return Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : otherwise;
}

/** The view and every setting live in the address, so any comparison can be shared as a link. */
export function readAddress() {
  const [view, query] = location.hash.slice(1).split("?");
  const given = new URLSearchParams(query);
  const hour = given.get("hour");
  return {
    view: view in VIEWS ? (view as View) : ("room" as View),
    hour: hour === null ? null : between(hour, 0, 167, 0),
    settings: {
      scenario: oneOf(given.get("scenario"), SCENARIOS, START.scenario),
      left: oneOf(given.get("left"), RULES, START.left),
      right: oneOf(given.get("right"), RULES, START.right),
      ai_gw: oneOf(Number(given.get("ai_gw")), AI_LEVELS, START.ai_gw),
      adoption: between(given.get("adoption"), 0, 1, START.adoption),
      flexible: between(given.get("flexible"), 0.1, 0.8, START.flexible),
    } satisfies Settings,
  };
}

export function address(view: View, settings: Settings, hour?: number | null) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(settings))
    if (START[key as keyof Settings] !== value) query.set(key, String(value));
  if (hour != null) query.set("hour", String(Math.floor(hour)));
  return `#${view}${query.size ? `?${query}` : ""}`;
}
