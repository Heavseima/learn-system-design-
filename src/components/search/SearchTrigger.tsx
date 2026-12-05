import { SearchPalette } from "./SearchPalette";

/**
 * The search button in the top bar. The index is not passed down: the palette
 * fetches it from /api/search-index on first use, so pages do not each carry
 * the whole catalogue in their HTML.
 */
export function SearchTrigger() {
  return <SearchPalette />;
}
