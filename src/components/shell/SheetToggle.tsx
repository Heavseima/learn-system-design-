"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui";
import { SHEET_STORAGE_KEY, type Sheet } from "./sheet";

const listeners = new Set<() => void>();

const read = (): Sheet => (document.documentElement.dataset.sheet === "whiteprint" ? "whiteprint" : "cyanotype");

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setSheet(sheet: Sheet) {
  if (sheet === "whiteprint") document.documentElement.dataset.sheet = "whiteprint";
  else delete document.documentElement.dataset.sheet;
  try {
    window.localStorage.setItem(SHEET_STORAGE_KEY, sheet);
  } catch {
    // The choice then lasts for this page view only.
  }
  listeners.forEach((listener) => listener());
}

/** Switches between the blue sheet and the light reading sheet. */
export function SheetToggle() {
  const sheet = useSyncExternalStore<Sheet>(subscribe, read, () => "cyanotype");
  const light = sheet === "whiteprint";
  return (
    <Button
      variant="quiet"
      size="sm"
      pressed={light}
      onClick={() => setSheet(light ? "cyanotype" : "whiteprint")}
      title="Switch between the blue sheet and the light reading sheet"
    >
      Light sheet
    </Button>
  );
}
