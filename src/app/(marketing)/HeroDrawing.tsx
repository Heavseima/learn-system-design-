"use client";

import { useEffect, useRef } from "react";
import { ArchDiagram } from "@/components/diagram/ArchDiagram";
import { heroDrawing, heroDrawingNarrow } from "./landing-content";
import styles from "./landing.module.css";

/** Index of the path traced on arrival: the cache miss shows every hop at once. */
const OPEN_STEP = 1;

/**
 * The hero's live drawing, wide and narrow. Once hydrated it opens on one path so
 * the first screen shows the drawing at work; the server render is the plain drawing.
 * Until ArchDiagram takes an initial step as a prop, this presses that step's button.
 */
export function HeroDrawing() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>('[role="group"]').forEach((group) => {
      const button = group.querySelectorAll<HTMLButtonElement>("button")[OPEN_STEP];
      if (button && button.getAttribute("aria-pressed") !== "true") button.click();
    });
  }, []);
  return (
    <div ref={root}>
      <div className={styles.drawingWide}>
        <ArchDiagram {...heroDrawing} />
      </div>
      <div className={styles.drawingNarrow}>
        <ArchDiagram {...heroDrawingNarrow} />
      </div>
    </div>
  );
}
