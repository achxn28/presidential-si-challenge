export type RuleKey = "none" | "greenest" | "calmest" | "fixed" | "learned" | "shared";
export type ScenarioKey = "winter" | "summer" | "spring";

export interface Region {
  key: string;
  name: string;
  operator: string;
  states: string[];
  record: number;
  ai_share: number;
}
export interface Rule {
  key: RuleKey;
  name: string;
  summary: string;
}
export interface Scenario {
  key: ScenarioKey;
  name: string;
  start: string;
  hours: number;
  summary: string;
}
export interface OperatorInfo {
  id: number;
  average_gw: number;
  sites: string[];
  capacity: number[];
}
export interface Meta {
  regions: Region[];
  rules: Rule[];
  scenarios: Scenario[];
  operators: OperatorInfo[];
  periods: { train: [string, string]; test: [string, string] };
}
export interface RunRequest {
  scenario: ScenarioKey;
  rule: RuleKey;
  ai_gw: number;
  adoption: number;
  flexible: number;
}
export interface Metrics {
  added_peak_gw: number;
  strain_gwh: number;
  worst_swing_gw: number;
  typical_swing_gw: number;
  co2_kt: number;
  co2_kg_per_mwh: number;
  late_percent: number;
  moved_percent: number;
  bill_per_mwh: number;
}
/** One simulated week. Arrays are [hour][region] unless noted. */
export interface Run {
  request: RunRequest;
  time: number[];
  others: number[][];
  forecast: number[][];
  carbon: number[][];
  ai: number[][];
  firm: number[][];
  crowd: number[][];
  capacity: number[];
  flows: [from: number, to: number, gw: number][][];
  waiting: number[];
  metrics: Metrics;
  operators: { id: number; load: number[][]; action: number[]; situation: number[] }[];
}
export interface Policy {
  shape: [number, number, number];
  features: { temptation: string[]; crowd: string[]; time: string[] };
  cuts: { temptation: [number, number]; crowd: [number, number] };
  sharpness: number[];
  pace: number[];
  operators: { id: number; best: number[]; value: number[][]; share: number[] }[];
}
export interface Interval {
  mean: number;
  low: number;
  high: number;
}
export type MetricKey =
  | "added_peak_gw"
  | "strain_gwh"
  | "worst_swing_gw"
  | "typical_swing_gw"
  | "co2_kg_per_mwh"
  | "late_percent"
  | "bill_per_mwh";
export type Summary = Record<string, Record<MetricKey, Interval>>;
