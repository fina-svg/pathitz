import { describe, expect, it } from "vitest";
import { computeProject } from "../compute";
import { buildDemo } from "../data/demo";
import { SEED_CABLES, SEED_PRODUCTS } from "../data/seed";
import { buildProjectFile, parseProjectFile, sanitizeProject, type Library } from "../model";
import { parseCSV, safeCell, toCSV } from "./csv";
import { buildDxf } from "./dxf";
import { mapCableRows } from "./importCables";
import { buildReport } from "./report";

const lib: Library = { cableTypes: SEED_CABLES, products: SEED_PRODUCTS, prices: [] };

describe("CSV", () => {
  it("parses quoted cells and detects the delimiter", () => {
    const rows = parseCSV('Tag;Type;"Note"\r\nC1;"U1000 R2V; 3G2,5";"he said ""ok"""\n');
    expect(rows).toEqual([["Tag", "Type", "Note"], ["C1", "U1000 R2V; 3G2,5", 'he said "ok"']]);
    expect(parseCSV("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });

  it("neutralises formula injection on export", () => {
    expect(safeCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(safeCell("-12.5")).toBe("-12.5");
    expect(toCSV([["@cmd"]])).toContain("'@cmd");
  });
});

describe("cable import", () => {
  it("fills data from the library and never invents a missing diameter", () => {
    const rows = [
      ["Repère", "Désignation", "Diamètre (mm)", "Masse (kg/m)", "Longueur (m)", "Quantité"],
      ["C1", "U1000 R2V 5G6", "", "", "12", "2"],
      ["C2", "Câble inconnu", "", "", "5", ""],
      ["C3", "Câble inconnu", "abc", "", "", ""],
      ["", "U1000 R2V 3G2,5", "11", "0.2", "", ""],
    ];
    const r = mapCableRows(rows, SEED_CABLES, [{ row: 1, col: 4 }]);
    expect(r.cables.map((c) => c.tag)).toEqual(["C1.1", "C1.2", "C2", "C3", "C-005"]);
    expect(r.cables[0].diameterMm).toBe(16.6); // achat-electrique.com guide value for U1000 R2V 5G6
    expect(r.cables[2].diameterMm).toBeNull();
    expect(r.cables[4].diameterMm).toBe(11);
    expect(r.cables[4].verified).toBe(false);
    expect(r.issues.filter((i) => i.code === "missing_diameter").map((i) => i.row)).toEqual([3, 4]);
    expect(r.issues.some((i) => i.code === "invalid_number" && i.row === 4)).toBe(true);
    expect(r.issues.some((i) => i.code === "missing_tag")).toBe(true);
    expect(r.issues.some((i) => i.code === "formula_ignored")).toBe(true);
  });
});

describe("project file", () => {
  it("round-trips a project", () => {
    const p = buildDemo(lib, "Demo");
    const back = parseProjectFile(JSON.stringify(buildProjectFile(p, lib)));
    expect(back.project.cables).toEqual(p.cables);
    expect(back.project.routes).toEqual(p.routes);
    expect(back.project.rules).toEqual(p.rules);
  });

  it("rejects structurally invalid files and drops unknown cable references", () => {
    expect(() => sanitizeProject({ name: "x" })).toThrow();
    const p = sanitizeProject({ cables: [{ id: "a", tag: "A", diameterMm: "12" }], routes: [{ id: "r", kind: "evil", cableIds: ["a", "zzz"] }] });
    expect(p.cables[0].diameterMm).toBeNull();
    expect(p.routes[0].kind).toBe("perforated_tray");
    expect(p.routes[0].cableIds).toEqual(["a"]);
  });
});

describe("exports", () => {
  const p = buildDemo(lib, "Demo");
  const res = computeProject(p, lib);

  it("report rows match the computed results (export consistency)", () => {
    const rep = buildReport(p, res, "fr");
    expect(rep.results).toHaveLength(res.routes.length);
    res.routes.forEach((r, i) => {
      const row = rep.results[i];
      expect(row[0]).toBe(r.route.name);
      if (r.sizing.selected) expect(row[6]).toBe(Math.round(r.sizing.selected.fillPct * 10) / 10);
    });
    expect(rep.checks.length).toBe(res.routes.reduce((a, r) => a + (r.sizing.selected?.checks.length ?? 0), 0));
  });

  it("writes a structurally valid DXF", () => {
    const dxf = buildDxf(res, "Demo");
    const lines = dxf.split("\r\n");
    expect(lines.slice(0, 4)).toEqual(["0", "SECTION", "2", "HEADER"]);
    expect(lines.filter((l) => l === "EOF")).toHaveLength(1);
    expect(lines.length % 2).toBe(1); // pairs + trailing empty line
    expect(dxf.match(/\r\nCIRCLE\r\n/g)?.length ?? 0).toBeGreaterThan(0);
  });

  it("reference regression: demo project results are stable", () => {
    const summary = res.routes.map((r) => [r.route.name, r.product?.id ?? null, r.status, r.sizing.selected ? Math.round(r.sizing.selected.fillPct * 10) / 10 : null]);
    expect(summary).toMatchSnapshot();
  });
});
