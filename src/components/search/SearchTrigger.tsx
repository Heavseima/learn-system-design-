import { ButtonLink } from "@/components/ui";

/**
 * Integration point for search (owned by the search workstream).
 * Rendered in the top bar. Replace with the button that opens the search
 * palette; keep the export name and zero props.
 */
export function SearchTrigger() {
  return (
    <ButtonLink href="/learn" variant="quiet" size="sm">
      Search
    </ButtonLink>
  );
}
