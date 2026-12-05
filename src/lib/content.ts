import type { ComponentType } from "react";
import { caseStudies, exercises, lessons, sheets } from "@/content/manifest.generated";

/** A compiled MDX module. `reviewed` is the optional `export const reviewed = "YYYY-MM"`. */
export interface ContentModule {
  default: ComponentType;
  reviewed?: string;
}

// Each loader returns null when the registry lists an item whose file is not
// written yet; the reader then shows its "still being drawn" state.
export const loadLesson = (track: string, slug: string): ContentModule | null => lessons[`${track}/${slug}`] ?? null;
export const loadCaseStudy = (slug: string): ContentModule | null => caseStudies[slug] ?? null;
export const loadExercise = (slug: string): ContentModule | null => exercises[slug] ?? null;
export const loadSheet = (slug: string): ContentModule | null => sheets[slug] ?? null;
