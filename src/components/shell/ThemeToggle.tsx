"use client";

import { useEffect, useSyncExternalStore } from "react";
import { applySavedTheme, THEME_STORAGE_KEY, type Theme } from "./theme";
import styles from "./shell.module.css";

const listeners = new Set<() => void>();

const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The choice then lasts for this page view only.
  }
  listeners.forEach((listener) => listener());
}

/**
 * Switches between the light and dark themes: a labelled on/off switch, so the
 * state reads at a glance. The knob's position comes from data-theme on <html>
 * in CSS, not from React state, so it is right from first paint.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "light");
  const dark = theme === "dark";
  // Normally the boot script set the theme before paint; this covers documents React rendered on the client.
  useEffect(() => {
    if (document.documentElement.dataset.theme) return;
    applySavedTheme();
    listeners.forEach((listener) => listener());
  }, []);
  return (
    <button type="button" role="switch" aria-checked={dark} className={styles.themeSwitch} onClick={() => setTheme(dark ? "light" : "dark")}>
      Dark theme
      <span className={styles.switchTrack} aria-hidden="true" />
    </button>
  );
}
