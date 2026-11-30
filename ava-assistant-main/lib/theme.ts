export type Theme = "dark" | "light";

export const THEME_KEY = "lia-theme";

const LEGACY_THEME_KEY = "garras-theme-v2";

export function readStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;

  const current = localStorage.getItem(THEME_KEY);
  if (current === "dark" || current === "light") return current;

  const legacy = localStorage.getItem(LEGACY_THEME_KEY);
  if (legacy === "dark" || legacy === "light") {
    localStorage.setItem(THEME_KEY, legacy);
    localStorage.removeItem(LEGACY_THEME_KEY);
    return legacy;
  }
  return null;
}
