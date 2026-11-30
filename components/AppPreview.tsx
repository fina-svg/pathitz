"use client";

import { useEffect, useState } from "react";

// Realistic, live-updating cross-section of a perforated tray (illustrative demo data only).
type Cable = { ref: string; type: string; d: number; jacket: string; core: string[] };

const BLUE = ["#8b5a2b", "#1b1b1b", "#8d99a6"]; // L1 L2 L3 (brown, black, grey)
const CABLES: Cable[] = [
  { ref: "C-01", type: "U1000 R2V 4G25", d: 24, jacket: "#3a4655", core: BLUE.concat("#2e9e7a") },
  { ref: "C-02", type: "U1000 R2V 4G25", d: 24, jacket: "#3a4655", core: BLUE.concat("#2e9e7a") },
  { ref: "C-03", type: "U1000 R2V 4G16", d: 20, jacket: "#3a4655", core: BLUE.concat("#2e9e7a") },
  { ref: "C-04", type: "U1000 R2V 4G16", d: 20, jacket: "#3a4655", core: BLUE.concat("#2e9e7a") },
  { ref: "C-05", type: "PV 1x6 DC", d: 7, jacket: "#161b22", core: ["#c9d3dd"] },
  { ref: "C-06", type: "PV 1x6 DC", d: 7, jacket: "#161b22", core: ["#c9d3dd"] },
  { ref: "C-07", type: "PV 1x6 DC", d: 7, jacket: "#161b22", core: ["#c9d3dd"] },
  { ref: "C-08", type: "PV 1x6 DC", d: 7, jacket: "#161b22", core: ["#c9d3dd"] },
  { ref: "C-09", type: "RO2V 5G10", d: 18, jacket: "#3a4655", core: BLUE.concat("#2e9e7a", "#2f7bc0") },
  { ref: "C-10", type: "RO2V 5G10", d: 18, jacket: "#3a4655", core: BLUE.concat("#2e9e7a", "#2f7bc0") },
  { ref: "C-11", type: "H07RN-F 3G2.5", d: 13, jacket: "#e0a73a", core: ["#8b5a2b", "#2f7bc0", "#2e9e7a"] },
  { ref: "C-12", type: "H07RN-F 3G2.5", d: 13, jacket: "#e0a73a", core: ["#8b5a2b", "#2f7bc0", "#2e9e7a"] },
  { ref: "C-13", type: "FTP Cat6", d: 7, jacket: "#2e9e7a", core: ["#f5b84b", "#2f7bc0", "#e8eef5", "#2e9e7a"] },
  { ref: "C-14", type: "FTP Cat6", d: 7, jacket: "#2e9e7a", core: ["#f5b84b", "#2f7bc0", "#e8eef5", "#2e9e7a"] },
  { ref: "C-15", type: "LiYCY 2x1", d: 8, jacket: "#2f7bc0", core: ["#e8eef5", "#8b5a2b"] },
];

const W = 300; // tray width, mm
const H = 35; // tray height, mm
const S = 1.9; // px per mm
const X0 = 24;
const GAP = 1.5;

const LAYOUT = (() => {
  let x = 0;
  return CABLES.map((c) => {
    const cx = x + c.d / 2;
    x += c.d + GAP;
    return cx;
  });
})();

export default function AppPreview() {
  const [n, setN] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setN((v) => (v >= CABLES.length + 6 ? 0 : v + 1)), 480);
    return () => clearInterval(id);
  }, []);

  const shown = Math.min(n, CABLES.length);
  const list = CABLES.slice(0, shown);
  const sumD = list.reduce((a, c) => a + c.d, 0);
  const area = list.reduce((a, c) => a + (Math.PI * c.d * c.d) / 4, 0);
  const fill = (area / (W * H)) * 100;
  const req = sumD + Math.max(0, shown - 1) * GAP;
  const withReserve = req * 1.2;
  const pass = shown > 0 && withReserve <= W;
  const trayY = 40;
  const floor = trayY + H * S;

  return (
    <div className="ap" aria-hidden>
      <div className="ap-top">
        <div className="ap-title">
          <i><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#04141f" strokeWidth="2.4"><path d="M4 17h16M4 17V8M20 17V8" /></svg></i>
          <div><b>CablePath · Design Studio</b><small>Projet_Demo · Bâtiment A · Zone 1</small></div>
        </div>
        <div className="ap-tabs"><span>Plan 2D</span><span className="on">Coupe</span><span>3D</span><span>Rapport</span></div>
        <span className={"ap-badge" + (pass ? " ok" : "")}>{pass ? "✓ PASS" : "… calcul"}</span>
      </div>

      <div className="ap-main">
        <div className="ap-sched">
          <p>CABLE SCHEDULE <em>{shown}/{CABLES.length}</em></p>
          <div className="ap-rows">
            {list.slice(-7).map((c) => (
              <div key={c.ref} className="ap-row">
                <span className="dot" style={{ background: c.jacket }} />
                <b>{c.ref}</b>
                <span>{c.type}</span>
                <em>Ø {c.d}</em>
              </div>
            ))}
          </div>
        </div>

        <div className="ap-view">
          <div className="ap-cap"><b>CT-01</b> · Chemin de câbles perforé {W} × {H} mm</div>
          <svg viewBox={`0 0 ${X0 + W * S + 80} 165`} width="100%">
            <defs>
              {CABLES.map((c, i) => (
                <radialGradient key={i} id={`cj${i}`} cx=".35" cy=".3" r=".8">
                  <stop offset="0" stopColor="#fff" stopOpacity=".35" />
                  <stop offset=".35" stopColor={c.jacket} />
                  <stop offset="1" stopColor="#000" stopOpacity=".55" />
                </radialGradient>
              ))}
              <linearGradient id="tray" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#9fb4c9" />
                <stop offset="1" stopColor="#5b7089" />
              </linearGradient>
              <pattern id="perf" width="14" height="6" patternUnits="userSpaceOnUse">
                <rect width="14" height="6" fill="url(#tray)" />
                <rect x="3" y="1.5" width="8" height="3" rx="1.5" fill="#07121f" />
              </pattern>
            </defs>

            {/* required zone */}
            <rect x={X0 + 3} y={trayY - 1} width={Math.max(0, req * S)} height={H * S} rx="3" fill="rgba(79,224,176,.07)" stroke="#4fe0b0" strokeDasharray="4 3" strokeWidth="1" style={{ transition: "width .4s" }} />

            {/* cables */}
            {list.map((c, i) => {
              const r = (c.d / 2) * S;
              const cx = X0 + 3 + LAYOUT[i] * S;
              const cy = floor - r;
              return (
                <g key={c.ref} className="ap-cable" style={{ transformOrigin: `${cx}px ${floor}px` }}>
                  <ellipse cx={cx} cy={floor} rx={r * 0.9} ry="1.6" fill="#000" opacity=".35" />
                  <circle cx={cx} cy={cy} r={r} fill={`url(#cj${i})`} stroke="rgba(255,255,255,.18)" strokeWidth=".6" />
                  {r > 7 && <circle cx={cx} cy={cy} r={r * 0.72} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth=".7" />}
                  {c.core.map((col, k) => {
                    const m = c.core.length;
                    const a = (k / m) * Math.PI * 2 + 0.6;
                    const rr = m === 1 ? 0 : r * 0.34;
                    const cr = m === 1 ? r * 0.45 : Math.max(1.2, r * 0.19);
                    return <circle key={k} cx={cx + Math.cos(a) * rr} cy={cy + Math.sin(a) * rr} r={cr} fill={col} stroke="rgba(0,0,0,.4)" strokeWidth=".4" />;
                  })}
                </g>
              );
            })}

            {/* tray */}
            <rect x={X0} y={floor} width={W * S + 6} height="6" fill="url(#perf)" />
            <path d={`M${X0} ${trayY - 4} V${floor + 6}`} stroke="#9fb4c9" strokeWidth="3" strokeLinecap="round" />
            <path d={`M${X0 + W * S + 6} ${trayY - 4} V${floor + 6}`} stroke="#9fb4c9" strokeWidth="3" strokeLinecap="round" />

            {/* dimensions */}
            <g stroke="#8fa6bd" strokeWidth="1" fill="#8fa6bd" fontSize="11" fontFamily="ui-monospace,monospace">
              <path d={`M${X0} 128 H${X0 + W * S + 6}`} />
              <path d={`M${X0} 123 V133 M${X0 + W * S + 6} 123 V133`} />
              <text x={X0 + (W * S) / 2 - 22} y="148" stroke="none">{W} mm</text>
              <path d={`M${X0 + W * S + 22} ${trayY} V${floor + 6}`} />
              <text x={X0 + W * S + 14} y={floor + 24} stroke="none">{H} mm</text>
              <text x={X0 + 4} y={trayY - 10} stroke="none" fill="#4fe0b0">requis {req.toFixed(1)} mm</text>
            </g>
          </svg>
        </div>
      </div>

      <div className="ap-kpi">
        <div><small>Câbles</small><b>{shown}</b></div>
        <div><small>Taux de remplissage</small><b>{fill.toFixed(1)} %</b></div>
        <div><small>Largeur requise</small><b>{req.toFixed(1)} mm</b></div>
        <div><small>Avec réserve 20 %</small><b>{withReserve.toFixed(1)} mm</b></div>
        <div><small>Masse linéique</small><b>{(shown * 0.62).toFixed(1)} kg/m</b></div>
      </div>
      <p className="ap-note">Données de démonstration — valeurs illustratives.</p>
    </div>
  );
}
