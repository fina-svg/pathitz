"use client";

import { useEffect, useState } from "react";
import { Btn, Card, Field, Modal, useToast } from "@/components/app/ui";
import { dbAll, dbDelete, dbPut } from "@/lib/db";
import { useT } from "@/lib/i18n";
import { downloadText, MAX_IMPORT_BYTES, pickFile } from "@/lib/io/download";
import { sanitizeCableType, sanitizeProduct, sanitizeProject, SCHEMA_VERSION, type Project } from "@/lib/model";
import { useStore } from "@/lib/store";

interface Backup {
  at: string;
  reason: string;
  project: Project;
}

export default function SettingsPage() {
  const t = useT();
  const { lang, setLang, theme, setTheme, projects, library, importProject, setLibrary } = useStore();
  const [backups, setBackups] = useState<(Backup & { key: string })[]>([]);
  const [wipe, setWipe] = useState(false);
  const { toast, node } = useToast();

  const loadBackups = async () => {
    const all = await dbAll<Backup>("backups");
    // keys are not returned by getAll: rebuild a stable key from content
    setBackups(all.map((b) => ({ ...b, key: `${b.project.id}-${b.at}` })).sort((a, b) => b.at.localeCompare(a.at)));
  };
  useEffect(() => {
    loadBackups();
  }, []);

  const exportAll = () =>
    downloadText(JSON.stringify({ format: "pathitz-backup", schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), projects, library }, null, 1), `pathitz_backup_${new Date().toISOString().slice(0, 10)}.json`, "application/json");

  const importAll = async () => {
    const f = await pickFile(".json");
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES * 3) return toast(t("err.tooLarge"), "err");
    try {
      const data = JSON.parse(await f.text());
      if (data?.format !== "pathitz-backup" || !Array.isArray(data.projects)) throw new Error("bad");
      for (const raw of data.projects.slice(0, 500)) await importProject(sanitizeProject(raw), {});
      if (data.library) {
        const ct = Array.isArray(data.library.cableTypes) ? data.library.cableTypes.map(sanitizeCableType) : [];
        const pr = Array.isArray(data.library.products) ? data.library.products.map(sanitizeProduct) : [];
        setLibrary((l) => ({
          ...l,
          cableTypes: [...l.cableTypes, ...ct.filter((c: { id: string }) => !l.cableTypes.some((x) => x.id === c.id))],
          products: [...l.products, ...pr.filter((c: { id: string }) => !l.products.some((x) => x.id === c.id))],
        }), "library_merged");
      }
      toast(t("set.restored", { n: data.projects.length }));
    } catch {
      toast(t("err.invalidFile"), "err");
    }
  };

  const restore = async (b: Backup) => {
    await importProject(sanitizeProject(b.project), {});
    toast(t("set.restored", { n: 1 }));
  };

  const wipeAll = async () => {
    for (const p of projects) await dbDelete("projects", p.id);
    await dbPut("library", "main", null);
    indexedDB.deleteDatabase("pathitz");
    location.reload();
  };

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t("nav.settings")}</h1>
          <div className="crumb">{t("set.sub")}</div>
        </div>
      </div>
      <div className="page">
        <Card title={t("set.prefs")}>
          <div className="pad form-grid">
            <Field label={t("set.language")}>
              <select className="in" value={lang} onChange={(e) => setLang(e.target.value as "fr" | "en")}>
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </Field>
            <Field label={t("set.theme")}>
              <select className="in" value={theme} onChange={(e) => setTheme(e.target.value as "dark" | "light")}>
                <option value="dark">{t("set.dark")}</option>
                <option value="light">{t("set.light")}</option>
              </select>
            </Field>
            <Field label={t("proj.units")}><input className="in" value="SI — mm, m, kg/m, kN/m" disabled /></Field>
          </div>
        </Card>

        <Card title={t("set.data")}>
          <div className="pad" style={{ display: "grid", gap: 12 }}>
            <p className="muted" style={{ margin: 0 }}>{t("set.dataText")}</p>
            <div className="row">
              <Btn variant="primary" onClick={exportAll}>⇩ {t("set.exportAll")}</Btn>
              <Btn onClick={importAll}>⇪ {t("set.importAll")}</Btn>
              <Btn variant="danger" onClick={() => setWipe(true)}>{t("set.wipe")}</Btn>
            </div>
          </div>
        </Card>

        <Card title={`${t("set.backups")} (${backups.length})`}>
          <div className="tbl-wrap" style={{ maxHeight: 360 }}>
            <table className="tbl">
              <thead><tr><th>{t("jr.date")}</th><th>{t("proj.name")}</th><th>{t("set.reason")}</th><th /></tr></thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.key}>
                    <td>{new Date(b.at).toLocaleString()}</td>
                    <td>{b.project?.name}</td>
                    <td className="muted">{t("reason." + b.reason)}</td>
                    <td><Btn size="sm" onClick={() => restore(b)}>{t("set.restore")}</Btn></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {backups.length === 0 && <div className="pad muted">{t("set.noBackups")}</div>}
        </Card>
      </div>
      {wipe && (
        <Modal title={t("set.wipe")} onClose={() => setWipe(false)}>
          <p>{t("set.wipeText")}</p>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn onClick={() => setWipe(false)}>{t("common.cancel")}</Btn>
            <Btn variant="danger" onClick={wipeAll}>{t("set.wipe")}</Btn>
          </div>
        </Modal>
      )}
      {node}
    </>
  );
}
