"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/ui";
import styles from "./lab.module.css";

export { BarList, LineChart } from "./chart";
export { LiveRegion } from "./LiveRegion";
export type { BarItem, LineChartProps, Series } from "./chart";

/**
 * The frame every lab uses: controls on the left, the stage on the right,
 * what to notice underneath. On narrow screens the columns stack.
 */
export function LabShell({ controls, children, notice, model }: { controls: ReactNode; children: ReactNode; notice?: string[]; model?: ReactNode }) {
  return (
    <div className={styles.lab}>
      <form className={styles.controls} onSubmit={(event) => event.preventDefault()} aria-label="Controls">
        <h2 className={styles.controlsTitle}>Controls</h2>
        {controls}
      </form>
      <div className={styles.stage}>{children}</div>
      {(notice || model) && (
        <section className={styles.notes}>
          {notice && (
            <>
              <h2 className={styles.notesTitle}>What to try</h2>
              <ul>
                {notice.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          {/* Every lab says what its model assumes and leaves out. */}
          {model && <p className={styles.model}>{model}</p>}
        </section>
      )}
    </div>
  );
}

export function LabDrafting() {
  return (
    <Notice kind="empty" level={2} title="This lab is still being built">
      The simulator for this topic is on its way. The lesson it belongs to is ready to read.
    </Notice>
  );
}
