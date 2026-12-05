import { caseStudies, getCaseStudy, getExercise } from "@/content/catalog";
import { getLesson, lessonHref, paths, tracksIn } from "@/content/curriculum";
import { caseStudyId, lessonId, type PathId, type TrackId } from "@/content/types";
import type { ProgressState } from "@/lib/progress/types";

/**
 * Turns the progress store into what the dashboard draws. Pure, so the
 * arithmetic is testable and the component stays a renderer.
 */

export type CellStatus = "none" | "started" | "done";

export interface ItemRef {
  id: string;
  title: string;
  href: string;
  /** Where it sits, e.g. the track title. */
  context: string;
}

export function resolveItem(id: string): ItemRef | null {
  const [kind, rest] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
  if (kind === "lesson") {
    const [track, slug] = rest.split("/");
    const found = getLesson(track ?? "", slug ?? "");
    if (!found) return null;
    return { id, title: found.lesson.title, href: lessonHref(found.track.id, found.lesson.slug), context: found.track.title };
  }
  if (kind === "case") {
    const study = getCaseStudy(rest);
    return study ? { id, title: study.title, href: `/case-studies/${study.slug}`, context: "Case study" } : null;
  }
  if (kind === "exercise") {
    const exercise = getExercise(rest);
    return exercise ? { id, title: exercise.title, href: `/practice/${exercise.slug}`, context: "Practice" } : null;
  }
  return null;
}

export interface TrackRow {
  id: TrackId | "case-studies";
  number: string;
  title: string;
  href: string;
  cells: CellStatus[];
  done: number;
  started: number;
  total: number;
}

export interface PathGroup {
  id: PathId | "case-studies";
  title: string;
  done: number;
  total: number;
  rows: TrackRow[];
}

const statusOf = (state: ProgressState, id: string): CellStatus => state.lessons[id]?.status ?? "none";

/** The progress register: every path, every track, one cell per lesson, plus case studies. */
export function buildRegister(state: ProgressState): PathGroup[] {
  const groups: PathGroup[] = paths.map((path) => {
    const rows = tracksIn(path.id).map((track) => {
      const cells = track.lessons.map((lesson) => statusOf(state, lessonId(track.id, lesson.slug)));
      return {
        id: track.id,
        number: track.number,
        title: track.title,
        href: `/learn/${track.id}`,
        cells,
        done: cells.filter((c) => c === "done").length,
        started: cells.filter((c) => c === "started").length,
        total: cells.length,
      };
    });
    return { id: path.id, title: path.title, rows, done: sum(rows, "done"), total: sum(rows, "total") };
  });

  const caseCells = caseStudies.map((study) => statusOf(state, caseStudyId(study.slug)));
  groups.push({
    id: "case-studies",
    title: "Case studies",
    done: caseCells.filter((c) => c === "done").length,
    total: caseCells.length,
    rows: [
      {
        id: "case-studies",
        number: "",
        title: "Worked designs",
        href: "/case-studies",
        cells: caseCells,
        done: caseCells.filter((c) => c === "done").length,
        started: caseCells.filter((c) => c === "started").length,
        total: caseCells.length,
      },
    ],
  });
  return groups;
}

const sum = (rows: TrackRow[], key: "done" | "total") => rows.reduce((n, row) => n + row[key], 0);

/** The most recently opened lesson or case study that is not finished. */
export function continueTarget(state: ProgressState): (ItemRef & { updatedAt: number }) | null {
  const open = Object.entries(state.lessons)
    .filter(([, entry]) => entry.status === "started")
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt);
  for (const [id, entry] of open) {
    const item = resolveItem(id);
    if (item) return { ...item, updatedAt: entry.updatedAt };
  }
  return null;
}

export interface QuizRow extends ItemRef {
  score: number;
  total: number;
  updatedAt: number;
}

export function recentQuizzes(state: ProgressState, limit = 8): QuizRow[] {
  return Object.entries(state.quizzes)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .flatMap(([id, entry]) => {
      const item = resolveItem(id);
      return item ? [{ ...item, score: entry.score, total: entry.total, updatedAt: entry.updatedAt }] : [];
    })
    .slice(0, limit);
}

export interface ExerciseRow extends ItemRef {
  words: number;
  covered: number;
  checked: number;
  updatedAt: number;
}

export function exercisesInProgress(state: ProgressState): ExerciseRow[] {
  return Object.entries(state.exercises)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .flatMap(([id, entry]) => {
      const item = resolveItem(id);
      if (!item) return [];
      const rubric = Object.values(entry.rubric ?? {});
      const words = entry.answer.trim() ? entry.answer.trim().split(/\s+/).length : 0;
      return [{ ...item, words, covered: rubric.filter(Boolean).length, checked: rubric.length, updatedAt: entry.updatedAt }];
    });
}

export const hasAnything = (state: ProgressState) =>
  Object.keys(state.lessons).length + Object.keys(state.quizzes).length + Object.keys(state.exercises).length > 0;
