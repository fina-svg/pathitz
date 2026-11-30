import { safeCell } from "./csv";
import { downloadBlob } from "./download";
import type { ReportData } from "./report";

const cell = (v: unknown) => (typeof v === "number" ? v : safeCell(v));

/** Excel workbook built from the same ReportData as the PDF. No formulas are written. */
export async function exportXlsx(r: ReportData, filename: string) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "PATHITZ";
  wb.created = new Date(r.generatedAt);
  const L = r.lang === "fr";

  const sheet = (name: string, head: string[] | null, rows: unknown[][]) => {
    const ws = wb.addWorksheet(name.slice(0, 31));
    if (head) {
      const h = ws.addRow(head);
      h.font = { bold: true, color: { argb: "FFFFFFFF" } };
      h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4F82" } }));
      ws.views = [{ state: "frozen", ySplit: 1 }];
    }
    rows.forEach((row) => ws.addRow(row.map(cell)));
    ws.columns.forEach((col) => {
      let max = 10;
      col.eachCell?.({ includeEmpty: false }, (c) => (max = Math.max(max, Math.min(60, String(c.value ?? "").length + 2))));
      col.width = max;
    });
    return ws;
  };

  sheet(L ? "Projet" : "Project", null, [[r.title], [], ...r.info, [], ...r.summary, [], [r.disclaimer]]);
  sheet(L ? "Résultats" : "Results", r.resultsHead, r.results);
  sheet(L ? "Contrôles" : "Checks", r.checksHead, r.checks);
  sheet(L ? "Nomenclature" : "BOM", r.bomHead, r.bom);
  sheet(L ? "Câbles" : "Cables", r.cablesHead, r.cables);
  sheet(L ? "Hypothèses" : "Assumptions", null, [...r.rules, [], ...r.references]);
  sheet(L ? "Alertes" : "Warnings", [L ? "Tronçon" : "Route", L ? "Niveau" : "Level", L ? "Message" : "Message", L ? "Câbles" : "Cables"], r.issues);

  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}
