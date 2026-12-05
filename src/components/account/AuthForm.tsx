"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button, ButtonLink, Field, Notice, TextInput } from "@/components/ui";
import { authClient } from "@/lib/auth-client";
import styles from "./account.module.css";
import { checkFields, EMAIL_MAX, NAME_MAX, PASSWORD_MAX, PASSWORD_MIN, type FieldErrors } from "./rules";

type Mode = "sign-in" | "sign-up";
type FieldName = keyof FieldErrors;
const ORDER: FieldName[] = ["name", "email", "password"];

interface FormFailure {
  title: string;
  body: string;
}

const NETWORK: FormFailure = {
  title: "Could not reach the server",
  body: "Check your connection and try again. Your progress is still saved in this browser.",
};

function describe(error: { status?: number; code?: string } | null | undefined, mode: Mode): FormFailure {
  if (!error) return NETWORK;
  if (error.status === 429) return { title: "Too many attempts", body: "Wait a minute, then try again." };
  if (error.code === "PASSWORD_TOO_SHORT") return { title: "Password too short", body: `Use at least ${PASSWORD_MIN} characters.` };
  if (error.code === "PASSWORD_TOO_LONG") return { title: "Password too long", body: `Use ${PASSWORD_MAX} characters or fewer.` };
  if (error.code === "INVALID_EMAIL") return { title: "Email not accepted", body: "Enter an email address in the form name@example.com." };
  // One message for an unknown email and a wrong password, so the form does
  // not reveal which emails have accounts.
  if (error.status === 401 || error.code === "INVALID_EMAIL_OR_PASSWORD") {
    return mode === "sign-in"
      ? { title: "Email or password not recognised", body: "Check both and try again. If you have not made an account yet, create one." }
      : { title: "Could not create that account", body: "If you already have an account with this email, sign in with its password instead." };
  }
  if (error.status && error.status >= 500) return { title: "The server had a problem", body: "Nothing was saved to your account. Try again in a moment; your progress is still in this browser." };
  return { title: "That did not work", body: "Check the details and try again." };
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const signUp = mode === "sign-up";
  const verb = signUp ? "Create account" : "Sign in";

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    const found = checkFields(fields, mode);
    setErrors(found);
    setFailure(null);
    const first = ORDER.find((name) => found[name]);
    if (first) {
      ({ name: nameRef, email: emailRef, password: passwordRef })[first].current?.focus();
      return;
    }

    startTransition(async () => {
      try {
        if (signUp) {
          const created = await authClient.signUp.email({ name: fields.name.trim(), email: fields.email, password: fields.password });
          if (created.error) {
            showFailure(describe(created.error, mode));
            return;
          }
        }
        const signedIn = await authClient.signIn.email({ email: fields.email, password: fields.password });
        if (signedIn.error) {
          showFailure(describe(signedIn.error, mode));
          return;
        }
        router.push("/dashboard");
        router.refresh();
      } catch {
        showFailure(NETWORK);
      }
    });
  }

  function showFailure(next: FormFailure) {
    setFailure(next);
    // Move focus to the message so screen readers and keyboards land on it.
    requestAnimationFrame(() => alertRef.current?.focus());
  }

  const describedBy = (name: FieldName, hint?: boolean) =>
    [errors[name] ? `${name}-error` : null, hint ? `${name}-hint` : null].filter(Boolean).join(" ") || undefined;

  return (
    <form className={styles.block} onSubmit={onSubmit} noValidate aria-busy={pending} aria-labelledby="auth-title">
      <div className={styles.blockHead}>
        <span className={styles.blockLabel}>Account</span>
        <span className={styles.blockNo}>{signUp ? "New" : "Returning"}</span>
        <p id="auth-title" className={styles.blockTitle}>
          {signUp ? "Create an account to sync your progress" : "Sign in to sync your progress"}
        </p>
      </div>

      {failure && (
        <div className={styles.alert} role="alert" tabIndex={-1} ref={alertRef}>
          <p className={styles.alertTitle}>{failure.title}</p>
          <p>{failure.body}</p>
        </div>
      )}

      {signUp && (
        <div className={styles.cell} data-invalid={Boolean(errors.name)}>
          <Field label="Name" htmlFor="name">
            <TextInput
              ref={nameRef}
              id="name"
              name="name"
              autoComplete="name"
              maxLength={NAME_MAX}
              required
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={describedBy("name")}
            />
            {errors.name && (
              <p id="name-error" className={styles.error}>
                {errors.name}
              </p>
            )}
          </Field>
        </div>
      )}

      <div className={styles.cell} data-invalid={Boolean(errors.email)}>
        <Field label="Email" htmlFor="email">
          <TextInput
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete={signUp ? "email" : "username"}
            spellCheck={false}
            maxLength={EMAIL_MAX}
            required
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={describedBy("email")}
          />
          {errors.email && (
            <p id="email-error" className={styles.error}>
              {errors.email}
            </p>
          )}
        </Field>
      </div>

      <div className={styles.cell} data-invalid={Boolean(errors.password)}>
        <Field label="Password" htmlFor="password">
          <TextInput
            ref={passwordRef}
            id="password"
            name="password"
            type="password"
            autoComplete={signUp ? "new-password" : "current-password"}
            minLength={signUp ? PASSWORD_MIN : undefined}
            maxLength={PASSWORD_MAX}
            required
            aria-invalid={Boolean(errors.password) || undefined}
            aria-describedby={describedBy("password", signUp)}
          />
          {errors.password && (
            <p id="password-error" className={styles.error}>
              {errors.password}
            </p>
          )}
          {signUp && (
            <p id="password-hint" className={styles.hint}>
              At least {PASSWORD_MIN} characters. There is no password reset yet, so keep it somewhere safe.
            </p>
          )}
        </Field>
      </div>

      <div className={styles.foot}>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? (signUp ? "Creating account" : "Signing in") : verb}
        </Button>
        <p className={styles.footNote}>
          {signUp ? (
            <>
              Have an account? <Link href="/sign-in">Sign in</Link>
            </>
          ) : (
            <>
              No account yet? <Link href="/sign-up">Create one</Link>
            </>
          )}
        </p>
      </div>
    </form>
  );
}

/** Shown on the account pages when this deployment has no database configured. */
export function AccountsOff() {
  return (
    <div className={styles.offNotice}>
      <Notice
        kind="info"
        level={2}
        title="Accounts are not set up on this deployment"
        action={
          <ButtonLink href="/dashboard" variant="primary">
            See your progress
          </ButtonLink>
        }
      >
        <p>Your progress is saved in this browser and stays here between visits. Signing in to sync across devices needs a database, which this copy of the site does not have.</p>
      </Notice>
    </div>
  );
}
