import { AppShell, Page } from "@/components/shell/AppShell";
import { ButtonLink } from "@/components/ui";
import { site } from "@/lib/site";

/** Placeholder landing page. Replaced by the marketing workstream. */
export default function HomePage() {
  return (
    <AppShell>
      <Page title={site.tagline} lead={site.description}>
        <div>
          <ButtonLink href="/learn" variant="primary">
            Open the curriculum
          </ButtonLink>
        </div>
      </Page>
    </AppShell>
  );
}
