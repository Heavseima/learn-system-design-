import { ButtonLink } from "@/components/ui";

/**
 * Integration point for accounts (owned by the auth workstream).
 * Rendered in the top bar inside a Suspense boundary. Replace the body with
 * the signed-in / signed-out control; keep the export name and zero props.
 */
export function AccountMenu() {
  return (
    <ButtonLink href="/sign-in" size="sm">
      Sign in
    </ButtonLink>
  );
}
