"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Btn, Card, Empty, Field, NumIn, Status, TextIn } from "@/components/app/ui";
import { productLabel, type ProjectResults } from "@/lib/compute";
import { ALL_KINDS, FAMILIES, isConduit, productSize, type ContainmentKind } from "@/lib/engine";
import { useT } from "@/lib/i18n";
import { routeRules, type Route } from "@/lib/model";
import { useStore } from "@/lib/store";
import { AddFromLibrary, FAMILY_COLORS } from "./CablesTab";
import SectionStudio from "./SectionStudio";
import { CheckList } from "./SizingTab";

const View3D = dynamic(() => import("./View3D"), { ssr: false });
const RESERVES = [0, 10, 20, 25, 30, 50];

export default function SectionTab({ results }: { results: ProjectResults }) {
  const t = useT();
  const { current: p, update, library } = useStore();
  const [selId, setSelId] = useState<string | null>(results.routes[0]?.route.id ?? null);
  const [frame, setFrame] = useState<"route" | "all">("route");
  const [adding, setAdding] = useState(false);
  const [sizeMode, setSizeMode] = useState<"auto" | "library">("auto");
  if (!p) return null;
  const rr = results.routes.find((r) => r.route.id === selId) ?? results.routes[0];
  if (!rr) return <div className="page"><Card><Empty title={t("des.noRoutes")} /></Card></div>;
  const r = rr.route;
  const sel = rr.sizing.selected;
  const rules = routeRules(p, r);
  const set = (patch: Partial<Route>) => update((x) => ({ ...x, routes: x.routes.map((y) => (y.id === r.id ? { ...y, ...patch } : y)) }));
  const assigned = p.cables.filter((c) => r.cableIds.includes(c.id));
  const free = p.cables.filter((c) => !r.cableIds.includes(c.id));
  const products = library.products.filter((x) => x.kind === r.kind).sort((a, b) => productSize(a) - productSize(b));
  const mode = r.forcedProductId ? "library" : sizeMode;
  const conduit = isConduit(r.kind);

  return (
    <div className="page">
      <div className="section-layout">
        {/* inputs */}
        <Card title={t("sec.inputs")} actions={<span className="mono muted">{r.name}</span>}>
          <div className="pad inputs">
            <div className="grp-t">{t("des.route")}</div>
            <Field label={t("siz.route")}>
              <select className="in" value={r.id} onChange={(e) => setSelId(e.target.value)}>
                {results.routes.map((x) => <option key={x.route.id} value={x.route.id}>{x.route.name} · {t("kind." + x.route.kind)}</option>)}
              </select>
            </Field>
            <Field label={t("common.name")}><TextIn value={r.name} onChange={(v) => set({ name: v })} /></Field>
            <Field label={t("des.kind")}>
              <select className="in" value={r.kind} onChange={(e) => set({ kind: e.target.value as ContainmentKind, forcedProductId: null })}>
                {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
              </select>
            </Field>
            <div className="two">
              <Field label={t("des.length") + " (m)"} hint={r.lengthOverrideM == null ? t("des.drawn") : undefined}>
                <NumIn value={r.lengthOverrideM ?? Math.round(rr.lengthM * 100) / 100} onChange={(v) => set({ lengthOverrideM: v })} />
              </Field>
              <Field label={t("des.level") + " (m)"}><NumIn value={r.level} onChange={(v) => set({ level: v ?? 0 })} /></Field>
            </div>

            <div className="grp-t">{t("sec.reserveChoice")}</div>
            {conduit ? (
              <span className="muted" style={{ fontSize: 12 }}>{t("sec.conduitReserve", { v: p.rules.conduitReservePct })}</span>
            ) : (
              <>
                <div className="seg wrap">
                  <button className={r.reservePct == null ? "on" : ""} onClick={() => set({ reservePct: null })}>{t("des.project")} ({p.rules.reservePct} %)</button>
                  {RESERVES.map((v) => (
                    <button key={v} className={r.reservePct === v ? "on" : ""} onClick={() => set({ reservePct: v })}>{v} %</button>
                  ))}
                </div>
                <Field label={t("sec.customReserve")}><NumIn value={r.reservePct} onChange={(v) => set({ reservePct: v == null ? null : Math.max(0, Math.min(90, v)) })} /></Field>
                <div className="grp-t">{t("rules.maxLayers")}</div>
                <div className="seg">
                  <button className={r.maxLayers == null ? "on" : ""} onClick={() => set({ maxLayers: null })}>{t("des.project")} ({p.rules.maxLayers})</button>
                  {[1, 2, 3].map((v) => <button key={v} className={r.maxLayers === v ? "on" : ""} onClick={() => set({ maxLayers: v })}>{v}</button>)}
                </div>
              </>
            )}

            <div className="grp-t">{t("sec.size")}</div>
            <div className="seg">
              <button className={mode === "auto" ? "on" : ""} onClick={() => { setSizeMode("auto"); set({ forcedProductId: null }); }}>{t("sec.auto")}</button>
              <button className={mode === "library" ? "on" : ""} onClick={() => setSizeMode("library")}>{t("nav.library")}</button>
            </div>
            {mode === "library" && (
              <select className="in" value={r.forcedProductId ?? ""} onChange={(e) => set({ forcedProductId: e.target.value || null })}>
                <option value="">—</option>
                {products.map((x) => <option key={x.id} value={x.id}>{x.manufacturer} · {productLabel(x)}</option>)}
              </select>
            )}
            {sel && rr.product && <div className="muted" style={{ fontSize: 12 }}>→ {rr.product.manufacturer} · {productLabel(rr.product)} <Status s={rr.status} /></div>}

            <div className="grp-t row" style={{ justifyContent: "space-between" }}>
              <span>{t("des.assigned")} ({assigned.length})</span>
              <Btn size="sm" variant="primary" onClick={() => setAdding(true)}>+ {t("sec.addCable")}</Btn>
            </div>
            {free.length > 0 && (
              <select className="in" value="" onChange={(e) => e.target.value && set({ cableIds: [...r.cableIds, e.target.value] })}>
                <option value="">{t("sec.assignExisting")} ({free.length})</option>
                {free.map((c) => <option key={c.id} value={c.id}>{c.tag} · {c.name} · Ø {c.diameterMm ?? "?"}</option>)}
              </select>
            )}
            <div className="assigned">
              {assigned.map((c) => (
                <label key={c.id} style={{ cursor: "default" }}>
                  <span className="fam" style={{ background: FAMILY_COLORS[c.family] }} />
                  <span className="mono">{c.tag}</span>
                  <span className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                  <span className="muted" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>{c.diameterMm == null ? "Ø ?" : `Ø ${c.diameterMm}`}</span>
                  <button className="b b-sm b-ghost" title={t("common.delete")} onClick={() => set({ cableIds: r.cableIds.filter((x) => x !== c.id) })}>×</button>
                </label>
              ))}
              {assigned.length === 0 && <div className="muted" style={{ padding: 10, fontSize: 12 }}>{t("siz.noCables")}</div>}
            </div>
          </div>
        </Card>

        {/* live 2D layout */}
        <Card className="studio-card">
          {sel && rr.product ? (
            <SectionStudio rr={rr} reservePct={conduit ? 0 : rules.reservePct} cables={assigned} />
          ) : (
            <Empty title={r.cableIds.length ? t("issue.no_admissible") : t("siz.noCables")}>
              {r.cableIds.length > 0 && <span className="muted">{rr.sizing.issues.filter((i) => i.level === "error").map((i) => t("issue." + i.code) + (i.tag ? ` ${i.tag}` : "")).slice(0, 4).join(" · ")}</span>}
            </Empty>
          )}
        </Card>
      </div>

      {/* 3D */}
      <Card
        title={t("sec.view3d")}
        actions={
          <>
            <span className="muted" style={{ fontSize: 12 }}>{t("sec.geoAid")}</span>
            <Btn size="sm" variant={frame === "all" ? "primary" : "default"} onClick={() => setFrame("all")}>{t("sec.overview")}</Btn>
            <Btn size="sm" variant={frame === "route" ? "primary" : "default"} onClick={() => setFrame("route")}>{t("sec.focus")}</Btn>
          </>
        }
      >
        <div className="pad">
          <div className="view3d">
            <View3D routes={results.routes} selectedId={r.id} onSelect={(id) => { setSelId(id); setFrame("route"); }} frame={frame} />
            <div className="hint">{t("sec.hint3d")}</div>
          </div>
          <div className="legend" style={{ marginTop: 10 }}>
            {FAMILIES.map((f) => <span key={f}><span className="fam" style={{ background: FAMILY_COLORS[f] }} />{t("family." + f)}</span>)}
          </div>
        </div>
      </Card>

      <Card title={`${t("siz.checks")} · ${r.name}`}>
        <div className="pad">{sel ? <CheckList checks={sel.checks} /> : <span className="muted">—</span>}</div>
      </Card>
      {adding && <AddFromLibrary routeId={r.id} onClose={() => setAdding(false)} />}
    </div>
  );
}
