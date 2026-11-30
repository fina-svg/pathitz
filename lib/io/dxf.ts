import { productLabel, type ProjectResults } from "../compute";
import { isConduit } from "../engine";

// ASCII DXF R12 (AC1009) writer: plan of the routes + one cross-section per route. Units: mm.

const LAYERS: [string, number][] = [
  ["PZ_ROUTES_OK", 3],
  ["PZ_ROUTES_VERIFY", 2],
  ["PZ_ROUTES_NOK", 1],
  ["PZ_ROUTES_EMPTY", 8],
  ["PZ_AXIS", 5],
  ["PZ_TEXT", 7],
  ["PZ_SECTION", 4],
  ["PZ_CABLES", 6],
];

const LAYER_OF: Record<string, string> = { compliant: "PZ_ROUTES_OK", to_verify: "PZ_ROUTES_VERIFY", non_compliant: "PZ_ROUTES_NOK", empty: "PZ_ROUTES_EMPTY" };

const n = (v: number) => (Math.round(v * 1000) / 1000).toString();
const txt = (s: string) => s.replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7EÀ-ÿ]/g, "?").slice(0, 250);

class Dxf {
  out: string[] = [];
  pair(code: number, v: string | number) {
    this.out.push(String(code), typeof v === "number" ? n(v) : v);
  }
  line(layer: string, x1: number, y1: number, x2: number, y2: number) {
    this.pair(0, "LINE");
    this.pair(8, layer);
    this.pair(10, x1);
    this.pair(20, y1);
    this.pair(30, 0);
    this.pair(11, x2);
    this.pair(21, y2);
    this.pair(31, 0);
  }
  circle(layer: string, x: number, y: number, r: number) {
    this.pair(0, "CIRCLE");
    this.pair(8, layer);
    this.pair(10, x);
    this.pair(20, y);
    this.pair(30, 0);
    this.pair(40, r);
  }
  text(layer: string, x: number, y: number, h: number, s: string, rot = 0) {
    this.pair(0, "TEXT");
    this.pair(8, layer);
    this.pair(10, x);
    this.pair(20, y);
    this.pair(30, 0);
    this.pair(40, h);
    this.pair(1, txt(s));
    if (rot) this.pair(50, rot);
  }
}

export function buildDxf(res: ProjectResults, title: string): string {
  const d = new Dxf();
  d.pair(0, "SECTION");
  d.pair(2, "HEADER");
  d.pair(9, "$ACADVER");
  d.pair(1, "AC1009");
  d.pair(0, "ENDSEC");
  d.pair(0, "SECTION");
  d.pair(2, "TABLES");
  d.pair(0, "TABLE");
  d.pair(2, "LAYER");
  d.pair(70, LAYERS.length);
  for (const [name, color] of LAYERS) {
    d.pair(0, "LAYER");
    d.pair(2, name);
    d.pair(70, 0);
    d.pair(62, color);
    d.pair(6, "CONTINUOUS");
  }
  d.pair(0, "ENDTAB");
  d.pair(0, "ENDSEC");
  d.pair(0, "SECTION");
  d.pair(2, "ENTITIES");

  // plan: metres → mm, Y flipped (screen y down → CAD y up)
  let minY = 0;
  let minX = 0;
  for (const rr of res.routes) {
    const r = rr.route;
    const X1 = r.x1 * 1000;
    const Y1 = -r.y1 * 1000;
    const X2 = r.x2 * 1000;
    const Y2 = -r.y2 * 1000;
    minY = Math.min(minY, Y1, Y2);
    minX = Math.min(minX, X1, X2);
    const layer = LAYER_OF[rr.status];
    const len = Math.hypot(X2 - X1, Y2 - Y1);
    d.line("PZ_AXIS", X1, Y1, X2, Y2);
    const p = rr.product;
    const w = p ? (isConduit(p.kind) ? p.nominalDiameterMm ?? 25 : p.widthMm ?? 100) : 100;
    if (len > 0) {
      const ux = (X2 - X1) / len;
      const uy = (Y2 - Y1) / len;
      const nx = -uy * (w / 2);
      const ny = ux * (w / 2);
      d.line(layer, X1 + nx, Y1 + ny, X2 + nx, Y2 + ny);
      d.line(layer, X1 - nx, Y1 - ny, X2 - nx, Y2 - ny);
      d.line(layer, X1 + nx, Y1 + ny, X1 - nx, Y1 - ny);
      d.line(layer, X2 + nx, Y2 + ny, X2 - nx, Y2 - ny);
      let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
      if (ang > 90 || ang < -90) ang += 180;
      d.text("PZ_TEXT", (X1 + X2) / 2 + nx * 1.6, (Y1 + Y2) / 2 + ny * 1.6, 150, `${r.name} ${productLabel(p)} L=${(rr.lengthM).toFixed(2)}m`, ang);
    }
  }

  // sections, laid out in a row below the plan
  let sx = minX;
  const sy = minY - 3000;
  d.text("PZ_TEXT", sx, sy + 900, 200, `${title} - sections`);
  for (const rr of res.routes) {
    const p = rr.product;
    const sel = rr.sizing.selected;
    if (!p || !sel) continue;
    if (isConduit(p.kind)) {
      const Di = p.innerDiameterMm ?? 20;
      const Dn = p.nominalDiameterMm ?? Di;
      const cx = sx + Dn / 2;
      const cy = sy + Dn / 2;
      d.circle("PZ_SECTION", cx, cy, Dn / 2);
      d.circle("PZ_SECTION", cx, cy, Di / 2);
      sel.layout.forEach((c) => d.circle("PZ_CABLES", cx + c.x, cy + c.y, c.d / 2));
      d.text("PZ_TEXT", sx, sy - 80, 40, `${rr.route.name} - ${productLabel(p)}`);
      sx += Dn + 400;
    } else {
      const Wu = p.usableWidthMm ?? p.widthMm ?? 100;
      const Hu = p.usableHeightMm ?? p.heightMm ?? 50;
      d.line("PZ_SECTION", sx, sy + Hu, sx, sy);
      d.line("PZ_SECTION", sx, sy, sx + Wu, sy);
      d.line("PZ_SECTION", sx + Wu, sy, sx + Wu, sy + Hu);
      sel.layout.forEach((c) => d.circle("PZ_CABLES", sx + c.x, sy + c.y, c.d / 2));
      d.text("PZ_TEXT", sx, sy - 80, 40, `${rr.route.name} - ${productLabel(p)} - F ${sel.fillPct.toFixed(1)}%`);
      sx += Wu + 400;
    }
  }
  d.pair(0, "ENDSEC");
  d.pair(0, "EOF");
  return d.out.join("\r\n") + "\r\n";
}
