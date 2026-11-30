import { dict } from "./i18n-dict";

export type Lang = "fr" | "en";

export function translate(lang: Lang, key: string, params?: Record<string, string | number>): string {
  let s = dict[lang][key] ?? dict.fr[key] ?? key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
