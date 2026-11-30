import { describe, expect, it } from "vitest";
import { cableArea, layoutConduit, layoutRows, packShelves, totalArea } from "./geometry";
import { defaultRules } from "./rules";
import { compareSolutions, sizeRoute } from "./sizing";
import type { ContainmentProduct, EngineCable, SizingRules } from "./types";

const tray = (w: number, h: number, extra: Partial<ContainmentProduct> = {}): ContainmentProduct => ({
  id: `t-${w}x${h}`,
  manufacturer: "Test",
  range: "Tray",
  kind: "perforated_tray",
  material: "steel",
  widthMm: w,
  heightMm: h,
  usableWidthMm: w,
  usableHeightMm: h,
  nominalDiameterMm: null,
  innerDiameterMm: null,
  maxLoadKgPerM: 100,
  spanM: 2,
  selfWeightKgPerM: 2,
  source: "test",
  sourceDate: "2026-01-01",
  version: "1",
  verified: true,
  ...extra,
});

const conduit = (nom: number, inner: number): ContainmentProduct => ({
  ...tray(0, 0),
  id: `c-${nom}`,
  kind: "conduit_irl",
  widthMm: null,
  heightMm: null,
  usableWidthMm: null,
  usableHeightMm: null,
  nominalDiameterMm: nom,
  innerDiameterMm: inner,
  maxLoadKgPerM: null,
  spanM: null,
  selfWeightKgPerM: null,
});

const cables = (n: number, d: number, mass: number | null = 0.5): EngineCable[] =>
  Array.from({ length: n }, (_, i) => ({ tag: `C${String(i + 1).padStart(2, "0")}`, diameterMm: d, massKgPerM: mass, family: "power", verified: true }));

const rules = (patch: Partial<SizingRules> = {}): SizingRules => ({ ...defaultRules("generic"), supportSpacingM: 1.5, ...patch });

describe("unit: areas", () => {
  it("computes the apparent area of a cable of known diameter", () => {
    expect(cableArea(10)).toBeCloseTo(78.5398, 4);
    expect(totalArea([10, 20])).toBeCloseTo(78.5398 + 314.1593, 3);
  });
});

describe("geometry", () => {
  it("never places a cable outside the usable rectangle when it fits", () => {
    const items = [24, 20, 18, 13, 13, 9.5, 7.5, 7.5, 6.2].map((d, i) => ({ tag: "x" + i, d, family: "power" as const }));
    const rows = packShelves(items, 100, 1);
    rows.forEach((r) => expect(r.width).toBeLessThanOrEqual(100 + 1e-9));
    const layout = layoutRows(rows, 100, 200, 1);
    layout.forEach((c) => {
      expect(c.x - c.d / 2).toBeGreaterThanOrEqual(-1e-9);
      expect(c.x + c.d / 2).toBeLessThanOrEqual(100 + 1e-9);
      expect(c.outOfBounds).toBe(false);
    });
    // no overlap inside a row
    for (const a of layout) for (const b of layout) if (a !== b && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((a.d + b.d) / 2 - 1e-9);
  });

  it("flags cables exceeding the height", () => {
    const rows = packShelves([{ tag: "a", d: 50, family: "power" }], 100, 0);
    expect(layoutRows(rows, 100, 35, 0)[0].outOfBounds).toBe(true);
  });

  it("keeps conduit cables inside the bore without overlap", () => {
    const items = [10, 10, 8, 8, 6].map((d, i) => ({ tag: "c" + i, d, family: "pv" as const }));
    const out = layoutConduit(items, 40);
    out.forEach((c) => expect(Math.hypot(c.x, c.y) + c.d / 2).toBeLessThanOrEqual(20 + 1e-6));
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y)).toBeGreaterThanOrEqual((out[i].d + out[j].d) / 2 - 1e-6);
  });
});

describe("sizing", () => {
  const products = [tray(100, 60), tray(150, 60), tray(200, 60)];

  it("selects the smallest admissible commercial size", () => {
    // 10 × Ø10 = 100 mm; with 20 % spare a 100 tray offers 80 mm → refused; 150 offers 120 mm → admissible
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(10, 10), products, rules: rules() });
    expect(r.candidates.find((c) => c.productId === "t-100x60")!.status).toBe("non_compliant");
    expect(r.selected?.productId).toBe("t-150x60");
    expect(r.selected?.status).toBe("compliant");
    expect(r.selected?.reservePct).toBeCloseTo(((150 - 100) / 150) * 100, 6);
  });

  it("uses extra layers only when the rules allow them", () => {
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(10, 10), products, rules: rules({ maxLayers: 2 }) });
    expect(r.selected?.productId).toBe("t-100x60");
    expect(r.selected?.layers).toBe(2);
  });

  it("never reports compliant when a diameter is missing", () => {
    const cs = [...cables(3, 10), { tag: "X", diameterMm: null, massKgPerM: 1, family: "power" as const, verified: true }];
    const r = sizeRoute({ kind: "perforated_tray", cables: cs, products, rules: rules() });
    expect(r.issues.some((i) => i.code === "missing_diameter" && i.tag === "X")).toBe(true);
    expect(r.selected?.status).toBe("to_verify");
  });

  it("distinguishes non-applicable checks from passed ones", () => {
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(2, 10), products, rules: rules({ trayFillLimitPct: null }) });
    expect(r.selected!.checks.find((c) => c.id === "fill")!.status).toBe("na");
    expect(r.selected!.status).toBe("compliant");
  });

  it("fails the load check against documented manufacturer capacity", () => {
    const heavy = cables(4, 20, 30); // 120 kg/m + 2 self
    const r = sizeRoute({ kind: "perforated_tray", cables: heavy, products, rules: rules() });
    expect(r.candidates.every((c) => c.checks.find((k) => k.id === "load")!.status === "fail")).toBe(true);
    expect(r.selected).toBeNull();
    expect(r.issues.some((i) => i.code === "no_admissible")).toBe(true);
  });

  it("marks the load as to-verify when the manufacturer capacity is unknown", () => {
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(2, 10), products: [tray(100, 60, { maxLoadKgPerM: null })], rules: rules() });
    expect(r.selected!.checks.find((c) => c.id === "load")!.status).toBe("verify");
    expect(r.selected!.status).toBe("to_verify");
  });

  it("computes the distributed load q = m'·g", () => {
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(4, 10, 0.5), products, rules: rules() });
    expect(r.selected!.load.cablesKgPerM).toBeCloseTo(2, 9);
    expect(r.selected!.load.totalKgPerM).toBeCloseTo(4, 9);
    expect(r.selected!.load.qKNPerM).toBeCloseTo((4 * 9.81) / 1000, 9);
  });

  it("applies conduit fill limits by number of cables (NEC-style 53/31/40)", () => {
    const nec = rules({ conduitFill: { one: 53, two: 31, more: 40 } });
    const list = [conduit(16, 13.4), conduit(20, 17), conduit(25, 21.4), conduit(32, 27.8)];
    const r = sizeRoute({ kind: "conduit_irl", cables: cables(3, 7), products: list, rules: nec });
    // 3 × π·7²/4 = 115.45 mm²; needs ≥ 288.6 mm² → Ø int ≥ 19.2 mm → 25 (21.4)
    expect(r.selected?.productId).toBe("c-25");
    expect(r.selected!.fillPct).toBeLessThanOrEqual(40);
  });

  it("is deterministic for identical inputs", () => {
    const input = { kind: "perforated_tray" as const, cables: cables(12, 9.5), products, rules: rules() };
    expect(sizeRoute(input)).toEqual(sizeRoute(input));
  });

  it("honours a forced product even when it fails", () => {
    const r = sizeRoute({ kind: "perforated_tray", cables: cables(10, 10), products, rules: rules(), forcedProductId: "t-100x60" });
    expect(r.forced).toBe(true);
    expect(r.selected?.status).toBe("non_compliant");
  });

  it("compares containment families and ranks admissible solutions first", () => {
    const all = [...products, conduit(16, 13.4), conduit(20, 17)];
    const rows = compareSolutions(["perforated_tray", "conduit_irl"], cables(10, 10), all, rules(), () => null, 10);
    expect(rows[0].kind).toBe("perforated_tray");
    expect(rows[1].result.selected).toBeNull();
  });
});
