import { cableArea, layoutConduit, layoutRows, packShelves, totalArea, type PackItem } from "./geometry";
import {
  isConduit,
  type CandidateResult,
  type Check,
  type ContainmentKind,
  type ContainmentProduct,
  type EngineCable,
  type Issue,
  type ResultStatus,
  type RouteSizing,
  type SizingRules,
} from "./types";

export const ENGINE_VERSION = "1.0.0";
export const G = 9.81;

const f1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const f2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** Step 1 — input data checks. Missing data is reported, never invented. */
export function validateCables(cables: EngineCable[], mechanical: boolean): Issue[] {
  const issues: Issue[] = [];
  if (cables.length === 0) issues.push({ level: "warning", code: "no_cables" });
  for (const c of cables) {
    if (c.diameterMm == null) issues.push({ level: "error", code: "missing_diameter", tag: c.tag });
    else if (!(c.diameterMm > 0 && c.diameterMm < 300)) issues.push({ level: "error", code: "invalid_diameter", tag: c.tag });
    if (mechanical && c.massKgPerM == null) issues.push({ level: "warning", code: "missing_mass", tag: c.tag });
    if (!c.verified) issues.push({ level: "warning", code: "unverified_data", tag: c.tag });
  }
  return issues;
}

export function statusOf(checks: Check[]): ResultStatus {
  if (checks.some((c) => c.status === "fail")) return "non_compliant";
  if (checks.some((c) => c.status === "verify")) return "to_verify";
  return "compliant";
}

/** Size ordering used to pick "the smallest commercial size". */
export function productSize(p: ContainmentProduct): number {
  if (isConduit(p.kind)) return p.innerDiameterMm ?? p.nominalDiameterMm ?? Infinity;
  const w = p.usableWidthMm ?? p.widthMm;
  const h = p.usableHeightMm ?? p.heightMm;
  return w != null && h != null ? w * 1e4 + h : Infinity;
}

function loadOf(cables: EngineCable[], p: ContainmentProduct) {
  const cablesKgPerM = cables.reduce((a, c) => a + (c.massKgPerM ?? 0), 0);
  const missingMass = cables.filter((c) => c.massKgPerM == null).length;
  const selfKgPerM = p.selfWeightKgPerM;
  const totalKgPerM = cablesKgPerM + (selfKgPerM ?? 0);
  return { cablesKgPerM, selfKgPerM, totalKgPerM, qKNPerM: (totalKgPerM * G) / 1000, missingMass };
}

function mechanicalChecks(load: ReturnType<typeof loadOf>, p: ContainmentProduct, rules: SizingRules): Check[] {
  if (!rules.mechanicalCheck) return [{ id: "load", status: "na", note: "disabled" }];
  const checks: Check[] = [];
  if (p.maxLoadKgPerM == null) {
    checks.push({ id: "load", status: "verify", value: `${f2(load.totalKgPerM)} kg/m`, note: "no_manufacturer_data" });
  } else {
    const incomplete = load.missingMass > 0 || load.selfKgPerM == null;
    const over = load.totalKgPerM > p.maxLoadKgPerM;
    checks.push({
      id: "load",
      status: over ? "fail" : incomplete ? "verify" : "pass",
      value: `${f2(load.totalKgPerM)} kg/m`,
      limit: `${f2(p.maxLoadKgPerM)} kg/m`,
      note: incomplete ? "incomplete_mass" : undefined,
    });
  }
  if (p.spanM == null || rules.supportSpacingM == null) {
    checks.push({ id: "span", status: "verify", value: rules.supportSpacingM != null ? `${rules.supportSpacingM} m` : "—", note: "no_span_data" });
  } else {
    checks.push({
      id: "span",
      status: rules.supportSpacingM <= p.spanM + 1e-9 ? "pass" : "fail",
      value: `${rules.supportSpacingM} m`,
      limit: `${p.spanM} m`,
    });
  }
  return checks;
}

function evaluateRect(p: ContainmentProduct, cables: EngineCable[], items: PackItem[], rules: SizingRules, inputErrors: boolean): CandidateResult {
  const Wu = p.usableWidthMm ?? p.widthMm;
  const Hu = p.usableHeightMm ?? p.heightMm;
  const checks: Check[] = [{ id: "input_data", status: inputErrors ? "verify" : "pass" }];
  const load = loadOf(cables, p);
  if (Wu == null || Hu == null || Wu <= 0 || Hu <= 0) {
    checks.push({ id: "product_data", status: "fail", note: "missing_dimensions" });
    return { productId: p.id, status: "non_compliant", checks, layout: [], fillPct: 0, reservePct: 0, usedWidthMm: 0, layers: 0, load };
  }
  const reserve = p.kind === "trunking" ? 0 : rules.reservePct;
  const wAvail = Wu * (1 - reserve / 100);
  const rows = packShelves(items, wAvail, rules.spacingMm);
  const usedWidth = rows.reduce((m, r) => Math.max(m, r.width), 0);
  const stackH = rows.reduce((a, r) => a + r.height, 0);
  const maxD = items.reduce((m, i) => Math.max(m, i.d), 0);
  const area = totalArea(items.map((i) => i.d));
  const fillPct = (area / (Wu * Hu)) * 100;
  const reservePct = ((Wu - usedWidth) / Wu) * 100;

  checks.push({ id: "cable_width", status: maxD <= wAvail + 1e-6 ? "pass" : "fail", value: `${f1(maxD)} mm`, limit: `${f1(wAvail)} mm` });
  checks.push({ id: "layers", status: rows.length <= rules.maxLayers ? "pass" : "fail", value: `${rows.length}`, limit: `${rules.maxLayers}` });
  checks.push({ id: "height", status: stackH <= Hu + 1e-6 ? "pass" : "fail", value: `${f1(stackH)} mm`, limit: `${f1(Hu)} mm` });
  if (p.kind === "trunking") checks.push({ id: "reserve", status: "na", value: `${f1(reservePct)} %` });
  else checks.push({ id: "reserve", status: reservePct + 1e-6 >= reserve ? "pass" : "fail", value: `${f1(reservePct)} %`, limit: `≥ ${f1(reserve)} %` });
  const fillLimit = p.kind === "trunking" ? rules.trunkingFillLimitPct : rules.trayFillLimitPct;
  if (fillLimit == null) checks.push({ id: "fill", status: "na", value: `${f1(fillPct)} %` });
  else checks.push({ id: "fill", status: fillPct <= fillLimit + 1e-6 ? "pass" : "fail", value: `${f1(fillPct)} %`, limit: `≤ ${f1(fillLimit)} %` });
  checks.push(...mechanicalChecks(load, p, rules));
  checks.push({ id: "data_quality", status: p.verified ? "pass" : "verify", note: p.verified ? undefined : "unverified_catalogue" });

  return {
    productId: p.id,
    status: statusOf(checks),
    checks,
    layout: layoutRows(rows, Wu, Hu, rules.spacingMm),
    fillPct,
    reservePct,
    usedWidthMm: usedWidth,
    layers: rows.length,
    load,
  };
}

function evaluateConduit(p: ContainmentProduct, cables: EngineCable[], items: PackItem[], rules: SizingRules, inputErrors: boolean): CandidateResult {
  const Di = p.innerDiameterMm;
  const checks: Check[] = [{ id: "input_data", status: inputErrors ? "verify" : "pass" }];
  const load = loadOf(cables, p);
  if (Di == null || Di <= 0) {
    checks.push({ id: "product_data", status: "fail", note: "missing_dimensions" });
    return { productId: p.id, status: "non_compliant", checks, layout: [], fillPct: 0, reservePct: 0, usedWidthMm: 0, layers: 0, load };
  }
  const n = items.length;
  const limit = n <= 1 ? rules.conduitFill.one : n === 2 ? rules.conduitFill.two : rules.conduitFill.more;
  const area = totalArea(items.map((i) => i.d));
  const fillPct = (area / cableArea(Di)) * 100;
  const reservePct = limit > 0 ? (1 - fillPct / limit) * 100 : 0;
  const maxD = items.reduce((m, i) => Math.max(m, i.d), 0);
  const layout = layoutConduit(items, Di);

  checks.push({ id: "conduit_diameter", status: maxD <= Di + 1e-6 && layout.every((c) => !c.outOfBounds) ? "pass" : "fail", value: `${f1(maxD)} mm`, limit: `${f1(Di)} mm` });
  checks.push({ id: "fill", status: fillPct <= limit + 1e-6 ? "pass" : "fail", value: `${f1(fillPct)} %`, limit: `≤ ${f1(limit)} %` });
  checks.push({
    id: "reserve",
    status: rules.conduitReservePct > 0 ? (reservePct + 1e-6 >= rules.conduitReservePct ? "pass" : "fail") : "na",
    value: `${f1(reservePct)} %`,
    limit: rules.conduitReservePct > 0 ? `≥ ${f1(rules.conduitReservePct)} %` : undefined,
  });
  checks.push({ id: "load", status: "na", note: "conduit" });
  checks.push({ id: "data_quality", status: p.verified ? "pass" : "verify", note: p.verified ? undefined : "unverified_catalogue" });
  return { productId: p.id, status: statusOf(checks), checks, layout, fillPct, reservePct, usedWidthMm: maxD, layers: 1, load };
}

export interface SizeRouteInput {
  kind: ContainmentKind;
  cables: EngineCable[];
  products: ContainmentProduct[];
  rules: SizingRules;
  forcedProductId?: string | null;
}

/** Steps 2–4: evaluate every catalogue size of the kind, retain the smallest without failed checks. */
export function sizeRoute({ kind, cables, products, rules, forcedProductId }: SizeRouteInput): RouteSizing {
  const issues = validateCables(cables, rules.mechanicalCheck);
  const inputErrors = issues.some((i) => i.level === "error");
  const valid = cables.filter((c) => c.diameterMm != null && c.diameterMm > 0 && c.diameterMm < 300);
  const items: PackItem[] = valid.map((c) => ({ tag: c.tag, d: c.diameterMm as number, family: c.family }));
  const area = totalArea(items.map((i) => i.d));
  const list = products
    .filter((p) => p.kind === kind)
    .sort((a, b) => productSize(a) - productSize(b) || a.id.localeCompare(b.id));

  const log: string[] = [
    `PATHITZ engine v${ENGINE_VERSION}`,
    `n = ${cables.length} (valid diameter: ${valid.length})`,
    `ΣD = ${f1(items.reduce((a, i) => a + i.d, 0))} mm`,
    `A_total = Σ πD²/4 = ${f1(area)} mm²`,
  ];
  if (list.length === 0) issues.push({ level: "error", code: "no_products" });

  const candidates = list.map((p) =>
    isConduit(kind) ? evaluateConduit(p, valid, items, rules, inputErrors) : evaluateRect(p, valid, items, rules, inputErrors)
  );
  let selected: CandidateResult | null = null;
  let forced = false;
  if (forcedProductId) {
    selected = candidates.find((c) => c.productId === forcedProductId) ?? null;
    forced = !!selected;
  }
  if (!selected && items.length > 0) selected = candidates.find((c) => c.status !== "non_compliant") ?? null;
  if (items.length > 0 && list.length > 0 && !candidates.some((c) => c.status !== "non_compliant")) {
    issues.push({ level: "error", code: "no_admissible" });
  }

  if (selected) {
    const p = list.find((x) => x.id === selected!.productId)!;
    if (isConduit(kind)) {
      log.push(`A_conduit = π·${f1(p.innerDiameterMm ?? 0)}²/4 = ${f1(cableArea(p.innerDiameterMm ?? 0))} mm²`);
    } else {
      const Wu = p.usableWidthMm ?? p.widthMm ?? 0;
      const Hu = p.usableHeightMm ?? p.heightMm ?? 0;
      log.push(`A_utile = ${f1(Wu)} × ${f1(Hu)} = ${f1(Wu * Hu)} mm²`);
      log.push(`W_dispo = W_u × (1 − ${rules.reservePct}%) = ${f1(Wu * (1 - (p.kind === "trunking" ? 0 : rules.reservePct) / 100))} mm`);
      log.push(`W_occupée = ${f1(selected.usedWidthMm)} mm · couches = ${selected.layers}`);
    }
    log.push(`F = A_total / A_utile × 100 = ${f1(selected.fillPct)} %`);
    log.push(`m'_câbles = Σ m'_i = ${f2(selected.load.cablesKgPerM)} kg/m (${selected.load.missingMass} missing)`);
    log.push(`q = m' × g = ${f2(selected.load.totalKgPerM)} × ${G} / 1000 = ${f2(selected.load.qKNPerM)} kN/m`);
    log.push(`→ ${p.manufacturer} ${p.range} [${p.id}] : ${selected.status}${forced ? " (forced)" : ""}`);
  }

  return { engineVersion: ENGINE_VERSION, kind, cableCount: cables.length, totalAreaMm2: area, issues, candidates, selected, forced, log };
}

export interface ComparisonRow {
  kind: ContainmentKind;
  result: RouteSizing;
  product: ContainmentProduct | null;
  cost: number | null;
}

const rank: Record<string, number> = { compliant: 0, to_verify: 1, non_compliant: 2 };

/** Step 5 — compare containment families for the same cable set. */
export function compareSolutions(
  kinds: ContainmentKind[],
  cables: EngineCable[],
  products: ContainmentProduct[],
  rules: SizingRules,
  priceOf: (productId: string) => number | null,
  lengthM: number
): ComparisonRow[] {
  const rows = kinds
    .filter((k) => products.some((p) => p.kind === k))
    .map((kind) => {
      const result = sizeRoute({ kind, cables, products, rules });
      const product = result.selected ? products.find((p) => p.id === result.selected!.productId) ?? null : null;
      const price = product ? priceOf(product.id) : null;
      return { kind, result, product, cost: price != null ? price * lengthM : null };
    });
  return rows.sort((a, b) => {
    const sa = a.result.selected ? rank[a.result.selected.status] : 3;
    const sb = b.result.selected ? rank[b.result.selected.status] : 3;
    if (sa !== sb) return sa - sb;
    const ra = a.result.selected?.reservePct ?? -1;
    const rb = b.result.selected?.reservePct ?? -1;
    if (a.cost != null && b.cost != null && a.cost !== b.cost) return a.cost - b.cost;
    return rb - ra || a.kind.localeCompare(b.kind);
  });
}
