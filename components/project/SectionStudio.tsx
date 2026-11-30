"use client";

import { useEffect, useRef, useState } from "react";
import type { RouteResult } from "@/lib/compute";
import { isConduit } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { downloadBlob, downloadText, safeName } from "@/lib/io/download";
import type { ProjectCable } from "@/lib/model";
import { FAMILY_COLORS } from "./CablesTab";
import SectionView from "./SectionView";

/** Interactive live cable layout: zoom, pan, cable inspection, side view, fit check and PNG/SVG export. */
export default function SectionStudio({ rr, reservePct, cables }: { rr: RouteResult; reservePct: number; cables: ProjectCable[] }) {
  const t = useT();
  const svgRef = useRef<SVGSVGElement>(null);
  const [mode, setMode] = useState<"section" | "side">("section");
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const [sel, setSel] = useState<string | null>(null);
  const [check, setCheck] = useState(false);
  const drag = useRef<{ x: number; y: number; v: typeof view; moved: boolean } | null>(null);
  const lastMoved = useRef(false); // a drag must not count as a click on a cable
  const sz = rr.sizing.selected!;
  const p = rr.product!;
  const conduit = isConduit(p.kind);

  useEffect(() => {
    setView({ k: 1, tx: 0, ty: 0 });
    setSel(null);
    setCheck(false);
  }, [rr.route.id, mode]);

  // wheel zoom around the cursor (native listener so the page does not scroll)
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 640;
      const py = ((e.clientY - r.top) / r.height) * 360;
      const v = viewRef.current;
      const k = Math.max(0.5, Math.min(12, v.k * Math.exp(-e.deltaY * 0.0015)));
      setView({ k, tx: px - ((px - v.tx) * k) / v.k, ty: py - ((py - v.ty) * k) / v.k });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const zoom = (f: number) =>
    setView((v) => {
      const k = Math.max(0.5, Math.min(12, v.k * f));
      return { k, tx: 320 - ((320 - v.tx) * k) / v.k, ty: 180 - ((180 - v.ty) * k) / v.k };
    });

  const exportSvg = () => {
    const s = new XMLSerializer().serializeToString(svgRef.current!);
    downloadText(s, `${safeName(rr.route.name)}_${mode}.svg`, "image/svg+xml");
  };
  const exportPng = () => {
    const s = new XMLSerializer().serializeToString(svgRef.current!);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 1920;
      c.height = 1080;
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b && downloadBlob(b, `${safeName(rr.route.name)}_${mode}.png`), "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s);
  };

  const oob = sz.layout.filter((c) => c.outOfBounds);
  const failed = sz.checks.filter((c) => c.status === "fail");
  const picked = sel ? cables.find((c) => c.tag === sel) : null;
  const pickedLayout = sel ? sz.layout.find((c) => c.tag === sel) : null;
  const families = [...new Set(sz.layout.map((c) => c.family))];
  const maxD = sz.layout.reduce((m, c) => Math.max(m, c.d), 0);
  const area = sz.layout.reduce((a, c) => a + (Math.PI * c.d * c.d) / 4, 0);
  const dimLabel = conduit ? `Ø ${p.nominalDiameterMm} (int. ${fmt(p.innerDiameterMm)}) mm` : `${p.widthMm} × ${p.heightMm} mm`;

  return (
    <div className="studio2">
      <div className="studio2-bar">
        <b>{t("sec.live")}</b>
        <div className="seg">
          <button className={mode === "section" ? "on" : ""} onClick={() => setMode("section")}>{t("sec.cross")}</button>
          <button className={mode === "side" ? "on" : ""} onClick={() => setMode("side")} disabled={conduit}>{t("sec.side")}</button>
        </div>
        <span className="sp" />
        <button className={"b b-sm" + (check ? " b-primary" : "")} onClick={() => setCheck(!check)}>⛶ {t("sec.fitCheck")}</button>
        <button className="b b-sm b-ghost" onClick={exportPng}>⇩ PNG</button>
        <button className="b b-sm b-ghost" onClick={exportSvg}>⇩ SVG</button>
      </div>

      <div
        className="studio2-canvas"
        onPointerDown={(e) => {
          if ((e.target as Element).closest(".zoomctl")) return;
          drag.current = { x: e.clientX, y: e.clientY, v: view, moved: false };
          lastMoved.current = false;
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !svgRef.current) return;
          const r = svgRef.current.getBoundingClientRect();
          const dx = ((e.clientX - d.x) / r.width) * 640;
          const dy = ((e.clientY - d.y) / r.height) * 360;
          if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
          if (d.moved) setView({ ...d.v, tx: d.v.tx + dx, ty: d.v.ty + dy });
        }}
        onPointerUp={() => {
          lastMoved.current = drag.current?.moved ?? false;
          drag.current = null;
        }}
        onPointerLeave={() => (drag.current = null)}
      >
        <SectionView
          ref={svgRef}
          product={p}
          cand={sz}
          reservePct={reservePct}
          mode={mode}
          lengthM={rr.lengthM}
          view={view}
          selectedTag={sel}
          highlightOob
          onCable={(tag) => !lastMoved.current && setSel(tag)}
          labels={{ reserve: t("sec.reserveWord"), length: "L" }}
        />
        <div className="zoomctl">
          <button onClick={() => zoom(1.25)} title="+">+</button>
          <button onClick={() => zoom(0.8)} title="−">−</button>
          <button onClick={() => setView({ k: 1, tx: 0, ty: 0 })} title={t("des.fit")}>⤢</button>
        </div>
        <div className="zoompct">{Math.round(view.k * 100)} %</div>
        {picked || pickedLayout ? (
          <div className="inspect">
            <b className="mono">{sel}</b>
            <span>{picked?.name || "—"}</span>
            <span>
              Ø {fmt(pickedLayout?.d)} mm · {picked?.massKgPerM == null ? "— kg/m" : `${fmt(picked.massKgPerM, 2)} kg/m`}
            </span>
            <span>
              <span className="fam" style={{ background: FAMILY_COLORS[pickedLayout?.family ?? "other"] }} />
              {t("family." + (pickedLayout?.family ?? "other"))}
              {picked && !picked.verified ? ` · ${t("cab.unverified")}` : ""}
            </span>
            {pickedLayout?.outOfBounds && <span style={{ color: "var(--bad)" }}>✕ {t("sec.outOfBounds")}</span>}
          </div>
        ) : null}
        {check && (
          <div className={"fitres " + (oob.length || failed.length ? "bad" : "ok")}>
            {oob.length === 0 && failed.length === 0
              ? `✓ ${t("sec.fitOk")}`
              : `✕ ${[oob.length ? `${t("sec.outOfBounds")} : ${oob.map((c) => c.tag).join(", ")}` : "", failed.map((c) => t("check." + c.id)).join(", ")].filter(Boolean).join(" · ")}`}
          </div>
        )}
      </div>

      <div className="studio2-foot">
        <div className="legend">
          {families.map((f) => (
            <span key={f}><span className="fam" style={{ background: FAMILY_COLORS[f] }} />{t("family." + f)}</span>
          ))}
        </div>
        <span className="muted">{t("sec.hint2d")}</span>
      </div>
      <div className="studio2-info">
        <span>{t("sec.containment")} <b>{dimLabel}</b></span>
        <span>{t("dash.cables")} <b>{sz.layout.length}</b></span>
        <span>{t("sec.largest")} <b>{fmt(maxD)} mm</b></span>
        <span>{t("sec.layersUsed")} <b>{sz.layers}</b></span>
        <span>{t("sec.cableArea")} <b>{fmt(area, 0)} mm²</b></span>
        <span>{t("siz.fill")} <b>{fmt(sz.fillPct)} %</b></span>
        <span>{t("siz.reserve")} <b>{fmt(sz.reservePct)} %</b></span>
      </div>
    </div>
  );
}
