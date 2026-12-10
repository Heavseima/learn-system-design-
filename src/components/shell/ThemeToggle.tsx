"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui";
import { THEME_STORAGE_KEY, type Theme } from "./theme";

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

/** Switches between the light and dark themes. */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "light");
  const dark = theme === "dark";
  return (
    <Button variant="quiet" size="sm" pressed={dark} onClick={() => setTheme(dark ? "light" : "dark")} title="Switch between the light and dark themes">
      Dark mode
    </Button>
  );
}
