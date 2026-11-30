"use client";

import { forwardRef, useId } from "react";
import { isConduit, type CandidateResult, type ContainmentProduct } from "@/lib/engine";
import { fmt } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { FAMILY_COLORS } from "./CablesTab";

// Explicit colours (no CSS variables) so the SVG can be exported as a standalone PNG/SVG file.
const PAL = {
  dark: { bg: "#0b1622", grid: "#14283b", wall: "#c9d3dd", dim: "#8fa6bd", text: "#c9d3dd", accent: "#4fe0b0", bad: "#ef5d6c", sel: "#ffffff" },
  light: { bg: "#f8fbfe", grid: "#e3ebf3", wall: "#4d6278", dim: "#5a6f86", text: "#33475b", accent: "#138a64", bad: "#d63b4c", sel: "#0d1e30" },
};

export interface SectionViewProps {
  product: ContainmentProduct;
  cand: CandidateResult;
  reservePct?: number;
  maxW?: number;
  mode?: "section" | "side";
  lengthM?: number;
  view?: { k: number; tx: number; ty: number };
  selectedTag?: string | null;
  highlightOob?: boolean;
  onCable?: (tag: string | null) => void;
  labels?: { reserve: string; length: string };
}

/** Cross-section (or side elevation) of a containment with the engine's cable layout, drawn to scale. */
const SectionView = forwardRef<SVGSVGElement, SectionViewProps>(function SectionView(props, ref) {
  const { product, cand, maxW = 520, mode = "section", view, selectedTag, highlightOob, onCable } = props;
  const theme = useStore((s) => s.theme);
  const P = PAL[theme];
  const gid = useId().replace(/:/g, "");
  const conduit = isConduit(product.kind);

  const W = 640;
  const H = 360;
  const content = conduit ? conduitContent() : mode === "side" ? sideContent() : rectContent();
  const t = view ? `translate(${view.tx} ${view.ty}) scale(${view.k})` : undefined;

  return (
    <svg ref={ref} className="section-svg" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: maxW === 520 ? undefined : maxW, background: P.bg }} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="section" onClick={() => onCable?.(null)}>
      <defs>
        <pattern id={gid + "g"} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0H0V16" fill="none" stroke={P.grid} strokeWidth="1" />
        </pattern>
        <pattern id={gid + "h"} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V7" stroke={P.accent} strokeOpacity=".35" strokeWidth="1.6" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill={P.bg} />
      <rect width={W} height={H} fill={`url(#${gid}g)`} />
      <g transform={t}>{content}</g>
    </svg>
  );

  function cableDisc(cx: number, cy: number, r: number, c: CandidateResult["layout"][number], i: number) {
    const col = FAMILY_COLORS[c.family];
    const oob = c.outOfBounds;
    const sel = selectedTag === c.tag;
    return (
      <g
        key={c.tag + i}
        style={{ cursor: onCable ? "pointer" : undefined }}
        onClick={(e) => {
          if (!onCable) return;
          e.stopPropagation();
          onCable(c.tag);
        }}
      >
        <circle cx={cx} cy={cy} r={r} fill={col} fillOpacity=".78" stroke={oob && highlightOob !== false ? P.bad : sel ? P.sel : col} strokeWidth={oob || sel ? 2.4 : 1.2} />
        <circle cx={cx} cy={cy} r={r * 0.6} fill="#ffffff" fillOpacity=".28" />
        {r > 13 && (
          <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={Math.min(10, r * 0.42)} fill="#04141f" fontFamily="ui-monospace,monospace" style={{ pointerEvents: "none" }}>
            {c.tag.length > 8 ? c.tag.slice(-6) : c.tag}
          </text>
        )}
        <title>{`${c.tag} · Ø ${c.d} mm${oob ? " · HORS GABARIT" : ""}`}</title>
      </g>
    );
  }

  function dims(x0: number, y0: number, w: number, h: number, wl: string, hl: string) {
    return (
      <g stroke={P.dim} fill={P.dim} fontSize="12" fontFamily="ui-sans-serif,system-ui,sans-serif" strokeWidth="1">
        <path d={`M${x0} ${y0 + h + 26}H${x0 + w}M${x0} ${y0 + h + 20}V${y0 + h + 32}M${x0 + w} ${y0 + h + 20}V${y0 + h + 32}`} />
        <text x={x0 + w / 2} y={y0 + h + 48} textAnchor="middle" stroke="none">{wl}</text>
        <path d={`M${x0 + w + 18} ${y0}V${y0 + h}M${x0 + w + 12} ${y0}H${x0 + w + 24}M${x0 + w + 12} ${y0 + h}H${x0 + w + 24}`} />
        <text x={x0 + w + 30} y={y0 + h / 2 + 4} stroke="none">{hl}</text>
      </g>
    );
  }

  function rectContent() {
    const Wu = product.usableWidthMm ?? product.widthMm ?? 100;
    const Hu = product.usableHeightMm ?? product.heightMm ?? 50;
    const stackTop = cand.layout.reduce((m, c) => Math.max(m, c.y + c.d / 2), 0);
    const viewH = Math.max(Hu, stackTop);
    const s = Math.min((W - 170) / Wu, (H - 110) / viewH);
    const w = Wu * s;
    const h = Hu * s;
    const x0 = (W - w) / 2 - 20;
    const floor = (H - viewH * s - 56) / 2 + viewH * s; // centred, leaving room for the width dimension
    const y0 = floor - h;
    const k = product.kind;
    const res = k === "trunking" ? 0 : props.reservePct ?? 0;
    const wAvail = Wu * (1 - res / 100);
    return (
      <>
        {res > 0 && (
          <g>
            <rect x={x0 + wAvail * s} y={y0} width={(Wu - wAvail) * s} height={h} fill={`url(#${gid}h)`} />
            <path d={`M${x0 + wAvail * s} ${y0}V${floor}`} stroke={P.accent} strokeDasharray="5 4" />
            <text x={x0 + wAvail * s + 4} y={y0 + 14} fontSize="11" fill={P.accent} fontFamily="ui-sans-serif,system-ui">{props.labels?.reserve ?? "réserve"} {fmt(res, 0)} %</text>
          </g>
        )}
        {/* lid / usable height */}
        <path d={`M${x0} ${y0}H${x0 + w}`} stroke={P.wall} strokeWidth="2" strokeDasharray="7 5" opacity=".75" />
        {/* profile */}
        <path d={`M${x0} ${y0}V${floor}H${x0 + w}V${y0}`} fill="none" stroke={P.wall} strokeWidth={k === "ladder" ? 5 : 3} strokeLinejoin="round" />
        {k === "perforated_tray" && Array.from({ length: Math.max(1, Math.floor(w / 22)) }, (_, i) => <rect key={i} x={x0 + 8 + i * 22} y={floor - 1} width="10" height="2.5" rx="1" fill={P.bg} />)}
        {k === "wire_tray" && Array.from({ length: Math.max(2, Math.floor(w / 20)) + 1 }, (_, i) => <circle key={i} cx={x0 + (i * w) / Math.max(2, Math.floor(w / 20))} cy={floor + 1} r="2.5" fill={P.wall} />)}
        {k === "ladder" && <path d={`M${x0} ${floor + 5}H${x0 + w}`} stroke={P.wall} strokeWidth="2" strokeDasharray="3 9" />}
        {cand.layout.map((c, i) => cableDisc(x0 + c.x * s, floor - c.y * s, (c.d / 2) * s, c, i))}
        {dims(x0, y0, w, h, `${fmt(Wu, 0)} mm`, `${fmt(Hu, 0)} mm`)}
      </>
    );
  }

  function sideContent() {
    const Hu = product.usableHeightMm ?? product.heightMm ?? 50;
    const L = props.lengthM ?? 1;
    const stackTop = cand.layout.reduce((m, c) => Math.max(m, c.y + c.d / 2), 0);
    const viewH = Math.max(Hu, stackTop);
    const s = Math.min(180 / viewH, 4);
    const w = W - 170;
    const h = Hu * s;
    const x0 = 50;
    const floor = (H - viewH * s - 56) / 2 + viewH * s;
    const y0 = floor - h;
    // one bar per distinct cable height, so stacked layers stay readable
    const rows = [...cand.layout].sort((a, b) => b.y - a.y || a.tag.localeCompare(b.tag));
    return (
      <>
        <path d={`M${x0} ${y0}H${x0 + w}`} stroke={P.wall} strokeWidth="2" strokeDasharray="7 5" opacity=".75" />
        <rect x={x0} y={y0} width={w} height={h} fill="none" stroke={P.wall} strokeWidth="3" />
        {rows.map((c, i) => (
          <rect key={c.tag + i} x={x0 + 6} y={floor - (c.y + c.d / 2) * s} width={w - 12} height={c.d * s} rx={Math.min(6, (c.d * s) / 2)} fill={FAMILY_COLORS[c.family]} fillOpacity=".35" stroke={c.outOfBounds ? P.bad : FAMILY_COLORS[c.family]} strokeWidth={c.outOfBounds ? 2 : 0.8} />
        ))}
        {Array.from({ length: 6 }, (_, i) => (
          <path key={i} d={`M${x0 + (i * w) / 5} ${floor + 3}V${floor + 14}`} stroke={P.wall} strokeWidth="3" />
        ))}
        {dims(x0, y0, w, h, `${props.labels?.length ?? "L"} = ${fmt(L, 2)} m`, `${fmt(Hu, 0)} mm`)}
      </>
    );
  }

  function conduitContent() {
    const Di = product.innerDiameterMm ?? 20;
    const Dn = Math.max(product.nominalDiameterMm ?? Di * 1.15, Di);
    const s = (H - 120) / Dn;
    const cx = W / 2 - 20;
    const cy = (H - 50) / 2;
    return (
      <>
        <circle cx={cx} cy={cy} r={(Dn / 2) * s} fill={P.wall} fillOpacity=".18" stroke={P.wall} strokeWidth="2" />
        <circle cx={cx} cy={cy} r={(Di / 2) * s} fill={P.bg} stroke={P.wall} strokeWidth="2" />
        {cand.layout.map((c, i) => cableDisc(cx + c.x * s, cy - c.y * s, (c.d / 2) * s, c, i))}
        <g stroke={P.dim} fill={P.dim} fontSize="12" fontFamily="ui-sans-serif,system-ui">
          <path d={`M${cx - (Di / 2) * s} ${cy + (Dn / 2) * s + 22}H${cx + (Di / 2) * s}`} />
          <text x={cx} y={cy + (Dn / 2) * s + 40} textAnchor="middle" stroke="none">Ø int. {fmt(Di)} mm · Ø nom. {fmt(Dn, 0)} mm</text>
        </g>
      </>
    );
  }
});

export default SectionView;
