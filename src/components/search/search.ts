/**
 * Site search: a compact index and a ranking that runs in the browser.
 * Pure: no React, no DOM. The index is built on the server from the registry
 * and shipped to the palette, so its shape is kept short on purpose.
 */

export type KindId = "path" | "track" | "lesson" | "case" | "lab" | "exercise" | "sheet";

/** Display order of groups when scores tie, and their labels. */
export const KINDS: { id: KindId; label: string; one: string }[] = [
  { id: "lesson", label: "Lessons", one: "Lesson" },
  { id: "lab", label: "Labs", one: "Lab" },
  { id: "case", label: "Case studies", one: "Case study" },
  { id: "exercise", label: "Practice", one: "Exercise" },
  { id: "sheet", label: "Reference", one: "Reference" },
  { id: "track", label: "Tracks", one: "Track" },
  { id: "path", label: "Paths", one: "Path" },
];

/** One searchable page. Short keys keep the serialised index small. */
export interface Entry {
  /** Title */
  t: string;
  /** Summary */
  s: string;
  /** Kind */
  k: KindId;
  /** Href */
  h: string;
}

export interface Hit {
  entry: Entry;
  score: number;
}

export interface Group {
  kind: KindId;
  label: string;
  hits: Hit[];
}

/** Lower case, accents folded, punctuation to spaces. */
export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/(^|\s)\.+|\.+(\s|$)/g, " ")
    .trim();
}

export function terms(query: string): string[] {
  const words = normalise(query).split(" ").filter(Boolean);
  return [...new Set(words)];
}

const startsWord = (haystack: string, term: string) => haystack.startsWith(term) || haystack.includes(` ${term}`);

/**
 * Score one entry. Every term must appear in the title or the summary
 * (AND across words); a title match outweighs any summary match, and a match
 * at the start of a word outweighs one inside a word.
 */
export function score(entry: Entry, queryTerms: string[], phrase: string): number {
  if (queryTerms.length === 0) return 0;
  const title = normalise(entry.t);
  const summary = normalise(entry.s);
  let total = 0;
  for (const term of queryTerms) {
    if (startsWord(title, term)) total += 10;
    else if (title.includes(term)) total += 6;
    else if (startsWord(summary, term)) total += 3;
    else if (summary.includes(term)) total += 1;
    else return 0;
  }
  if (queryTerms.length > 1 && title.includes(phrase)) total += 8;
  if (title.startsWith(phrase)) total += 5;
  if (title === phrase) total += 10;
  return total;
}

export function search(index: Entry[], query: string): Hit[] {
  const queryTerms = terms(query);
  if (queryTerms.length === 0) return [];
  const phrase = queryTerms.join(" ");
  const order = new Map(KINDS.map((k, i) => [k.id, i]));
  return index
    .map((entry) => ({ entry, score: score(entry, queryTerms, phrase) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || (order.get(a.entry.k) ?? 0) - (order.get(b.entry.k) ?? 0) || a.entry.t.localeCompare(b.entry.t));
}

/**
 * Group hits by kind. Groups are ordered by their best hit, so the top result
 * is always first; within a group the ranking is kept.
 */
export function group(hits: Hit[]): Group[] {
  const groups = new Map<KindId, Hit[]>();
  for (const hit of hits) {
    const list = groups.get(hit.entry.k);
    if (list) list.push(hit);
    else groups.set(hit.entry.k, [hit]);
  }
  return [...groups.entries()].map(([kind, list]) => ({ kind, label: KINDS.find((k) => k.id === kind)?.label ?? kind, hits: list }));
}

/** Results in the order the keyboard walks them. */
export const flatten = (groups: Group[]): Entry[] => groups.flatMap((g) => g.hits.map((h) => h.entry));

/** Move the selection by one, wrapping at both ends. */
export function step(index: number, by: 1 | -1, length: number): number {
  if (length === 0) return -1;
  if (index < 0) return by === 1 ? 0 : length - 1;
  return (index + by + length) % length;
}
