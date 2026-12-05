import { AppShell } from "@/components/shell/AppShell";
import { NotFoundPage } from "@/components/shell/NotFoundPage";

/** Unmatched URLs: no layout below the root has drawn a frame yet, so this one brings its own. */
export default function NotFound() {
  return (
    <AppShell>
      <NotFoundPage />
    </AppShell>
  );
}
