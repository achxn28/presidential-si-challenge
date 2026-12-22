import type { RuleKey } from "./types";

/** Control-room rule: gray is healthy, warm color means trouble, blue is AI work. */
export const INK = "#1d2428";
export const QUIET = "#5a6468";
export const LINE = "#b3b8b5";
export const LAND = "#c6cac6";
export const GROUND = "#e6e7e4";
export const AI = "#1f5fbf";

const STRAIN: [limit: number, color: string][] = [
  [1.0, "#b3261e"],
  [0.95, "#d95f1e"],
  [0.9, "#eda12d"],
  [0.85, "#e6cf95"],
];
export const strainColor = (load: number) => STRAIN.find(([limit]) => load >= limit)?.[1];
export const STRAIN_KEY = [
  { color: LAND, label: "under 85%" },
  { color: "#e6cf95", label: "85%" },
  { color: "#eda12d", label: "90%" },
  { color: "#d95f1e", label: "95%" },
  { color: "#b3261e", label: "record or above" },
];

export const RULE_COLOR: Record<RuleKey, string> = {
  none: "#7b8488",
  greenest: "#2f8a4c",
  calmest: "#b8601a",
  fixed: "#7a4fa3",
  learned: AI,
  shared: INK,
};

const number = (digits: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const formats = [0, 1, 2, 3].map(number);
/** Three significant-ish digits, never more than needed. */
export const show = (value: number, digits = value >= 100 ? 0 : value >= 10 ? 1 : 2) =>
  formats[digits].format(value);
export const percent = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(0)}%`;

const central = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", ...options });
const dayFormat = central({ weekday: "short", month: "short", day: "numeric" });
const hourFormat = central({ hour: "numeric" });
export const day = (epoch: number) => dayFormat.format(epoch * 1000);
export const hourOfDay = (epoch: number) => hourFormat.format(epoch * 1000).toLowerCase();
export const isMidnight = (epoch: number) =>
  central({ hour: "numeric", hourCycle: "h23" }).format(epoch * 1000).startsWith("00");
