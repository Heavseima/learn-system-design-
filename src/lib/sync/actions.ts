"use server";

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { upsertProgress } from "@/db/progress";
import { accountsEnabled, getSessionUser } from "@/lib/auth";
import type { ProgressState } from "@/lib/progress/types";
import { progressPayload } from "./schema";

export type SyncResult =
  | { ok: true; state: ProgressState }
  | { ok: false; reason: "disabled" | "signed-out" | "invalid" | "unavailable" };

/**
 * Push local changes and get the merged server copy back. The same call is
 * the pull: an empty push returns everything the account holds.
 *
 * Authorises from the session cookie on every call; the user id never comes
 * from the client.
 */
export async function syncProgress(input: unknown): Promise<SyncResult> {
  if (!accountsEnabled()) return { ok: false, reason: "disabled" };

  let userId: string;
  try {
    const user = await getSessionUser(await headers());
    if (!user) return { ok: false, reason: "signed-out" };
    userId = user.id;
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  const parsed = progressPayload.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };

  try {
    const state = await upsertProgress(getDb(), userId, parsed.data);
    return { ok: true, state };
  } catch (error) {
    console.error("progress sync failed", error);
    return { ok: false, reason: "unavailable" };
  }
}
