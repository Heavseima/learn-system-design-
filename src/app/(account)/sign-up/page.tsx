import type { Metadata } from "next";
import { AccountsOff, AuthForm } from "@/components/account/AuthForm";
import { Page } from "@/components/shell/AppShell";
import { accountsEnabled } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create a Loadbearing account to keep your progress across devices.",
  robots: { index: false },
};

export default function SignUpPage() {
  return (
    <Page title="Create an account" lead="Progress you have made in this browser comes with you: it is merged into the account when you sign in." width="prose">
      {accountsEnabled() ? <AuthForm mode="sign-up" /> : <AccountsOff />}
    </Page>
  );
}
