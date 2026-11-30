"use client";

import { Card } from "@/components/app/ui";
import { ENGINE_VERSION, PROFILES } from "@/lib/engine";
import { useT } from "@/lib/i18n";

export default function MethodPage() {
  const t = useT();
  const steps = [1, 2, 3, 4, 5];
  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("nav.method")}</h1>
          <div className="crumb">{t("m.sub", { v: ENGINE_VERSION })}</div>
        </div>
      </div>
      <div className="page" style={{ maxWidth: 1100 }}>
        <div className="note">{t("m.scope")}</div>
        {steps.map((i) => (
          <Card key={i} title={`${i}. ${t(`m.s${i}.title`)}`}>
            <div className="pad" style={{ display: "grid", gap: 10 }}>
              <p style={{ margin: 0 }}>{t(`m.s${i}.text`)}</p>
              <div className="log">{t(`m.s${i}.formula`)}</div>
            </div>
          </Card>
        ))}
        <Card title={t("m.status.title")}>
          <div className="pad" style={{ display: "grid", gap: 8 }}>
            {["compliant", "to_verify", "non_compliant", "na"].map((s) => (
              <div key={s} className="row">
                <span className={"st st-" + s}>{t("status." + s)}</span>
                <span className="muted">{t("m.status." + s)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title={t("m.profiles")}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t("proj.profile")}</th><th>{t("ref.code")}</th><th>{t("ref.edition")}</th><th>{t("ref.scope")}</th><th>{t("ref.rule")}</th><th>{t("ref.limits")}</th></tr></thead>
              <tbody>
                {PROFILES.flatMap((p) =>
                  p.references.map((r, i) => (
                    <tr key={p.id + r.code}>
                      <td>{i === 0 ? <b>{p.name}</b> : ""}</td>
                      <td className="mono">{r.code}</td>
                      <td>{r.edition}</td>
                      <td>{r.scope}</td>
                      <td>{r.rule}</td>
                      <td className="muted">{r.limits}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="pad"><div className="note">{t("ov.refNote")}</div></div>
        </Card>
        <Card title={t("m.limits.title")}>
          <div className="pad"><ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>{[1, 2, 3, 4, 5].map((i) => <li key={i}>{t(`m.limits.${i}`)}</li>)}</ul></div>
        </Card>
      </div>
    </>
  );
}
