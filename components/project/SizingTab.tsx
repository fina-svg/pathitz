"use client";

import { useMemo, useState } from "react";
import { Btn, Card, Empty, Status, useToast } from "@/components/app/ui";
import { priceLookup, productLabel, type ProjectResults } from "@/lib/compute";
import { ALL_KINDS, compareSolutions, isConduit, type Check } from "@/lib/engine";
import { fmt, useT } from "@/lib/i18n";
import { routeCables, routeRules, toEngineCable } from "@/lib/model";
import { useStore } from "@/lib/store";
import SectionView from "./SectionView";

export function CheckList({ checks }: { checks: Check[] }) {
  const t = useT();
  return (
    <div className="checks">
      {checks.map((c) => (
        <div key={c.id}>
          <span>
            {t("check." + c.id)}
            {c.note && <small className="muted"> · {t("note." + c.note)}</small>}
          </span>
          <span className="v">
            {c.value ?? ""}
            {c.limit ? ` / ${c.limit}` : ""}
          </span>
          <Status s={c.status} />
        </div>
      ))}
    </div>
  );
}

export default function SizingTab({ results }: { results: ProjectResults }) {
  const t = useT();
  const { current: p, library, update, saveRun } = useStore();
  const [selId, setSelId] = useState<string | null>(results.routes[0]?.route.id ?? null);
  const { toast, node } = useToast();
  const rr = results.routes.find((r) => r.route.id === selId) ?? results.routes[0];

  const comparison = useMemo(() => {
    if (!p || !rr) return [];
    return compareSolutions(ALL_KINDS, routeCables(p, rr.route).map(toEngineCable), library.products, routeRules(p, rr.route), priceLookup(library, p.currency), rr.lengthM);
  }, [p, rr, library]);

  if (!p) return null;
  if (!rr) return <div className="page"><Card><Empty title={t("des.noRoutes")} /></Card></div>;

  const sel = rr.sizing.selected;
  const prodOf = (id: string) => library.products.find((x) => x.id === id);

  const save = async () => {
    await saveRun({
      projectId: p.id,
      engineVersion: results.engineVersion,
      revision: p.revision,
      inputs: { rules: p.rules, profileId: p.profileId, routes: p.routes, cables: p.cables },
      results: results.routes.map((r) => ({ route: r.route.name, status: r.status, product: r.product?.id ?? null, fill: r.sizing.selected?.fillPct ?? null, reserve: r.sizing.selected?.reservePct ?? null, checks: r.sizing.selected?.checks ?? [], issues: r.sizing.issues })),
    });
    toast(t("siz.saved"));
  };

  return (
    <div className="page">
      <Card
        title={t("siz.title")}
        actions={<Btn size="sm" variant="primary" onClick={save}>💾 {t("siz.saveRun")}</Btn>}
      >
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("siz.route")}</th><th>{t("des.zone")}</th><th>{t("des.kind")}</th><th>{t("des.length")}</th><th>{t("dash.cables")}</th>
                <th>{t("siz.product")}</th><th>{t("siz.fill")}</th><th>{t("siz.reserve")}</th><th>{t("siz.layers")}</th><th>{t("siz.load")}</th><th>{t("siz.cost")}</th><th>{t("siz.status")}</th>
              </tr>
            </thead>
            <tbody>
              {results.routes.map((r) => (
                <tr key={r.route.id} className={r.route.id === rr.route.id ? "sel" : ""} onClick={() => setSelId(r.route.id)} style={{ cursor: "pointer" }}>
                  <td className="mono">{r.route.name}{r.sizing.forced ? " 🔒" : ""}</td>
                  <td>{r.route.zone}</td>
                  <td>{t("kind." + r.route.kind)}</td>
                  <td className="n">{fmt(r.lengthM)}</td>
                  <td className="n">{r.route.cableIds.length}</td>
                  <td>{productLabel(r.product)}</td>
                  <td className="n">{r.sizing.selected ? fmt(r.sizing.selected.fillPct) + " %" : "—"}</td>
                  <td className="n">{r.sizing.selected ? fmt(r.sizing.selected.reservePct) + " %" : "—"}</td>
                  <td className="n">{r.sizing.selected?.layers ?? "—"}</td>
                  <td className="n">{r.sizing.selected ? fmt(r.sizing.selected.load.totalKgPerM, 2) : "—"}</td>
                  <td className="n">{r.cost == null ? "—" : fmt(r.cost, 0)}</td>
                  <td><Status s={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="split">
        <Card title={<>{rr.route.name} · {t("kind." + rr.route.kind)} <Status s={rr.status} /></>}>
          <div className="pad" style={{ display: "grid", gap: 12 }}>
            {rr.sizing.issues.filter((i) => i.level === "error").map((i, k) => <div key={k} className="alert">✕ {t("issue." + i.code)} {i.tag ?? ""}</div>)}
            {(() => {
              const w = rr.sizing.issues.filter((i) => i.level === "warning");
              const groups = new Map<string, string[]>();
              w.forEach((i) => groups.set(i.code, [...(groups.get(i.code) ?? []), i.tag ?? ""]));
              return [...groups.entries()].map(([code, tags]) => (
                <div key={code} className="alert w">! {t("issue." + code)} {tags.filter(Boolean).length ? `(${tags.filter(Boolean).length}) : ${tags.filter(Boolean).slice(0, 8).join(", ")}${tags.length > 8 ? "…" : ""}` : ""}</div>
              ));
            })()}
            {sel && rr.product ? (
              <>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  <b style={{ color: "var(--text)" }}>{rr.product.manufacturer} · {productLabel(rr.product)}</b> · {rr.product.material} · {t("lib.source")}: {rr.product.source} ({rr.product.sourceDate}, v{rr.product.version})
                </div>
                <SectionView product={rr.product} cand={sel} reservePct={isConduit(rr.route.kind) ? 0 : routeRules(p, rr.route).reservePct} />
                <CheckList checks={sel.checks} />
                {rr.sizing.forced && (
                  <div className="row">
                    <span className="note" style={{ flex: 1 }}>{t("siz.forcedNote")}</span>
                    <Btn size="sm" onClick={() => update((x) => ({ ...x, routes: x.routes.map((r) => (r.id === rr.route.id ? { ...r, forcedProductId: null } : r)) }))}>{t("des.auto")}</Btn>
                  </div>
                )}
              </>
            ) : (
              rr.route.cableIds.length === 0 && <Empty title={t("siz.noCables")} />
            )}
          </div>
        </Card>

        <div style={{ display: "grid", gap: 18, alignContent: "start" }}>
          <Card title={t("siz.compare")}>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>{t("des.kind")}</th><th>{t("siz.product")}</th><th>{t("siz.fill")}</th><th>{t("siz.reserve")}</th><th>{t("siz.cost")}</th><th>{t("siz.status")}</th><th /></tr></thead>
                <tbody>
                  {comparison.map((c, i) => (
                    <tr key={c.kind}>
                      <td>{i === 0 && c.result.selected ? "★ " : ""}{t("kind." + c.kind)}</td>
                      <td>{productLabel(c.product)}</td>
                      <td className="n">{c.result.selected ? fmt(c.result.selected.fillPct) + " %" : "—"}</td>
                      <td className="n">{c.result.selected ? fmt(c.result.selected.reservePct) + " %" : "—"}</td>
                      <td className="n">{c.cost == null ? "—" : `${fmt(c.cost, 0)} ${p.currency}`}</td>
                      <td>{c.result.selected ? <Status s={c.result.selected.status} /> : <Status s="non_compliant" />}</td>
                      <td>
                        {c.kind !== rr.route.kind && c.result.selected && (
                          <Btn size="sm" onClick={() => update((x) => ({ ...x, routes: x.routes.map((r) => (r.id === rr.route.id ? { ...r, kind: c.kind, forcedProductId: null } : r)) }))}>{t("siz.apply")}</Btn>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pad"><div className="note">{t("siz.compareNote")}</div></div>
          </Card>

          <Card title={`${t("siz.candidates")} · ${t("kind." + rr.route.kind)}`}>
            <div className="tbl-wrap" style={{ maxHeight: 320 }}>
              <table className="tbl">
                <thead><tr><th>{t("siz.product")}</th><th>{t("siz.fill")}</th><th>{t("siz.reserve")}</th><th>{t("siz.layers")}</th><th>{t("siz.failed")}</th><th>{t("siz.status")}</th></tr></thead>
                <tbody>
                  {rr.sizing.candidates.map((c) => (
                    <tr key={c.productId} className={c.productId === sel?.productId ? "sel" : ""}>
                      <td>{productLabel(prodOf(c.productId))}</td>
                      <td className="n">{fmt(c.fillPct)} %</td>
                      <td className="n">{fmt(c.reservePct)} %</td>
                      <td className="n">{c.layers}</td>
                      <td className="muted" style={{ fontSize: 11.5 }}>{c.checks.filter((k) => k.status === "fail").map((k) => t("check." + k.id)).join(", ") || "—"}</td>
                      <td><Status s={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title={t("siz.log")}>
            <div className="pad"><div className="log">{rr.sizing.log.join("\n")}</div></div>
          </Card>
        </div>
      </div>
      {node}
    </div>
  );
}
