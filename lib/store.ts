"use client";

import { create } from "zustand";
import { mergeSeedCables, SEED_CABLES, SEED_PRODUCTS } from "./data/seed";
import { dbAll, dbDelete, dbGet, dbPut } from "./db";
import type { CableType, ContainmentProduct } from "./engine/types";
import { newProject, now, uid, type Library, type PriceEntry, type Project } from "./model";
import type { Lang } from "./i18n-core";

export interface AuditEvent {
  id: string;
  at: string;
  projectId: string | null;
  action: string;
  detail: string;
}

export interface SizingRun {
  id: string;
  at: string;
  projectId: string;
  engineVersion: string;
  revision: number;
  inputs: unknown;
  results: unknown;
}

type SaveState = "saved" | "saving" | "error";

interface State {
  ready: boolean;
  lang: Lang;
  theme: "dark" | "light";
  projects: Project[];
  library: Library;
  current: Project | null;
  past: Project[];
  future: Project[];
  saveState: SaveState;
  init: () => Promise<void>;
  setLang: (l: Lang) => void;
  setTheme: (t: "dark" | "light") => void;
  createProject: (p?: Partial<Project>) => Promise<Project>;
  openProject: (id: string) => void;
  closeProject: () => void;
  update: (fn: (p: Project) => Project, opts?: { history?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  deleteProject: (id: string) => Promise<void>;
  duplicateProject: (id: string) => Promise<void>;
  importProject: (p: Project, lib: Partial<Library>) => Promise<Project>;
  backup: (reason: string) => Promise<void>;
  setLibrary: (fn: (l: Library) => Library, action?: string) => void;
  upsertCableType: (c: CableType) => void;
  deleteCableType: (id: string) => void;
  upsertProduct: (p: ContainmentProduct) => void;
  deleteProduct: (id: string) => void;
  setPrice: (e: PriceEntry | { productId: string; remove: true }) => void;
  resetLibrary: () => void;
  audit: (action: string, detail?: string) => void;
  saveRun: (run: Omit<SizingRun, "id" | "at">) => Promise<void>;
}

const LS_LANG = "pathitz-lang";
const LS_THEME = "pathitz-theme";
const seedLibrary = (): Library => ({ cableTypes: structuredClone(SEED_CABLES), products: structuredClone(SEED_PRODUCTS), prices: [] });

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let libTimer: ReturnType<typeof setTimeout> | null = null;

function safeLS(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const useStore = create<State>((set, get) => {
  const scheduleSave = () => {
    set({ saveState: "saving" });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const p = get().current;
      if (!p) return;
      try {
        await dbPut("projects", p.id, p);
        set({ saveState: "saved" });
      } catch {
        set({ saveState: "error" });
      }
    }, 500);
  };

  const scheduleLibSave = () => {
    if (libTimer) clearTimeout(libTimer);
    libTimer = setTimeout(() => dbPut("library", "main", get().library), 400);
  };

  return {
    ready: false,
    lang: "fr",
    theme: "dark",
    projects: [],
    library: seedLibrary(),
    current: null,
    past: [],
    future: [],
    saveState: "saved",

    async init() {
      if (get().ready) return;
      const lang = safeLS(LS_LANG) === "en" ? "en" : "fr";
      const theme = safeLS(LS_THEME) === "light" ? "light" : "dark";
      const [projects, lib] = await Promise.all([dbAll<Project>("projects"), dbGet<Library>("library", "main")]);
      let library = lib;
      if (!library) {
        library = seedLibrary();
        await dbPut("library", "main", library);
      } else {
        const cableTypes = mergeSeedCables(library.cableTypes);
        if (cableTypes.length !== library.cableTypes.length || cableTypes.some((c, i) => c !== library!.cableTypes[i])) {
          library = { ...library, cableTypes };
          await dbPut("library", "main", library);
        }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      set({ ready: true, lang, theme, projects, library });
    },

    setLang(lang) {
      safeLS(LS_LANG, lang);
      set({ lang });
    },
    setTheme(theme) {
      safeLS(LS_THEME, theme);
      set({ theme });
    },

    async createProject(partial) {
      const p = newProject(partial);
      await dbPut("projects", p.id, p);
      set({ projects: [p, ...get().projects] });
      get().audit("project_created", p.name);
      return p;
    },

    openProject(id) {
      const p = get().projects.find((x) => x.id === id) ?? null;
      set({ current: p, past: [], future: [] });
    },
    closeProject() {
      set({ current: null, past: [], future: [] });
    },

    update(fn, opts) {
      const cur = get().current;
      if (!cur) return;
      const next = { ...fn(cur), updatedAt: now() };
      const history = opts?.history !== false;
      set({
        current: next,
        projects: get().projects.map((p) => (p.id === next.id ? next : p)),
        past: history ? [...get().past.slice(-99), cur] : get().past,
        future: history ? [] : get().future,
      });
      scheduleSave();
    },
    undo() {
      const { past, current, future } = get();
      if (!current || past.length === 0) return;
      const prev = past[past.length - 1];
      set({ current: prev, past: past.slice(0, -1), future: [current, ...future], projects: get().projects.map((p) => (p.id === prev.id ? prev : p)) });
      scheduleSave();
    },
    redo() {
      const { past, current, future } = get();
      if (!current || future.length === 0) return;
      const nxt = future[0];
      set({ current: nxt, past: [...past, current], future: future.slice(1), projects: get().projects.map((p) => (p.id === nxt.id ? nxt : p)) });
      scheduleSave();
    },

    async deleteProject(id) {
      const p = get().projects.find((x) => x.id === id);
      if (p) await dbPut("backups", `${id}-deleted-${Date.now()}`, { at: now(), reason: "delete", project: p });
      await dbDelete("projects", id);
      set({ projects: get().projects.filter((x) => x.id !== id), current: get().current?.id === id ? null : get().current });
      get().audit("project_deleted", p?.name ?? id);
    },

    async duplicateProject(id) {
      const src = get().projects.find((x) => x.id === id);
      if (!src) return;
      const copy: Project = { ...structuredClone(src), id: uid("p-"), name: src.name + " (copie)", createdAt: now(), updatedAt: now(), revision: 1 };
      await dbPut("projects", copy.id, copy);
      set({ projects: [copy, ...get().projects] });
      get().audit("project_duplicated", copy.name);
    },

    async importProject(p, lib) {
      const existing = get().projects.find((x) => x.id === p.id);
      if (existing) {
        await dbPut("backups", `${p.id}-${Date.now()}`, { at: now(), reason: "import_overwrite", project: existing });
        p = { ...p, id: uid("p-"), name: p.name + " (import)" };
      }
      await dbPut("projects", p.id, p);
      // merge missing library entries (never overwrite the user's own data)
      get().setLibrary((l) => ({
        cableTypes: [...l.cableTypes, ...(lib.cableTypes ?? []).filter((c) => !l.cableTypes.some((x) => x.id === c.id))],
        products: [...l.products, ...(lib.products ?? []).filter((c) => !l.products.some((x) => x.id === c.id))],
        prices: [...l.prices, ...(lib.prices ?? []).filter((c) => !l.prices.some((x) => x.productId === c.productId))],
      }), "library_merged");
      set({ projects: [p, ...get().projects] });
      get().audit("project_imported", p.name);
      return p;
    },

    async backup(reason) {
      const p = get().current;
      if (!p) return;
      await dbPut("backups", `${p.id}-${Date.now()}`, { at: now(), reason, project: p });
    },

    setLibrary(fn, action) {
      set({ library: fn(get().library) });
      scheduleLibSave();
      if (action) get().audit(action);
    },
    upsertCableType(c) {
      get().setLibrary((l) => ({ ...l, cableTypes: l.cableTypes.some((x) => x.id === c.id) ? l.cableTypes.map((x) => (x.id === c.id ? c : x)) : [...l.cableTypes, c] }), "cable_type_saved");
    },
    deleteCableType(id) {
      get().setLibrary((l) => ({ ...l, cableTypes: l.cableTypes.filter((x) => x.id !== id) }), "cable_type_deleted");
    },
    upsertProduct(c) {
      get().setLibrary((l) => ({ ...l, products: l.products.some((x) => x.id === c.id) ? l.products.map((x) => (x.id === c.id ? c : x)) : [...l.products, c] }), "product_saved");
    },
    deleteProduct(id) {
      get().setLibrary((l) => ({ ...l, products: l.products.filter((x) => x.id !== id), prices: l.prices.filter((x) => x.productId !== id) }), "product_deleted");
    },
    setPrice(e) {
      get().setLibrary((l) => {
        const rest = l.prices.filter((x) => x.productId !== e.productId);
        return { ...l, prices: "remove" in e ? rest : [...rest, e] };
      });
    },
    resetLibrary() {
      get().setLibrary(() => seedLibrary(), "library_reset");
    },

    audit(action, detail = "") {
      const ev: AuditEvent = { id: uid("a-"), at: now(), projectId: get().current?.id ?? null, action, detail };
      dbPut("audit_events", ev.id, ev);
    },

    async saveRun(run) {
      const r: SizingRun = { ...run, id: uid("run-"), at: now() };
      await dbPut("sizing_runs", r.id, r);
      get().audit("sizing_run_saved", r.id);
    },
  };
});

export async function listAudit(projectId?: string): Promise<AuditEvent[]> {
  const all = await dbAll<AuditEvent>("audit_events");
  return all.filter((a) => !projectId || a.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));
}

export async function listRuns(projectId: string): Promise<SizingRun[]> {
  const all = await dbAll<SizingRun>("sizing_runs");
  return all.filter((r) => r.projectId === projectId).sort((a, b) => b.at.localeCompare(a.at));
}
