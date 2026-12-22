import type { RuleKey } from "./types";

/** Control-room rule: gray is healthy, warm color means strain, blue is AI work. */
export const INK = "#1d2428";
export const QUIET = "#566065";
export const LINE = "#cfd4d1";
export const LAND = "#d3d8d5";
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

/** Color for the three strategies people would really follow, grays for the reference cases. */
export const RULE_COLOR: Record<RuleKey, string> = {
  none: "#8b9496",
  greenest: "#2f8a4c",
  calmest: "#a8528f",
  fixed: "#5b666a",
  learned: AI,
  limited: "#6a9be0",
  shared: INK,
};

const number = (digits: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const formats = [0, 1, 2, 3].map(number);
/** Three significant-ish digits, never more than needed. */
export const show = (value: number, digits = value >= 100 ? 0 : value >= 10 ? 1 : 2) =>
  formats[digits].format(value);
export const signed = (value: number, digits: number) => {
  const text = Math.abs(value).toFixed(digits);
  return Number(text) === 0 ? text : `${value > 0 ? "+" : "−"}${text}`;
};

const central = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", ...options });
const dayFormat = central({ weekday: "short", month: "short", day: "numeric" });
const hourFormat = central({ hour: "numeric" });
export const day = (epoch: number) => dayFormat.format(epoch * 1000);
export const hourOfDay = (epoch: number) => hourFormat.format(epoch * 1000).toLowerCase();
export const isMidnight = (epoch: number) =>
  central({ hour: "numeric", hourCycle: "h23" }).format(epoch * 1000).startsWith("00");
