// KWABO design tokens — light + dark. Keys mirror design_guidelines.json.
import { useMemo, useSyncExternalStore } from "react";
import { Appearance, StyleSheet, useColorScheme, type ViewStyle, type TextStyle, type ImageStyle } from "react-native";

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#FAF7F2",
  onSurface: "#17191E",
  surfaceSecondary: "#FFFFFF",
  onSurfaceSecondary: "#353943",
  surfaceTertiary: "#F3EEE5",
  onSurfaceTertiary: "#5C626E",
  surfaceInverse: "#111315",
  onSurfaceInverse: "#FAF7F2",

  brand: "#0A3D38",
  onBrand: "#FFFFFF",
  brandPrimary: "#0A3D38",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#0A564D",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#E3F2EF",
  onBrandTertiary: "#0A3D38",

  accent: "#D2603A",
  onAccent: "#FFFFFF",
  accentPrimary: "#D2603A",
  onAccentPrimary: "#FFFFFF",
  accentSecondary: "#B94F2C",
  accentTint: "#FBE9E2",

  muted: "#5C626E",

  success: "#1E8A4C",
  onSuccess: "#FFFFFF",
  successBg: "#EAF6EF",
  warning: "#9A6614",
  onWarning: "#FFFFFF",
  warningBg: "#FBF3E2",
  error: "#C2362B",
  onError: "#FFFFFF",
  errorBg: "#FCECEA",
  info: "#2D6CB0",
  onInfo: "#FFFFFF",
  infoBg: "#EAF1FA",

  border: "#E7E2D9",
  borderStrong: "#0F6B60",
  divider: "#E7E2D9",
};

const dark: typeof light = {
  surface: "#111315",
  onSurface: "#F1EFEA",
  surfaceSecondary: "#1B1E21",
  onSurfaceSecondary: "#E7E2D9",
  surfaceTertiary: "#25282B",
  onSurfaceTertiary: "#A8ADB8",
  surfaceInverse: "#FAF7F2",
  onSurfaceInverse: "#111315",

  brand: "#BDE3DC",
  onBrand: "#0A3D38",
  brandPrimary: "#3FA594",
  onBrandPrimary: "#06201C",
  brandSecondary: "#0F6B60",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#123A35",
  onBrandTertiary: "#BDE3DC",

  accent: "#E07A55",
  onAccent: "#1A0E09",
  accentPrimary: "#E07A55",
  onAccentPrimary: "#1A0E09",
  accentSecondary: "#EB906E",
  accentTint: "#3A2219",

  muted: "#A19E97",

  success: "#5CC28A",
  onSuccess: "#0A2015",
  successBg: "#13291D",
  warning: "#E2B266",
  onWarning: "#241B08",
  warningBg: "#2C2312",
  error: "#F0857B",
  onError: "#2A0E0B",
  errorBg: "#331B19",
  info: "#7EB0E8",
  onInfo: "#0B1A2C",
  infoBg: "#15233A",

  border: "#2E3236",
  borderStrong: "#5C626E",
  divider: "#2E3236",
};

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;
export const themes: { light: ThemeColors; dark?: ThemeColors } = { light, dark };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, "3xl": 48 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;
export const fonts = {
  display: "Bricolage",
  displayBold: "BricolageBold",
  text: "Inter",
  textMedium: "InterMedium",
  textBold: "InterBold",
} as const;

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

/* ---- user theme preference (Clair / Sombre / Système), persisted ---- */
export type ThemePref = "light" | "dark" | "system";
const PREF_KEY = "kwabo_theme_pref";
let themePref: ThemePref = "system";
const prefListeners = new Set<() => void>();
const emitPref = () => prefListeners.forEach((l) => l());

AsyncStorage.getItem(PREF_KEY)
  .then((v) => {
    if (v === "light" || v === "dark" || v === "system") {
      themePref = v;
      emitPref();
    }
  })
  .catch(() => {});

export function setThemePref(p: ThemePref) {
  themePref = p;
  emitPref();
  AsyncStorage.setItem(PREF_KEY, p).catch(() => {});
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => {
      prefListeners.add(cb);
      return () => prefListeners.delete(cb);
    },
    () => themePref,
    () => themePref,
  );
}

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const pref = useThemePref();
  const scheme: ColorScheme = pref === "system" ? (system === "dark" ? "dark" : "light") : pref;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export function makeStyles<T extends NamedStyles<T> | NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
