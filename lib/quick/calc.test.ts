import { describe, expect, it } from "vitest";
import { computeLine, meanLength, parseLengths, quickRoute, summarize, summarizeRoute, type QLine } from "./calc";

const line = (p: Partial<QLine> = {}): QLine => ({
  id: "x",
  zone: "Z1",
  kind: "ac",
  label: "",
  qty: 40,
  avgLength: 25,
  convention: "total",
  conductors: null,
  reservePct: null,
  includesReserve: false,
  ...p,
});

describe("base length and reserve (spec 4.1, 4.2)", () => {
  it("40 cables × 25 m = 1000 m, +10 % = 1100 m", () => {
    const r = computeLine(line(), 10);
    expect(r.base).toBe(1000);
    expect(r.reserve).toBeCloseTo(100, 9);
    expect(r.total).toBeCloseTo(1100, 9);
  });

  it("allows a zero reserve", () => {
    const r = computeLine(line({ reservePct: 0 }), 10);
    expect(r.valid).toBe(true);
    expect(r.total).toBe(1000);
  });

  it("a line reserve overrides the project reserve (never stacks)", () => {
    expect(computeLine(line({ reservePct: 5 }), 10).total).toBeCloseTo(1050, 9);
  });
});

describe("DC (spec 4.3)", () => {
  it("50 strings × 30 m per polarity × 2 = 3000 m, +10 % = 3300 m", () => {
    const r = computeLine(line({ kind: "dc", qty: 50, avgLength: 30, convention: "per_polarity" }), 10);
    expect(r.factor).toBe(2);
    expect(r.base).toBe(3000);
    expect(r.total).toBeCloseTo(3300, 9);
  });

  it("does not apply the factor 2 twice when the length is already the round trip", () => {
    const r = computeLine(line({ kind: "dc", qty: 50, avgLength: 60, convention: "total" }), 10);
    expect(r.factor).toBe(1);
    expect(r.base).toBe(3000);
    expect(r.issues.some((i) => i.code === "dc_total_info")).toBe(true);
  });

  it("refuses per-polarity counting outside DC", () => {
    const r = computeLine(line({ kind: "ac", convention: "per_polarity" }), 10);
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.code === "polarity_not_dc")).toBe(true);
  });
});

describe("AC and single-core conductors (spec 4.4)", () => {
  it("one multicore link of 40 m needs 40 m, not 120 m", () => {
    expect(computeLine(line({ qty: 1, avgLength: 40 }), 0).base).toBe(40);
  });

  it("single-core conductors are counted per conductor", () => {
    const r = computeLine(line({ qty: 1, avgLength: 40, convention: "per_conductor", conductors: 4 }), 0);
    expect(r.base).toBe(160);
  });

  it("requires a valid conductor count", () => {
    expect(computeLine(line({ convention: "per_conductor", conductors: null }), 0).valid).toBe(false);
    expect(computeLine(line({ convention: "per_conductor", conductors: 2.5 }), 0).valid).toBe(false);
  });
});

describe("validation (spec 4.7)", () => {
  it.each([
    ["negative length", { avgLength: -5 }],
    ["zero length", { avgLength: 0 }],
    ["non numeric length", { avgLength: Number.NaN }],
    ["null length", { avgLength: null }],
    ["fractional quantity", { qty: 2.5 }],
    ["negative quantity", { qty: -1 }],
    ["reserve above 100", { reservePct: 150 }],
    ["negative reserve", { reservePct: -1 }],
  ])("excludes a line with %s from the totals", (_n, patch) => {
    const r = computeLine(line(patch as Partial<QLine>), 10);
    expect(r.valid).toBe(false);
    expect(r.total).toBe(0);
  });

  it("warns when a reserve is set although the length already includes one", () => {
    const r = computeLine(line({ includesReserve: true }), 10);
    expect(r.issues.some((i) => i.code === "reserve_double")).toBe(true);
    expect(r.total).toBe(1000);
  });

  it("warns on an unusually high reserve", () => {
    expect(computeLine(line({ reservePct: 40 }), 10).issues.some((i) => i.code === "reserve_high")).toBe(true);
  });

  it("warns on a zero quantity but keeps the line valid", () => {
    const r = computeLine(line({ qty: 0 }), 10);
    expect(r.valid).toBe(true);
    expect(r.issues.some((i) => i.code === "qty_zero")).toBe(true);
  });
});

describe("consolidation", () => {
  const lines = [
    line({ id: "a", zone: "Champ PV A", kind: "dc", qty: 50, avgLength: 30, convention: "per_polarity" }),
    line({ id: "b", zone: "Local technique", kind: "ac", qty: 4, avgLength: 40 }),
    line({ id: "c", zone: "Bâtiment B", kind: "earth", qty: 12, avgLength: 20 }),
    line({ id: "d", zone: "Bâtiment B", kind: "earth", qty: 3, avgLength: -1 }),
  ];

  it("matches the spec example table and totals per zone / type", () => {
    const s = summarize(lines, 10);
    expect(s.byZone.get("Champ PV A")!.total).toBeCloseTo(3300, 9);
    expect(s.byZone.get("Local technique")!.total).toBeCloseTo(176, 9);
    expect(s.byZone.get("Bâtiment B")!.total).toBeCloseTo(264, 9);
    expect(s.grand.base).toBe(3000 + 160 + 240);
    expect(s.grand.total).toBeCloseTo(3740, 9);
    expect(s.grand.base + s.grand.reserve).toBeCloseTo(s.grand.total, 9);
    expect(s.invalid).toBe(1);
  });

  it("filters by zone and by type", () => {
    expect(summarize(lines, 10, { zone: "Bâtiment B" }).grand.total).toBeCloseTo(264, 9);
    expect(summarize(lines, 10, { kind: "dc" }).grand.total).toBeCloseTo(3300, 9);
  });

  it("totals are order independent", () => {
    expect(summarize([...lines].reverse(), 10).grand.total).toBeCloseTo(summarize(lines, 10).grand.total, 9);
  });
});

describe("average length from measures (spec 4.5)", () => {
  it("computes the mean and rejects bad tokens", () => {
    const { values, rejected } = parseLengths("12,5 14.2; 13\nabc -4 0");
    expect(values).toEqual([12.5, 14.2, 13]);
    expect(rejected).toEqual(["abc", "-4", "0"]);
    expect(meanLength(values)).toBeCloseTo((12.5 + 14.2 + 13) / 3, 9);
    expect(meanLength([])).toBeNull();
  });
});

describe("routes (spec 4.6)", () => {
  const seg = (id: string, length: number, cables: number, zone = "Z1") => ({ id, zone, name: id, length, cables });

  it("45 m of path carries 320 m of cables (A 20×10, B 15×6, C 10×3)", () => {
    const r = summarizeRoute([seg("A", 20, 10), seg("B", 15, 6), seg("C", 10, 3)], 0);
    expect(r.pathLength).toBe(45);
    expect(r.cableLength).toBe(320);
  });

  it("applies the reserve to the cables only, never to the path", () => {
    const r = summarizeRoute([seg("A", 20, 10)], 10);
    expect(r.pathLength).toBe(20);
    expect(r.cableTotal).toBeCloseTo(220, 9);
  });

  it("ignores invalid segments and reports them", () => {
    const r = summarizeRoute([seg("A", 20, 10), seg("B", -3, 2), seg("C", 5, 1.5)], 0);
    expect(r.invalid).toBe(2);
    expect(r.pathLength).toBe(20);
  });

  it("quick estimate gives cumulated cable length only", () => {
    const q = quickRoute(12, 25, 10)!;
    expect(q.cableLength).toBe(300);
    expect(q.cableTotal).toBeCloseTo(330, 9);
    expect(quickRoute(-1, 25, 10)).toBeNull();
  });
});
