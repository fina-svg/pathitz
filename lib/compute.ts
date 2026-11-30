import { getProfile, sizeRoute, type ContainmentProduct, type ResultStatus, type RouteSizing } from "./engine";
import { routeCables, routeLength, routeRules, toEngineCable, type Library, type Project, type Route } from "./model";

export interface RouteResult {
  route: Route;
  lengthM: number;
  sizing: RouteSizing;
  product: ContainmentProduct | null;
  status: ResultStatus | "empty";
  unitPrice: number | null;
  cost: number | null;
}

export interface BomLine {
  product: ContainmentProduct;
  lengthM: number;
  routes: string[];
  unitPrice: number | null;
  cost: number | null;
}

export interface ProjectResults {
  engineVersion: string;
  profileName: string;
  routes: RouteResult[];
  bom: BomLine[];
  totals: {
    lengthM: number;
    cost: number | null;
    missingPrices: number;
    cableLoadKg: number;
    compliant: number;
    toVerify: number;
    nonCompliant: number;
    empty: number;
  };
  unassignedCables: number;
}

export function priceLookup(lib: Library, currency: string) {
  return (productId: string): number | null => {
    const e = lib.prices.find((x) => x.productId === productId && x.currency === currency);
    return e ? e.unitPrice : null;
  };
}

/** Single source of truth for UI tables, reports and exports. Deterministic for a given input. */
export function computeProject(p: Project, lib: Library): ProjectResults {
  const price = priceLookup(lib, p.currency);
  const routes: RouteResult[] = p.routes.map((route) => {
    const cables = routeCables(p, route).map(toEngineCable);
    const sizing = sizeRoute({ kind: route.kind, cables, products: lib.products, rules: routeRules(p, route), forcedProductId: route.forcedProductId });
    const product = sizing.selected ? lib.products.find((x) => x.id === sizing.selected!.productId) ?? null : null;
    const lengthM = routeLength(route);
    const unitPrice = product ? price(product.id) : null;
    return {
      route,
      lengthM,
      sizing,
      product,
      status: cables.length === 0 ? "empty" : sizing.selected ? sizing.selected.status : "non_compliant",
      unitPrice,
      cost: unitPrice != null ? unitPrice * lengthM : null,
    };
  });

  const bomMap = new Map<string, BomLine>();
  for (const r of routes) {
    if (!r.product) continue;
    const line = bomMap.get(r.product.id) ?? { product: r.product, lengthM: 0, routes: [], unitPrice: r.unitPrice, cost: null };
    line.lengthM += r.lengthM;
    line.routes.push(r.route.name);
    bomMap.set(r.product.id, line);
  }
  const bom = [...bomMap.values()]
    .map((l) => ({ ...l, cost: l.unitPrice != null ? l.unitPrice * l.lengthM : null }))
    .sort((a, b) => a.product.kind.localeCompare(b.product.kind) || a.product.id.localeCompare(b.product.id));

  const assigned = new Set(p.routes.flatMap((r) => r.cableIds));
  const costs = bom.map((b) => b.cost);
  return {
    engineVersion: routes[0]?.sizing.engineVersion ?? "1.0.0",
    profileName: getProfile(p.profileId).name,
    routes,
    bom,
    totals: {
      lengthM: routes.reduce((a, r) => a + r.lengthM, 0),
      cost: costs.length && costs.every((c) => c != null) ? costs.reduce((a, c) => a + (c as number), 0) : null,
      missingPrices: costs.filter((c) => c == null).length,
      cableLoadKg: routes.reduce((a, r) => a + (r.sizing.selected?.load.cablesKgPerM ?? 0) * r.lengthM, 0),
      compliant: routes.filter((r) => r.status === "compliant").length,
      toVerify: routes.filter((r) => r.status === "to_verify").length,
      nonCompliant: routes.filter((r) => r.status === "non_compliant").length,
      empty: routes.filter((r) => r.status === "empty").length,
    },
    unassignedCables: p.cables.filter((c) => !assigned.has(c.id)).length,
  };
}

export function productLabel(p: ContainmentProduct | null | undefined): string {
  if (!p) return "—";
  if (p.innerDiameterMm != null || p.nominalDiameterMm != null) return `${p.range} Ø${p.nominalDiameterMm ?? "?"} (int. ${p.innerDiameterMm ?? "?"})`;
  return `${p.range} ${p.widthMm ?? "?"}×${p.heightMm ?? "?"}`;
}
