import type { CableFamily, PlacedCable } from "./types";

export const EPS = 1e-6;

export const cableArea = (d: number) => (Math.PI * d * d) / 4;
export const totalArea = (ds: number[]) => ds.reduce((a, d) => a + cableArea(d), 0);

export interface PackItem {
  tag: string;
  d: number;
  family: CableFamily;
}

export interface Row {
  items: PackItem[];
  width: number;
  height: number;
}

/** Deterministic order: largest diameter first, then tag. */
export function sortForPacking(items: PackItem[]): PackItem[] {
  return [...items].sort((a, b) => b.d - a.d || a.tag.localeCompare(b.tag));
}

/**
 * First-fit-decreasing shelf packing: cables are laid side by side in rows (layers)
 * no wider than `maxWidth`; a new layer starts when no existing layer can take the cable.
 * Layers are stacked flat (no nesting), which is conservative.
 */
export function packShelves(items: PackItem[], maxWidth: number, spacing: number): Row[] {
  const rows: Row[] = [];
  for (const it of sortForPacking(items)) {
    let row = rows.find((r) => r.width + spacing + it.d <= maxWidth + EPS);
    if (!row) {
      row = { items: [], width: -spacing, height: 0 };
      rows.push(row);
    }
    row.items.push(it);
    row.width += spacing + it.d;
    row.height = Math.max(row.height, it.d);
  }
  for (const r of rows) r.width = Math.max(0, r.width);
  return rows;
}

/** Converts shelf rows into cable centres inside a rectangle of usable width/height. */
export function layoutRows(rows: Row[], usableW: number, usableH: number, spacing: number): PlacedCable[] {
  const out: PlacedCable[] = [];
  let y0 = 0;
  for (const row of rows) {
    let x = 0;
    for (const it of row.items) {
      const cx = x + it.d / 2;
      const cy = y0 + it.d / 2;
      const r = it.d / 2;
      out.push({
        tag: it.tag,
        x: cx,
        y: cy,
        d: it.d,
        family: it.family,
        outOfBounds: cx + r > usableW + EPS || cy + r > usableH + EPS,
      });
      x += it.d + spacing;
    }
    y0 += row.height;
  }
  return out;
}

/**
 * Gravity placement of circles inside a circular conduit of inner diameter D, for display.
 * Each cable takes the lowest free position found on a fine grid. Origin = conduit centre.
 */
export function layoutConduit(items: PackItem[], D: number): PlacedCable[] {
  const R = D / 2;
  const placed: PlacedCable[] = [];
  const step = Math.max(0.25, D / 160);
  for (const it of sortForPacking(items)) {
    const r = it.d / 2;
    let best: { x: number; y: number } | null = null;
    if (r <= R + EPS) {
      outer: for (let y = -R + r; y <= R - r + EPS; y += step) {
        const half = Math.sqrt(Math.max(0, (R - r) * (R - r) - y * y));
        // scan from the centre line outwards so the stack stays symmetric
        for (let k = 0; k <= half / step + 1; k++) {
          for (const sx of k === 0 ? [0] : [k * step, -k * step]) {
            if (Math.abs(sx) > half + EPS) continue;
            const ok = placed.every((p) => Math.hypot(p.x - sx, p.y - y) >= p.d / 2 + r - EPS);
            if (ok) {
              best = { x: sx, y };
              break outer;
            }
          }
        }
      }
    }
    placed.push({
      tag: it.tag,
      x: best ? best.x : 0,
      y: best ? best.y : 0,
      d: it.d,
      family: it.family,
      outOfBounds: !best,
    });
  }
  return placed;
}
