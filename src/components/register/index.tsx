import Link from "next/link";
import type { ReactNode } from "react";
import { ProgressMark } from "@/components/lesson/client";
import styles from "./register.module.css";

export interface RegisterRow {
  href: string;
  title: string;
  summary: string;
  /** Short mono facts at the row's end, e.g. "14 min". */
  facts: string[];
  /** When set, the row shows this item's progress mark. */
  progressId?: string;
}

/** A numbered list of items, drawn as a schedule. */
export function Rows({ rows, flat }: { rows: RegisterRow[]; flat?: boolean }) {
  return (
    <ol className={`${styles.rows} ${flat ? styles.flat : ""}`}>
      {rows.map((row, i) => (
        <li key={row.href}>
          <Link href={row.href} className={styles.row}>
            <span className={styles.rowNo}>{String(i + 1).padStart(2, "0")}</span>
            <span className={styles.rowTitle}>{row.title}</span>
            <span className={styles.rowFacts}>
              {row.facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
              {row.progressId && (
                <span>
                  <ProgressMark id={row.progressId} />
                </span>
              )}
            </span>
            <span className={styles.rowText}>{row.summary}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** A titled group of rows: heading block on the left, the schedule on the right. */
export function Section({ number, title, href, summary, meta, path, children }: { number?: string; title: string; href?: string; summary: string; meta?: ReactNode; /** A learning path id; colours the section. */ path?: string; children: ReactNode }) {
  return (
    <section className={styles.section} data-path={path}>
      <div className={styles.sectionHead}>
        {number && <span className={styles.sectionNo}>{number}</span>}
        <h2 className={styles.sectionTitle}>{href ? <Link href={href}>{title}</Link> : title}</h2>
        <p className={styles.sectionText}>{summary}</p>
        {meta && <p className={styles.sectionMeta}>{meta}</p>}
      </div>
      {children}
    </section>
  );
}
