import { caseStudies, exercises, labs, sheets } from "@/content/catalog";
import { lessonHref, paths, tracks } from "@/content/curriculum";
import type { Entry } from "./search";

/**
 * The search index, built from the registry. Titles and summaries only, so it
 * stays a few kilobytes compressed; lesson bodies are not searched.
 */
export function buildIndex(): Entry[] {
  return [
    ...paths.map((p): Entry => ({ t: p.title, s: p.summary, k: "path", h: "/learn" })),
    ...tracks.map((t): Entry => ({ t: t.title, s: t.summary, k: "track", h: `/learn/${t.id}` })),
    ...tracks.flatMap((t) => t.lessons.map((l): Entry => ({ t: l.title, s: l.summary, k: "lesson", h: lessonHref(t.id, l.slug) }))),
    ...caseStudies.map((c): Entry => ({ t: c.title, s: c.summary, k: "case", h: `/case-studies/${c.slug}` })),
    ...labs.map((l): Entry => ({ t: l.title, s: l.summary, k: "lab", h: `/labs/${l.id}` })),
    ...exercises.map((e): Entry => ({ t: e.title, s: e.summary, k: "exercise", h: `/practice/${e.slug}` })),
    ...sheets.map((s): Entry => ({ t: s.title, s: s.summary, k: "sheet", h: `/reference/${s.slug}` })),
  ];
}

/** Shown before the reader types: one way into each kind of material. */
export const SUGGESTED = ["/learn/foundations/capacity-estimation", "/learn/scaling/caching-strategies", "/case-studies/url-shortener", "/labs/availability", "/reference/numbers-to-know"];
