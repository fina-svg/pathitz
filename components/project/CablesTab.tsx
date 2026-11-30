"use client";

import { useMemo, useState } from "react";
import { Btn, Card, Empty, Field, Modal, NumIn, TextIn, useToast } from "@/components/app/ui";
import { FAMILIES, type CableFamily } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { toCSV } from "@/lib/io/csv";
import { downloadText, MAX_IMPORT_BYTES, pickFile, safeName } from "@/lib/io/download";
import { mapCableRows, readXlsx, type ImportResult } from "@/lib/io/importCables";
import { parseCSV } from "@/lib/io/csv";
import { uid, type ProjectCable } from "@/lib/model";
import { useStore } from "@/lib/store";

export const FAMILY_COLORS: Record<CableFamily, string> = {
  power: "#5aa8e8",
  control: "#f0a531",
  data: "#4fe0b0",
  pv: "#e8647a",
  mv: "#b48cf2",
  other: "#8fa6bd",
};

export default function CablesTab() {
  const t = useT();
  const { current: p, update, library, backup } = useStore();
  const [q, setQ] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const { toast, node } = useToast();

  const routeCount = useMemo(() => {
    const m = new Map<string, number>();
    p?.routes.forEach((r) => r.cableIds.forEach((id) => m.set(id, (m.get(id) ?? 0) + 1)));
    return m;
  }, [p?.routes]);

  if (!p) return null;
  const list = p.cables.filter((c) => {
    if (onlyMissing && c.diameterMm != null && (c.massKgPerM != null || !p.rules.mechanicalCheck)) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [c.tag, c.name, c.from, c.to, c.family].some((x) => x.toLowerCase().includes(s));
  });
  const missingD = p.cables.filter((c) => c.diameterMm == null).length;
  const missingM = p.cables.filter((c) => c.massKgPerM == null).length;

  const edit = (id: string, patch: Partial<ProjectCable>) =>
    update((x) => ({ ...x, cables: x.cables.map((c) => (c.id === id ? { ...c, ...patch, source: patch.diameterMm !== undefined || patch.massKgPerM !== undefined ? "manual" : c.source, verified: patch.diameterMm !== undefined || patch.massKgPerM !== undefined ? false : c.verified } : c)) }));

  const addBlank = () =>
    update((x) => ({
      ...x,
      cables: [...x.cables, { id: uid("c-"), tag: `C-${String(x.cables.length + 1).padStart(3, "0")}`, cableTypeId: null, name: "", family: "power", diameterMm: null, massKgPerM: null, lengthM: null, from: "", to: "", source: "manual", verified: false }],
    }));

  const removeSel = () => {
    update((x) => ({
      ...x,
      cables: x.cables.filter((c) => !sel.has(c.id)),
      routes: x.routes.map((r) => ({ ...r, cableIds: r.cableIds.filter((id) => !sel.has(id)) })),
    }));
    setSel(new Set());
  };

  const doImport = async () => {
    const f = await pickFile(".csv,.txt,.xlsx");
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) return toast(t("err.tooLarge"), "err");
    try {
      let rows: string[][];
      let formulaCells: { row: number; col: number }[] = [];
      if (f.name.toLowerCase().endsWith(".xlsx")) ({ rows, formulaCells } = await readXlsx(await f.arrayBuffer()));
      else rows = parseCSV(await f.text());
      setPreview(mapCableRows(rows, library.cableTypes, formulaCells));
    } catch {
      toast(t("err.invalidFile"), "err");
    }
  };

  const confirmImport = async () => {
    if (!preview) return;
    await backup("before_cable_import");
    update((x) => ({ ...x, cables: [...x.cables, ...preview.cables] }));
    useStore.getState().audit("cables_imported", String(preview.cables.length));
    toast(t("cab.imported", { n: preview.cables.length }));
    setPreview(null);
  };

  const exportCsv = () => {
    const rows = [["Tag", "Type", "Famille", "Diamètre (mm)", "Masse (kg/m)", "Longueur (m)", "Origine", "Destination", "Source", "Vérifié"]];
    p.cables.forEach((c) => rows.push([c.tag, c.name, c.family, c.diameterMm ?? "", c.massKgPerM ?? "", c.lengthM ?? "", c.from, c.to, c.source, c.verified ? "oui" : "non"] as string[]));
    downloadText(toCSV(rows), `${safeName(p.name)}_cables.csv`, "text/csv");
  };

  const template = () =>
    downloadText(toCSV([["Tag", "Type", "Diamètre (mm)", "Masse (kg/m)", "Longueur (m)", "Origine", "Destination", "Famille", "Quantité"], ["C-001", "U1000 R2V 5G6", "", "", "25", "TD-1", "Machine 1", "power", "1"]]), "pathitz_modele_cables.csv", "text/csv");

  const allChecked = list.length > 0 && list.every((c) => sel.has(c.id));

  return (
    <div className="page">
      {(missingD > 0 || (p.rules.mechanicalCheck && missingM > 0)) && (
        <div className={missingD > 0 ? "alert" : "alert w"}>
          {missingD > 0 && <div>✕ {t("cab.missingD", { n: missingD })}</div>}
          {p.rules.mechanicalCheck && missingM > 0 && <div>! {t("cab.missingM", { n: missingM })}</div>}
        </div>
      )}
      <Card
        title={`${t("tab.cables")} · ${p.cables.length}`}
        actions={
          <>
            <input className="in" style={{ width: 200 }} placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="chk"><input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />{t("cab.onlyMissing")}</label>
            <Btn size="sm" variant="danger" disabled={sel.size === 0} onClick={removeSel}>{t("common.delete")} ({sel.size})</Btn>
            <Btn size="sm" onClick={template}>{t("cab.template")}</Btn>
            <Btn size="sm" onClick={exportCsv}>CSV ⇩</Btn>
            <Btn size="sm" onClick={doImport}>⇪ {t("cab.import")}</Btn>
            <Btn size="sm" onClick={addBlank}>+ {t("cab.manual")}</Btn>
            <Btn size="sm" variant="primary" onClick={() => setAdding(true)}>+ {t("cab.fromLib")}</Btn>
          </>
        }
      >
        {p.cables.length === 0 ? (
          <Empty title={t("cab.empty")}>
            <p style={{ maxWidth: 420, margin: 0 }}>{t("cab.emptySub")}</p>
          </Empty>
        ) : (
          <div className="tbl-wrap" style={{ maxHeight: "calc(100vh - 290px)" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th><input type="checkbox" checked={allChecked} onChange={() => setSel(allChecked ? new Set() : new Set(list.map((c) => c.id)))} /></th>
                  <th>{t("cab.tag")}</th>
                  <th>{t("cab.type")}</th>
                  <th>{t("cab.family")}</th>
                  <th>{t("cab.diameter")}</th>
                  <th>{t("cab.mass")}</th>
                  <th>{t("cab.length")}</th>
                  <th>{t("cab.from")}</th>
                  <th>{t("cab.to")}</th>
                  <th>{t("cab.data")}</th>
                  <th>{t("dash.routes")}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className={sel.has(c.id) ? "sel" : ""}>
                    <td><input type="checkbox" checked={sel.has(c.id)} onChange={() => { const n = new Set(sel); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); setSel(n); }} /></td>
                    <td><input className="in mono" value={c.tag} onChange={(e) => edit(c.id, { tag: e.target.value })} style={{ width: 90 }} /></td>
                    <td><input className="in" value={c.name} onChange={(e) => edit(c.id, { name: e.target.value })} style={{ minWidth: 150 }} /></td>
                    <td>
                      <span className="fam" style={{ background: FAMILY_COLORS[c.family] }} />
                      <select className="in" style={{ width: 110, display: "inline-block" }} value={c.family} onChange={(e) => edit(c.id, { family: e.target.value as CableFamily })}>
                        {FAMILIES.map((f) => <option key={f} value={f}>{t("family." + f)}</option>)}
                      </select>
                    </td>
                    <td className={c.diameterMm == null ? "miss" : ""} style={{ width: 90 }}><NumIn value={c.diameterMm} onChange={(v) => edit(c.id, { diameterMm: v })} placeholder={t("cab.missing")} /></td>
                    <td className={c.massKgPerM == null && p.rules.mechanicalCheck ? "miss" : ""} style={{ width: 90 }}><NumIn value={c.massKgPerM} onChange={(v) => edit(c.id, { massKgPerM: v })} /></td>
                    <td style={{ width: 80 }}><NumIn value={c.lengthM} onChange={(v) => edit(c.id, { lengthM: v })} /></td>
                    <td><input className="in" value={c.from} onChange={(e) => edit(c.id, { from: e.target.value })} style={{ width: 110 }} /></td>
                    <td><input className="in" value={c.to} onChange={(e) => edit(c.id, { to: e.target.value })} style={{ width: 110 }} /></td>
                    <td>
                      <span className={"tag" + (c.verified ? "" : " warn")} title={t("cab.src." + c.source)}>
                        {c.verified ? t("cab.verified") : t("cab.unverified")}
                      </span>
                    </td>
                    <td className="n">{routeCount.get(c.id) ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adding && <AddFromLibrary onClose={() => setAdding(false)} />}
      {preview && (
        <Modal title={t("cab.importTitle")} onClose={() => setPreview(null)} wide>
          <div className="kpis">
            <div className="kpi"><small>{t("cab.toImport")}</small><b>{preview.cables.length}</b></div>
            <div className="kpi"><small>{t("cab.errors")}</small><b style={{ color: "var(--bad)" }}>{preview.issues.filter((i) => i.level === "error").length}</b></div>
            <div className="kpi"><small>{t("cab.warnings")}</small><b style={{ color: "var(--warn)" }}>{preview.issues.filter((i) => i.level === "warning").length}</b></div>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>
            {t("cab.mapping")}:{" "}
            {Object.entries(preview.mapped).map(([k, v]) => (
              <span key={k} className="tag" style={{ marginRight: 4 }}>
                {t("cab.f." + k)} → {v ?? "—"}
              </span>
            ))}
          </div>
          {preview.issues.length > 0 && (
            <div className="tbl-wrap" style={{ maxHeight: 180 }}>
              <table className="tbl">
                <tbody>
                  {preview.issues.slice(0, 200).map((i, k) => (
                    <tr key={k}>
                      <td className="mono">{t("cab.row")} {i.row}</td>
                      <td><span className={"st st-" + (i.level === "error" ? "fail" : "verify")}>{i.level === "error" ? "✕" : "!"} {t("imp." + i.code)}{i.field ? ` (${t("cab.f." + i.field)})` : ""}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="tbl-wrap" style={{ maxHeight: 260 }}>
            <table className="tbl">
              <thead><tr><th>{t("cab.tag")}</th><th>{t("cab.type")}</th><th>{t("cab.diameter")}</th><th>{t("cab.mass")}</th><th>{t("cab.length")}</th><th>{t("cab.from")}</th><th>{t("cab.to")}</th></tr></thead>
              <tbody>
                {preview.cables.slice(0, 300).map((c) => (
                  <tr key={c.id}>
                    <td className="mono">{c.tag}</td><td>{c.name}</td>
                    <td className={"n" + (c.diameterMm == null ? " miss" : "")}>{c.diameterMm == null ? t("cab.missing") : fmt(c.diameterMm)}</td>
                    <td className="n">{fmt(c.massKgPerM, 2)}</td><td className="n">{fmt(c.lengthM)}</td><td>{c.from}</td><td>{c.to}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="note">{t("cab.importNote")}</div>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn onClick={() => setPreview(null)}>{t("common.cancel")}</Btn>
            <Btn variant="primary" disabled={preview.cables.length === 0} onClick={confirmImport}>{t("cab.confirmImport", { n: preview.cables.length })}</Btn>
          </div>
        </Modal>
      )}
      {node}
    </div>
  );
}

/** Adds cables of a library type to the project; with `routeId` they are also assigned to that route. */
export function AddFromLibrary({ onClose, routeId }: { onClose: () => void; routeId?: string }) {
  const t = useT();
  const { library, update } = useStore();
  const [typeId, setTypeId] = useState(library.cableTypes[0]?.id ?? "");
  const [filter, setFilter] = useState("");
  const [qty, setQty] = useState<number | null>(1);
  const [prefix, setPrefix] = useState("C");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [len, setLen] = useState<number | null>(null);
  const types = library.cableTypes.filter((c) => c.name.toLowerCase().includes(filter.toLowerCase()));
  const ct = library.cableTypes.find((c) => c.id === typeId);

  const add = () => {
    if (!ct) return;
    const n = Math.max(1, Math.min(500, Math.round(qty ?? 1)));
    update((x) => {
      const start = x.cables.filter((c) => c.tag.startsWith(prefix + "-")).length;
      const added: ProjectCable[] = Array.from({ length: n }, (_, i) => ({
        id: uid("c-"),
        tag: `${prefix}-${String(start + i + 1).padStart(3, "0")}`,
        cableTypeId: ct.id,
        name: ct.name,
        family: ct.family,
        diameterMm: ct.outerDiameterMm,
        massKgPerM: ct.massKgPerM,
        lengthM: len,
        from,
        to,
        source: "library",
        verified: ct.verified,
      }));
      const ids = added.map((c) => c.id);
      return {
        ...x,
        cables: [...x.cables, ...added],
        routes: routeId ? x.routes.map((r) => (r.id === routeId ? { ...r, cableIds: [...r.cableIds, ...ids] } : r)) : x.routes,
      };
    });
    onClose();
  };

  return (
    <Modal title={t("cab.fromLib")} onClose={onClose}>
      <input className="in" placeholder={t("common.search")} value={filter} onChange={(e) => setFilter(e.target.value)} />
      <select className="in" size={8} value={typeId} onChange={(e) => setTypeId(e.target.value)}>
        {types.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} — Ø {c.outerDiameterMm ?? "?"} mm · {c.massKgPerM ?? "?"} kg/m {c.verified ? "✓" : ""}
          </option>
        ))}
      </select>
      {ct && !ct.verified && <div className="note">{t("cab.unverifiedNote")} — {ct.source}</div>}
      <div className="form-grid">
        <Field label={t("cab.qty")}><NumIn value={qty} onChange={setQty} /></Field>
        <Field label={t("cab.prefix")}><TextIn value={prefix} onChange={setPrefix} /></Field>
        <Field label={t("cab.length")}><NumIn value={len} onChange={setLen} /></Field>
        <Field label={t("cab.from")}><TextIn value={from} onChange={setFrom} /></Field>
        <Field label={t("cab.to")}><TextIn value={to} onChange={setTo} /></Field>
      </div>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn onClick={onClose}>{t("common.cancel")}</Btn>
        <Btn variant="primary" onClick={add} disabled={!ct}>{t("common.add")}</Btn>
      </div>
    </Modal>
  );
}

