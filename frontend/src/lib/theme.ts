export const THEME_OPTIONS = [
  {
    id: "light",
    label: "Açık",
    description: "Klasik aydınlık ve net kurumsal görünüm",
    swatchBg: "#f8fafc",
    swatchCard: "#ffffff",
    swatchAccent: "#18243a",
    isDark: false,
  },
  {
    id: "dark",
    label: "Koyu",
    description: "Göz yormayan gece modu ve yüksek kontrast",
    swatchBg: "#0b1120",
    swatchCard: "#111827",
    swatchAccent: "#2dd4bf",
    isDark: true,
  },
  {
    id: "ocean",
    label: "Okyanus",
    description: "Serin mavi tonlar ve turkuaz vurgular",
    swatchBg: "#edf4fb",
    swatchCard: "#ffffff",
    swatchAccent: "#0369a1",
    isDark: false,
  },
  {
    id: "emerald",
    label: "Zümrüt",
    description: "Dengeli yeşil tonlar ve ferah çalışma alanı",
    swatchBg: "#edf6f2",
    swatchCard: "#ffffff",
    swatchAccent: "#047857",
    isDark: false,
  },
  {
    id: "amber",
    label: "Sıcak Krem",
    description: "Yumuşak krem yüzeyler ve altın vurgular",
    swatchBg: "#faf6ee",
    swatchCard: "#fffdf9",
    swatchAccent: "#b45309",
    isDark: false,
  },
] as const;

export type ThemeId = (typeof THEME_OPTIONS)[number]["id"];

export const DEFAULT_THEME: ThemeId = "light";
export const THEME_STORAGE_KEY = "protokol360_theme";

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return THEME_OPTIONS.some((item) => item.id === value);
}

export function getStoredTheme(): ThemeId {
  if (typeof window === "undefined") {
    return DEFAULT_THEME;
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(raw) ? raw : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(themeId: ThemeId): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.setAttribute("data-theme", themeId);
  if (themeId === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage errors in restricted environments
  }
}
