import { productLabel, type ProjectResults } from "../compute";
import { getProfile, ENGINE_VERSION } from "../engine";
import type { Lang } from "../i18n-core";
import { translate } from "../i18n-core";
import type { Project } from "../model";

/** Structured report content shared by PDF, Excel and CSV exports (single source of truth). */
export interface ReportData {
  lang: Lang;
  title: string;
  generatedAt: string;
  engineVersion: string;
  info: [string, string][];
  summary: [string, string][];
  rules: [string, string][];
  references: string[][];
  resultsHead: string[];
  results: (string | number)[][];
  checksHead: string[];
  checks: (string | number)[][];
  bomHead: string[];
  bom: (string | number)[][];
  issues: string[][];
  cablesHead: string[];
  cables: (string | number)[][];
  disclaimer: string;
}

const r1 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : Math.round(n * 10) / 10);
const r2 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : Math.round(n * 100) / 100);
const r3 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "" : Math.round(n * 1000) / 1000);

export function buildReport(p: Project, res: ProjectResults, lang: Lang): ReportData {
  const t = (k: string, prm?: Record<string, string | number>) => translate(lang, k, prm);
  const prof = getProfile(p.profileId);
  const tot = res.totals;
  const ru = p.rules;
  return {
    lang,
    title: t("rep.docTitle"),
    generatedAt: new Date().toISOString(),
    engineVersion: ENGINE_VERSION,
    info: [
      [t("proj.name"), p.name],
      [t("proj.client"), p.client],
      [t("proj.site"), p.site],
      [t("proj.reference"), p.reference],
      [t("proj.author"), p.author],
      [t("proj.revision"), String(p.revision)],
      [t("proj.profile"), prof.name],
      [t("rep.engine"), `v${ENGINE_VERSION}`],
    ],
    summary: [
      [t("dash.routes"), String(p.routes.length)],
      [t("dash.cables"), String(p.cables.length)],
      [t("ov.totalLength"), `${r1(tot.lengthM)} m`],
      [t("status.compliant"), String(tot.compliant)],
      [t("status.to_verify"), String(tot.toVerify)],
      [t("status.non_compliant"), String(tot.nonCompliant)],
      [t("ov.cableMass"), `${r1(tot.cableLoadKg)} kg`],
      [t("ov.cost"), tot.cost == null ? t("rep.costIncomplete", { n: tot.missingPrices }) : `${r2(tot.cost)} ${p.currency}`],
      [t("ov.unassigned"), String(res.unassignedCables)],
    ],
    rules: [
      [t("rules.reserve"), `${ru.reservePct} %`],
      [t("rules.maxLayers"), String(ru.maxLayers)],
      [t("rules.spacing"), `${ru.spacingMm} mm`],
      [t("rules.trayFill"), ru.trayFillLimitPct == null ? t("status.na") : `${ru.trayFillLimitPct} %`],
      [t("rules.trunkingFill"), ru.trunkingFillLimitPct == null ? t("status.na") : `${ru.trunkingFillLimitPct} %`],
      [t("rules.conduitFillAll"), `${ru.conduitFill.one} / ${ru.conduitFill.two} / ${ru.conduitFill.more} %`],
      [t("rules.conduitReserve"), `${ru.conduitReservePct} %`],
      [t("rules.supportSpacing"), ru.supportSpacingM == null ? "—" : `${ru.supportSpacingM} m`],
      [t("rules.mechanical"), ru.mechanicalCheck ? t("common.yes") : t("common.no")],
      [t("rep.method"), t("rep.methodText")],
    ],
    references: prof.references.map((x) => [x.code, x.edition, x.scope, x.rule, x.limits]),
    resultsHead: [t("siz.route"), t("des.zone"), t("des.kind"), t("des.length") + " (m)", t("dash.cables"), t("siz.product"), t("siz.fill") + " (%)", t("siz.reserve") + " (%)", t("siz.layers"), t("siz.load") + " (kg/m)", "q (kN/m)", t("siz.status")],
    results: res.routes.map((r) => {
      const s = r.sizing.selected;
      return [
        r.route.name,
        r.route.zone,
        t("kind." + r.route.kind),
        r1(r.lengthM),
        r.route.cableIds.length,
        productLabel(r.product) + (r.sizing.forced ? ` (${t("rep.forced")})` : ""),
        s ? r1(s.fillPct) : "",
        s ? r1(s.reservePct) : "",
        s ? s.layers : "",
        s ? r2(s.load.totalKgPerM) : "",
        s ? r3(s.load.qKNPerM) : "",
        t("status." + r.status),
      ];
    }),
    checksHead: [t("siz.route"), t("rep.check"), t("rep.value"), t("rep.limit"), t("siz.status"), t("rep.note")],
    checks: res.routes.flatMap((r) =>
      (r.sizing.selected?.checks ?? []).map((c) => [r.route.name, t("check." + c.id), c.value ?? "", c.limit ?? "", t("status." + c.status), c.note ? t("note." + c.note) : ""])
    ),
    bomHead: [t("lib.manufacturer"), t("siz.product"), t("lib.material"), t("des.length") + " (m)", t("dash.routes"), t("rep.unitPrice"), t("siz.cost"), t("lib.source")],
    bom: res.bom.map((b) => [b.product.manufacturer, productLabel(b.product), b.product.material, r1(b.lengthM), b.routes.join(", "), b.unitPrice == null ? "" : r2(b.unitPrice), b.cost == null ? "" : r2(b.cost), `${b.product.source} (${b.product.sourceDate})`]),
    issues: res.routes.flatMap((r) => {
      const grouped = new Map<string, string[]>();
      r.sizing.issues.forEach((i) => grouped.set(`${i.level}|${i.code}`, [...(grouped.get(`${i.level}|${i.code}`) ?? []), i.tag ?? ""]));
      return [...grouped.entries()].map(([k, tags]) => {
        const [level, code] = k.split("|");
        return [r.route.name, level === "error" ? t("rep.error") : t("rep.warning"), t("issue." + code), tags.filter(Boolean).join(", ")];
      });
    }),
    cablesHead: [t("cab.tag"), t("cab.type"), t("cab.family"), t("cab.diameter"), t("cab.mass"), t("cab.length"), t("cab.from"), t("cab.to"), t("cab.data")],
    cables: p.cables.map((c) => [c.tag, c.name, t("family." + c.family), c.diameterMm ?? t("cab.missing"), c.massKgPerM ?? "", c.lengthM ?? "", c.from, c.to, c.verified ? t("cab.verified") : t("cab.unverified")]),
    disclaimer: t("rep.disclaimer"),
  };
}
