"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import Logo from "@/components/Logo";
import { ENGINE_VERSION } from "@/lib/engine";
import { useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const ICONS: Record<string, ReactNode> = {
  dash: <path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z" />,
  lib: <path d="M4 4h4v16H4zM10 4h4v16h-4zM16 5l4 1-3 14-4-1z" />,
  method: <path d="M4 19V5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zm0 0a2 2 0 0 1 2-2h12M8 7h6M8 11h6" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.2-1.3L14.4 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3z" />,
  proj: <path d="M3 7h18M3 7v12h18V7M3 7l2-3h6l2 3" />,
  quick: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
};

function Icon({ k }: { k: string }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[k]}
    </svg>
  );
}

function SideNav() {
  const t = useT();
  const path = usePathname();
  const search = useSearchParams();
  const { lang, theme, setLang, setTheme, projects } = useStore();
  const pid = search.get("id");
  const items = [
    { href: "/app", k: "dash", label: t("nav.dashboard") },
    { href: "/app/library", k: "lib", label: t("nav.library") },
    { href: "/app/method", k: "method", label: t("nav.method") },
    { href: "/app/settings", k: "settings", label: t("nav.settings") },
  ];
  return (
    <aside className="side">
      <a href="/" className="brand">
        <Logo size={26} />
        <span>PATHITZ</span>
      </a>
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={"nv" + (path === it.href ? " on" : "")}>
          <Icon k={it.k} />
          {it.label}
        </Link>
      ))}
      <a href="/quick" className="nv">
        <Icon k="quick" />
        {t("nav.quick")}
      </a>
      {projects.length > 0 && <div className="grp">{t("nav.recent")}</div>}
      {projects.slice(0, 5).map((p) => (
        <Link key={p.id} href={`/app/project?id=${p.id}`} className={"nv" + (path === "/app/project" && pid === p.id ? " on" : "")}>
          <Icon k="proj" />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span>
        </Link>
      ))}
      <div className="grow" />
      <div className="tog" role="group" aria-label="Language">
        {(["fr", "en"] as const).map((l) => (
          <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>
            {l.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="tog" role="group" aria-label="Theme">
        <button className={theme === "dark" ? "on" : ""} onClick={() => setTheme("dark")}>
          {t("set.dark")}
        </button>
        <button className={theme === "light" ? "on" : ""} onClick={() => setTheme("light")}>
          {t("set.light")}
        </button>
      </div>
      <div className="ver">Engine v{ENGINE_VERSION}</div>
    </aside>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { ready, init, theme, lang } = useStore();
  useEffect(() => {
    init();
  }, [init]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
  }, [theme, lang]);

  return (
    <div className="app">
      <Suspense fallback={<aside className="side" />}>
        <SideNav />
      </Suspense>
      <div className="main">{ready ? <Suspense fallback={null}>{children}</Suspense> : <div className="empty">…</div>}</div>
    </div>
  );
}
