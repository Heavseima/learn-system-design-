import type { Metadata } from "next";
import { AccountsOff, AuthForm } from "@/components/account/AuthForm";
import { Page } from "@/components/shell/AppShell";
import { accountsEnabled } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to keep your Loadbearing progress across devices.",
  robots: { index: false },
};

export default function SignInPage() {
  return (
    <Page title="Sign in" lead="An account only syncs your progress. Every lesson, lab and exercise works without one." width="prose">
      {accountsEnabled() ? <AuthForm mode="sign-in" /> : <AccountsOff />}
    </Page>
  );
}
