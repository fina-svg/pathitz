"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import { Btn, Field, NumIn, Status, TextIn } from "@/components/app/ui";
import { productLabel, type ProjectResults, type RouteResult } from "@/lib/compute";
import { ALL_KINDS, isConduit, productSize, type ContainmentKind } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { newRoute, routeLength, type Route } from "@/lib/model";
import { useStore } from "@/lib/store";
import { FAMILY_COLORS } from "./CablesTab";
import SectionView from "./SectionView";

type Tool = "select" | "draw" | "pan";
type Pt = { x: number; y: number };
const SNAP = 0.5;
const STATUS_COLOR: Record<string, string> = { compliant: "#2ec58f", to_verify: "#f0a531", non_compliant: "#ef5d6c", empty: "#7f93a8" };

const snap = (v: number) => Math.round(v / SNAP) * SNAP;

function distToSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export default function Designer({ results }: { results: ProjectResults }) {
  const t = useT();
  const { current: p, update, library } = useStore();
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [view, setView] = useState({ ox: 80, oy: 120, s: 28 }); // screen = world * s + o (px per metre)
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<string[]>([]);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [drawStart, setDrawStart] = useState<Pt | null>(null);
  const [box, setBox] = useState<{ a: Pt; b: Pt } | null>(null);
  const [dropOver, setDropOver] = useState<string | null>(null);
  const [cabSel, setCabSel] = useState<string[]>([]);
  const [cabQ, setCabQ] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const drag = useRef<null | { mode: "pan" | "move" | "end1" | "end2" | "box"; start: Pt; screen: Pt; view: typeof view; committed: boolean; routes?: Route[] }>(null);
  const spaceDown = useRef(false);

  const byId = useMemo(() => new Map(results.routes.map((r) => [r.route.id, r])), [results.routes]);

  useEffect(() => {
    const el = svgRef.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toWorld = useCallback((sx: number, sy: number): Pt => ({ x: (sx - view.ox) / view.s, y: (sy - view.oy) / view.s }), [view]);
  const toScreen = (w: Pt): Pt => ({ x: w.x * view.s + view.ox, y: w.y * view.s + view.oy });
  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const endpoints = useMemo(() => (p ? p.routes.flatMap((r) => [{ x: r.x1, y: r.y1 }, { x: r.x2, y: r.y2 }]) : []), [p]);
  const snapPoint = useCallback(
    (w: Pt, from?: Pt | null, ortho?: boolean): Pt => {
      const near = endpoints.find((e) => Math.hypot(e.x - w.x, e.y - w.y) * view.s < 10);
      if (near) return near;
      let q = { x: snap(w.x), y: snap(w.y) };
      if (from && ortho) q = Math.abs(q.x - from.x) > Math.abs(q.y - from.y) ? { x: q.x, y: from.y } : { x: from.x, y: q.y };
      return q;
    },
    [endpoints, view.s]
  );

  const hitRoute = useCallback(
    (w: Pt): RouteResult | null => {
      if (!p) return null;
      let best: RouteResult | null = null;
      let bd = Infinity;
      for (const rr of results.routes) {
        const r = p.routes.find((x) => x.id === rr.route.id) ?? rr.route;
        const d = distToSeg(w, { x: r.x1, y: r.y1 }, { x: r.x2, y: r.y2 }) * view.s;
        const tol = Math.max(8, strokeFor(rr) / 2 + 3);
        if (d < tol && d < bd) {
          bd = d;
          best = rr;
        }
      }
      return best;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p, results.routes, view.s]
  );

  function strokeFor(rr: RouteResult) {
    const prod = rr.product;
    const wmm = prod ? (isConduit(prod.kind) ? prod.nominalDiameterMm ?? 20 : prod.widthMm ?? 100) : 100;
    return Math.max(4, Math.min(40, (wmm / 1000) * view.s));
  }

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      if (e.key === " ") spaceDown.current = true;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === "a" && p) {
          e.preventDefault();
          setSel(p.routes.map((r) => r.id));
        }
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "v") setTool("select");
      else if (k === "d" || k === "l") setTool("draw");
      else if (k === "h") setTool("pan");
      else if (k === "f") fit();
      else if (e.key === "Escape") {
        setDrawStart(null);
        setSel([]);
      } else if ((e.key === "Delete" || e.key === "Backspace") && sel.length) {
        update((x) => ({ ...x, routes: x.routes.filter((r) => !sel.includes(r.id)) }));
        setSel([]);
      }
    };
    const onUp = (e: KeyboardEvent) => e.key === " " && (spaceDown.current = false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onUp);
    };
  });

  const fit = useCallback(() => {
    if (!p || p.routes.length === 0) return setView({ ox: 80, oy: 120, s: 28 });
    const xs = p.routes.flatMap((r) => [r.x1, r.x2]);
    const ys = p.routes.flatMap((r) => [r.y1, r.y2]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.max(4, Math.min(120, Math.min((size.w - 120) / Math.max(1, maxX - minX), (size.h - 120) / Math.max(1, maxY - minY))));
    setView({ s, ox: size.w / 2 - ((minX + maxX) / 2) * s, oy: size.h / 2 - ((minY + maxY) / 2) * s });
  }, [p, size]);

  const didFit = useRef(false);
  useEffect(() => {
    if (!didFit.current && size.w > 100 && p && p.routes.length) {
      didFit.current = true;
      fit();
    }
  }, [size, p, fit]);

  // Native non-passive wheel listener so zooming never scrolls the page.
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    e.preventDefault();
    const m = local(e);
    const f = Math.exp(-e.deltaY * 0.0015);
    const s = Math.max(2, Math.min(400, view.s * f));
    const w = toWorld(m.x, m.y);
    setView({ s, ox: m.x - w.x * s, oy: m.y - w.y * s });
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => wheelRef.current(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, [p?.id]);

  if (!p) return null;

  const onDown = (e: RPE<SVGSVGElement>) => {
    svgRef.current?.setPointerCapture?.(e.pointerId);
    const m = local(e);
    const w = toWorld(m.x, m.y);
    if (e.button === 1 || e.button === 2 || tool === "pan" || spaceDown.current) {
      drag.current = { mode: "pan", start: w, screen: m, view, committed: false };
      return;
    }
    if (tool === "draw") {
      const q = snapPoint(w, drawStart, e.shiftKey);
      if (!drawStart) setDrawStart(q);
      else if (q.x !== drawStart.x || q.y !== drawStart.y) {
        const kind = (sel.length === 1 && p.routes.find((r) => r.id === sel[0])?.kind) || "perforated_tray";
        const created = newRoute(p, drawStart.x, drawStart.y, q.x, q.y, kind);
        update((x) => ({ ...x, routes: [...x.routes, created] }));
        setSel([created.id]);
        setDrawStart(q); // continue the chain from this point
      }
      return;
    }
    // select tool
    const handle = sel.length === 1 ? p.routes.find((r) => r.id === sel[0]) : undefined;
    if (handle) {
      if (Math.hypot(handle.x1 - w.x, handle.y1 - w.y) * view.s < 9) {
        drag.current = { mode: "end1", start: w, screen: m, view, committed: false };
        return;
      }
      if (Math.hypot(handle.x2 - w.x, handle.y2 - w.y) * view.s < 9) {
        drag.current = { mode: "end2", start: w, screen: m, view, committed: false };
        return;
      }
    }
    const hit = hitRoute(w);
    if (hit) {
      const id = hit.route.id;
      let next = sel;
      if (e.shiftKey) next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
      else if (!sel.includes(id)) next = [id];
      setSel(next);
      drag.current = { mode: "move", start: w, screen: m, view, committed: false, routes: p.routes.filter((r) => next.includes(r.id)) };
    } else {
      if (!e.shiftKey) setSel([]);
      drag.current = { mode: "box", start: w, screen: m, view, committed: false };
      setBox({ a: w, b: w });
    }
  };

  const onMove = (e: RPE<SVGSVGElement>) => {
    const m = local(e);
    const w = toWorld(m.x, m.y);
    setCursor(tool === "draw" ? snapPoint(w, drawStart, e.shiftKey) : w);
    const d = drag.current;
    if (!d) return;
    if (d.mode === "pan") {
      setView({ ...d.view, ox: d.view.ox + (m.x - d.screen.x), oy: d.view.oy + (m.y - d.screen.y) });
      return;
    }
    if (d.mode === "box") {
      setBox({ a: d.start, b: w });
      return;
    }
    const commit = !d.committed;
    if (commit) {
      if (Math.hypot(m.x - d.screen.x, m.y - d.screen.y) < 3) return;
      d.committed = true;
      update((x) => x); // snapshot for undo
    }
    if (d.mode === "move" && d.routes) {
      const dx = snap(w.x - d.start.x);
      const dy = snap(w.y - d.start.y);
      const orig = new Map(d.routes.map((r) => [r.id, r]));
      update((x) => ({ ...x, routes: x.routes.map((r) => (orig.has(r.id) ? { ...r, x1: orig.get(r.id)!.x1 + dx, y1: orig.get(r.id)!.y1 + dy, x2: orig.get(r.id)!.x2 + dx, y2: orig.get(r.id)!.y2 + dy } : r)) }), { history: false });
    } else if (d.mode === "end1" || d.mode === "end2") {
      const q = snapPoint(w, null, false);
      update((x) => ({ ...x, routes: x.routes.map((r) => (r.id === sel[0] ? (d.mode === "end1" ? { ...r, x1: q.x, y1: q.y } : { ...r, x2: q.x, y2: q.y }) : r)) }), { history: false });
    }
  };

  const onUp = (e: RPE<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (d?.mode === "box" && box) {
      const [x0, x1] = [Math.min(box.a.x, box.b.x), Math.max(box.a.x, box.b.x)];
      const [y0, y1] = [Math.min(box.a.y, box.b.y), Math.max(box.a.y, box.b.y)];
      if ((x1 - x0) * view.s > 4 || (y1 - y0) * view.s > 4) {
        const inside = p.routes.filter((r) => [r.x1, r.x2].every((x) => x >= x0 && x <= x1) && [r.y1, r.y2].every((y) => y >= y0 && y <= y1)).map((r) => r.id);
        setSel(e.shiftKey ? [...new Set([...sel, ...inside])] : inside);
      }
      setBox(null);
    }
  };

  // cable drag & drop
  const assign = (routeId: string, ids: string[]) => {
    update((x) => ({ ...x, routes: x.routes.map((r) => (r.id === routeId ? { ...r, cableIds: [...new Set([...r.cableIds, ...ids])] } : r)) }));
  };
  const onDragOverCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    const m = local(e);
    setDropOver(hitRoute(toWorld(m.x, m.y))?.route.id ?? null);
  };
  const onDropCanvas = (e: React.DragEvent) => {
    e.preventDefault();
    const ids = (e.dataTransfer.getData("text/pathitz-cables") || "").split(",").filter(Boolean);
    const m = local(e);
    const hit = hitRoute(toWorld(m.x, m.y));
    setDropOver(null);
    if (hit && ids.length) {
      assign(hit.route.id, ids);
      setSel([hit.route.id]);
    }
  };

  const usedCount = new Map<string, number>();
  p.routes.forEach((r) => r.cableIds.forEach((id) => usedCount.set(id, (usedCount.get(id) ?? 0) + 1)));
  const cabList = p.cables.filter((c) => (!onlyFree || !usedCount.get(c.id)) && (!cabQ || (c.tag + " " + c.name).toLowerCase().includes(cabQ.toLowerCase())));

  // grid
  const minor = view.s >= 14 ? 1 : view.s >= 4 ? 5 : 10;
  const major = minor * 5;
  const selRoute = sel.length === 1 ? p.routes.find((r) => r.id === sel[0]) ?? null : null;
  const selRes = selRoute ? byId.get(selRoute.id) : undefined;

  return (
    <div className="studio">
      {/* cable palette */}
      <div className="pane left">
        <h4>
          {t("des.cables")} <span className="mono">{p.cables.length}</span>
        </h4>
        <div style={{ padding: "0 14px 8px", display: "grid", gap: 6 }}>
          <input className="in" placeholder={t("common.search")} value={cabQ} onChange={(e) => setCabQ(e.target.value)} />
          <label className="chk" style={{ fontSize: 12 }}>
            <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
            {t("des.onlyFree")}
          </label>
          <small className="muted">{t("des.dragHint")}</small>
        </div>
        {cabList.map((c) => (
          <div
            key={c.id}
            className={"cab-item" + (usedCount.get(c.id) ? " used" : "")}
            draggable
            style={cabSel.includes(c.id) ? { background: "rgba(90,168,232,.14)" } : undefined}
            onClick={(e) => setCabSel(e.shiftKey || e.ctrlKey ? (cabSel.includes(c.id) ? cabSel.filter((x) => x !== c.id) : [...cabSel, c.id]) : [c.id])}
            onDragStart={(e) => {
              const ids = cabSel.includes(c.id) ? cabSel : [c.id];
              e.dataTransfer.setData("text/pathitz-cables", ids.join(","));
              e.dataTransfer.effectAllowed = "copy";
            }}
          >
            <span className="fam" style={{ background: FAMILY_COLORS[c.family] }} />
            <b className="mono" style={{ fontWeight: 600 }}>{c.tag}</b>
            <span className="muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 90 }}>{c.name}</span>
            <span className="d" style={c.diameterMm == null ? { color: "var(--bad)" } : undefined}>{c.diameterMm == null ? "Ø ?" : `Ø${c.diameterMm}`}</span>
          </div>
        ))}
      </div>

      {/* canvas */}
      <div className="canvas-wrap" onDragOver={onDragOverCanvas} onDragLeave={() => setDropOver(null)} onDrop={onDropCanvas}>
        <div className="toolbar">
          <button className={tool === "select" ? "on" : ""} onClick={() => setTool("select")} title="V">⬚ {t("des.select")}</button>
          <button className={tool === "draw" ? "on" : ""} onClick={() => { setTool("draw"); setDrawStart(null); }} title="D">✎ {t("des.draw")}</button>
          <button className={tool === "pan" ? "on" : ""} onClick={() => setTool("pan")} title="H">✋ {t("des.pan")}</button>
          <span className="sep" />
          <button onClick={() => setView({ ...view, s: Math.min(400, view.s * 1.25), ox: size.w / 2 - (size.w / 2 - view.ox) * 1.25, oy: size.h / 2 - (size.h / 2 - view.oy) * 1.25 })} title="+">＋</button>
          <button onClick={() => setView({ ...view, s: Math.max(2, view.s / 1.25), ox: size.w / 2 - (size.w / 2 - view.ox) / 1.25, oy: size.h / 2 - (size.h / 2 - view.oy) / 1.25 })} title="−">－</button>
          <button onClick={fit} title="F">⤢ {t("des.fit")}</button>
          <span className="sep" />
          <button disabled={!sel.length} onClick={() => { update((x) => ({ ...x, routes: x.routes.filter((r) => !sel.includes(r.id)) })); setSel([]); }} title="Del">🗑</button>
        </div>
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={() => setCursor(null)}
          onContextMenu={(e) => { e.preventDefault(); setDrawStart(null); }}
          onDoubleClick={() => setDrawStart(null)}
          style={{ cursor: tool === "draw" ? "crosshair" : tool === "pan" ? "grab" : "default" }}
        >
          <defs>
            <pattern id="gmin" width={minor * view.s} height={minor * view.s} patternUnits="userSpaceOnUse" x={view.ox % (minor * view.s)} y={view.oy % (minor * view.s)}>
              <path d={`M${minor * view.s} 0H0V${minor * view.s}`} fill="none" stroke="var(--grid)" />
            </pattern>
            <pattern id="gmaj" width={major * view.s} height={major * view.s} patternUnits="userSpaceOnUse" x={view.ox % (major * view.s)} y={view.oy % (major * view.s)}>
              <rect width={major * view.s} height={major * view.s} fill="url(#gmin)" />
              <path d={`M${major * view.s} 0H0V${major * view.s}`} fill="none" stroke="var(--grid2)" />
            </pattern>
          </defs>
          <rect width={size.w} height={size.h} fill="url(#gmaj)" />
          {/* origin axes */}
          <path d={`M${view.ox - 10} ${view.oy}H${view.ox + 40}M${view.ox} ${view.oy - 10}V${view.oy + 40}`} stroke="var(--blue-l)" strokeOpacity=".5" />

          {p.routes.map((r) => {
            const rr = byId.get(r.id);
            const a = toScreen({ x: r.x1, y: r.y1 });
            const b = toScreen({ x: r.x2, y: r.y2 });
            const isSel = sel.includes(r.id);
            const status = rr?.status ?? "empty";
            const sw = rr ? strokeFor(rr) : 6;
            const conduit = isConduit(r.kind);
            const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
            const flip = ang > 90 || ang < -90;
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            return (
              <g key={r.id}>
                {(isSel || dropOver === r.id) && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={dropOver === r.id ? "#4fe0b0" : "#5aa8e8"} strokeWidth={sw + 10} strokeOpacity=".3" strokeLinecap="round" />}
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={conduit ? "#5f7894" : "#7d93ab"} strokeWidth={sw} strokeLinecap="butt" strokeOpacity=".55" />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={STATUS_COLOR[status]} strokeWidth={Math.max(2, sw * 0.35)} strokeDasharray={conduit ? "8 5" : undefined} />
                <circle cx={a.x} cy={a.y} r={isSel ? 5 : 3} fill="var(--canvas)" stroke={isSel ? "#5aa8e8" : "#7d93ab"} strokeWidth="2" />
                <circle cx={b.x} cy={b.y} r={isSel ? 5 : 3} fill="var(--canvas)" stroke={isSel ? "#5aa8e8" : "#7d93ab"} strokeWidth="2" />
                {view.s > 6 && (
                  <g transform={`translate(${mid.x} ${mid.y}) rotate(${flip ? ang + 180 : ang})`}>
                    <text y={-sw / 2 - 6} textAnchor="middle" fontSize="11.5" fill="var(--text)" fontFamily="ui-monospace,monospace" style={{ pointerEvents: "none" }}>
                      {r.name} · {fmt(routeLength(r))} m{rr?.product ? ` · ${isConduit(r.kind) ? "Ø" + rr.product.nominalDiameterMm : rr.product.widthMm + "×" + rr.product.heightMm}` : ""}
                    </text>
                    <text y={sw / 2 + 14} textAnchor="middle" fontSize="10.5" fill="var(--muted)" style={{ pointerEvents: "none" }}>
                      {r.cableIds.length} {t("dash.cables")}
                      {rr?.sizing.selected ? ` · F ${fmt(rr.sizing.selected.fillPct)}%` : ""}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {tool === "draw" && drawStart && cursor && (
            <g style={{ pointerEvents: "none" }}>
              <line {...(() => { const a = toScreen(drawStart); const b = toScreen(cursor); return { x1: a.x, y1: a.y, x2: b.x, y2: b.y }; })()} stroke="#4fe0b0" strokeWidth="3" strokeDasharray="6 4" />
              <text x={toScreen(cursor).x + 12} y={toScreen(cursor).y - 10} fontSize="12" fill="#4fe0b0" fontFamily="ui-monospace,monospace">
                {fmt(Math.hypot(cursor.x - drawStart.x, cursor.y - drawStart.y), 2)} m
              </text>
            </g>
          )}
          {tool === "draw" && cursor && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={toScreen(cursor).x} cy={toScreen(cursor).y} r="4" fill="#4fe0b0" />
            </g>
          )}
          {box && (() => {
            const a = toScreen(box.a);
            const b = toScreen(box.b);
            return <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(a.x - b.x)} height={Math.abs(a.y - b.y)} fill="rgba(90,168,232,.08)" stroke="#5aa8e8" strokeDasharray="4 3" />;
          })()}
        </svg>
        <div className="coords">
          {cursor ? `X ${fmt(cursor.x, 2)} m · Y ${fmt(cursor.y, 2)} m` : "—"} · {t("des.grid")} {minor} m
        </div>
        <div className="hint">{tool === "draw" ? t("des.drawHint") : t("des.selectHint")}</div>
      </div>

      {/* properties */}
      <div className="pane right">
        {selRoute && selRes ? (
          <RouteProps route={selRoute} res={selRes} onAssignDrop={(ids) => assign(selRoute.id, ids)} />
        ) : sel.length > 1 ? (
          <>
            <h4>{t("des.multi", { n: sel.length })}</h4>
            <div className="props">
              <Field label={t("des.kind")}>
                <select className="in" defaultValue="" onChange={(e) => e.target.value && update((x) => ({ ...x, routes: x.routes.map((r) => (sel.includes(r.id) ? { ...r, kind: e.target.value as ContainmentKind, forcedProductId: null } : r)) }))}>
                  <option value="">—</option>
                  {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
                </select>
              </Field>
              <Btn variant="danger" onClick={() => { update((x) => ({ ...x, routes: x.routes.filter((r) => !sel.includes(r.id)) })); setSel([]); }}>{t("common.delete")}</Btn>
            </div>
          </>
        ) : (
          <>
            <h4>{t("des.props")}</h4>
            <div className="props">
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("des.noSel")}</p>
              <div className="legend" style={{ display: "grid", gap: 6 }}>
                {Object.entries(STATUS_COLOR).map(([k, c]) => (
                  <span key={k}><span className="fam" style={{ background: c }} />{t("status." + k)}</span>
                ))}
              </div>
              <div className="note">{t("des.scopeNote")}</div>
              <small className="muted">{t("des.shortcuts")}</small>
            </div>
          </>
        )}
      </div>

      {/* results */}
      <div className="bottom">
        <table className="tbl">
          <thead>
            <tr>
              <th>{t("siz.route")}</th>
              <th>{t("des.kind")}</th>
              <th>{t("des.length")}</th>
              <th>{t("dash.cables")}</th>
              <th>{t("siz.product")}</th>
              <th>{t("siz.fill")}</th>
              <th>{t("siz.reserve")}</th>
              <th>{t("siz.load")}</th>
              <th>{t("siz.status")}</th>
            </tr>
          </thead>
          <tbody>
            {results.routes.map((rr) => (
              <tr key={rr.route.id} className={sel.includes(rr.route.id) ? "sel" : ""} onClick={() => setSel([rr.route.id])} style={{ cursor: "pointer" }}>
                <td className="mono">{rr.route.name}</td>
                <td>{t("kind." + rr.route.kind)}</td>
                <td className="n">{fmt(rr.lengthM)} m</td>
                <td className="n">{rr.route.cableIds.length}</td>
                <td>{productLabel(rr.product)}</td>
                <td className="n">{rr.sizing.selected ? `${fmt(rr.sizing.selected.fillPct)} %` : "—"}</td>
                <td className="n">{rr.sizing.selected ? `${fmt(rr.sizing.selected.reservePct)} %` : "—"}</td>
                <td className="n">{rr.sizing.selected ? `${fmt(rr.sizing.selected.load.totalKgPerM, 2)} kg/m` : "—"}</td>
                <td><Status s={rr.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {results.routes.length === 0 && <div className="empty" style={{ padding: 20 }}>{t("des.noRoutes")}</div>}
      </div>
    </div>
  );
}

function RouteProps({ route: r, res, onAssignDrop }: { route: Route; res: RouteResult; onAssignDrop: (ids: string[]) => void }) {
  const t = useT();
  const { current: p, update, library } = useStore();
  const [over, setOver] = useState(false);
  if (!p) return null;
  const set = (patch: Partial<Route>) => update((x) => ({ ...x, routes: x.routes.map((y) => (y.id === r.id ? { ...y, ...patch } : y)) }));
  const products = library.products.filter((x) => x.kind === r.kind).sort((a, b) => productSize(a) - productSize(b));
  const cables = p.cables.filter((c) => r.cableIds.includes(c.id));
  const sel = res.sizing.selected;

  return (
    <>
      <h4>
        {t("des.route")} {r.name} <Status s={res.status} />
      </h4>
      <div className="props">
        <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <Field label={t("common.name")}><TextIn value={r.name} onChange={(v) => set({ name: v })} /></Field>
          <Field label={t("des.zone")}>
            <select className="in" value={r.zone} onChange={(e) => set({ zone: e.target.value })}>
              {[...new Set([r.zone, ...p.zones])].map((z) => <option key={z} value={z}>{z || "—"}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t("des.kind")}>
          <select className="in" value={r.kind} onChange={(e) => set({ kind: e.target.value as ContainmentKind, forcedProductId: null })}>
            {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
          </select>
        </Field>
        <div className="form-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <Field label={t("des.lengthOverride")} hint={`${t("des.drawn")}: ${fmt(Math.hypot(r.x2 - r.x1, r.y2 - r.y1), 2)} m`}><NumIn value={r.lengthOverrideM} onChange={(v) => set({ lengthOverrideM: v })} /></Field>
          <Field label={t("des.level")} hint="m"><NumIn value={r.level} onChange={(v) => set({ level: v ?? 0 })} /></Field>
          <Field label={t("rules.reserve")} hint={`${t("des.project")}: ${p.rules.reservePct} %`}><NumIn value={r.reservePct} onChange={(v) => set({ reservePct: v })} /></Field>
          <Field label={t("rules.maxLayers")} hint={`${t("des.project")}: ${p.rules.maxLayers}`}><NumIn value={r.maxLayers} onChange={(v) => set({ maxLayers: v == null ? null : Math.max(1, Math.round(v)) })} /></Field>
          <Field label={t("rules.supportSpacing")} hint={`${t("des.project")}: ${p.rules.supportSpacingM ?? "—"} m`}><NumIn value={r.supportSpacingM} onChange={(v) => set({ supportSpacingM: v })} /></Field>
        </div>
        <Field label={t("des.forced")}>
          <select className="in" value={r.forcedProductId ?? ""} onChange={(e) => set({ forcedProductId: e.target.value || null })}>
            <option value="">{t("des.auto")}</option>
            {products.map((x) => (
              <option key={x.id} value={x.id}>
                {x.manufacturer} · {productLabel(x)}
              </option>
            ))}
          </select>
        </Field>

        {sel && res.product ? (
          <>
            <SectionView product={res.product} cand={sel} reservePct={r.kind === "trunking" || isConduit(r.kind) ? 0 : r.reservePct ?? p.rules.reservePct} maxW={300} />
            <div className="kpis" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div className="kpi"><small>{t("siz.fill")}</small><b style={{ fontSize: 16 }}>{fmt(sel.fillPct)} %</b></div>
              <div className="kpi"><small>{t("siz.reserve")}</small><b style={{ fontSize: 16 }}>{fmt(sel.reservePct)} %</b></div>
              <div className="kpi"><small>{t("siz.layers")}</small><b style={{ fontSize: 16 }}>{sel.layers}</b></div>
              <div className="kpi"><small>{t("siz.load")}</small><b style={{ fontSize: 16 }}>{fmt(sel.load.totalKgPerM, 2)}</b></div>
            </div>
          </>
        ) : (
          cables.length > 0 && <div className="alert">{t("issue.no_admissible")}</div>
        )}

        <div
          className={"drop" + (over ? " over" : "")}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); onAssignDrop((e.dataTransfer.getData("text/pathitz-cables") || "").split(",").filter(Boolean)); }}
        >
          {t("des.dropHere")}
        </div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <b style={{ fontSize: 12.5 }}>{t("des.assigned")} ({cables.length})</b>
          <Btn size="sm" variant="ghost" onClick={() => set({ cableIds: [...new Set([...r.cableIds, ...p.cables.map((c) => c.id)])] })}>{t("des.assignAll")}</Btn>
        </div>
        <div className="assigned">
          {p.cables.map((c) => (
            <label key={c.id}>
              <input type="checkbox" checked={r.cableIds.includes(c.id)} onChange={(e) => set({ cableIds: e.target.checked ? [...r.cableIds, c.id] : r.cableIds.filter((x) => x !== c.id) })} />
              <span className="fam" style={{ background: FAMILY_COLORS[c.family] }} />
              <span className="mono">{c.tag}</span>
              <span className="muted" style={{ marginLeft: "auto" }}>{c.diameterMm == null ? "Ø ?" : `Ø ${c.diameterMm}`}</span>
            </label>
          ))}
        </div>
        {res.sizing.issues.filter((i) => i.level === "error").slice(0, 5).map((i, k) => (
          <div key={k} className="alert">✕ {t("issue." + i.code)} {i.tag ?? ""}</div>
        ))}
      </div>
    </>
  );
}
