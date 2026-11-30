"use client";

import { useCallback } from "react";
import { translate, type Lang } from "./i18n-core";
import { useStore } from "./store";

export { translate };
export type { Lang };

export function useT() {
  const lang = useStore((s) => s.lang);
  return useCallback((key: string, params?: Record<string, string | number>) => translate(lang, key, params), [lang]);
}

export const fmt = (n: number | null | undefined, digits = 1) =>
  n == null || !Number.isFinite(n) ? "—" : n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
