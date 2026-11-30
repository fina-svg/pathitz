"use client";

import { Btn, Card, Field, NumIn, Sel, TextIn } from "@/components/app/ui";
import type { ProjectResults } from "@/lib/compute";
import { defaultRules, getProfile, PROFILES, type SizingRules } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const CURRENCIES = ["EUR", "USD", "MGA", "GBP", "CHF", "XOF", "MAD", "CAD"];

export default function Overview({ results }: { results: ProjectResults }) {
  const t = useT();
  const { current: p, update } = useStore();
  if (!p) return null;
  const set = <K extends keyof typeof p>(k: K, v: (typeof p)[K]) => update((x) => ({ ...x, [k]: v }));
  const setRule = <K extends keyof SizingRules>(k: K, v: SizingRules[K]) => update((x) => ({ ...x, rules: { ...x.rules, [k]: v } }));
  const r = p.rules;
  const profile = getProfile(p.profileId);
  const tot = results.totals;

  return (
    <div className="page">
      <div className="kpis">
        <div className="kpi"><small>{t("dash.cables")}</small><b>{p.cables.length}</b></div>
        <div className="kpi"><small>{t("dash.routes")}</small><b>{p.routes.length}</b></div>
        <div className="kpi"><small>{t("ov.totalLength")}</small><b>{fmt(tot.lengthM)} m</b></div>
        <div className="kpi"><small>{t("ov.cableMass")}</small><b>{fmt(tot.cableLoadKg, 0)} kg</b></div>
        <div className="kpi"><small>{t("ov.cost")}</small><b>{tot.cost == null ? "—" : `${fmt(tot.cost, 0)} ${p.currency}`}</b></div>
        <div className="kpi"><small>{t("ov.unassigned")}</small><b>{results.unassignedCables}</b></div>
      </div>

      <Card title={t("ov.info")}>
        <div className="pad form-grid">
          <Field label={t("proj.name")}><TextIn value={p.name} onChange={(v) => set("name", v)} /></Field>
          <Field label={t("proj.client")}><TextIn value={p.client} onChange={(v) => set("client", v)} /></Field>
          <Field label={t("proj.site")}><TextIn value={p.site} onChange={(v) => set("site", v)} /></Field>
          <Field label={t("proj.reference")}><TextIn value={p.reference} onChange={(v) => set("reference", v)} /></Field>
          <Field label={t("proj.author")}><TextIn value={p.author} onChange={(v) => set("author", v)} /></Field>
          <Field label={t("proj.currency")}>
            <Sel value={p.currency} onChange={(v) => set("currency", v)} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          </Field>
          <Field label={t("proj.revision")}><NumIn value={p.revision} onChange={(v) => set("revision", v ?? 1)} /></Field>
          <Field label={t("proj.units")}><input className="in" value="mm · m · kg/m" disabled /></Field>
        </div>
        <div className="pad" style={{ paddingTop: 0 }}>
          <Field label={t("proj.zones")} hint={t("proj.zonesHint")}>
            <TextIn value={p.zones.join(", ")} onChange={(v) => set("zones", v.split(",").map((s) => s.trim()).filter(Boolean))} />
          </Field>
          <div style={{ height: 12 }} />
          <Field label={t("proj.notes")}>
            <textarea className="in" value={p.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card
        title={t("ov.rules")}
        actions={
          <Btn size="sm" onClick={() => update((x) => ({ ...x, rules: defaultRules(x.profileId) }))}>
            {t("ov.resetRules")}
          </Btn>
        }
      >
        <div className="pad" style={{ display: "grid", gap: 14 }}>
          <Field label={t("proj.profile")}>
            <Sel value={p.profileId} onChange={(v) => update((x) => ({ ...x, profileId: v, rules: defaultRules(v) }))} options={PROFILES.map((x) => ({ value: x.id, label: x.name }))} />
          </Field>
          <div className="form-grid">
            <Field label={t("rules.reserve")} hint="%"><NumIn value={r.reservePct} onChange={(v) => setRule("reservePct", v ?? 0)} /></Field>
            <Field label={t("rules.maxLayers")}><NumIn value={r.maxLayers} onChange={(v) => setRule("maxLayers", Math.max(1, Math.round(v ?? 1)))} /></Field>
            <Field label={t("rules.spacing")} hint="mm"><NumIn value={r.spacingMm} onChange={(v) => setRule("spacingMm", Math.max(0, v ?? 0))} /></Field>
            <Field label={t("rules.trayFill")} hint={t("rules.emptyNa")}><NumIn value={r.trayFillLimitPct} onChange={(v) => setRule("trayFillLimitPct", v)} /></Field>
            <Field label={t("rules.trunkingFill")} hint={t("rules.emptyNa")}><NumIn value={r.trunkingFillLimitPct} onChange={(v) => setRule("trunkingFillLimitPct", v)} /></Field>
            <Field label={t("rules.conduitOne")} hint="%"><NumIn value={r.conduitFill.one} onChange={(v) => setRule("conduitFill", { ...r.conduitFill, one: v ?? 0 })} /></Field>
            <Field label={t("rules.conduitTwo")} hint="%"><NumIn value={r.conduitFill.two} onChange={(v) => setRule("conduitFill", { ...r.conduitFill, two: v ?? 0 })} /></Field>
            <Field label={t("rules.conduitMore")} hint="%"><NumIn value={r.conduitFill.more} onChange={(v) => setRule("conduitFill", { ...r.conduitFill, more: v ?? 0 })} /></Field>
            <Field label={t("rules.conduitReserve")} hint="%"><NumIn value={r.conduitReservePct} onChange={(v) => setRule("conduitReservePct", v ?? 0)} /></Field>
            <Field label={t("rules.supportSpacing")} hint="m"><NumIn value={r.supportSpacingM} onChange={(v) => setRule("supportSpacingM", v)} /></Field>
          </div>
          <label className="chk">
            <input type="checkbox" checked={r.mechanicalCheck} onChange={(e) => setRule("mechanicalCheck", e.target.checked)} />
            {t("rules.mechanical")}
          </label>
        </div>
      </Card>

      <Card title={t("ov.references")}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("ref.code")}</th>
                <th>{t("ref.edition")}</th>
                <th>{t("ref.country")}</th>
                <th>{t("ref.scope")}</th>
                <th>{t("ref.rule")}</th>
                <th>{t("ref.limits")}</th>
              </tr>
            </thead>
            <tbody>
              {profile.references.map((ref) => (
                <tr key={ref.code}>
                  <td className="mono">{ref.code}</td>
                  <td>{ref.edition}</td>
                  <td>{ref.country}</td>
                  <td>{ref.scope}</td>
                  <td>{ref.rule}</td>
                  <td className="muted">{ref.limits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pad">
          <div className="note">{t("ov.refNote")}</div>
        </div>
      </Card>
    </div>
  );
}
