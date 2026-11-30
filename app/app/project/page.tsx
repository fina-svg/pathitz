"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo } from "react";
import CablesTab from "@/components/project/CablesTab";
import Designer from "@/components/project/Designer";
import JournalTab from "@/components/project/JournalTab";
import Overview from "@/components/project/Overview";
import ReportsTab from "@/components/project/ReportsTab";
import SectionTab from "@/components/project/SectionTab";
import SizingTab from "@/components/project/SizingTab";
import { Btn, Empty } from "@/components/app/ui";
import { computeProject } from "@/lib/compute";
import { useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const TABS = ["overview", "cables", "designer", "sizing", "section", "reports", "journal"] as const;
type Tab = (typeof TABS)[number];

export default function ProjectPage() {
  const t = useT();
  const router = useRouter();
  const search = useSearchParams();
  const id = search.get("id");
  const tab = (TABS.includes(search.get("tab") as Tab) ? search.get("tab") : "overview") as Tab;
  const { current, library, openProject, projects, saveState, undo, redo, past, future } = useStore();

  useEffect(() => {
    if (id && current?.id !== id) openProject(id);
  }, [id, current?.id, openProject, projects.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault(); // autosave is always on
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // Heavy computation runs on a deferred copy so typing and drawing stay responsive.
  const deferred = useDeferredValue(current);
  const results = useMemo(() => (deferred ? computeProject(deferred, library) : null), [deferred, library]);

  if (!id || (!current && !projects.some((p) => p.id === id))) {
    return (
      <div className="page">
        <Empty title={t("proj.notFound")}>
          <Link href="/app" className="b b-primary">{t("nav.dashboard")}</Link>
        </Empty>
      </div>
    );
  }
  if (!current || !results) return null;

  const setTab = (k: Tab) => router.replace(`/app/project?id=${current.id}&tab=${k}`, { scroll: false });

  return (
    <>
      <div className="topbar">
        <div>
          <div className="crumb">
            <Link href="/app">{t("nav.dashboard")}</Link> / {current.client || "—"}
          </div>
          <h1>{current.name}</h1>
        </div>
        <div className="sp" />
        <span className={"save " + saveState}>
          <i />
          {t("save." + saveState)}
        </span>
        <Btn size="sm" variant="ghost" onClick={undo} disabled={past.length === 0} title="Ctrl+Z">↶ {t("des.undo")}</Btn>
        <Btn size="sm" variant="ghost" onClick={redo} disabled={future.length === 0} title="Ctrl+Y">↷ {t("des.redo")}</Btn>
        <div className="row" style={{ gap: 6 }}>
          <span className="st st-compliant">✓ {results.totals.compliant}</span>
          <span className="st st-to_verify">! {results.totals.toVerify}</span>
          <span className="st st-non_compliant">✕ {results.totals.nonCompliant}</span>
        </div>
      </div>
      <nav className="tabs">
        {TABS.map((k) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {t("tab." + k)}
          </button>
        ))}
      </nav>
      {tab === "overview" && <Overview results={results} />}
      {tab === "cables" && <CablesTab />}
      {tab === "designer" && <Designer results={results} />}
      {tab === "sizing" && <SizingTab results={results} />}
      {tab === "section" && <SectionTab results={results} />}
      {tab === "reports" && <ReportsTab results={results} />}
      {tab === "journal" && <JournalTab results={results} />}
    </>
  );
}
