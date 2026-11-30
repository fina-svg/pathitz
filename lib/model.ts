import { defaultRules } from "./engine/rules";
import {
  ALL_KINDS,
  FAMILIES,
  type CableFamily,
  type CableType,
  type ContainmentKind,
  type ContainmentProduct,
  type EngineCable,
  type SizingRules,
} from "./engine/types";

export const SCHEMA_VERSION = 1;

export interface ProjectCable {
  id: string;
  tag: string;
  cableTypeId: string | null;
  name: string;
  family: CableFamily;
  diameterMm: number | null;
  massKgPerM: number | null;
  lengthM: number | null;
  from: string;
  to: string;
  source: "library" | "manual" | "import";
  verified: boolean;
}

export interface Route {
  id: string;
  name: string;
  zone: string;
  level: number;
  kind: ContainmentKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthOverrideM: number | null;
  cableIds: string[];
  forcedProductId: string | null;
  supportSpacingM: number | null;
  reservePct: number | null;
  maxLayers: number | null;
}

export interface Project {
  schemaVersion: number;
  id: string;
  name: string;
  client: string;
  site: string;
  reference: string;
  author: string;
  notes: string;
  currency: string;
  profileId: string;
  rules: SizingRules;
  zones: string[];
  cables: ProjectCable[];
  routes: Route[];
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export interface PriceEntry {
  productId: string;
  unitPrice: number;
  currency: string;
  supplier: string;
  updatedAt: string;
}

export interface Library {
  cableTypes: CableType[];
  products: ContainmentProduct[];
  prices: PriceEntry[];
}

export const uid = (p = "") => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const now = () => new Date().toISOString();

export function newProject(partial: Partial<Project> = {}): Project {
  const profileId = partial.profileId ?? "generic";
  return {
    schemaVersion: SCHEMA_VERSION,
    id: uid("p-"),
    name: "Nouveau projet",
    client: "",
    site: "",
    reference: "",
    author: "",
    notes: "",
    currency: "EUR",
    profileId,
    rules: defaultRules(profileId),
    zones: ["Zone 1"],
    cables: [],
    routes: [],
    createdAt: now(),
    updatedAt: now(),
    revision: 1,
    ...partial,
  };
}

export function newRoute(p: Project, x1: number, y1: number, x2: number, y2: number, kind: ContainmentKind = "perforated_tray"): Route {
  return {
    id: uid("r-"),
    name: `S-${String(p.routes.length + 1).padStart(2, "0")}`,
    zone: p.zones[0] ?? "",
    level: 3,
    kind,
    x1,
    y1,
    x2,
    y2,
    lengthOverrideM: null,
    cableIds: [],
    forcedProductId: null,
    supportSpacingM: null,
    reservePct: null,
    maxLayers: null,
  };
}

export const routeLength = (r: Route) => r.lengthOverrideM ?? Math.hypot(r.x2 - r.x1, r.y2 - r.y1);

export function routeRules(p: Project, r: Route): SizingRules {
  return {
    ...p.rules,
    reservePct: r.reservePct ?? p.rules.reservePct,
    maxLayers: r.maxLayers ?? p.rules.maxLayers,
    supportSpacingM: r.supportSpacingM ?? p.rules.supportSpacingM,
  };
}

export const toEngineCable = (c: ProjectCable): EngineCable => ({
  tag: c.tag,
  diameterMm: c.diameterMm,
  massKgPerM: c.massKgPerM,
  family: c.family,
  verified: c.verified,
});

export function routeCables(p: Project, r: Route): ProjectCable[] {
  const set = new Set(r.cableIds);
  return p.cables.filter((c) => set.has(c.id));
}

// ---------- project file (export / import) ----------

export interface ProjectFile {
  format: "pathitz-project";
  schemaVersion: number;
  exportedAt: string;
  project: Project;
  library: Library;
}

const isStr = (v: unknown): v is string => typeof v === "string";
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown, d = "") => (isStr(v) ? v.slice(0, 500) : d);

/** Upgrades older project files to the current schema. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const v = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0;
  if (v < 1) {
    // v0 (pre-release) had no rules/zones
    raw = { ...raw, schemaVersion: 1 };
  }
  return raw;
}

/** Validates and sanitises an imported project. Throws on structurally invalid data. */
export function sanitizeProject(input: unknown): Project {
  if (!input || typeof input !== "object") throw new Error("invalid_file");
  const raw = migrate(input as Record<string, unknown>);
  if (!Array.isArray(raw.cables) || !Array.isArray(raw.routes)) throw new Error("invalid_file");
  const base = newProject();
  const profileId = str(raw.profileId, "generic");
  const rr = (raw.rules ?? {}) as Partial<SizingRules>;
  const def = defaultRules(profileId);
  const cables: ProjectCable[] = (raw.cables as unknown[]).slice(0, 20000).map((c0) => {
    const c = (c0 ?? {}) as Record<string, unknown>;
    return {
      id: str(c.id) || uid("c-"),
      tag: str(c.tag, "?"),
      cableTypeId: isStr(c.cableTypeId) ? c.cableTypeId : null,
      name: str(c.name),
      family: FAMILIES.includes(c.family as CableFamily) ? (c.family as CableFamily) : "other",
      diameterMm: numOrNull(c.diameterMm),
      massKgPerM: numOrNull(c.massKgPerM),
      lengthM: numOrNull(c.lengthM),
      from: str(c.from),
      to: str(c.to),
      source: c.source === "library" || c.source === "import" ? c.source : "manual",
      verified: c.verified === true,
    };
  });
  const ids = new Set(cables.map((c) => c.id));
  const routes: Route[] = (raw.routes as unknown[]).slice(0, 5000).map((r0) => {
    const r = (r0 ?? {}) as Record<string, unknown>;
    return {
      id: str(r.id) || uid("r-"),
      name: str(r.name, "S"),
      zone: str(r.zone),
      level: numOrNull(r.level) ?? 0,
      kind: ALL_KINDS.includes(r.kind as ContainmentKind) ? (r.kind as ContainmentKind) : "perforated_tray",
      x1: numOrNull(r.x1) ?? 0,
      y1: numOrNull(r.y1) ?? 0,
      x2: numOrNull(r.x2) ?? 1,
      y2: numOrNull(r.y2) ?? 0,
      lengthOverrideM: numOrNull(r.lengthOverrideM),
      cableIds: Array.isArray(r.cableIds) ? r.cableIds.filter((x): x is string => isStr(x) && ids.has(x)) : [],
      forcedProductId: isStr(r.forcedProductId) ? r.forcedProductId : null,
      supportSpacingM: numOrNull(r.supportSpacingM),
      reservePct: numOrNull(r.reservePct),
      maxLayers: numOrNull(r.maxLayers),
    };
  });
  return {
    ...base,
    id: str(raw.id) || base.id,
    name: str(raw.name, base.name),
    client: str(raw.client),
    site: str(raw.site),
    reference: str(raw.reference),
    author: str(raw.author),
    notes: str(raw.notes),
    currency: str(raw.currency, "EUR").slice(0, 3),
    profileId,
    rules: {
      reservePct: numOrNull(rr.reservePct) ?? def.reservePct,
      conduitReservePct: numOrNull(rr.conduitReservePct) ?? def.conduitReservePct,
      maxLayers: numOrNull(rr.maxLayers) ?? def.maxLayers,
      spacingMm: numOrNull(rr.spacingMm) ?? def.spacingMm,
      trayFillLimitPct: rr.trayFillLimitPct === null ? null : numOrNull(rr.trayFillLimitPct) ?? def.trayFillLimitPct,
      trunkingFillLimitPct: rr.trunkingFillLimitPct === null ? null : numOrNull(rr.trunkingFillLimitPct) ?? def.trunkingFillLimitPct,
      conduitFill: {
        one: numOrNull(rr.conduitFill?.one) ?? def.conduitFill.one,
        two: numOrNull(rr.conduitFill?.two) ?? def.conduitFill.two,
        more: numOrNull(rr.conduitFill?.more) ?? def.conduitFill.more,
      },
      supportSpacingM: rr.supportSpacingM === null ? null : numOrNull(rr.supportSpacingM) ?? def.supportSpacingM,
      mechanicalCheck: rr.mechanicalCheck !== false,
    },
    zones: Array.isArray(raw.zones) ? raw.zones.filter(isStr).slice(0, 200) : base.zones,
    cables,
    routes,
    createdAt: str(raw.createdAt, base.createdAt),
    updatedAt: now(),
    revision: numOrNull(raw.revision) ?? 1,
    schemaVersion: SCHEMA_VERSION,
  };
}

export function sanitizeProduct(o: Record<string, unknown>): ContainmentProduct {
  return {
    id: str(o.id) || uid("cp-"),
    manufacturer: str(o.manufacturer, "?"),
    range: str(o.range),
    kind: ALL_KINDS.includes(o.kind as ContainmentKind) ? (o.kind as ContainmentKind) : "perforated_tray",
    material: str(o.material),
    widthMm: numOrNull(o.widthMm),
    heightMm: numOrNull(o.heightMm),
    usableWidthMm: numOrNull(o.usableWidthMm),
    usableHeightMm: numOrNull(o.usableHeightMm),
    nominalDiameterMm: numOrNull(o.nominalDiameterMm),
    innerDiameterMm: numOrNull(o.innerDiameterMm),
    maxLoadKgPerM: numOrNull(o.maxLoadKgPerM),
    spanM: numOrNull(o.spanM),
    selfWeightKgPerM: numOrNull(o.selfWeightKgPerM),
    source: str(o.source),
    sourceDate: str(o.sourceDate),
    version: str(o.version),
    verified: o.verified === true,
  };
}

export function sanitizeCableType(o: Record<string, unknown>): CableType {
  return {
    id: str(o.id) || uid("ct-"),
    name: str(o.name, "?"),
    family: FAMILIES.includes(o.family as CableFamily) ? (o.family as CableFamily) : "other",
    cores: numOrNull(o.cores),
    sectionMm2: numOrNull(o.sectionMm2),
    outerDiameterMm: numOrNull(o.outerDiameterMm),
    massKgPerM: numOrNull(o.massKgPerM),
    source: str(o.source),
    verified: o.verified === true,
  };
}

export function parseProjectFile(text: string): { project: Project; library: Partial<Library> } {
  if (text.length > 30_000_000) throw new Error("file_too_large");
  const data = JSON.parse(text) as Record<string, unknown>;
  const isWrapped = data && data.format === "pathitz-project";
  const project = sanitizeProject(isWrapped ? data.project : data);
  const lib = (isWrapped ? data.library : {}) as Record<string, unknown>;
  return {
    project,
    library: {
      cableTypes: Array.isArray(lib?.cableTypes) ? lib.cableTypes.map((x) => sanitizeCableType(x as Record<string, unknown>)) : [],
      products: Array.isArray(lib?.products) ? lib.products.map((x) => sanitizeProduct(x as Record<string, unknown>)) : [],
      prices: Array.isArray(lib?.prices)
        ? (lib.prices as Record<string, unknown>[])
            .filter((x) => isStr(x?.productId) && typeof x?.unitPrice === "number")
            .map((x) => ({ productId: x.productId as string, unitPrice: x.unitPrice as number, currency: str(x.currency, "EUR"), supplier: str(x.supplier), updatedAt: str(x.updatedAt) }))
        : [],
    },
  };
}

export function buildProjectFile(p: Project, lib: Library): ProjectFile {
  const usedTypes = new Set(p.cables.map((c) => c.cableTypeId).filter(Boolean));
  return {
    format: "pathitz-project",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now(),
    project: p,
    library: {
      cableTypes: lib.cableTypes.filter((c) => usedTypes.has(c.id)),
      products: lib.products,
      prices: lib.prices,
    },
  };
}
