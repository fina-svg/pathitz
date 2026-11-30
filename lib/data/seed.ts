import type { CableFamily, CableType, ContainmentKind, ContainmentProduct } from "../engine/types";
import { AE_CABLES, AE_SOURCE } from "./achatElectrique";

// Starter library. All values are INDICATIVE typical values, flagged as unverified:
// replace them with the manufacturer datasheet values before any critical use.
export const SEED_SOURCE = "PATHITZ seed v1 — valeur indicative, vérifier fiche fabricant";
export const SEED_DATE = "2026-10-15";

type C = [string, CableFamily, number | null, number | null, number, number];
// name, family, cores, section mm², Ø mm, kg/m
const CABLES: C[] = [
  ["U1000 R2V 3G1,5", "power", 3, 1.5, 9.5, 0.14],
  ["U1000 R2V 3G2,5", "power", 3, 2.5, 10.5, 0.19],
  ["U1000 R2V 3G6", "power", 3, 6, 13, 0.36],
  ["U1000 R2V 5G1,5", "power", 5, 1.5, 11, 0.19],
  ["U1000 R2V 5G2,5", "power", 5, 2.5, 12, 0.26],
  ["U1000 R2V 5G6", "power", 5, 6, 15, 0.5],
  ["U1000 R2V 5G10", "power", 5, 10, 18, 0.75],
  ["U1000 R2V 5G16", "power", 5, 16, 21, 1.1],
  ["U1000 R2V 4G25", "power", 4, 25, 24, 1.4],
  ["U1000 R2V 4G35", "power", 4, 35, 26.5, 1.9],
  ["U1000 R2V 4G50", "power", 4, 50, 30, 2.5],
  ["U1000 R2V 1x16", "power", 1, 16, 9.5, 0.22],
  ["U1000 R2V 1x35", "power", 1, 35, 12, 0.42],
  ["U1000 R2V 1x70", "power", 1, 70, 15, 0.8],
  ["U1000 R2V 1x95", "power", 1, 95, 17, 1.05],
  ["U1000 R2V 1x150", "power", 1, 150, 21, 1.6],
  ["U1000 R2V 1x240", "power", 1, 240, 26, 2.55],
  ["H07RN-F 3G2,5", "power", 3, 2.5, 11.5, 0.2],
  ["H07RN-F 5G2,5", "power", 5, 2.5, 13.5, 0.3],
  ["RO2V 7G1,5", "control", 7, 1.5, 13, 0.25],
  ["RO2V 12G1,5", "control", 12, 1.5, 16, 0.38],
  ["LiYCY 2x1", "control", 2, 1, 6.4, 0.06],
  ["LiYCY 4x1", "control", 4, 1, 7.4, 0.09],
  ["Cat6 U/FTP", "data", 8, null, 7.5, 0.065],
  ["Cat6A S/FTP", "data", 8, null, 8, 0.075],
  ["Fibre optique 12 FO", "data", null, null, 9, 0.08],
  ["Coaxial RG6", "data", 1, null, 6.9, 0.05],
  ["PV H1Z2Z2-K 1x4", "pv", 1, 4, 5.5, 0.06],
  ["PV H1Z2Z2-K 1x6", "pv", 1, 6, 6.2, 0.08],
  ["PV H1Z2Z2-K 1x10", "pv", 1, 10, 7.3, 0.13],
  ["PV H1Z2Z2-K 1x16", "pv", 1, 16, 8.5, 0.2],
  ["HTA 12/20 kV 1x95 Alu", "mv", 1, 95, 31, 1.0],
  ["HTA 12/20 kV 1x150 Alu", "mv", 1, 150, 34, 1.3],
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const BASE_CABLES: CableType[] = CABLES.map(([name, family, cores, sectionMm2, d, m]) => ({
  id: "seed-" + slug(name),
  name,
  family,
  cores,
  sectionMm2,
  outerDiameterMm: d,
  massKgPerM: m,
  source: SEED_SOURCE,
  verified: false,
}));

/**
 * Starter cables = PATHITZ indicative list merged with the achat-electrique.com diameter guide.
 * On a name match the sourced diameter wins; the id (used by existing projects) and the indicative mass are kept.
 */
export const SEED_CABLES: CableType[] = (() => {
  const byName = new Map(BASE_CABLES.map((c) => [c.name, c]));
  const merged = AE_CABLES.map((ae) => {
    const old = byName.get(ae.name);
    if (!old) return ae;
    byName.delete(ae.name);
    return { ...ae, id: old.id, massKgPerM: old.massKgPerM, source: `Ø : ${AE_SOURCE} · masse : ${SEED_SOURCE}` };
  });
  return [...byName.values(), ...merged];
})();

/** Library migration: adds new starter cables and refreshes starter entries the user never edited. */
export function mergeSeedCables(current: CableType[]): CableType[] {
  const seed = new Map(SEED_CABLES.map((c) => [c.id, c]));
  const untouched = (c: CableType) => c.source === SEED_SOURCE;
  const out = current.map((c) => (seed.has(c.id) && untouched(c) ? seed.get(c.id)! : c));
  const have = new Set(out.map((c) => c.id));
  return [...out, ...SEED_CABLES.filter((c) => !have.has(c.id))];
}

function rect(kind: ContainmentKind, code: string, range: string, material: string, widths: number[], heights: number[]): ContainmentProduct[] {
  return widths.flatMap((w) =>
    heights.map((h) => ({
      id: `gen-${code}-${w}x${h}`,
      manufacturer: "Générique",
      range,
      kind,
      material,
      widthMm: w,
      heightMm: h,
      usableWidthMm: w,
      usableHeightMm: h,
      nominalDiameterMm: null,
      innerDiameterMm: null,
      maxLoadKgPerM: null,
      spanM: null,
      selfWeightKgPerM: null,
      source: SEED_SOURCE,
      sourceDate: SEED_DATE,
      version: "1",
      verified: false,
    }))
  );
}

function conduits(kind: ContainmentKind, code: string, range: string, material: string, sizes: [number, number][]): ContainmentProduct[] {
  return sizes.map(([nom, inner]) => ({
    id: `gen-${code}-${nom}`,
    manufacturer: "Générique",
    range,
    kind,
    material,
    widthMm: null,
    heightMm: null,
    usableWidthMm: null,
    usableHeightMm: null,
    nominalDiameterMm: nom,
    innerDiameterMm: inner,
    maxLoadKgPerM: null,
    spanM: null,
    selfWeightKgPerM: null,
    source: SEED_SOURCE,
    sourceDate: SEED_DATE,
    version: "1",
    verified: false,
  }));
}

export const SEED_PRODUCTS: ContainmentProduct[] = [
  ...rect("perforated_tray", "pt", "Chemin de câbles perforé", "Acier galvanisé", [50, 75, 100, 150, 200, 300, 400, 500, 600], [35, 60, 85]),
  ...rect("solid_tray", "st", "Chemin de câbles tôle pleine", "Acier galvanisé", [100, 150, 200, 300, 400, 500, 600], [60]),
  ...rect("wire_tray", "wt", "Chemin de câbles fil", "Acier électrozingué", [50, 100, 150, 200, 300, 400, 500, 600], [30, 54, 105]),
  ...rect("ladder", "ld", "Échelle à câbles", "Acier galvanisé", [200, 300, 400, 500, 600, 800, 1000], [60, 110]),
  ...[[40, 25], [60, 40], [80, 60], [100, 60], [140, 60]].flatMap(([w, h]) => rect("trunking", "tk", "Goulotte", "PVC", [w], [h])),
  ...conduits("conduit_irl", "irl", "Tube IRL rigide", "PVC", [[16, 13.4], [20, 17], [25, 21.4], [32, 27.8], [40, 35.4], [50, 44.6], [63, 57]]),
  ...conduits("conduit_icta", "icta", "Conduit ICTA annelé", "PP / PVC", [[16, 10.7], [20, 14.1], [25, 18.3], [32, 24.3], [40, 31.2], [50, 39.6], [63, 52.6]]),
  ...conduits("conduit_tpc", "tpc", "Gaine TPC enterrée", "PEHD", [[40, 31], [50, 40], [63, 51], [75, 61], [90, 74], [110, 94], [125, 107], [160, 136], [200, 172]]),
];
