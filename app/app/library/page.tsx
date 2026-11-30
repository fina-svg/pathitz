"use client";

import { useState } from "react";
import { Btn, Card, Field, Modal, NumIn, TextIn, useToast } from "@/components/app/ui";
import { FAMILY_COLORS } from "@/components/project/CablesTab";
import { productLabel } from "@/lib/compute";
import { ALL_KINDS, FAMILIES, isConduit, productSize, type CableFamily, type CableType, type ContainmentKind, type ContainmentProduct } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { parseCSV, toCSV } from "@/lib/io/csv";
import { downloadText, MAX_IMPORT_BYTES, pickFile } from "@/lib/io/download";
import { sanitizeCableType, sanitizeProduct, uid } from "@/lib/model";
import { useStore } from "@/lib/store";

type Tab = "cables" | "containment" | "prices";

const PRODUCT_COLS: (keyof ContainmentProduct)[] = ["id", "manufacturer", "range", "kind", "material", "widthMm", "heightMm", "usableWidthMm", "usableHeightMm", "nominalDiameterMm", "innerDiameterMm", "maxLoadKgPerM", "spanM", "selfWeightKgPerM", "source", "sourceDate", "version", "verified"];
const CABLE_COLS: (keyof CableType)[] = ["id", "name", "family", "cores", "sectionMm2", "outerDiameterMm", "massKgPerM", "source", "verified"];
const NUMERIC = new Set(["widthMm", "heightMm", "usableWidthMm", "usableHeightMm", "nominalDiameterMm", "innerDiameterMm", "maxLoadKgPerM", "spanM", "selfWeightKgPerM", "cores", "sectionMm2", "outerDiameterMm", "massKgPerM"]);

function rowsToObjects(rows: string[][]): Record<string, unknown>[] {
  const [head, ...body] = rows;
  return body.map((r) =>
    Object.fromEntries(
      head.map((h, i) => {
        const k = h.trim();
        const v = (r[i] ?? "").trim();
        if (NUMERIC.has(k)) return [k, v === "" ? null : Number(v.replace(",", "."))];
        if (k === "verified") return [k, /^(1|true|oui|yes|x)$/i.test(v)];
        return [k, v];
      })
    )
  );
}

export default function LibraryPage() {
  const t = useT();
  const { library, upsertCableType, deleteCableType, upsertProduct, deleteProduct, resetLibrary, setLibrary } = useStore();
  const [tab, setTab] = useState<Tab>("cables");
  const [q, setQ] = useState("");
  const [kindF, setKindF] = useState<ContainmentKind | "">("");
  const [editCable, setEditCable] = useState<CableType | null>(null);
  const [editProd, setEditProd] = useState<ContainmentProduct | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const { toast, node } = useToast();
  const s = q.toLowerCase();

  const importCsv = async (what: "cables" | "products") => {
    const f = await pickFile(".csv,.txt");
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) return toast(t("err.tooLarge"), "err");
    try {
      const objs = rowsToObjects(parseCSV(await f.text()));
      if (what === "cables") {
        const items = objs.map((o) => sanitizeCableType({ ...o, id: o.id || uid("ct-") }));
        setLibrary((l) => ({ ...l, cableTypes: [...l.cableTypes.filter((x) => !items.some((i) => i.id === x.id)), ...items] }), "library_imported");
        toast(t("lib.importedN", { n: items.length }));
      } else {
        const items = objs.map((o) => sanitizeProduct({ ...o, id: o.id || uid("cp-") }));
        setLibrary((l) => ({ ...l, products: [...l.products.filter((x) => !items.some((i) => i.id === x.id)), ...items] }), "library_imported");
        toast(t("lib.importedN", { n: items.length }));
      }
    } catch {
      toast(t("err.invalidFile"), "err");
    }
  };

  const exportCsv = (what: "cables" | "products") => {
    if (what === "cables") downloadText(toCSV([CABLE_COLS, ...library.cableTypes.map((c) => CABLE_COLS.map((k) => c[k] ?? ""))]), "pathitz_cables.csv", "text/csv");
    else downloadText(toCSV([PRODUCT_COLS, ...library.products.map((c) => PRODUCT_COLS.map((k) => c[k] ?? ""))]), "pathitz_containment.csv", "text/csv");
  };

  const cables = library.cableTypes.filter((c) => !s || c.name.toLowerCase().includes(s) || c.family.includes(s));
  const products = library.products
    .filter((p) => (!kindF || p.kind === kindF) && (!s || `${p.manufacturer} ${p.range} ${p.material} ${p.id}`.toLowerCase().includes(s)))
    .sort((a, b) => a.kind.localeCompare(b.kind) || productSize(a) - productSize(b));

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("nav.library")}</h1>
          <div className="crumb">{t("lib.sub")}</div>
        </div>
        <div className="sp" />
        <Btn variant="danger" size="sm" onClick={() => setConfirmReset(true)}>{t("lib.reset")}</Btn>
      </div>
      <nav className="tabs">
        {(["cables", "containment", "prices"] as Tab[]).map((k) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{t("lib.tab." + k)}</button>
        ))}
      </nav>
      <div className="page">
        <div className="note">{t("lib.dataNote")}</div>

        {tab === "cables" && (
          <Card
            title={`${t("lib.tab.cables")} · ${library.cableTypes.length}`}
            actions={
              <>
                <input className="in" style={{ width: 200 }} placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
                <Btn size="sm" onClick={() => exportCsv("cables")}>CSV ⇩</Btn>
                <Btn size="sm" onClick={() => importCsv("cables")}>⇪ CSV</Btn>
                <Btn size="sm" variant="primary" onClick={() => setEditCable({ id: uid("ct-"), name: "", family: "power", cores: null, sectionMm2: null, outerDiameterMm: null, massKgPerM: null, source: "", verified: false })}>+ {t("common.add")}</Btn>
              </>
            }
          >
            <div className="tbl-wrap" style={{ maxHeight: "calc(100vh - 300px)" }}>
              <table className="tbl">
                <thead><tr><th>{t("cab.type")}</th><th>{t("cab.family")}</th><th>{t("lib.cores")}</th><th>{t("lib.section")}</th><th>{t("cab.diameter")}</th><th>{t("cab.mass")}</th><th>{t("lib.source")}</th><th>{t("cab.data")}</th><th /></tr></thead>
                <tbody>
                  {cables.map((c) => (
                    <tr key={c.id}>
                      <td><b>{c.name}</b></td>
                      <td><span className="fam" style={{ background: FAMILY_COLORS[c.family] }} />{t("family." + c.family)}</td>
                      <td className="n">{c.cores ?? "—"}</td>
                      <td className="n">{c.sectionMm2 ?? "—"}</td>
                      <td className={"n" + (c.outerDiameterMm == null ? " miss" : "")}>{fmt(c.outerDiameterMm)}</td>
                      <td className="n">{fmt(c.massKgPerM, 3)}</td>
                      <td className="muted" style={{ fontSize: 11.5, maxWidth: 260 }}>{c.source}</td>
                      <td><span className={"tag" + (c.verified ? "" : " warn")}>{c.verified ? t("cab.verified") : t("cab.unverified")}</span></td>
                      <td className="row" style={{ flexWrap: "nowrap" }}>
                        <Btn size="sm" onClick={() => setEditCable(c)}>{t("common.edit")}</Btn>
                        <Btn size="sm" variant="danger" onClick={() => deleteCableType(c.id)}>×</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "containment" && (
          <Card
            title={`${t("lib.tab.containment")} · ${library.products.length}`}
            actions={
              <>
                <select className="in" style={{ width: 200 }} value={kindF} onChange={(e) => setKindF(e.target.value as ContainmentKind | "")}>
                  <option value="">{t("common.all")}</option>
                  {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
                </select>
                <input className="in" style={{ width: 180 }} placeholder={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
                <Btn size="sm" onClick={() => exportCsv("products")}>CSV ⇩</Btn>
                <Btn size="sm" onClick={() => importCsv("products")}>⇪ CSV</Btn>
                <Btn size="sm" variant="primary" onClick={() => setEditProd(sanitizeProduct({ id: uid("cp-"), manufacturer: "", kind: kindF || "perforated_tray", sourceDate: new Date().toISOString().slice(0, 10), version: "1" }))}>+ {t("common.add")}</Btn>
              </>
            }
          >
            <div className="tbl-wrap" style={{ maxHeight: "calc(100vh - 300px)" }}>
              <table className="tbl">
                <thead><tr><th>{t("des.kind")}</th><th>{t("lib.manufacturer")}</th><th>{t("siz.product")}</th><th>{t("lib.material")}</th><th>{t("lib.usable")}</th><th>{t("lib.load")}</th><th>{t("lib.span")}</th><th>{t("lib.self")}</th><th>{t("lib.source")}</th><th>{t("cab.data")}</th><th /></tr></thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>{t("kind." + p.kind)}</td>
                      <td>{p.manufacturer}</td>
                      <td><b>{productLabel(p)}</b></td>
                      <td>{p.material}</td>
                      <td className="n">{isConduit(p.kind) ? `Ø ${fmt(p.innerDiameterMm)}` : `${fmt(p.usableWidthMm, 0)} × ${fmt(p.usableHeightMm, 0)}`}</td>
                      <td className={"n" + (p.maxLoadKgPerM == null ? " muted" : "")}>{p.maxLoadKgPerM == null ? t("lib.notDocumented") : `${fmt(p.maxLoadKgPerM)} kg/m`}</td>
                      <td className="n">{p.spanM == null ? "—" : `${p.spanM} m`}</td>
                      <td className="n">{p.selfWeightKgPerM == null ? "—" : fmt(p.selfWeightKgPerM, 2)}</td>
                      <td className="muted" style={{ fontSize: 11.5, maxWidth: 220 }}>{p.source} · {p.sourceDate} · v{p.version}</td>
                      <td><span className={"tag" + (p.verified ? "" : " warn")}>{p.verified ? t("cab.verified") : t("cab.unverified")}</span></td>
                      <td className="row" style={{ flexWrap: "nowrap" }}>
                        <Btn size="sm" onClick={() => setEditProd(p)}>{t("common.edit")}</Btn>
                        <Btn size="sm" onClick={() => setEditProd({ ...p, id: uid("cp-"), manufacturer: p.manufacturer + " (copie)" })}>⧉</Btn>
                        <Btn size="sm" variant="danger" onClick={() => deleteProduct(p.id)}>×</Btn>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "prices" && <Prices />}
      </div>

      {editCable && <CableForm value={editCable} onClose={() => setEditCable(null)} onSave={(c) => { upsertCableType(c); setEditCable(null); }} />}
      {editProd && <ProductForm value={editProd} onClose={() => setEditProd(null)} onSave={(p) => { upsertProduct(p); setEditProd(null); }} />}
      {confirmReset && (
        <Modal title={t("lib.reset")} onClose={() => setConfirmReset(false)}>
          <p>{t("lib.resetText")}</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn onClick={() => setConfirmReset(false)}>{t("common.cancel")}</Btn>
            <Btn variant="danger" onClick={() => { resetLibrary(); setConfirmReset(false); }}>{t("lib.reset")}</Btn>
          </div>
        </Modal>
      )}
      {node}
    </>
  );
}

function Prices() {
  const t = useT();
  const { library, setPrice } = useStore();
  const [currency, setCurrency] = useState("EUR");
  const [kindF, setKindF] = useState<ContainmentKind>("perforated_tray");
  const list = library.products.filter((p) => p.kind === kindF).sort((a, b) => productSize(a) - productSize(b));
  return (
    <Card
      title={t("lib.tab.prices")}
      actions={
        <>
          <select className="in" style={{ width: 200 }} value={kindF} onChange={(e) => setKindF(e.target.value as ContainmentKind)}>
            {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
          </select>
          <select className="in" style={{ width: 100 }} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {["EUR", "USD", "MGA", "GBP", "CHF", "XOF", "MAD", "CAD"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </>
      }
    >
      <div className="tbl-wrap" style={{ maxHeight: "calc(100vh - 300px)" }}>
        <table className="tbl">
          <thead><tr><th>{t("siz.product")}</th><th>{t("lib.manufacturer")}</th><th>{t("rep.unitPrice")} ({currency}/m)</th><th>{t("lib.supplier")}</th><th>{t("lib.updated")}</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const e = library.prices.find((x) => x.productId === p.id && x.currency === currency);
              const save = (patch: { unitPrice?: number | null; supplier?: string }) => {
                const price = patch.unitPrice !== undefined ? patch.unitPrice : e?.unitPrice ?? null;
                if (price == null) setPrice({ productId: p.id, remove: true });
                else setPrice({ productId: p.id, unitPrice: price, currency, supplier: patch.supplier ?? e?.supplier ?? "", updatedAt: new Date().toISOString() });
              };
              return (
                <tr key={p.id}>
                  <td>{productLabel(p)}</td>
                  <td>{p.manufacturer}</td>
                  <td style={{ width: 150 }}><NumIn value={e?.unitPrice ?? null} onChange={(v) => save({ unitPrice: v })} /></td>
                  <td style={{ width: 200 }}><input className="in" defaultValue={e?.supplier ?? ""} onBlur={(ev) => e && save({ supplier: ev.target.value })} /></td>
                  <td className="muted">{e ? new Date(e.updatedAt).toLocaleDateString() : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="pad"><div className="note">{t("lib.priceNote")}</div></div>
    </Card>
  );
}

function CableForm({ value, onClose, onSave }: { value: CableType; onClose: () => void; onSave: (c: CableType) => void }) {
  const t = useT();
  const [c, setC] = useState(value);
  return (
    <Modal title={t("lib.cableType")} onClose={onClose}>
      <Field label={t("cab.type")}><TextIn value={c.name} onChange={(name) => setC({ ...c, name })} /></Field>
      <div className="form-grid">
        <Field label={t("cab.family")}>
          <select className="in" value={c.family} onChange={(e) => setC({ ...c, family: e.target.value as CableFamily })}>
            {FAMILIES.map((f) => <option key={f} value={f}>{t("family." + f)}</option>)}
          </select>
        </Field>
        <Field label={t("lib.cores")}><NumIn value={c.cores} onChange={(cores) => setC({ ...c, cores })} /></Field>
        <Field label={t("lib.section")}><NumIn value={c.sectionMm2} onChange={(sectionMm2) => setC({ ...c, sectionMm2 })} /></Field>
        <Field label={t("cab.diameter")} hint={t("lib.diamHint")}><NumIn value={c.outerDiameterMm} onChange={(outerDiameterMm) => setC({ ...c, outerDiameterMm })} /></Field>
        <Field label={t("cab.mass")}><NumIn value={c.massKgPerM} onChange={(massKgPerM) => setC({ ...c, massKgPerM })} /></Field>
      </div>
      <Field label={t("lib.source")} hint={t("lib.sourceHint")}><TextIn value={c.source} onChange={(source) => setC({ ...c, source })} /></Field>
      <label className="chk"><input type="checkbox" checked={c.verified} onChange={(e) => setC({ ...c, verified: e.target.checked })} />{t("lib.verifiedLabel")}</label>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn onClick={onClose}>{t("common.cancel")}</Btn>
        <Btn variant="primary" disabled={!c.name.trim()} onClick={() => onSave(c)}>{t("common.save")}</Btn>
      </div>
    </Modal>
  );
}

function ProductForm({ value, onClose, onSave }: { value: ContainmentProduct; onClose: () => void; onSave: (p: ContainmentProduct) => void }) {
  const t = useT();
  const [p, setP] = useState(value);
  const conduit = isConduit(p.kind);
  const num = (k: keyof ContainmentProduct, label: string, hint?: string) => (
    <Field label={label} hint={hint}><NumIn value={p[k] as number | null} onChange={(v) => setP({ ...p, [k]: v })} /></Field>
  );
  return (
    <Modal title={t("lib.product")} onClose={onClose} wide>
      <div className="form-grid">
        <Field label={t("des.kind")}>
          <select className="in" value={p.kind} onChange={(e) => setP({ ...p, kind: e.target.value as ContainmentKind })}>
            {ALL_KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
          </select>
        </Field>
        <Field label={t("lib.manufacturer")}><TextIn value={p.manufacturer} onChange={(manufacturer) => setP({ ...p, manufacturer })} /></Field>
        <Field label={t("lib.range")}><TextIn value={p.range} onChange={(range) => setP({ ...p, range })} /></Field>
        <Field label={t("lib.material")}><TextIn value={p.material} onChange={(material) => setP({ ...p, material })} /></Field>
      </div>
      <div className="form-grid">
        {conduit ? (
          <>
            {num("nominalDiameterMm", t("lib.nominalD"), "mm")}
            {num("innerDiameterMm", t("lib.innerD"), "mm")}
          </>
        ) : (
          <>
            {num("widthMm", t("lib.width"), "mm")}
            {num("heightMm", t("lib.height"), "mm")}
            {num("usableWidthMm", t("lib.usableW"), "mm")}
            {num("usableHeightMm", t("lib.usableH"), "mm")}
            {num("maxLoadKgPerM", t("lib.load"), t("lib.loadHint"))}
            {num("spanM", t("lib.span"), "m")}
            {num("selfWeightKgPerM", t("lib.self"), "kg/m")}
          </>
        )}
      </div>
      <div className="form-grid">
        <Field label={t("lib.source")} hint={t("lib.sourceHint")}><TextIn value={p.source} onChange={(source) => setP({ ...p, source })} /></Field>
        <Field label={t("lib.sourceDate")}><input className="in" type="date" value={p.sourceDate} onChange={(e) => setP({ ...p, sourceDate: e.target.value })} /></Field>
        <Field label={t("lib.version")}><TextIn value={p.version} onChange={(version) => setP({ ...p, version })} /></Field>
      </div>
      <label className="chk"><input type="checkbox" checked={p.verified} onChange={(e) => setP({ ...p, verified: e.target.checked })} />{t("lib.verifiedLabel")}</label>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn onClick={onClose}>{t("common.cancel")}</Btn>
        <Btn variant="primary" disabled={!p.manufacturer.trim()} onClick={() => onSave(p)}>{t("common.save")}</Btn>
      </div>
    </Modal>
  );
}
