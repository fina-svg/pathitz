import { safeCell, toCSV } from "../io/csv";
import { downloadBlob, downloadText, safeName } from "../io/download";
import { quickRoute, summarize, summarizeRoute, type Kind } from "./calc";
import { qt, type QLang } from "./i18n";
import type { QState } from "./state";

const r2 = (n: number) => Math.round(n * 100) / 100;

interface Tables {
  head: string[];
  rows: (string | number)[][];
  totalsByZoneHead: string[];
  byZone: (string | number)[][];
  byKind: (string | number)[][];
  route: (string | number)[][];
  routeHead: string[];
  assumptions: string[][];
}

export function buildTables(s: QState, lang: QLang): Tables {
  const t = (k: string, p?: Record<string, string | number>) => qt(lang, k, p);
  const reserve = s.reservePct ?? 0;
  const sum = summarize(s.lines, reserve);
  const u = s.unit;
  const head = [t("colZone"), t("colKind"), t("label"), t("colQty"), `${t("avg")} (${u})`, t("colConv"), t("factor"), "r (%)", `${t("base")} (${u})`, `${t("reserveM")} (${u})`, `${t("total")} (${u})`, t("invalid")];
  const rows = sum.lines.map((r) => [
    r.line.zone,
    t("kind." + r.line.kind),
    r.line.label,
    r.line.qty ?? "",
    r.line.avgLength ?? "",
    t("conv." + r.line.convention),
    r.factor,
    r.reservePctUsed,
    r.valid ? r2(r.base) : "",
    r.valid ? r2(r.reserve) : "",
    r.valid ? r2(r.total) : "",
    r.valid ? "" : r.issues.filter((i) => i.level === "error").map((i) => t("issue." + i.code)).join(" "),
  ]);
  rows.push([t("res.grand"), "", "", sum.grand.qty, "", "", "", "", r2(sum.grand.base), r2(sum.grand.reserve), r2(sum.grand.total), ""]);
  const tot = (k: string, x: { qty: number; base: number; reserve: number; total: number }) => [k, x.qty, r2(x.base), r2(x.reserve), r2(x.total)];
  const totalsByZoneHead = [t("colZone"), t("colQty"), `${t("base")} (${u})`, `${t("reserveM")} (${u})`, `${t("total")} (${u})`];
  const byZone = [...sum.byZone.entries()].map(([z, x]) => tot(z, x));
  const byKind = [...sum.byKind.entries()].map(([k, x]) => tot(t("kind." + (k as Kind)), x));

  const routeHead = [t("routes.segName"), t("colZone"), `${t("routes.segLength")} (${u})`, t("routes.segCables"), `${t("routes.segCum")} (${u})`];
  let route: (string | number)[][] = [];
  if (s.routeMode === "segments") {
    const rs = summarizeRoute(s.segments, reserve);
    route = rs.segments.filter((x) => x.valid).map((x) => [x.segment.name, x.segment.zone, x.segment.length ?? "", x.segment.cables ?? "", r2(x.cableLength)]);
    route.push([t("res.grand"), "", r2(rs.pathLength), "", r2(rs.cableLength)]);
    route.push([t("routes.reserveOnCables"), "", "", "", r2(rs.reserve)]);
    route.push([t("routes.cablesWithReserve"), "", "", "", r2(rs.cableTotal)]);
  } else {
    const q = quickRoute(s.quickLinks, s.quickAvg, reserve);
    if (q) route = [[t("routes.quick"), "", s.quickAvg ?? "", s.quickLinks ?? "", r2(q.cableLength)], [t("routes.reserveOnCables"), "", "", "", r2(q.reserve)], [t("routes.cablesWithReserve"), "", "", "", r2(q.cableTotal)]];
  }

  const assumptions = [
    [t("project"), s.name],
    [t("type"), t("type." + s.projectType)],
    [t("country"), s.country],
    [t("unit"), s.unit],
    [t("reserve"), `${reserve} %`],
    [t("res.formula"), ""],
    ["", t("disclaimer")],
    ["Formula version", String(s.formulaVersion)],
  ];
  return { head, rows, totalsByZoneHead, byZone, byKind, route, routeHead, assumptions };
}

export function exportCsv(s: QState, lang: QLang) {
  const x = buildTables(s, lang);
  const blocks = [x.head, ...x.rows, [], x.totalsByZoneHead, ...x.byZone, [], ...x.byKind, [], x.routeHead, ...x.route, [], ...x.assumptions];
  downloadText(toCSV(blocks), `${safeName(s.name || "metre-rapide")}.csv`, "text/csv");
}

export async function exportXlsx(s: QState, lang: QLang) {
  const x = buildTables(s, lang);
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "PATHITZ";
  const sheet = (name: string, head: string[] | null, rows: (string | number)[][]) => {
    const ws = wb.addWorksheet(name.slice(0, 31));
    if (head) {
      const h = ws.addRow(head);
      h.font = { bold: true, color: { argb: "FFFFFFFF" } };
      h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4F82" } }));
      ws.views = [{ state: "frozen", ySplit: 1 }];
    }
    rows.forEach((r) => ws.addRow(r.map((v) => (typeof v === "number" ? v : safeCell(v)))));
    ws.columns.forEach((col) => {
      let max = 10;
      col.eachCell?.({ includeEmpty: false }, (c) => (max = Math.max(max, Math.min(60, String(c.value ?? "").length + 2))));
      col.width = max;
    });
  };
  const L = lang === "fr";
  sheet(L ? "Résultats" : "Results", x.head, x.rows);
  sheet(L ? "Par zone" : "By zone", x.totalsByZoneHead, x.byZone);
  sheet(L ? "Par type" : "By type", [qt(lang, "colKind"), ...x.totalsByZoneHead.slice(1)], x.byKind);
  sheet(L ? "Cheminements" : "Routes", x.routeHead, x.route);
  sheet(L ? "Hypothèses" : "Assumptions", null, x.assumptions);
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${safeName(s.name || "metre-rapide")}.xlsx`);
}
