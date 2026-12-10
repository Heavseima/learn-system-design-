"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
  const nav = useRef<HTMLElement>(null);

  // An open menu closes on a press outside it, and on Escape wherever focus is.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) setOpenOn(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenOn(null);
      if (nav.current?.contains(document.activeElement)) button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <nav
      ref={nav}
      className={styles.nav}
      aria-label="Sections"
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
