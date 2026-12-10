import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink, Notice, Skeleton } from "@/components/ui";
import { getLab } from "@/content/catalog";
import type { LabId } from "@/content/types";
import { CompleteButton, ContentProvider, Toc, TrackVisit } from "./client";
import styles from "./lesson.module.css";

const CALLOUTS = {
  production: "In production",
  failure: "Failure mode",
  rule: "Rule of thumb",
  decision: "Decision point",
  ai: "In AI systems",
  note: "Note",
} as const;

/** A drawing note set apart from the prose. Use sparingly: two or three a lesson. */
export function Callout({ kind = "note", title, children }: { kind?: keyof typeof CALLOUTS; title?: string; children: ReactNode }) {
  return (
    <aside className={styles.callout} data-kind={kind}>
      <p className={styles.calloutLabel}>{title ?? CALLOUTS[kind]}</p>
      <div>{children}</div>
    </aside>
  );
}

/** Sends the reader to a simulator. */
export function Lab({ id, children }: { id: LabId; children?: ReactNode }) {
  const lab = getLab(id);
  if (!lab) return null;
  return (
    <aside className={styles.lab}>
      <div>
        <h3 className={styles.labTitle}>Lab: {lab.title}</h3>
        <p className={styles.labText}>{children ?? lab.teaches}</p>
      </div>
      <ButtonLink href={`/labs/${lab.id}`}>Open the lab</ButtonLink>
    </aside>
  );
}

export interface Crumb {
  href?: string;
  label: string;
}

interface ReaderProps {
  /** Stable progress id (see src/content/types.ts). */
  id: string;
  title: string;
  summary: string;
  crumbs: Crumb[];
  /** Label and value pairs shown under the title: reading time, level, last reviewed. */
  facts: { label: string; value: string }[];
  /** The track outline, when the item belongs to one. */
  outline?: ReactNode;
  /** The compiled MDX, or null when the file is not written yet. */
  children: ReactNode | null;
  /** Shown after the content: previous and next links. */
  after?: ReactNode;
  /** Lessons and case studies can be marked complete; reference sheets cannot. */
  completable?: boolean;
  /** The learning path this item belongs to; colours the crumbs and the outline. */
  path?: string;
}

/** The reading frame shared by lessons, case studies, exercises and reference sheets. */
export function Reader({ id, title, summary, crumbs, facts, outline, children, after, completable = true, path }: ReaderProps) {
  const articleId = "article";
  return (
    <ContentProvider id={id}>
      {completable && children !== null && <TrackVisit />}
      <div className={`container ${styles.reader}`} data-path={path}>
        <div className={styles.side} data-scrollbox="">
          {outline}
          {children !== null && <Toc target={articleId} />}
        </div>
        <article className={styles.article} id={articleId}>
          <header className={styles.articleHead}>
            <ol className={styles.crumbs}>
              {crumbs.map((crumb) => (
                <li key={crumb.label}>{crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : crumb.label}</li>
              ))}
            </ol>
            <h1 className={styles.h1}>{title}</h1>
            <p className={styles.lead}>{summary}</p>
            <dl className={styles.facts}>
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </header>
          {children === null ? (
            <Notice kind="empty" level={2} title="This sheet is still being drawn">
              The outline is fixed and the content is on its way. The lessons around it are ready to read.
            </Notice>
          ) : (
            <>
              <div className={styles.prose}>{children}</div>
              {completable && <CompleteButton />}
            </>
          )}
          {after}
        </article>
      </div>
    </ContentProvider>
  );
}

/** Previous and next links at the foot of a reader page. */
export function Neighbours({ prev, next }: { prev?: { href: string; title: string }; next?: { href: string; title: string } }) {
  if (!prev && !next) return null;
  return (
    <nav className={styles.neighbours} aria-label="Previous and next">
      {prev && (
        <Link href={prev.href} className={styles.neighbour} data-dir="prev">
          <span className={styles.neighbourDir}>Previous</span>
          <span className={styles.neighbourTitle}>{prev.title}</span>
        </Link>
      )}
      {next && (
        <Link href={next.href} className={styles.neighbour} data-dir="next">
          <span className={styles.neighbourDir}>Next</span>
          <span className={styles.neighbourTitle}>{next.title}</span>
        </Link>
      )}
    </nav>
  );
}

/** Loading state in the shape of the reader: outline, heading block, a few paragraphs. */
export function ReaderSkeleton({ outline }: { outline?: boolean }) {
  return (
    <div className={`container ${styles.reader}`} aria-busy="true">
      <div className={styles.side}>
        <Skeleton height={outline ? "14lh" : "6lh"} />
      </div>
      <div className={styles.article}>
        <div className={styles.articleHead}>
          <Skeleton width="30%" />
          <Skeleton width="70%" height="2.4lh" />
          <Skeleton width="55%" />
        </div>
        <div className={styles.prose}>
          <Skeleton height="5lh" />
          <Skeleton height="12lh" />
          <Skeleton height="5lh" />
        </div>
      </div>
    </div>
  );
}
