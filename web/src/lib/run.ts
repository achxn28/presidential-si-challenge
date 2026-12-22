import type { Meta, RuleKey, Run } from "./types";

/** Demand on one grid, AI included, as a share of its record. */
export const loadOf = (meta: Meta, run: Run, hour: number, region: number) =>
  (run.others[hour][region] + run.ai[hour][region]) / meta.regions[region].record;

/** The most loaded of the nine grids, hour by hour. */
export const worstLoads = (meta: Meta, run: Run) =>
  run.time.map((_, h) => Math.max(...meta.regions.map((_, r) => loadOf(meta, run, h, r))));

/** The grid that came closest to its record, or passed it by most. */
export function hottest(meta: Meta, run: Run) {
  const peaks = meta.regions.map((_, r) => Math.max(...run.time.map((_, h) => loadOf(meta, run, h, r))));
  return peaks.indexOf(Math.max(...peaks));
}

/** The hour before the biggest one-hour jump in AI load on a single grid. */
export function worstSwing(run: Run) {
  let best = { hour: 0, region: 0, size: 0 };
  for (let h = 1; h < run.ai.length; h++)
    run.ai[h].forEach((gw, region) => {
      const size = Math.abs(gw - run.ai[h - 1][region]);
      if (size > best.size) best = { hour: h - 1, region, size };
    });
  return best;
}

/** A region as it reads inside a sentence, "the Midwest" but "Texas". */
export const inWords = (name: string) =>
  ["California", "Texas", "New York", "New England"].includes(name) ? name : `the ${name}`;

export const ruleName = (meta: Meta, key: RuleKey) => meta.rules.find((r) => r.key === key)!.name;

const PHRASE: Record<RuleKey, string> = {
  none: "never shifting work",
  greenest: "chasing the greenest grid",
  calmest: "chasing the least-strained grid",
  fixed: "the best fixed rule",
  learned: "CarbonMesh",
  limited: "CarbonMesh with a ramp limit",
  shared: "sharing plans with rivals",
};
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** One sentence on what the two maps show. */
export function headline(left: RuleKey, right: RuleKey, a: Run, b: Run) {
  if (left === right) return "Choose two different strategies to compare them.";
  const [before, now] = [a.metrics.strain_gwh, b.metrics.strain_gwh];
  const [first, second] = [PHRASE[left], capital(PHRASE[right])];
  if (Math.max(before, now) < 1) return "Neither strategy strains the grid this week.";
  const change = before < 1 ? Infinity : now / before - 1;
  if (Math.abs(change) < 0.03) return `${second} and ${first} strain the grid about equally this week.`;
  const amount =
    change === Infinity ? "more" : change > 1 ? `${(change + 1).toFixed(1)} times as much` : `${Math.round(100 * Math.abs(change))}% ${change < 0 ? "less" : "more"}`;
  return `${second} puts ${amount} strain on the grid this week ${change > 1 && change !== Infinity ? "as" : "than"} ${first}.`;
}
