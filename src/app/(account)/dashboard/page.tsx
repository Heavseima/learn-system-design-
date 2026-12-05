import type { Metadata } from "next";
import { Dashboard } from "@/components/account/Dashboard";
import { Page } from "@/components/shell/AppShell";
import { accountsEnabled } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Your progress",
  description: "Where you left off, what each track has left, quiz scores and exercise drafts.",
  robots: { index: false },
};

/**
 * Static shell. Everything per-learner (the browser store, the session) is
 * read on the client inside <Dashboard>, so this page never goes dynamic.
 */
export default function DashboardPage() {
  return (
    <Page title="Your progress" lead="Where you left off, what each track has left, and the work you have saved.">
      <Dashboard accounts={accountsEnabled()} />
    </Page>
  );
}
