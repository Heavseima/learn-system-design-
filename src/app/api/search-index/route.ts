import { buildIndex, SUGGESTED } from "@/components/search/build-index";

/**
 * The search index as static JSON. It reads only the registry, so it is
 * prerendered at build time; the palette fetches it the first time it is
 * wanted instead of every page carrying it in its HTML.
 */
export function GET() {
  const index = buildIndex();
  const suggested = SUGGESTED.flatMap((href) => index.filter((entry) => entry.h === href));
  return Response.json({ index, suggested });
}
