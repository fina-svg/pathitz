"use client";

import { useMemo, useState } from "react";
import { Btn, Card, Status, useToast } from "@/components/app/ui";
import { productLabel, type ProjectResults } from "@/lib/compute";
import { fmt, useT, type Lang } from "@/lib/i18n";
import { toCSV } from "@/lib/io/csv";
import { buildDxf } from "@/lib/io/dxf";
import { downloadText, safeName } from "@/lib/io/download";
import { buildReport } from "@/lib/io/report";
import { buildProjectFile } from "@/lib/model";
import { useStore } from "@/lib/store";

export default function ReportsTab({ results }: { results: ProjectResults }) {
  const t = useT();
  const { current: p, library, lang, setPrice, audit } = useStore();
  const [rlang, setRlang] = useState<Lang>(lang);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast, node } = useToast();
  const report = useMemo(() => (p ? buildReport(p, results, rlang) : null), [p, results, rlang]);
  if (!p || !report) return null;
  const base = `${safeName(p.name)}_rev${p.revision}`;

  const run = async (k: string, fn: () => Promise<void> | void) => {
    setBusy(k);
    try {
      await fn();
      audit("export_" + k, base);
      toast(t("rep.done"));
    } catch (e) {
      console.error(e);
      toast(t("rep.failed"), "err");
    } finally {
      setBusy(null);
    }
  };

  const exportsList = [
    { k: "pdf", label: t("rep.pdf"), desc: t("rep.pdfDesc"), icon: "📄", fn: async () => (await import("@/lib/io/pdf")).exportPdf(report, p, results, `${base}.pdf`) },
    { k: "xlsx", label: t("rep.xlsx"), desc: t("rep.xlsxDesc"), icon: "📊", fn: async () => (await import("@/lib/io/xlsx")).exportXlsx(report, `${base}.xlsx`) },
    { k: "csv", label: t("rep.csv"), desc: t("rep.csvDesc"), icon: "🧾", fn: () => downloadText(toCSV([report.resultsHead, ...report.results]), `${base}_resultats.csv`, "text/csv") },
    { k: "dxf", label: t("rep.dxf"), desc: t("rep.dxfDesc"), icon: "📐", fn: () => downloadText(buildDxf(results, p.name), `${base}.dxf`, "application/dxf") },
    { k: "json", label: t("rep.json"), desc: t("rep.jsonDesc"), icon: "💾", fn: () => downloadText(JSON.stringify(buildProjectFile(p, library), null, 1), `${base}.pathitz.json`, "application/json") },
  ];

  return (
    <div className="page">
      <Card
        title={t("rep.exports")}
        actions={
          <div className="row">
            <span className="muted" style={{ fontSize: 12 }}>{t("rep.lang")}</span>
            <select className="in" style={{ width: 110 }} value={rlang} onChange={(e) => setRlang(e.target.value as Lang)}>
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </div>
        }
      >
        <div className="pad pgrid">
          {exportsList.map((e) => (
            <div key={e.k} className="pcard">
              <h4>{e.icon} {e.label}</h4>
              <span className="muted" style={{ fontSize: 12.5 }}>{e.desc}</span>
              <div><Btn variant="primary" size="sm" disabled={busy != null} onClick={() => run(e.k, e.fn)}>{busy === e.k ? "…" : t("common.export")}</Btn></div>
            </div>
          ))}
        </div>
        {(results.totals.nonCompliant > 0 || results.totals.toVerify > 0) && (
          <div className="pad" style={{ paddingTop: 0 }}>
            <div className="note">{t("rep.statusNote", { nok: results.totals.nonCompliant, ver: results.totals.toVerify })}</div>
          </div>
        )}
      </Card>

      <div className="kpis">
        {report.summary.map(([k, v]) => (
          <div key={k} className="kpi"><small>{k}</small><b style={{ fontSize: v.length > 14 ? 13 : 17 }}>{v}</b></div>
        ))}
      </div>

      <Card title={t("rep.bom")}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("lib.manufacturer")}</th><th>{t("siz.product")}</th><th>{t("des.length")}</th><th>{t("dash.routes")}</th>
                <th>{t("rep.unitPrice")} ({p.currency}/m)</th><th>{t("siz.cost")}</th>
              </tr>
            </thead>
            <tbody>
              {results.bom.map((b) => (
                <tr key={b.product.id}>
                  <td>{b.product.manufacturer}</td>
                  <td>{productLabel(b.product)}</td>
                  <td className="n">{fmt(b.lengthM)} m</td>
                  <td>{b.routes.join(", ")}</td>
                  <td style={{ width: 130 }}>
                    <input
                      className="in num"
                      defaultValue={b.unitPrice ?? ""}
                      placeholder={t("rep.priceMissing")}
                      onBlur={(e) => {
                        const v = Number(e.target.value.replace(",", "."));
                        if (e.target.value.trim() === "") setPrice({ productId: b.product.id, remove: true });
                        else if (Number.isFinite(v) && v >= 0) setPrice({ productId: b.product.id, unitPrice: v, currency: p.currency, supplier: "", updatedAt: new Date().toISOString() });
                      }}
                    />
                  </td>
                  <td className="n">{b.cost == null ? "—" : `${fmt(b.cost, 2)} ${p.currency}`}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={2}><b>{t("rep.total")}</b></td>
                <td className="n"><b>{fmt(results.totals.lengthM)} m</b></td>
                <td colSpan={2} />
                <td className="n"><b>{results.totals.cost == null ? t("rep.costIncomplete", { n: results.totals.missingPrices }) : `${fmt(results.totals.cost, 2)} ${p.currency}`}</b></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <Card title={t("rep.preview")}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr>{report.resultsHead.map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {report.results.map((r, i) => (
                <tr key={i}>
                  {r.slice(0, -1).map((c, j) => <td key={j} className={typeof c === "number" ? "n" : ""}>{c}</td>)}
                  <td><Status s={results.routes[i].status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pad"><div className="note">{report.disclaimer}</div></div>
      </Card>
      {node}
    </div>
  );
}
