/**
 * Account form rules, in a plain module so the server (src/lib/auth.ts) and
 * the browser forms enforce the same numbers.
 */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;
export const NAME_MAX = 80;
export const EMAIL_MAX = 254;

export interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field checks run before anything is sent. Messages say what is wrong and what to do. */
export function checkFields(fields: { name?: string; email: string; password: string }, mode: "sign-in" | "sign-up"): FieldErrors {
  const errors: FieldErrors = {};
  if (mode === "sign-up") {
    const name = (fields.name ?? "").trim();
    if (!name) errors.name = "Enter the name to show on your account.";
    else if (name.length > NAME_MAX) errors.name = `Use ${NAME_MAX} characters or fewer.`;
  }
  const email = fields.email.trim();
  if (!email) errors.email = "Enter your email address.";
  else if (email.length > EMAIL_MAX || !EMAIL.test(email)) errors.email = "Enter an email address in the form name@example.com.";
  if (!fields.password) errors.password = "Enter your password.";
  else if (mode === "sign-up" && fields.password.length < PASSWORD_MIN) errors.password = `Use at least ${PASSWORD_MIN} characters.`;
  else if (fields.password.length > PASSWORD_MAX) errors.password = `Use ${PASSWORD_MAX} characters or fewer.`;
  return errors;
}
