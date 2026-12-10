"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "./landing.module.css";

export interface TabItem {
  id: string;
  /** What the tab button says. */
  label: ReactNode;
  panel: ReactNode;
}

/**
 * Tabs over server-rendered panels. Every panel is in the HTML; without script
 * the first one shows. Arrow keys move between tabs, Home and End jump.
 * `orientation` only changes which arrow keys move and how the list is drawn.
 */
export function Tabs({ items, label, orientation = "horizontal", className }: { items: TabItem[]; label: string; orientation?: "horizontal" | "vertical"; className?: string }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const next = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    const prev = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    let to = -1;
    if (event.key === next) to = (active + 1) % items.length;
    else if (event.key === prev) to = (active - 1 + items.length) % items.length;
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = items.length - 1;
    if (to < 0) return;
    event.preventDefault();
    setActive(to);
    buttons.current[to]?.focus();
  }

  return (
    <div className={className} data-orientation={orientation}>
      <div className={styles.tabList} role="tablist" aria-label={label} aria-orientation={orientation} onKeyDown={onKey}>
        {items.map((item, i) => (
          <button
            key={item.id}
            ref={(element) => {
              buttons.current[i] = element;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${item.id}`}
            aria-selected={active === i}
            aria-controls={`${base}-panel-${item.id}`}
            tabIndex={active === i ? 0 : -1}
            className={styles.tab}
            onClick={() => {
              setActive(i);
              // Stacked on a narrow screen, a vertical list's panel sits below it, out of sight: bring it up.
              if (orientation === "vertical" && window.matchMedia("(max-width: 60rem)").matches) {
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                requestAnimationFrame(() => document.getElementById(`${base}-panel-${item.id}`)?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }));
              }
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item, i) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${base}-panel-${item.id}`}
          aria-labelledby={`${base}-tab-${item.id}`}
          hidden={active !== i}
          className={styles.tabPanel}
        >
          {item.panel}
        </div>
      ))}
    </div>
  );
}
