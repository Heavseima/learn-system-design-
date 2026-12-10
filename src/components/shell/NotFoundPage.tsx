import { ButtonLink } from "@/components/ui";
import { Page } from "./AppShell";
import styles from "./shell.module.css";

/** The body of the not-found page, without the frame, so it can sit inside a layout that already has one. */
export function NotFoundPage() {
  return (
    <Page title="No page at this address" lead="Nothing lives at this address. It may have been renamed, or the link has a typo. Search from the bar above, or start from the curriculum.">
      <div className={styles.actions}>
        <ButtonLink href="/learn" variant="primary">
          Open the curriculum
        </ButtonLink>
        <ButtonLink href="/">Go to the home page</ButtonLink>
      </div>
    </Page>
  );
}
