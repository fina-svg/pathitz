"use client";

import { Fragment, useEffect, useState } from "react";
import { Card, Empty } from "@/components/app/ui";
import type { ProjectResults } from "@/lib/compute";
import { useT } from "@/lib/i18n";
import { listAudit, listRuns, useStore, type AuditEvent, type SizingRun } from "@/lib/store";

export default function JournalTab({ results }: { results: ProjectResults }) {
  const t = useT();
  const p = useStore((s) => s.current);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [runs, setRuns] = useState<SizingRun[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;
    listAudit(p.id).then(setAudit);
    listRuns(p.id).then(setRuns);
  }, [p?.id, p]);

  if (!p) return null;
  return (
    <div className="page">
      <Card title={t("jr.current")}>
        <div className="pad" style={{ display: "grid", gap: 10 }}>
          {results.routes.map((r) => (
            <details key={r.route.id}>
              <summary style={{ cursor: "pointer" }}><b className="mono">{r.route.name}</b> · {t("status." + r.status)}</summary>
              <div className="log" style={{ marginTop: 8 }}>{r.sizing.log.join("\n")}</div>
            </details>
          ))}
          {results.routes.length === 0 && <span className="muted">—</span>}
        </div>
      </Card>
      <Card title={`${t("jr.runs")} (${runs.length})`}>
        {runs.length === 0 ? (
          <Empty title={t("jr.noRuns")} />
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t("jr.date")}</th><th>{t("rep.engine")}</th><th>{t("proj.revision")}</th><th>{t("dash.routes")}</th><th /></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <Fragment key={r.id}>
                    <tr>
                      <td>{new Date(r.at).toLocaleString()}</td>
                      <td className="mono">v{r.engineVersion}</td>
                      <td className="n">{r.revision}</td>
                      <td className="n">{Array.isArray(r.results) ? r.results.length : "—"}</td>
                      <td><button className="b b-sm" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "−" : "+"}</button></td>
                    </tr>
                    {open === r.id && (
                      <tr>
                        <td colSpan={5}><div className="log" style={{ maxHeight: 300 }}>{JSON.stringify(r.results, null, 1)}</div></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title={`${t("jr.audit")} (${audit.length})`}>
        <div className="tbl-wrap" style={{ maxHeight: 360 }}>
          <table className="tbl">
            <thead><tr><th>{t("jr.date")}</th><th>{t("jr.action")}</th><th>{t("jr.detail")}</th></tr></thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id}><td>{new Date(a.at).toLocaleString()}</td><td>{t("audit." + a.action)}</td><td className="muted">{a.detail}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
