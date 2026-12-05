import { ButtonLink } from "@/components/ui";
import { Page } from "./AppShell";

/** The body of the not-found page, without the frame, so it can sit inside a layout that already has one. */
export function NotFoundPage() {
  return (
    <Page title="No sheet at this address" lead="The page you asked for is not in the set. It may have been renamed.">
      <div>
        <ButtonLink href="/learn" variant="primary">
          Open the curriculum
        </ButtonLink>
      </div>
    </Page>
  );
}
