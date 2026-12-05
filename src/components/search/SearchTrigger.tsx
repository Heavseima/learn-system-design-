import { buildIndex, SUGGESTED } from "./build-index";
import { SearchPalette } from "./SearchPalette";

/**
 * The search button in the top bar. A server component: it builds the index
 * from the registry at render time (static, no request data) and hands the
 * palette a plain array, so the registry modules never reach the client bundle.
 */
export function SearchTrigger() {
  const index = buildIndex();
  const suggested = SUGGESTED.flatMap((href) => index.filter((entry) => entry.h === href));
  return <SearchPalette index={index} suggested={suggested} />;
}
