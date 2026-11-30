import type { ProjectResults } from "../compute";
import { isConduit } from "../engine";
import type { Project } from "../model";
import type { ReportData } from "./report";

/** jsPDF standard fonts are WinAnsi: replace characters they cannot render. */
export function pdfSafe(v: unknown): string {
  return String(v ?? "")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/Σ/g, "Sum ")
    .replace(/π/g, "pi")
    .replace(/→/g, "->")
    .replace(/[−–]/g, "-")
    .replace(/[✓✔]/g, "OK")
    .replace(/[✕✗]/g, "X")
    .replace(/[^\x09\x0A\x0D\x20-\x7E -ÿ—’“”•€]/g, "?");
}

const FAM: Record<string, [number, number, number]> = {
  power: [90, 168, 232],
  control: [240, 165, 49],
  data: [79, 224, 176],
  pv: [232, 100, 122],
  mv: [180, 140, 242],
  other: [143, 166, 189],
};

export async function exportPdf(report: ReportData, p: Project, res: ProjectResults, filename: string) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const blue: [number, number, number] = [31, 79, 130];
  const green: [number, number, number] = [46, 158, 122];
  const draw = (c: readonly number[]) => doc.setDrawColor(c[0], c[1], c[2]);
  const fill = (c: readonly number[]) => doc.setFillColor(c[0], c[1], c[2]);
  const ink = (c: readonly number[]) => doc.setTextColor(c[0], c[1], c[2]);

  // header band with the PATHITZ stripes
  doc.setFillColor(7, 18, 31);
  doc.rect(0, 0, W, 38, "F");
  for (let i = 0; i < 4; i++) {
    draw((i % 3 === 0 ? ([90, 168, 232] as const) : ([79, 224, 176] as const)));
    doc.setLineWidth(0.9);
    doc.line(W - 70, 12 + i * 3, W - 40, 12 + i * 3);
    doc.line(W - 40, 12 + i * 3, W - 30, 22 + i * 3);
    doc.line(W - 30, 22 + i * 3, W - M, 22 + i * 3);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("PATHITZ", M, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(pdfSafe(report.title), M, 24);
  doc.setFontSize(8.5);
  doc.setTextColor(170, 190, 210);
  doc.text(pdfSafe(`${new Date(report.generatedAt).toLocaleString()} · Engine v${report.engineVersion}`), M, 31);

  const section = (title: string, y?: number) => {
    let yy = y ?? ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 40) + 10;
    if (yy > H - 40) {
      doc.addPage();
      yy = 20;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    ink(blue);
    doc.text(pdfSafe(title), M, yy);
    draw(green);
    doc.setLineWidth(0.6);
    doc.line(M, yy + 1.8, M + 22, yy + 1.8);
    return yy + 5;
  };
  const tableStyle = {
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.6, textColor: [25, 35, 50] as [number, number, number], lineColor: [215, 225, 235] as [number, number, number], lineWidth: 0.1 },
    headStyles: { fillColor: blue, textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [244, 248, 252] as [number, number, number] },
    margin: { left: M, right: M },
  };
  const kv = (rows: [string, string][]) => rows.map(([a, b]) => [pdfSafe(a), pdfSafe(b)]);
  const L = report.lang === "fr";

  let y = section(L ? "Projet" : "Project", 48);
  autoTable(doc, { ...tableStyle, startY: y, body: kv(report.info), theme: "grid", columnStyles: { 0: { fontStyle: "bold", cellWidth: 50 } } });
  y = section(L ? "Synthèse" : "Summary");
  autoTable(doc, { ...tableStyle, startY: y, body: kv(report.summary), theme: "grid", columnStyles: { 0: { fontStyle: "bold", cellWidth: 70 } } });

  y = section(L ? "Résultats par tronçon" : "Results by route");
  const statusCol = report.resultsHead.length - 1;
  autoTable(doc, {
    ...tableStyle,
    startY: y,
    head: [report.resultsHead.map(pdfSafe)],
    body: report.results.map((r) => r.map(pdfSafe)),
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === statusCol) {
        const s = res.routes[d.row.index]?.status;
        d.cell.styles.textColor = s === "compliant" ? [30, 140, 95] : s === "non_compliant" ? [200, 50, 65] : s === "to_verify" ? [190, 120, 20] : [110, 125, 140];
        d.cell.styles.fontStyle = "bold";
      }
    },
  });

  y = section(L ? "Nomenclature et coûts" : "Bill of materials & costs");
  autoTable(doc, { ...tableStyle, startY: y, head: [report.bomHead.map(pdfSafe)], body: report.bom.map((r) => r.map(pdfSafe)) });

  // per-route detail pages with a vector cross-section
  for (const rr of res.routes) {
    const sel = rr.sizing.selected;
    if (!sel || !rr.product) continue;
    doc.addPage();
    y = section(`${rr.route.name} · ${rr.route.zone}`, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(60, 75, 95);
    doc.text(pdfSafe(`${rr.product.manufacturer} · ${rr.product.range} · ${rr.product.material} · ${rr.lengthM.toFixed(1)} m`), M, y + 2);
    const boxY = y + 8;
    const boxH = 62;
    doc.setFillColor(246, 249, 252);
    doc.rect(M, boxY, W - 2 * M, boxH, "F");
    if (isConduit(rr.product.kind)) {
      const Di = rr.product.innerDiameterMm ?? 20;
      const s = (boxH - 12) / Di;
      const cx = W / 2;
      const cy = boxY + boxH / 2;
      doc.setDrawColor(120, 140, 160);
      doc.setLineWidth(0.5);
      doc.circle(cx, cy, (Di / 2) * s, "S");
      for (const c of sel.layout) {
        fill(FAM[c.family]);
        draw((c.outOfBounds ? ([200, 50, 65] as const) : ([60, 70, 80] as const)));
        doc.circle(cx + c.x * s, cy - c.y * s, (c.d / 2) * s, "FD");
      }
    } else {
      const Wu = rr.product.usableWidthMm ?? rr.product.widthMm ?? 100;
      const Hu = rr.product.usableHeightMm ?? rr.product.heightMm ?? 50;
      const top = sel.layout.reduce((m, c) => Math.max(m, c.y + c.d / 2), Hu);
      const s = Math.min((W - 2 * M - 30) / Wu, (boxH - 14) / top);
      const ox = (W - Wu * s) / 2;
      const floor = boxY + boxH - 6;
      doc.setDrawColor(120, 140, 160);
      doc.setLineWidth(0.7);
      doc.lines([[0, Hu * s], [Wu * s, 0], [0, -Hu * s]], ox, floor - Hu * s, [1, 1], "S");
      doc.setLineWidth(0.15);
      for (const c of sel.layout) {
        fill(FAM[c.family]);
        draw((c.outOfBounds ? ([200, 50, 65] as const) : ([60, 70, 80] as const)));
        doc.circle(ox + c.x * s, floor - c.y * s, Math.max(0.3, (c.d / 2) * s), "FD");
      }
      doc.setFontSize(7.5);
      doc.setTextColor(90, 105, 125);
      doc.text(`${Wu} x ${Hu} mm`, ox, floor + 4.5);
    }
    autoTable(doc, {
      ...tableStyle,
      startY: boxY + boxH + 6,
      head: [report.checksHead.slice(1).map(pdfSafe)],
      body: report.checks.filter((c) => c[0] === rr.route.name).map((c) => c.slice(1).map(pdfSafe)),
    });
    const logY = ((doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY ?? boxY) + 7;
    doc.setFont("courier", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(60, 75, 95);
    rr.sizing.log.forEach((line, i) => doc.text(pdfSafe(line), M, logY + i * 3.6));
  }

  doc.addPage();
  y = section(L ? "Hypothèses et règles de calcul" : "Assumptions & calculation rules", 20);
  autoTable(doc, { ...tableStyle, startY: y, body: kv(report.rules), theme: "grid", columnStyles: { 0: { fontStyle: "bold", cellWidth: 60 } } });
  y = section(L ? "Référentiels" : "Reference frameworks");
  autoTable(doc, { ...tableStyle, startY: y, head: [[L ? "Référence" : "Reference", "Edition", L ? "Domaine" : "Scope", L ? "Règle" : "Rule", L ? "Limites" : "Limits"]], body: report.references.map((r) => r.map(pdfSafe)) });
  if (report.issues.length) {
    y = section(L ? "Alertes et données manquantes" : "Warnings & missing data");
    autoTable(doc, { ...tableStyle, startY: y, body: report.issues.map((r) => r.map(pdfSafe)) });
  }

  // footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 135, 150);
    const lines = doc.splitTextToSize(pdfSafe(report.disclaimer), W - 2 * M - 20);
    doc.text(lines, M, H - 10);
    doc.text(`${i} / ${pages}`, W - M, H - 10, { align: "right" });
    doc.text(pdfSafe(`${p.name} · ${p.reference} · rev ${p.revision}`), M, H - 14);
  }
  doc.save(filename);
}
