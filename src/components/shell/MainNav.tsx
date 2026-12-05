"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { sections } from "./sections";
import styles from "./shell.module.css";

/**
 * Section links. Inline on wide screens, behind a menu button under 60rem.
 * `extras` are the bar tools that move into the menu when the bar gets narrow.
 */
export function MainNav({ extras }: { extras?: ReactNode }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  // The menu is open only for the path it was opened on, so navigating closes it.
  const open = openOn === pathname;
  const button = useRef<HTMLButtonElement>(null);

  return (
    <nav
      className={styles.nav}
      aria-label="Sections"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpenOn(null);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.menuButton}
        aria-expanded={open}
        aria-controls="main-nav-list"
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        Menu
      </button>
      <ul id="main-nav-list" className={styles.navList} data-open={open}>
        {sections.map((section) => {
          const current = pathname === section.href || pathname.startsWith(`${section.href}/`);
          return (
            <li key={section.href}>
              <Link href={section.href} className={styles.navLink} aria-current={current ? "page" : undefined}>
                {section.label}
              </Link>
            </li>
          );
        })}
        {extras && <li className={styles.navExtras}>{extras}</li>}
      </ul>
    </nav>
  );
}
