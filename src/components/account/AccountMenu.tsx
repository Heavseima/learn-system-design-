import { ButtonLink } from "@/components/ui";
import { accountsEnabled } from "@/lib/auth";
import { AccountControl } from "./AccountControl";

/**
 * The account slot in the top bar, rendered inside a Suspense boundary.
 * Without accounts configured it is a plain link to the sign-in page (which
 * explains that progress stays in this browser); with accounts it is the
 * live control, which also runs progress sync.
 */
export function AccountMenu() {
  if (!accountsEnabled()) {
    return (
      <ButtonLink href="/sign-in" size="sm">
        Sign in
      </ButtonLink>
    );
  }
  return <AccountControl />;
}
