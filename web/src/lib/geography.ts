import { geoPath } from "d3-geo";
import type { MultiPolygon } from "geojson";
import { feature, merge } from "topojson-client";
import type { GeometryCollection, Polygon, MultiPolygon as TopoMulti, Topology } from "topojson-specification";
import atlas from "us-atlas/states-albers-10m.json";
import type { Region } from "./types";

/** Census state shapes, already projected (Albers), cropped to the lower 48. */
export const VIEW = { x: 40, y: 8, width: 905, height: 592 };

const FIPS: Record<string, string> = {
  AL: "01", AR: "05", AZ: "04", CA: "06", CO: "08", CT: "09", DE: "10", DC: "11", FL: "12",
  GA: "13", IA: "19", ID: "16", IL: "17", IN: "18", KS: "20", KY: "21", LA: "22", MA: "25",
  MD: "24", ME: "23", MI: "26", MN: "27", MO: "29", MS: "28", NC: "37", ND: "38", NE: "31",
  NH: "33", NJ: "34", NY: "36", OH: "39", OK: "40", OR: "41", PA: "42", RI: "44", SC: "45",
  SD: "46", TN: "47", TX: "48", UT: "49", VA: "51", VT: "50", WA: "53", WI: "55", WV: "54",
};
const OFF_MAP = new Set(["02", "15", "60", "66", "69", "72", "78"]);

const topology = atlas as unknown as Topology<{ states: GeometryCollection }>;
const shapes = topology.objects.states.geometries as (Polygon | TopoMulti)[];
const path = geoPath(null);

export const allStates = path(
  merge(topology, shapes.filter((s) => !OFF_MAP.has(String(s.id)))),
)!;
export const stateBorders = shapes
  .filter((s) => !OFF_MAP.has(String(s.id)))
  .map((s) => path(feature(topology, s))!)
  .join("");

export function regionShape(region: Region): string {
  const ids = new Set(region.states.map((s) => FIPS[s]));
  return path(merge(topology, shapes.filter((s) => ids.has(String(s.id)))) as MultiPolygon)!;
}

/** Where each region's marker and label sit, in map units. Placed by hand to avoid collisions. */
export const PLACE: Record<
  string,
  {
    x: number;
    y: number;
    label: [dx: number, dy: number];
    anchor: "start" | "middle" | "end";
    onLand?: boolean; // the label sits on the region's own color
  }
> = {
  BPAT: { x: 150, y: 118, label: [0, 42], anchor: "middle", onLand: true },
  CISO: { x: 104, y: 318, label: [34, 34], anchor: "start" },
  SWPP: { x: 440, y: 262, label: [0, 40], anchor: "middle", onLand: true },
  ERCO: { x: 442, y: 456, label: [2, 56], anchor: "middle", onLand: true },
  MISO: { x: 588, y: 232, label: [0, 50], anchor: "middle", onLand: true },
  SOCO: { x: 720, y: 438, label: [0, 48], anchor: "middle", onLand: true },
  PJM: { x: 778, y: 272, label: [44, 26], anchor: "start" },
  NYIS: { x: 828, y: 172, label: [-26, -34], anchor: "end" },
  ISNE: { x: 893, y: 146, label: [-22, -80], anchor: "end" },
};

export interface Arc {
  at: (t: number) => [number, number];
  d: Path2D;
}
/** Curves always bow to the right of travel, so opposite flows never overlap. */
export function arcBetween(from: { x: number; y: number }, to: { x: number; y: number }): Arc {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const cx = (from.x + to.x) / 2 - dy * 0.18;
  const cy = (from.y + to.y) / 2 + dx * 0.18;
  const d = new Path2D();
  d.moveTo(from.x, from.y);
  d.quadraticCurveTo(cx, cy, to.x, to.y);
  return {
    d,
    at: (t) => {
      const u = 1 - t;
      return [
        u * u * from.x + 2 * u * t * cx + t * t * to.x,
        u * u * from.y + 2 * u * t * cy + t * t * to.y,
      ];
    },
  };
}
