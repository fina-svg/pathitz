"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Btn, Empty, Field, Modal, Sel, TextIn, useToast } from "@/components/app/ui";
import { computeProject } from "@/lib/compute";
import { buildDemo } from "@/lib/data/demo";
import { PROFILES } from "@/lib/engine";
import { useT } from "@/lib/i18n";
import { downloadText, MAX_IMPORT_BYTES, pickFile, safeName } from "@/lib/io/download";
import { buildProjectFile, parseProjectFile } from "@/lib/model";
import { useStore } from "@/lib/store";

export default function Dashboard() {
  const t = useT();
  const router = useRouter();
  const { projects, library, createProject, deleteProject, duplicateProject, importProject } = useStore();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", client: "", site: "", profileId: "generic" });
  const [confirm, setConfirm] = useState<string | null>(null);
  const { toast, node } = useToast();

  const summaries = useMemo(() => new Map(projects.map((p) => [p.id, computeProject(p, library).totals])), [projects, library]);

  const create = async () => {
    const p = await createProject({ name: form.name.trim() || t("dash.untitled"), client: form.client, site: form.site, profileId: form.profileId });
    setCreating(false);
    router.push(`/app/project?id=${p.id}`);
  };

  const demo = async () => {
    const d = buildDemo(library, t("dash.demoName"));
    const p = await createProject(d);
    router.push(`/app/project?id=${p.id}&tab=designer`);
  };

  const doImport = async () => {
    const f = await pickFile(".json,.pathitz,application/json");
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) return toast(t("err.tooLarge"), "err");
    try {
      const { project, library: lib } = parseProjectFile(await f.text());
      const p = await importProject(project, lib);
      toast(t("dash.imported", { name: p.name }));
    } catch {
      toast(t("err.invalidFile"), "err");
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("nav.dashboard")}</h1>
          <div className="crumb">{t("dash.sub")}</div>
        </div>
        <div className="sp" />
        <Btn onClick={doImport}>⇪ {t("dash.import")}</Btn>
        <Btn variant="primary" onClick={() => setCreating(true)}>
          + {t("dash.new")}
        </Btn>
      </div>
      <div className="page">
        <div className="hero2">
          <h2>{t("dash.welcome")}</h2>
          <p>{t("dash.welcomeSub")}</p>
          <div className="row">
            <Btn variant="primary" onClick={() => setCreating(true)}>
              + {t("dash.new")}
            </Btn>
            <Btn onClick={demo}>▶ {t("dash.demo")}</Btn>
            <Link href="/app/library" className="b">
              {t("nav.library")}
            </Link>
          </div>
        </div>

        <div className="kpis">
          <div className="kpi"><small>{t("dash.projects")}</small><b>{projects.length}</b></div>
          <div className="kpi"><small>{t("dash.cableTypes")}</small><b>{library.cableTypes.length}</b></div>
          <div className="kpi"><small>{t("dash.products")}</small><b>{library.products.length}</b></div>
          <div className="kpi"><small>{t("dash.prices")}</small><b>{library.prices.length}</b></div>
        </div>

        <h3 style={{ margin: "6px 0 0", fontSize: 15 }}>{t("dash.recent")}</h3>
        {projects.length === 0 ? (
          <div className="card2">
            <Empty title={t("dash.empty")}>
              <div className="row">
                <Btn variant="primary" onClick={() => setCreating(true)}>+ {t("dash.new")}</Btn>
                <Btn onClick={demo}>▶ {t("dash.demo")}</Btn>
              </div>
            </Empty>
          </div>
        ) : (
          <div className="pgrid">
            {projects.map((p) => {
              const s = summaries.get(p.id)!;
              return (
                <div key={p.id} className="pcard">
                  <Link href={`/app/project?id=${p.id}`}>
                    <h4>{p.name}</h4>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {[p.client, p.site, p.reference].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </Link>
                  <div className="meta">
                    <span>{p.cables.length} {t("dash.cables")}</span>
                    <span>{p.routes.length} {t("dash.routes")}</span>
                    <span>{new Date(p.updatedAt).toLocaleString()}</span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    {s.compliant > 0 && <span className="st st-compliant">✓ {s.compliant}</span>}
                    {s.toVerify > 0 && <span className="st st-to_verify">! {s.toVerify}</span>}
                    {s.nonCompliant > 0 && <span className="st st-non_compliant">✕ {s.nonCompliant}</span>}
                  </div>
                  <div className="acts">
                    <Link href={`/app/project?id=${p.id}`} className="b b-sm b-primary">{t("common.open")}</Link>
                    <Btn size="sm" onClick={() => duplicateProject(p.id)}>{t("common.duplicate")}</Btn>
                    <Btn size="sm" onClick={() => downloadText(JSON.stringify(buildProjectFile(p, library), null, 1), `${safeName(p.name)}.pathitz.json`, "application/json")}>
                      {t("common.export")}
                    </Btn>
                    <Btn size="sm" variant="danger" onClick={() => setConfirm(p.id)}>{t("common.delete")}</Btn>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {creating && (
        <Modal title={t("dash.new")} onClose={() => setCreating(false)}>
          <Field label={t("proj.name")}>
            <TextIn value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder={t("dash.untitled")} />
          </Field>
          <div className="form-grid">
            <Field label={t("proj.client")}><TextIn value={form.client} onChange={(client) => setForm({ ...form, client })} /></Field>
            <Field label={t("proj.site")}><TextIn value={form.site} onChange={(site) => setForm({ ...form, site })} /></Field>
          </div>
          <Field label={t("proj.profile")}>
            <Sel value={form.profileId} onChange={(profileId) => setForm({ ...form, profileId })} options={PROFILES.map((p) => ({ value: p.id, label: p.name }))} />
          </Field>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn onClick={() => setCreating(false)}>{t("common.cancel")}</Btn>
            <Btn variant="primary" onClick={create}>{t("common.create")}</Btn>
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal title={t("common.confirmDelete")} onClose={() => setConfirm(null)}>
          <p>{t("dash.deleteText", { name: projects.find((p) => p.id === confirm)?.name ?? "" })}</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn onClick={() => setConfirm(null)}>{t("common.cancel")}</Btn>
            <Btn variant="danger" onClick={async () => { await deleteProject(confirm); setConfirm(null); toast(t("dash.deleted")); }}>
              {t("common.delete")}
            </Btn>
          </div>
        </Modal>
      )}
      {node}
    </>
  );
}
