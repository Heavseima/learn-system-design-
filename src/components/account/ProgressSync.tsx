"use client";

import { useEffect } from "react";
import { acquireSync } from "@/lib/sync/engine";

/** Keeps local progress and the account copy in step while a user is signed in. Renders nothing. */
export function ProgressSync({ userId }: { userId: string | null }) {
  useEffect(() => {
    if (!userId) return;
    return acquireSync(userId);
  }, [userId]);
  return null;
}
