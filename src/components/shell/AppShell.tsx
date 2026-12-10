import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountMenu } from "@/components/account/AccountMenu";
import { SearchTrigger } from "@/components/search/SearchTrigger";
import { Skeleton } from "@/components/ui";
import { site } from "@/lib/site";
import { MainNav } from "./MainNav";
import { sections } from "./sections";
import { ThemeToggle } from "./ThemeToggle";
import styles from "./shell.module.css";

/**
 * The section links as plain anchors: what the bar shows before the client
 * navigation hydrates, and all it shows with scripting off. No current-page
 * mark and no menu button; on narrow screens the footer carries the same links.
 */
function StaticNav() {
  return (
    <nav className={styles.nav} aria-label="Sections">
      <ul className={styles.navList} data-open="false">
        {sections.map((section) => (
          <li key={section.href}>
            <Link href={section.href} className={styles.navLink}>
              {section.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * The frame every app screen sits in: a top bar, the page, a footer.
 * The `.app` class switches the type scale to the fixed app scale (tokens.css).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={`app ${styles.shell}`}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <header className={styles.bar}>
        <div className={`container ${styles.barInner}`}>
          <Link href="/" className={styles.wordmark} aria-label={`${site.name} home`}>
            {site.name}
          </Link>
          <Suspense fallback={<StaticNav />}>
            <MainNav
              extras={
                <>
                  <ThemeToggle />
                  <Suspense fallback={null}>
                    <AccountMenu />
                  </Suspense>
                </>
              }
            />
          </Suspense>
          <div className={styles.tools}>
            <SearchTrigger />
            <span className={styles.wideOnly}>
              <ThemeToggle />
              <Suspense fallback={null}>
                <AccountMenu />
              </Suspense>
            </span>
          </div>
        </div>
      </header>
      {/* tabIndex -1 so the skip link moves focus here, not only the scroll position. */}
      <main id="main" className={styles.main} tabIndex={-1}>
        {children}
      </main>
      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <p className={styles.footerMark}>{site.name}</p>
          <ul className={styles.footerLinks}>
            {sections.map((section) => (
              <li key={section.href}>
                <Link href={section.href}>{section.label}</Link>
              </li>
            ))}
            <li>
              <a href={site.repo}>Source on GitHub</a>
            </li>
          </ul>
          <p className={styles.footerNote}>
            Figures in lessons carry their source and the year they hold for. Simulators are models, labelled as such.
          </p>
        </div>
      </footer>
    </div>
  );
}

/** Standard page frame: a capped container with the page's own heading block. */
export function Page({ title, lead, meta, children, width = "wide", path }: { title: string; lead?: ReactNode; meta?: ReactNode; children: ReactNode; width?: "wide" | "prose"; /** A learning path id; colours the page meta line. */ path?: string }) {
  return (
    <div className={`container ${styles.page}`} data-width={width} data-path={path}>
      <header className={styles.pageHead}>
        {meta && <div className={styles.pageMeta}>{meta}</div>}
        <h1 className={styles.pageTitle}>{title}</h1>
        {lead && <p className={styles.pageLead}>{lead}</p>}
      </header>
      {children}
    </div>
  );
}

/** Loading state in the shape of a standard page: heading block, then a body. */
export function PageSkeleton() {
  return (
    <div className={`container ${styles.page}`} aria-busy="true">
      <div className={styles.pageHead}>
        <Skeleton width="20%" />
        <Skeleton width="50%" height="2.2lh" />
        <Skeleton width="65%" />
      </div>
      <Skeleton height="18lh" />
    </div>
  );
}
