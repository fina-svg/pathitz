"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Logo from "@/components/Logo";
import { KINDS, meanLength, parseLengths, quickRoute, summarize, summarizeRoute, type Convention, type Issue, type Kind, type QLine } from "@/lib/quick/calc";
import { exportCsv, exportXlsx } from "@/lib/quick/export";
import { qt, type QLang } from "@/lib/quick/i18n";
import { emptyLine, emptySegment, initialState, load, save, uid, type QState } from "@/lib/quick/state";

const LANG_KEY = "pathitz-lang"; // shared with the landing page so the language choice carries over
const fmt = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: d });

/** Numeric input where an empty field means "not entered" (null), never 0. */
function Num({ value, onChange, placeholder, integer }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; integer?: boolean }) {
  const [txt, setTxt] = useState(value == null ? "" : String(value));
  useEffect(() => {
    if (typeof value === "number" && Number.isNaN(value)) return; // invalid text stays visible so the user can fix it
    const parsed = txt.trim() === "" ? null : Number(txt.replace(",", "."));
    if (parsed !== value) setTxt(value == null ? "" : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="qc-in qc-num"
      inputMode={integer ? "numeric" : "decimal"}
      value={txt}
      placeholder={placeholder ?? "—"}
      onChange={(e) => {
        setTxt(e.target.value);
        const s = e.target.value.trim().replace(",", ".");
        if (s === "") onChange(null);
        else onChange(Number.isFinite(Number(s)) ? Number(s) : Number.NaN);
      }}
    />
  );
}

function Issues({ list, t }: { list: Issue[]; t: (k: string) => string }) {
  if (!list.length) return null;
  return (
    <ul className="qc-issues">
      {list.map((i, k) => (
        <li key={k} className={i.level}>
          {i.level === "error" ? "✕" : i.level === "warning" ? "!" : "i"} {t("issue." + i.code)}
        </li>
      ))}
    </ul>
  );
}

export default function QuickCalc() {
  const [lang, setLang] = useState<QLang>("fr");
  const [s, setS] = useState<QState>(initialState);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"cables" | "routes" | "results">("cables");
  const [fZone, setFZone] = useState("");
  const [fKind, setFKind] = useState<Kind | "">("");
  const [newZone, setNewZone] = useState("");
  const [measures, setMeasures] = useState<Record<string, string>>({});
  const t = (k: string, p?: Record<string, string | number>) => qt(lang, k, p);

  useEffect(() => {
    try {
      const l = localStorage.getItem(LANG_KEY);
      if (l === "fr" || l === "en") setLang(l);
    } catch {}
    setS(load());
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) save(s);
  }, [s, ready]);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {}
  }, [lang]);

  const reserve = s.reservePct ?? 0;
  const all = useMemo(() => summarize(s.lines, reserve), [s.lines, reserve]);
  const sum = useMemo(() => summarize(s.lines, reserve, { zone: fZone || undefined, kind: fKind || undefined }), [s.lines, reserve, fZone, fKind]);
  const route = useMemo(() => summarizeRoute(s.segments, reserve), [s.segments, reserve]);
  const qr = useMemo(() => quickRoute(s.quickLinks, s.quickAvg, reserve), [s.quickLinks, s.quickAvg, reserve]);
  const reserveBad = s.reservePct != null && (!(s.reservePct >= 0) || s.reservePct > 100);
  const set = (p: Partial<QState>) => setS((x) => ({ ...x, ...p }));
  const setLine = (id: string, p: Partial<QLine>) => setS((x) => ({ ...x, lines: x.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }));
  const zones = s.zones.length ? s.zones : [""];
  const u = s.unit;

  const addZone = () => {
    const z = newZone.trim();
    if (z && !s.zones.includes(z)) set({ zones: [...s.zones, z] });
    setNewZone("");
  };

  return (
    <div className="qc">
      <header className="qc-top">
        <div className="qc-wrap qc-top-in">
          <Link href="/" className="brand">
            <Logo size={28} />
            <span>PATHITZ</span>
          </Link>
          <span className="qc-pill">{t("badge")}</span>
          <span className="qc-sp" />
          <div className="qc-seg" role="group" aria-label="Language">
            {(["fr", "en"] as QLang[]).map((l) => (
              <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
            ))}
          </div>
          <Link href="/" className="qc-btn qc-ghost">{t("back")}</Link>
          <Link href="/app" className="qc-btn qc-primary">{t("openApp")} →</Link>
        </div>
      </header>

      <main className="qc-wrap qc-main">
        <h1>{t("title")}</h1>
        <p className="qc-sub">{t("sub")}</p>
        <div className="qc-note">{t("disclaimer")}</div>

        <section className="qc-card">
          <h2>{t("project")}</h2>
          <div className="qc-grid">
            <label><span>{t("name")}</span><input className="qc-in" value={s.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <label>
              <span>{t("type")}</span>
              <select className="qc-in" value={s.projectType} onChange={(e) => set({ projectType: e.target.value as QState["projectType"] })}>
                {["pv_ground", "pv_roof", "building", "grid", "other"].map((k) => <option key={k} value={k}>{t("type." + k)}</option>)}
              </select>
            </label>
            <label><span>{t("country")}</span><input className="qc-in" value={s.country} onChange={(e) => set({ country: e.target.value })} /></label>
            <label>
              <span>{t("unit")}</span>
              <select className="qc-in" value={s.unit} onChange={(e) => set({ unit: e.target.value as "m" | "ft" })}>
                <option value="m">m</option>
                <option value="ft">ft</option>
              </select>
            </label>
            <label className={reserveBad ? "bad" : ""}>
              <span>{t("reserve")}</span>
              <Num value={s.reservePct} onChange={(v) => set({ reservePct: v })} />
            </label>
          </div>
          <small className="qc-muted">{t("unitNote")}</small>
          <label className="qc-block"><span>{t("desc")}</span><textarea className="qc-in" rows={2} value={s.description} onChange={(e) => set({ description: e.target.value })} /></label>
          <div className="qc-zones">
            <span className="qc-label">{t("zones")}</span>
            {s.zones.map((z) => (
              <span key={z} className="qc-chip">
                {z}
                <button title={t("removeZone")} onClick={() => set({ zones: s.zones.filter((x) => x !== z) })}>×</button>
              </span>
            ))}
            <input className="qc-in qc-zone-in" value={newZone} placeholder={t("zonePh")} onChange={(e) => setNewZone(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addZone()} />
            <button className="qc-btn" onClick={addZone}>{t("addZone")}</button>
          </div>
        </section>

        <nav className="qc-tabs">
          {(["cables", "routes", "results"] as const).map((k) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{t("tab." + k)}</button>
          ))}
          <span className="qc-sp" />
          <span className="qc-total-mini">{t("res.grand")} : <b>{fmt(all.grand.total)} {u}</b></span>
        </nav>

        {tab === "cables" && (
          <section className="qc-card">
            <div className="qc-card-h">
              <h2>{t("cables.title")}</h2>
              <button className="qc-btn qc-primary" onClick={() => set({ lines: [...s.lines, emptyLine(zones[0])] })}>{t("cables.add")}</button>
            </div>
            {s.lines.length === 0 && <p className="qc-muted">{t("cables.empty")}</p>}
            <div className="qc-lines">
              {all.lines.map((r, idx) => {
                    const l = r.line;
                    const m = measures[l.id] ?? "";
                    const parsed = parseLengths(m);
                    const mean = meanLength(parsed.values);
                    return (
                      <article key={l.id} className={"qc-line" + (r.valid ? "" : " invalid")}>
                        <header>
                          <b>{t("line")} {idx + 1}</b>
                          {!r.valid && <span className="qc-tag bad">{t("invalid")}</span>}
                          <span className="qc-sp" />
                          <button className="qc-btn qc-sm" onClick={() => set({ lines: [...s.lines.slice(0, idx + 1), { ...l, id: uid() }, ...s.lines.slice(idx + 1)] })}>{t("duplicate")}</button>
                          <button className="qc-btn qc-sm qc-danger" onClick={() => set({ lines: s.lines.filter((x) => x.id !== l.id) })}>{t("remove")}</button>
                        </header>
                        <div className="qc-grid">
                          <label>
                            <span>{t("zone")}</span>
                            <select className="qc-in" value={l.zone} onChange={(e) => setLine(l.id, { zone: e.target.value })}>
                              {[...new Set([l.zone, ...zones])].map((z) => <option key={z} value={z}>{z || "—"}</option>)}
                            </select>
                          </label>
                          <label>
                            <span>{t("kind")}</span>
                            <select
                              className="qc-in"
                              value={l.kind}
                              onChange={(e) => {
                                const kind = e.target.value as Kind;
                                setLine(l.id, { kind, convention: kind !== "dc" && l.convention === "per_polarity" ? "total" : l.convention });
                              }}
                            >
                              {KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
                            </select>
                          </label>
                          <label><span>{t("label")}</span><input className="qc-in" value={l.label} onChange={(e) => setLine(l.id, { label: e.target.value })} /></label>
                          <label><span>{t("qty")}</span><Num integer value={l.qty} onChange={(v) => setLine(l.id, { qty: v })} /></label>
                          <label><span>{t("avg")} ({u})</span><Num value={l.avgLength} onChange={(v) => setLine(l.id, { avgLength: v })} /></label>
                          <label>
                            <span>{t("lineReserve")}</span>
                            <div className="qc-inline">
                              <Num value={l.reservePct} onChange={(v) => setLine(l.id, { reservePct: v })} placeholder={`${t("useProject")} (${reserve})`} />
                            </div>
                          </label>
                        </div>
                        <label className="qc-block">
                          <span>{t("convention")}</span>
                          <select className="qc-in" value={l.convention} onChange={(e) => setLine(l.id, { convention: e.target.value as Convention })}>
                            <option value="total">{t("conv.total")}</option>
                            {l.kind === "dc" && <option value="per_polarity">{t("conv.per_polarity")}</option>}
                            <option value="per_conductor">{t("conv.per_conductor")}</option>
                          </select>
                        </label>
                        {l.convention === "per_conductor" && (
                          <label className="qc-block qc-narrow"><span>{t("conductors")}</span><Num integer value={l.conductors} onChange={(v) => setLine(l.id, { conductors: v })} /></label>
                        )}
                        <label className="qc-check"><input type="checkbox" checked={l.includesReserve} onChange={(e) => setLine(l.id, { includesReserve: e.target.checked })} />{t("includesReserve")}</label>
                        <details className="qc-details">
                          <summary>{t("avgHelper")}</summary>
                          <label className="qc-block">
                            <span>{t("measures")} <small>({t("measuresHint")})</small></span>
                            <textarea className="qc-in" rows={2} value={m} onChange={(e) => setMeasures({ ...measures, [l.id]: e.target.value })} />
                          </label>
                          <div className="qc-inline">
                            <span>{t("mean")} : <b>{mean == null ? "—" : fmt(mean)} {u}</b> ({parsed.values.length}){parsed.rejected.length ? ` · ${parsed.rejected.length} ${t("rejected")}` : ""}</span>
                            <button className="qc-btn qc-sm" disabled={mean == null} onClick={() => mean != null && setLine(l.id, { avgLength: Math.round(mean * 1000) / 1000 })}>{t("applyMean")}</button>
                          </div>
                        </details>
                        <Issues list={r.issues} t={t} />
                        <footer className="qc-calc">
                          <span>{t("base")} <b>{r.valid ? fmt(r.base) : "—"}</b></span>
                          <span>{t("factor")} <b>× {r.factor}</b></span>
                          <span>{t("reserveM")} ({fmt(r.reservePctUsed, 1)} %) <b>{r.valid ? fmt(r.reserve) : "—"}</b></span>
                          <span className="qc-big">{t("total")} <b>{r.valid ? fmt(r.total) : "—"} {u}</b></span>
                        </footer>
                      </article>
                    );
                  })}
            </div>
          </section>
        )}

        {tab === "routes" && (
          <section className="qc-card">
            <h2>{t("routes.title")}</h2>
            <div className="qc-qseg" role="group" aria-label={t("routes.mode")}>
              <button className={s.routeMode === "quick" ? "on" : ""} onClick={() => set({ routeMode: "quick" })}>{t("routes.quick")}</button>
              <button className={s.routeMode === "segments" ? "on" : ""} onClick={() => set({ routeMode: "segments" })}>{t("routes.segments")}</button>
            </div>
            {s.routeMode === "quick" ? (
              <>
                <p className="qc-muted">{t("routes.quickText")}</p>
                <div className="qc-grid">
                  <label><span>{t("routes.links")}</span><Num integer value={s.quickLinks} onChange={(v) => set({ quickLinks: v })} /></label>
                  <label><span>{t("routes.avg")} ({u})</span><Num value={s.quickAvg} onChange={(v) => set({ quickAvg: v })} /></label>
                </div>
                <div className="qc-kpis">
                  <div><small>{t("routes.cables")}</small><b>{qr ? `${fmt(qr.cableLength)} ${u}` : "—"}</b></div>
                  <div><small>{t("routes.reserveOnCables")}</small><b>{qr ? `${fmt(qr.reserve)} ${u}` : "—"}</b></div>
                  <div><small>{t("routes.cablesWithReserve")}</small><b>{qr ? `${fmt(qr.cableTotal)} ${u}` : "—"}</b></div>
                </div>
                <div className="qc-note">{t("routes.pathUnknown")}</div>
              </>
            ) : (
              <>
                <p className="qc-muted">{t("routes.segText")}</p>
                <div className="qc-tbl-wrap">
                  <table className="qc-tbl">
                    <thead><tr><th>{t("routes.segName")}</th><th>{t("zone")}</th><th>{t("routes.segLength")} ({u})</th><th>{t("routes.segCables")}</th><th>{t("routes.segCum")} ({u})</th><th /></tr></thead>
                    <tbody>
                      {route.segments.map((r) => {
                        const sg = r.segment;
                        const upd = (p: Partial<typeof sg>) => set({ segments: s.segments.map((x) => (x.id === sg.id ? { ...x, ...p } : x)) });
                        return (
                          <tr key={sg.id} className={r.valid ? "" : "invalid"}>
                            <td><input className="qc-in" value={sg.name} onChange={(e) => upd({ name: e.target.value })} /></td>
                            <td>
                              <select className="qc-in" value={sg.zone} onChange={(e) => upd({ zone: e.target.value })}>
                                {[...new Set([sg.zone, ...zones])].map((z) => <option key={z} value={z}>{z || "—"}</option>)}
                              </select>
                            </td>
                            <td><Num value={sg.length} onChange={(v) => upd({ length: v })} /></td>
                            <td><Num integer value={sg.cables} onChange={(v) => upd({ cables: v })} /></td>
                            <td className="n">{r.valid ? fmt(r.cableLength) : <span title={r.issues.map((i) => t("issue." + i.code)).join(" ")}>✕</span>}</td>
                            <td><button className="qc-btn qc-sm qc-danger" onClick={() => set({ segments: s.segments.filter((x) => x.id !== sg.id) })}>×</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <button className="qc-btn" onClick={() => set({ segments: [...s.segments, emptySegment(zones[0])] })}>{t("routes.addSeg")}</button>
                {route.segments.some((r) => !r.valid) && <Issues list={[{ level: "error", code: "segment_length_invalid" }, { level: "error", code: "segment_cables_invalid" }]} t={t} />}
                <div className="qc-kpis">
                  <div><small>{t("routes.path")}</small><b>{fmt(route.pathLength)} {u}</b></div>
                  <div><small>{t("routes.cablesTotal")}</small><b>{fmt(route.cableLength)} {u}</b></div>
                  <div><small>{t("routes.reserveOnCables")}</small><b>{fmt(route.reserve)} {u}</b></div>
                  <div><small>{t("routes.cablesWithReserve")}</small><b>{fmt(route.cableTotal)} {u}</b></div>
                </div>
                <div className="qc-note">{t("routes.noteSeg")}</div>
              </>
            )}
          </section>
        )}

        {tab === "results" && (
          <section className="qc-card">
            <div className="qc-card-h">
              <h2>{t("res.title")}</h2>
              <div className="qc-inline">
                <button className="qc-btn" onClick={() => exportCsv(s, lang)}>⇩ {t("csv")}</button>
                <button className="qc-btn qc-primary" onClick={() => exportXlsx(s, lang)}>⇩ {t("xlsx")}</button>
              </div>
            </div>
            <div className="qc-filters">
              <label><span>{t("res.filterZone")}</span>
                <select className="qc-in" value={fZone} onChange={(e) => setFZone(e.target.value)}>
                  <option value="">{t("res.all")}</option>
                  {s.zones.map((z) => <option key={z} value={z}>{z}</option>)}
                </select>
              </label>
              <label><span>{t("res.filterKind")}</span>
                <select className="qc-in" value={fKind} onChange={(e) => setFKind(e.target.value as Kind | "")}>
                  <option value="">{t("res.all2")}</option>
                  {KINDS.map((k) => <option key={k} value={k}>{t("kind." + k)}</option>)}
                </select>
              </label>
            </div>
            {sum.lines.length === 0 ? (
              <p className="qc-muted">{t("res.empty")}</p>
            ) : (
              <>
                <div className="qc-tbl-wrap">
                  <table className="qc-tbl">
                    <thead><tr><th>{t("colZone")}</th><th>{t("colKind")}</th><th>{t("colQty")}</th><th>{t("avg")}</th><th>{t("colConv")}</th><th>{t("base")}</th><th>{t("reserveM")}</th><th>{t("total")}</th></tr></thead>
                    <tbody>
                      {sum.lines.map((r) => (
                        <tr key={r.line.id} className={r.valid ? "" : "invalid"}>
                          <td>{r.line.zone}</td>
                          <td>{t("kind." + r.line.kind)}{r.line.label ? ` · ${r.line.label}` : ""}</td>
                          <td className="n">{r.line.qty ?? "—"}</td>
                          <td className="n">{r.line.avgLength ?? "—"}</td>
                          <td>{t("conv." + r.line.convention).split(" — ")[0].split(" (")[0]} (×{r.factor})</td>
                          <td className="n">{r.valid ? fmt(r.base) : "—"}</td>
                          <td className="n">{r.valid ? `${fmt(r.reserve)} (${fmt(r.reservePctUsed, 1)} %)` : "—"}</td>
                          <td className="n"><b>{r.valid ? fmt(r.total) : "—"}</b></td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr><td colSpan={2}><b>{t("res.grand")}</b></td><td className="n"><b>{sum.grand.qty}</b></td><td /><td /><td className="n"><b>{fmt(sum.grand.base)}</b></td><td className="n"><b>{fmt(sum.grand.reserve)}</b></td><td className="n"><b>{fmt(sum.grand.total)} {u}</b></td></tr>
                    </tfoot>
                  </table>
                </div>
                {sum.invalid > 0 && <div className="qc-note bad">{t("res.excluded", { n: sum.invalid })}</div>}
                <div className="qc-two">
                  <div>
                    <h3>{t("res.byZone")}</h3>
                    <table className="qc-tbl">
                      <thead><tr><th>{t("colZone")}</th><th>{t("base")}</th><th>{t("reserveM")}</th><th>{t("total")}</th></tr></thead>
                      <tbody>{[...sum.byZone.entries()].map(([z, x]) => <tr key={z}><td>{z}</td><td className="n">{fmt(x.base)}</td><td className="n">{fmt(x.reserve)}</td><td className="n"><b>{fmt(x.total)}</b></td></tr>)}</tbody>
                    </table>
                  </div>
                  <div>
                    <h3>{t("res.byKind")}</h3>
                    <table className="qc-tbl">
                      <thead><tr><th>{t("colKind")}</th><th>{t("base")}</th><th>{t("reserveM")}</th><th>{t("total")}</th></tr></thead>
                      <tbody>{[...sum.byKind.entries()].map(([k, x]) => <tr key={k}><td>{t("kind." + k)}</td><td className="n">{fmt(x.base)}</td><td className="n">{fmt(x.reserve)}</td><td className="n"><b>{fmt(x.total)}</b></td></tr>)}</tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
            <h3>{t("res.route")}</h3>
            <div className="qc-kpis">
              {s.routeMode === "segments" ? (
                <>
                  <div><small>{t("routes.path")}</small><b>{fmt(route.pathLength)} {u}</b></div>
                  <div><small>{t("routes.cablesTotal")}</small><b>{fmt(route.cableLength)} {u}</b></div>
                  <div><small>{t("routes.cablesWithReserve")}</small><b>{fmt(route.cableTotal)} {u}</b></div>
                </>
              ) : (
                <>
                  <div><small>{t("routes.cables")}</small><b>{qr ? `${fmt(qr.cableLength)} ${u}` : "—"}</b></div>
                  <div><small>{t("routes.cablesWithReserve")}</small><b>{qr ? `${fmt(qr.cableTotal)} ${u}` : "—"}</b></div>
                  <div><small>{t("routes.path")}</small><b>—</b></div>
                </>
              )}
            </div>
            <h3>{t("res.assumptions")}</h3>
            <ul className="qc-assume">
              <li>{t("res.formula")}</li>
              <li>{t("reserve")} : {fmt(reserve, 1)} % · {t("unit")} : {u}</li>
              <li>{t("disclaimer")}</li>
            </ul>
          </section>
        )}

        <footer className="qc-foot">
          <span>{t("storageNote")}</span>
          <button className="qc-btn qc-sm qc-danger" onClick={() => { if (confirm(t("resetConfirm"))) setS(initialState()); }}>{t("reset")}</button>
        </footer>
      </main>
    </div>
  );
}
