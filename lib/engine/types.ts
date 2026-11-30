// Core types of the PATHITZ sizing engine. The engine is pure TypeScript: no UI, no storage.

export type ContainmentKind =
  | "perforated_tray"
  | "solid_tray"
  | "wire_tray"
  | "ladder"
  | "trunking"
  | "conduit_irl"
  | "conduit_icta"
  | "conduit_tpc";

export const RECT_KINDS: ContainmentKind[] = ["perforated_tray", "solid_tray", "wire_tray", "ladder", "trunking"];
export const CONDUIT_KINDS: ContainmentKind[] = ["conduit_irl", "conduit_icta", "conduit_tpc"];
export const ALL_KINDS: ContainmentKind[] = [...RECT_KINDS, ...CONDUIT_KINDS];
export const isConduit = (k: ContainmentKind) => CONDUIT_KINDS.includes(k);

export type CableFamily = "power" | "control" | "data" | "pv" | "mv" | "other";
export const FAMILIES: CableFamily[] = ["power", "control", "data", "pv", "mv", "other"];

export interface CableType {
  id: string;
  name: string;
  family: CableFamily;
  cores: number | null;
  sectionMm2: number | null;
  outerDiameterMm: number | null;
  massKgPerM: number | null;
  source: string;
  verified: boolean;
}

export interface ContainmentProduct {
  id: string;
  manufacturer: string;
  range: string;
  kind: ContainmentKind;
  material: string;
  /** Rectangular systems: nominal and usable inner dimensions, mm. */
  widthMm: number | null;
  heightMm: number | null;
  usableWidthMm: number | null;
  usableHeightMm: number | null;
  /** Conduits: nominal (outer) and inner diameters, mm. */
  nominalDiameterMm: number | null;
  innerDiameterMm: number | null;
  /** Manufacturer-declared safe working load for the given span, kg/m. */
  maxLoadKgPerM: number | null;
  spanM: number | null;
  selfWeightKgPerM: number | null;
  source: string;
  sourceDate: string;
  version: string;
  verified: boolean;
}

/** One physical cable, as passed to the engine (already resolved from the project). */
export interface EngineCable {
  tag: string;
  diameterMm: number | null;
  massKgPerM: number | null;
  family: CableFamily;
  verified: boolean;
}

export interface SizingRules {
  /** % of usable width kept free on trays/ladders/trunking. */
  reservePct: number;
  /** % of the admissible conduit capacity kept free. */
  conduitReservePct: number;
  maxLayers: number;
  /** Clearance between adjacent cables, mm. */
  spacingMm: number;
  /** Area fill limit on trays/ladders, % of usable section. null = not applicable. */
  trayFillLimitPct: number | null;
  /** Area fill limit on trunking, %. null = not applicable. */
  trunkingFillLimitPct: number | null;
  /** Conduit area fill limits by number of cables, %. */
  conduitFill: { one: number; two: number; more: number };
  /** Distance between supports on site, m. null = unknown. */
  supportSpacingM: number | null;
  mechanicalCheck: boolean;
}

export type CheckStatus = "pass" | "fail" | "na" | "verify";

export interface Check {
  id:
    | "input_data"
    | "product_data"
    | "cable_width"
    | "layers"
    | "height"
    | "reserve"
    | "fill"
    | "conduit_diameter"
    | "load"
    | "span"
    | "data_quality";
  status: CheckStatus;
  value?: string;
  limit?: string;
  note?: string;
}

export interface PlacedCable {
  tag: string;
  /** Centre position in mm. Rect: origin at inner bottom-left. Conduit: origin at centre. */
  x: number;
  y: number;
  d: number;
  family: CableFamily;
  outOfBounds: boolean;
}

export type ResultStatus = "compliant" | "non_compliant" | "to_verify";

export interface CandidateResult {
  productId: string;
  status: ResultStatus;
  checks: Check[];
  layout: PlacedCable[];
  fillPct: number;
  reservePct: number;
  usedWidthMm: number;
  layers: number;
  load: { cablesKgPerM: number; selfKgPerM: number | null; totalKgPerM: number; qKNPerM: number; missingMass: number };
}

export interface Issue {
  level: "error" | "warning";
  code: "missing_diameter" | "invalid_diameter" | "missing_mass" | "unverified_data" | "no_cables" | "no_products" | "no_admissible";
  tag?: string;
}

export interface RouteSizing {
  engineVersion: string;
  kind: ContainmentKind;
  cableCount: number;
  totalAreaMm2: number;
  issues: Issue[];
  candidates: CandidateResult[];
  selected: CandidateResult | null;
  forced: boolean;
  log: string[];
}
