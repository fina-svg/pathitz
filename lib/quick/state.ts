import { QUICK_FORMULA_VERSION, type QLine, type QSegment } from "./calc";

export interface QState {
  version: number;
  formulaVersion: number;
  name: string;
  projectType: "pv_ground" | "pv_roof" | "building" | "grid" | "other";
  country: string;
  unit: "m" | "ft";
  description: string;
  reservePct: number | null;
  zones: string[];
  lines: QLine[];
  routeMode: "quick" | "segments";
  quickLinks: number | null;
  quickAvg: number | null;
  segments: QSegment[];
}

export const STORAGE_KEY = "pathitz-quick-v1";
export const uid = () => Math.random().toString(36).slice(2, 9);

export const emptyLine = (zone: string): QLine => ({ id: uid(), zone, kind: "dc", label: "", qty: null, avgLength: null, convention: "per_polarity", conductors: null, reservePct: null, includesReserve: false });
export const emptySegment = (zone: string): QSegment => ({ id: uid(), zone, name: "", length: null, cables: null });

/** A starter example reproducing the specification's reference figures (editable). */
export function initialState(): QState {
  const zones = ["Champ PV A", "Local technique", "Bâtiment B"];
  return {
    version: 1,
    formulaVersion: QUICK_FORMULA_VERSION,
    name: "",
    projectType: "pv_ground",
    country: "",
    unit: "m",
    description: "",
    reservePct: 10,
    zones,
    lines: [
      { ...emptyLine(zones[0]), kind: "dc", qty: 50, avgLength: 30, convention: "per_polarity", label: "Strings" },
      { ...emptyLine(zones[1]), kind: "ac", qty: 4, avgLength: 40, convention: "total", label: "AC triphasé multiconducteur" },
      { ...emptyLine(zones[2]), kind: "earth", qty: 12, avgLength: 20, convention: "total" },
    ],
    routeMode: "segments",
    quickLinks: null,
    quickAvg: null,
    segments: [
      { id: uid(), zone: zones[0], name: "A", length: 20, cables: 10 },
      { id: uid(), zone: zones[0], name: "B", length: 15, cables: 6 },
      { id: uid(), zone: zones[0], name: "C", length: 10, cables: 3 },
    ],
  };
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown, d = "") => (typeof v === "string" ? v.slice(0, 200) : d);

/** Validates stored data so a corrupted or tampered entry can never break the page. */
export function sanitize(raw: unknown): QState {
  const base = initialState();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const zones = Array.isArray(r.zones) ? r.zones.filter((z): z is string => typeof z === "string").map((z) => z.slice(0, 80)).slice(0, 100) : base.zones;
  const kinds = ["dc", "ac", "earth", "control", "comms", "other"];
  const conv = ["total", "per_polarity", "per_conductor"];
  const lines = Array.isArray(r.lines)
    ? (r.lines as Record<string, unknown>[]).slice(0, 2000).map((l) => ({
        id: str(l?.id) || uid(),
        zone: str(l?.zone),
        kind: (kinds.includes(l?.kind as string) ? l.kind : "other") as QLine["kind"],
        label: str(l?.label),
        qty: num(l?.qty),
        avgLength: num(l?.avgLength),
        convention: (conv.includes(l?.convention as string) ? l.convention : "total") as QLine["convention"],
        conductors: num(l?.conductors),
        reservePct: num(l?.reservePct),
        includesReserve: l?.includesReserve === true,
      }))
    : base.lines;
  const segments = Array.isArray(r.segments)
    ? (r.segments as Record<string, unknown>[]).slice(0, 2000).map((s) => ({ id: str(s?.id) || uid(), zone: str(s?.zone), name: str(s?.name), length: num(s?.length), cables: num(s?.cables) }))
    : base.segments;
  return {
    version: 1,
    formulaVersion: QUICK_FORMULA_VERSION,
    name: str(r.name),
    projectType: (["pv_ground", "pv_roof", "building", "grid", "other"].includes(r.projectType as string) ? r.projectType : "pv_ground") as QState["projectType"],
    country: str(r.country),
    unit: r.unit === "ft" ? "ft" : "m",
    description: typeof r.description === "string" ? r.description.slice(0, 1000) : "",
    reservePct: r.reservePct === null ? null : num(r.reservePct) ?? base.reservePct,
    zones,
    lines,
    routeMode: r.routeMode === "quick" ? "quick" : "segments",
    quickLinks: num(r.quickLinks),
    quickAvg: num(r.quickAvg),
    segments,
  };
}

export function load(): QState {
  try {
    const t = localStorage.getItem(STORAGE_KEY);
    return t ? sanitize(JSON.parse(t)) : initialState();
  } catch {
    return initialState();
  }
}

export function save(s: QState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: the calculator keeps working in memory */
  }
}
