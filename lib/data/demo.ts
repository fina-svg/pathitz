import { newProject, uid, type Library, type Project, type ProjectCable, type Route } from "../model";

/** Demonstration project built from the indicative seed library. */
export function buildDemo(lib: Library, name: string): Project {
  const p = newProject({ name, client: "Démo", site: "Bâtiment A", reference: "DEMO-001", zones: ["Local TGBT", "Atelier", "Toiture PV"] });
  const pick = (n: string) => lib.cableTypes.find((c) => c.name === n);
  const spec: [string, string, number, string, string][] = [
    ["U1000 R2V 4G50", "TGBT-01", 2, "TGBT", "TD Atelier"],
    ["U1000 R2V 5G16", "TD-A", 3, "TD Atelier", "Machines"],
    ["U1000 R2V 5G6", "PRC", 4, "TD Atelier", "Prises"],
    ["U1000 R2V 3G2,5", "ECL", 6, "TD Atelier", "Éclairage"],
    ["RO2V 7G1,5", "CMD", 2, "Automate", "Moteurs"],
    ["Cat6 U/FTP", "RJ", 8, "Baie", "Postes"],
    ["PV H1Z2Z2-K 1x6", "PV", 8, "Strings", "Onduleur"],
    ["U1000 R2V 1x95", "OND", 4, "Onduleur", "TGBT"],
  ];
  const cables: ProjectCable[] = [];
  for (const [n, prefix, qty, from, to] of spec) {
    const t = pick(n);
    for (let i = 1; i <= qty; i++) {
      cables.push({
        id: uid("c-"),
        tag: `${prefix}-${String(i).padStart(2, "0")}`,
        cableTypeId: t?.id ?? null,
        name: n,
        family: t?.family ?? "other",
        diameterMm: t?.outerDiameterMm ?? null,
        massKgPerM: t?.massKgPerM ?? null,
        lengthM: 20 + i * 3,
        from,
        to,
        source: t ? "library" : "manual",
        verified: t?.verified ?? false,
      });
    }
  }
  const ids = (prefixes: string[]) => cables.filter((c) => prefixes.some((pr) => c.tag.startsWith(pr + "-"))).map((c) => c.id);
  const mk = (name: string, zone: string, x1: number, y1: number, x2: number, y2: number, kind: Route["kind"], cab: string[]): Route => ({
    id: uid("r-"),
    name,
    zone,
    level: kind === "conduit_tpc" ? -0.8 : 3,
    kind,
    x1,
    y1,
    x2,
    y2,
    lengthOverrideM: null,
    cableIds: ids(cab),
    forcedProductId: null,
    supportSpacingM: null,
    reservePct: null,
    maxLayers: null,
  });
  p.cables = cables;
  p.routes = [
    mk("S-01", "Local TGBT", 0, 0, 12, 0, "ladder", ["TGBT", "OND"]),
    mk("S-02", "Atelier", 12, 0, 12, 10, "perforated_tray", ["TD", "PRC", "ECL", "CMD"]),
    mk("S-03", "Atelier", 12, 10, 26, 10, "wire_tray", ["RJ", "ECL"]),
    mk("S-04", "Toiture PV", 0, 0, 0, -9, "perforated_tray", ["PV"]),
    mk("S-05", "Toiture PV", 0, -9, 8, -9, "conduit_irl", ["PV"].slice(0, 1)),
  ];
  // the last route carries only 4 PV cables in a conduit
  p.routes[4].cableIds = p.routes[4].cableIds.slice(0, 4);
  return p;
}
