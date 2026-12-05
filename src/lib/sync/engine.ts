import { useSyncExternalStore } from "react";
import { parseProgress } from "@/lib/progress/merge";
import { getProgress, mergeIntoLocal, subscribeProgress } from "@/lib/progress/store";
import type { ProgressState } from "@/lib/progress/types";
import { syncProgress } from "./actions";
import { chunkForPush, isEmpty, newerThan, sanitizeForPush } from "./schema";

/**
 * Browser-side sync loop. One per tab, however many <ProgressSync> are
 * mounted (the top bar renders the account menu twice: wide and mobile).
 *
 * - On sign-in: push the whole local copy; the server merges it and returns
 *   the merged copy, which is folded back into local. One round trip.
 * - After that: push only items newer than the last server copy, debounced.
 * - Folding the server copy into local fires the store's listener; that
 *   change is ignored, so a merge never triggers a push (no echo loop).
 * - Failures retry with backoff and never block the UI. Signing out stops
 *   the loop and leaves local progress where it is.
 */

export type SyncPhase = "off" | "syncing" | "synced" | "error";
export interface SyncStatus {
  phase: SyncPhase;
  /** Epoch ms of the last successful sync. */
  lastSyncedAt: number | null;
}

const DEBOUNCE_MS = 1500;
const PULL_AFTER_MS = 60_000;
const MAX_BACKOFF_MS = 60_000;

let status: SyncStatus = { phase: "off", lastSyncedAt: null };
const statusListeners = new Set<() => void>();

function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  statusListeners.forEach((listener) => listener());
}

const OFF: SyncStatus = { phase: "off", lastSyncedAt: null };

/** Live sync status for the UI. "off" when signed out or accounts are disabled. */
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    () => status,
    () => OFF,
  );
}

interface Session {
  userId: string;
  refs: number;
  server: ProgressState | null;
  timer: ReturnType<typeof setTimeout> | undefined;
  inflight: boolean;
  dirty: boolean;
  applying: boolean;
  attempt: number;
  stopped: boolean;
  cleanup: () => void;
}

let session: Session | null = null;

function schedule(s: Session, delay: number) {
  if (s.stopped) return;
  clearTimeout(s.timer);
  s.timer = setTimeout(() => void run(s), delay);
}

async function run(s: Session, options: { pull?: boolean } = {}) {
  if (s.stopped) return;
  if (s.inflight) {
    s.dirty = true;
    return;
  }
  clearTimeout(s.timer);

  const local = getProgress();
  const changes = sanitizeForPush(s.server ? newerThan(local, s.server) : local);
  const firstRun = s.server === null;
  if (!firstRun && !options.pull && isEmpty(changes)) return;

  s.inflight = true;
  setStatus({ phase: "syncing" });
  try {
    const chunks = isEmpty(changes) ? [changes] : chunkForPush(changes);
    let latest: ProgressState | null = null;
    for (const chunk of chunks) {
      const result = await syncProgress(chunk);
      if (s.stopped) return;
      if (!result.ok) {
        if (result.reason === "signed-out" || result.reason === "disabled") {
          setStatus({ phase: "off" });
          return;
        }
        throw new Error(result.reason);
      }
      latest = result.state;
    }
    if (!latest) return;
    s.server = parseProgress(latest);
    s.applying = true;
    try {
      mergeIntoLocal(s.server);
    } finally {
      s.applying = false;
    }
    s.attempt = 0;
    setStatus({ phase: "synced", lastSyncedAt: Date.now() });
  } catch {
    if (s.stopped) return;
    s.attempt += 1;
    setStatus({ phase: "error" });
    schedule(s, Math.min(MAX_BACKOFF_MS, 2000 * 2 ** (s.attempt - 1)));
  } finally {
    s.inflight = false;
    if (s.dirty && !s.stopped) {
      s.dirty = false;
      schedule(s, DEBOUNCE_MS);
    }
  }
}

function start(userId: string): Session {
  const s: Session = {
    userId,
    refs: 0,
    server: null,
    timer: undefined,
    inflight: false,
    dirty: false,
    applying: false,
    attempt: 0,
    stopped: false,
    cleanup: () => {},
  };

  const unsubscribe = subscribeProgress(() => {
    if (s.applying) return;
    // While a retry is pending, keep its backoff rather than hammering.
    if (status.phase === "error") return;
    schedule(s, DEBOUNCE_MS);
  });
  const onOnline = () => void run(s, { pull: true });
  const onVisible = () => {
    if (document.visibilityState !== "visible") return;
    const last = status.lastSyncedAt ?? 0;
    if (Date.now() - last > PULL_AFTER_MS) void run(s, { pull: true });
  };
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  s.cleanup = () => {
    unsubscribe();
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };

  void run(s);
  return s;
}

function stop(s: Session) {
  s.stopped = true;
  clearTimeout(s.timer);
  s.cleanup();
  setStatus({ phase: "off" });
}

/** Start syncing for this user (or join the running loop). Returns a release function. */
export function acquireSync(userId: string): () => void {
  if (session && session.userId !== userId) {
    stop(session);
    session = null;
  }
  session ??= start(userId);
  const s = session;
  s.refs += 1;
  return () => {
    s.refs -= 1;
    // Defer so a remount in the same commit (navigation, Strict Mode) keeps the loop.
    queueMicrotask(() => {
      if (s.refs === 0 && session === s) {
        stop(s);
        session = null;
      }
    });
  };
}

/** Sync now, e.g. from a "Try again" button. Also pulls changes from other devices. */
export function requestSync() {
  if (session) {
    session.attempt = 0;
    void run(session, { pull: true });
  }
}
