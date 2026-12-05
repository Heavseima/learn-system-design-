import { AppShell, Page } from "@/components/shell/AppShell";
import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <AppShell>
      <Page title="No sheet at this address" lead="The page you asked for is not in the set. It may have been renamed.">
        <div>
          <ButtonLink href="/learn" variant="primary">
            Open the curriculum
          </ButtonLink>
        </div>
      </Page>
    </AppShell>
  );
}
