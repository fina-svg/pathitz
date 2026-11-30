// Quick length estimator ("métré rapide"). Standalone: no dependency on the sizing engine, the store or IndexedDB.
// Indicative estimate only: no section, voltage-drop or electrical sizing, no prices.

export const QUICK_FORMULA_VERSION = 1;

export type Kind = "dc" | "ac" | "earth" | "control" | "comms" | "other";
export const KINDS: Kind[] = ["dc", "ac", "earth", "control", "comms", "other"];

/** How the entered average length must be read.
 * - total: the length already is the cable's own total length (multicore cable, or a DC round trip already summed)
 * - per_polarity: the length is one polarity's path; both polarities are counted (×2, DC only)
 * - per_conductor: single-core conductors, each follows the same path (× number of conductors) */
export type Convention = "total" | "per_polarity" | "per_conductor";

export interface QLine {
  id: string;
  zone: string;
  kind: Kind;
  label: string;
  qty: number | null;
  avgLength: number | null;
  convention: Convention;
  conductors: number | null;
  /** null = use the project reserve */
  reservePct: number | null;
  /** the entered length already contains a margin: no reserve is added */
  includesReserve: boolean;
}

export interface QSegment {
  id: string;
  zone: string;
  name: string;
  length: number | null;
  cables: number | null;
}

export type IssueCode =
  | "qty_invalid"
  | "length_invalid"
  | "reserve_invalid"
  | "conductors_invalid"
  | "polarity_not_dc"
  | "reserve_double"
  | "reserve_high"
  | "dc_total_info"
  | "qty_zero"
  | "segment_length_invalid"
  | "segment_cables_invalid";

export interface Issue {
  level: "error" | "warning" | "info";
  code: IssueCode;
}

export interface LineResult {
  line: QLine;
  valid: boolean;
  factor: number;
  reservePctUsed: number;
  base: number;
  reserve: number;
  total: number;
  issues: Issue[];
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function factorOf(line: Pick<QLine, "convention" | "conductors" | "kind">): { factor: number; issues: Issue[] } {
  const issues: Issue[] = [];
  if (line.convention === "per_polarity") {
    if (line.kind !== "dc") issues.push({ level: "error", code: "polarity_not_dc" });
    return { factor: 2, issues };
  }
  if (line.convention === "per_conductor") {
    const c = line.conductors;
    if (!isNum(c) || !Number.isInteger(c) || c < 1) {
      issues.push({ level: "error", code: "conductors_invalid" });
      return { factor: 1, issues };
    }
    return { factor: c, issues };
  }
  if (line.kind === "dc") issues.push({ level: "info", code: "dc_total_info" });
  return { factor: 1, issues };
}

/** L_base = N × L_moy × factor ; L_estimée = L_base × (1 + r/100). Invalid lines are excluded from totals. */
export function computeLine(line: QLine, projectReservePct: number): LineResult {
  const issues: Issue[] = [];
  const { factor, issues: fi } = factorOf(line);
  issues.push(...fi);

  if (!isNum(line.qty) || !Number.isInteger(line.qty) || line.qty < 0) issues.push({ level: "error", code: "qty_invalid" });
  else if (line.qty === 0) issues.push({ level: "warning", code: "qty_zero" });
  if (!isNum(line.avgLength) || line.avgLength <= 0) issues.push({ level: "error", code: "length_invalid" });

  const chosen = line.reservePct ?? projectReservePct;
  if (!isNum(chosen) || chosen < 0 || chosen > 100) issues.push({ level: "error", code: "reserve_invalid" });
  const reservePctUsed = line.includesReserve ? 0 : isNum(chosen) && chosen >= 0 && chosen <= 100 ? chosen : 0;
  if (line.includesReserve && isNum(chosen) && chosen > 0) issues.push({ level: "warning", code: "reserve_double" });
  if (reservePctUsed > 30) issues.push({ level: "warning", code: "reserve_high" });

  const valid = !issues.some((i) => i.level === "error");
  const base = valid ? (line.qty as number) * (line.avgLength as number) * factor : 0;
  const reserve = base * (reservePctUsed / 100);
  return { line, valid, factor, reservePctUsed, base, reserve, total: base + reserve, issues };
}

export interface Totals {
  qty: number;
  base: number;
  reserve: number;
  total: number;
}

const zero = (): Totals => ({ qty: 0, base: 0, reserve: 0, total: 0 });
const add = (t: Totals, r: LineResult) => {
  t.qty += r.valid ? r.line.qty ?? 0 : 0;
  t.base += r.base;
  t.reserve += r.reserve;
  t.total += r.total;
};

export interface Summary {
  lines: LineResult[];
  byZone: Map<string, Totals>;
  byKind: Map<Kind, Totals>;
  byZoneKind: Map<string, Totals>;
  grand: Totals;
  invalid: number;
}

export function summarize(lines: QLine[], projectReservePct: number, filter?: { zone?: string; kind?: Kind }): Summary {
  const results = lines.map((l) => computeLine(l, projectReservePct)).filter((r) => (!filter?.zone || r.line.zone === filter.zone) && (!filter?.kind || r.line.kind === filter.kind));
  const byZone = new Map<string, Totals>();
  const byKind = new Map<Kind, Totals>();
  const byZoneKind = new Map<string, Totals>();
  const grand = zero();
  for (const r of results) {
    add(byZone.get(r.line.zone) ?? byZone.set(r.line.zone, zero()).get(r.line.zone)!, r);
    add(byKind.get(r.line.kind) ?? byKind.set(r.line.kind, zero()).get(r.line.kind)!, r);
    const k = `${r.line.zone}\u0000${r.line.kind}`;
    add(byZoneKind.get(k) ?? byZoneKind.set(k, zero()).get(k)!, r);
    add(grand, r);
  }
  return { lines: results, byZone, byKind, byZoneKind, grand, invalid: results.filter((r) => !r.valid).length };
}

/** Mean of measured lengths. Accepts "12,5 14.2; 13" (comma or dot decimals; space, semicolon or newline separators). */
export function parseLengths(text: string): { values: number[]; rejected: string[] } {
  const values: number[] = [];
  const rejected: string[] = [];
  for (const tok of text.split(/[\s;]+/).filter(Boolean)) {
    const n = Number(tok.replace(",", "."));
    if (Number.isFinite(n) && n > 0) values.push(n);
    else rejected.push(tok);
  }
  return { values, rejected };
}

export function meanLength(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

// ---------- routes ----------

export interface SegmentResult {
  segment: QSegment;
  valid: boolean;
  cableLength: number;
  issues: Issue[];
}

export interface RouteSummary {
  segments: SegmentResult[];
  /** L_chemin = Σ l_j (path metres, never multiplied by the number of cables) */
  pathLength: number;
  /** L_câbles = Σ n_j × l_j */
  cableLength: number;
  /** reserve applies to cable lengths only, not to the path */
  reserve: number;
  cableTotal: number;
  byZone: Map<string, { path: number; cables: number }>;
  invalid: number;
}

export function summarizeRoute(segments: QSegment[], reservePct: number): RouteSummary {
  const res: SegmentResult[] = segments.map((s) => {
    const issues: Issue[] = [];
    if (!isNum(s.length) || s.length <= 0) issues.push({ level: "error", code: "segment_length_invalid" });
    if (!isNum(s.cables) || !Number.isInteger(s.cables) || s.cables < 0) issues.push({ level: "error", code: "segment_cables_invalid" });
    const valid = issues.length === 0;
    return { segment: s, valid, cableLength: valid ? (s.cables as number) * (s.length as number) : 0, issues };
  });
  const byZone = new Map<string, { path: number; cables: number }>();
  let path = 0;
  let cables = 0;
  for (const r of res) {
    if (!r.valid) continue;
    path += r.segment.length as number;
    cables += r.cableLength;
    const z = byZone.get(r.segment.zone) ?? { path: 0, cables: 0 };
    z.path += r.segment.length as number;
    z.cables += r.cableLength;
    byZone.set(r.segment.zone, z);
  }
  const pct = isNum(reservePct) && reservePct >= 0 && reservePct <= 100 ? reservePct : 0;
  const reserve = cables * (pct / 100);
  return { segments: res, pathLength: path, cableLength: cables, reserve, cableTotal: cables + reserve, byZone, invalid: res.filter((r) => !r.valid).length };
}

/** Quick route estimate: N cables × average link length. The physical path length cannot be derived from it. */
export function quickRoute(links: number | null, avg: number | null, reservePct: number) {
  if (!isNum(links) || !Number.isInteger(links) || links < 0 || !isNum(avg) || avg <= 0) return null;
  const cables = links * avg;
  const pct = isNum(reservePct) && reservePct >= 0 && reservePct <= 100 ? reservePct : 0;
  return { cableLength: cables, reserve: cables * (pct / 100), cableTotal: cables * (1 + pct / 100) };
}
