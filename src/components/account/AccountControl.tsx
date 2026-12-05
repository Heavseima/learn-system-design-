"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import styles from "./account.module.css";
import { ProgressSync } from "./ProgressSync";

/** Signed out: a "Sign in" link. Signed in: the user's name opening a small menu. */
export function AccountControl() {
  const { data, isPending } = authClient.useSession();
  const user = data?.user ?? null;

  return (
    <>
      <ProgressSync userId={user?.id ?? null} />
      {isPending ? (
        <span className={styles.slot} aria-hidden="true" />
      ) : user ? (
        <UserMenu name={user.name || user.email} />
      ) : (
        <ButtonLink href="/sign-in" size="sm">
          Sign in
        </ButtonLink>
      )}
    </>
  );
}

function UserMenu({ name }: { name: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const open = openOn === pathname;
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenOn(null);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function signOut() {
    setSigningOut(true);
    try {
      // Local progress stays in this browser; only the session ends.
      await authClient.signOut();
      setOpenOn(null);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.menu} ref={root}>
      <Button
        ref={button}
        size="sm"
        variant="quiet"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpenOn(open ? null : pathname)}
        className={styles.menuButton}
      >
        <span className={styles.name}>{name}</span>
        <span className={styles.caret} data-open={open} aria-hidden="true" />
      </Button>
      <ul id={menuId} className={styles.menuList} hidden={!open}>
        <li>
          <Link href="/dashboard" className={styles.menuItem} onClick={() => setOpenOn(null)}>
            Dashboard
          </Link>
        </li>
        <li>
          <button type="button" className={styles.menuItem} onClick={signOut} disabled={signingOut}>
            {signingOut ? "Signing out" : "Sign out"}
          </button>
        </li>
      </ul>
    </div>
  );
}
