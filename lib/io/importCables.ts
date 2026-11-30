import { FAMILIES, type CableFamily, type CableType } from "../engine/types";
import { uid, type ProjectCable } from "../model";

export interface ImportIssue {
  row: number;
  level: "error" | "warning";
  code: "missing_diameter" | "invalid_number" | "missing_tag" | "unknown_type" | "formula_ignored" | "too_many_rows";
  field?: string;
}

export interface ImportResult {
  cables: ProjectCable[];
  issues: ImportIssue[];
  mapped: Record<string, string | null>;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ø]+/g, " ")
    .trim();

const ALIASES: Record<string, string[]> = {
  tag: ["tag", "repere", "ref", "reference", "id", "circuit", "cable id", "n", "no"],
  type: ["type", "designation", "cable", "cable type", "type cable", "modele", "model"],
  diameter: ["diametre", "diameter", "ø", "od", "o d", "diametre exterieur", "outer diameter", "diam", "d mm", "diametre mm", "diameter mm"],
  mass: ["masse", "mass", "poids", "weight", "kg m", "masse lineique", "masse kg m", "weight kg m"],
  length: ["longueur", "length", "l", "l m", "longueur m", "length m"],
  from: ["origine", "from", "depart", "source", "de"],
  to: ["destination", "to", "arrivee", "vers", "a"],
  family: ["famille", "family", "fonction", "function", "categorie", "category"],
  qty: ["quantite", "qty", "quantity", "nb", "nombre", "qte"],
};

export const MAX_ROWS = 20000;

function detectColumns(header: string[]): Record<string, number | null> {
  const h = header.map(norm);
  const out: Record<string, number | null> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    let idx = h.findIndex((x) => names.includes(x));
    if (idx < 0) idx = h.findIndex((x) => names.some((n) => n.length > 3 && x.startsWith(n)));
    out[field] = idx >= 0 ? idx : null;
  }
  return out;
}

function num(s: string | undefined): number | null | "bad" {
  if (s == null) return null;
  const t = String(s).trim().replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : "bad";
}

function famOf(s: string): CableFamily | null {
  const n = norm(s);
  if (!n) return null;
  if (FAMILIES.includes(n as CableFamily)) return n as CableFamily;
  if (/puiss|power|energ/.test(n)) return "power";
  if (/comm|control|contr/.test(n)) return "control";
  if (/data|donn|vdi|reseau|fibre|courant faible/.test(n)) return "data";
  if (/pv|solaire|solar|photo/.test(n)) return "pv";
  if (/hta|mv|moyenne/.test(n)) return "mv";
  return "other";
}

/** Maps a raw table (first row = header) to project cables. Never invents a diameter. */
export function mapCableRows(rows: string[][], library: CableType[], formulaCells: { row: number; col: number }[] = []): ImportResult {
  const issues: ImportIssue[] = [];
  if (rows.length < 2) return { cables: [], issues, mapped: {} };
  const cols = detectColumns(rows[0]);
  const mapped = Object.fromEntries(Object.entries(cols).map(([k, i]) => [k, i == null ? null : rows[0][i]]));
  const byName = new Map(library.map((c) => [norm(c.name), c]));
  for (const f of formulaCells) issues.push({ row: f.row + 1, level: "warning", code: "formula_ignored" });

  const cables: ProjectCable[] = [];
  const body = rows.slice(1);
  if (body.length > MAX_ROWS) issues.push({ row: MAX_ROWS + 2, level: "error", code: "too_many_rows" });
  body.slice(0, MAX_ROWS).forEach((r, i) => {
    const line = i + 2;
    const get = (k: string) => (cols[k] != null ? (r[cols[k] as number] ?? "").trim().slice(0, 200) : "");
    const typeName = get("type");
    const lib = typeName ? byName.get(norm(typeName)) : undefined;
    if (typeName && !lib && cols.diameter == null) issues.push({ row: line, level: "warning", code: "unknown_type" });

    const read = (k: string): number | null => {
      const v = num(get(k));
      if (v === "bad") {
        issues.push({ row: line, level: "error", code: "invalid_number", field: k });
        return null;
      }
      return v;
    };
    const d = read("diameter");
    const m = read("mass");
    const len = read("length");
    const qtyRaw = read("qty");
    const qty = qtyRaw != null && qtyRaw >= 1 ? Math.min(500, Math.round(qtyRaw)) : 1;
    let tag = get("tag");
    if (!tag) {
      tag = `C-${String(cables.length + 1).padStart(3, "0")}`;
      issues.push({ row: line, level: "warning", code: "missing_tag" });
    }
    const diameterMm = d != null && d > 0 ? d : lib?.outerDiameterMm ?? null;
    if (diameterMm == null) issues.push({ row: line, level: "error", code: "missing_diameter" });
    const fromFile = d != null && d > 0;
    for (let q = 1; q <= qty; q++) {
      cables.push({
        id: uid("c-"),
        tag: qty > 1 ? `${tag}.${q}` : tag,
        cableTypeId: lib?.id ?? null,
        name: typeName || lib?.name || "",
        family: famOf(get("family")) ?? lib?.family ?? "other",
        diameterMm,
        massKgPerM: m ?? lib?.massKgPerM ?? null,
        lengthM: len,
        from: get("from"),
        to: get("to"),
        source: "import",
        verified: fromFile ? false : lib?.verified ?? false,
      });
    }
  });
  return { cables, issues, mapped };
}

/** Reads the first worksheet of an .xlsx file. Formulas are never evaluated: only cached values are used. */
export async function readXlsx(buf: ArrayBuffer): Promise<{ rows: string[][]; formulaCells: { row: number; col: number }[] }> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const rows: string[][] = [];
  const formulaCells: { row: number; col: number }[] = [];
  if (!ws) return { rows, formulaCells };
  ws.eachRow({ includeEmpty: false }, (row, rn) => {
    if (rows.length > MAX_ROWS + 1) return;
    const out: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell, cn) => {
      const v = cell.value as unknown;
      let s = "";
      if (v == null) s = "";
      else if (typeof v === "object" && v !== null && "formula" in (v as object)) {
        formulaCells.push({ row: rows.length, col: cn - 1 });
        const res = (v as { result?: unknown }).result;
        s = typeof res === "number" || typeof res === "string" ? String(res) : "";
      } else if (typeof v === "object" && v !== null && "richText" in (v as object)) {
        s = ((v as { richText: { text: string }[] }).richText ?? []).map((x) => x.text).join("");
      } else if (typeof v === "object" && v !== null && "text" in (v as object)) {
        s = String((v as { text: unknown }).text);
      } else if (v instanceof Date) s = v.toISOString();
      else s = String(v);
      out[cn - 1] = s;
    });
    for (let i = 0; i < out.length; i++) if (out[i] == null) out[i] = "";
    void rn;
    rows.push(out);
  });
  return { rows, formulaCells };
}
