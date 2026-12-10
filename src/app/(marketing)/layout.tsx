import Link from "next/link";
import type { ReactNode } from "react";
import { SearchTrigger } from "@/components/search/SearchTrigger";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { sections } from "@/components/shell/sections";
import { caseStudies } from "@/content/catalog";
import { allLessons } from "@/content/curriculum";
import { loadCaseStudy, loadLesson } from "@/lib/content";
import { site } from "@/lib/site";
import { monthName } from "./landing-content";
import styles from "./landing.module.css";

/** The latest `reviewed` month across every written lesson and case study. */
function lastReviewed(): string | undefined {
  const months = [
    ...allLessons.map(({ track, lesson }) => loadLesson(track.id, lesson.slug)?.reviewed),
    ...caseStudies.map((study) => loadCaseStudy(study.slug)?.reviewed),
  ].filter((value): value is string => Boolean(value));
  return months.sort().at(-1);
}

export default function MarketingLayout({ children }: { children: ReactNode }) {
  const reviewed = lastReviewed();
  return (
    <div className={styles.landing}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <header className={styles.navWrap}>
        <div className="container">
          <nav className={styles.nav} aria-label="Main">
            <Link href="/" className={styles.wordmark} aria-label={`${site.name} home`}>
              {site.name}
            </Link>
            <ul className={styles.navLinks}>
              {sections.map((section) => (
                <li key={section.href}>
                  <Link href={section.href}>{section.label}</Link>
                </li>
              ))}
            </ul>
            <div className={styles.navSearch}>
              <SearchTrigger />
            </div>
            <div className={styles.navTools}>
              <ThemeToggle />
              <Link href="/sign-in" className={styles.navAction}>
                Sign in
              </Link>
            </div>
            {/* Under 75rem the links fold into a disclosure that works without script. */}
            <details className={styles.menu}>
              <summary>Menu</summary>
              <ul>
                {sections.map((section) => (
                  <li key={section.href}>
                    <Link href={section.href}>{section.label}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/sign-in">Sign in</Link>
                </li>
                <li className={styles.menuSheet}>
                  <ThemeToggle />
                </li>
              </ul>
            </details>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <p className={styles.signoff}>Written for the engineers who keep the service up.</p>
          <p className={styles.footerMark}>
            {site.name}
            {reviewed && (
              <>
                <br />
                <span className={styles.footerDate}>
                  Lessons last reviewed <time dateTime={reviewed}>{monthName(reviewed)}</time>
                </span>
              </>
            )}
          </p>
          <ul className={styles.footerLinks}>
            {sections.map((section) => (
              <li key={section.href}>
                <Link href={section.href}>{section.label}</Link>
              </li>
            ))}
            <li>
              <Link href="/sign-in">Sign in</Link>
            </li>
            <li>
              <a href={site.repo}>Source on GitHub</a>
            </li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
