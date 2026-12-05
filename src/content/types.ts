export type PathId = "system-design" | "spring-boot" | "devops";

export type TrackId =
  // System design
  | "foundations"
  | "data"
  | "scaling"
  | "distributed"
  | "reliability"
  | "security"
  | "ai-systems"
  // Backend with Spring Boot
  | "spring-core"
  | "spring-data"
  | "spring-production"
  | "spring-microservices"
  // DevOps
  | "containers"
  | "cicd"
  | "kubernetes"
  | "platform";

/**
 * A learning path groups tracks. Its `anatomy` decides the lesson shape:
 * "design" lessons reason about trade-offs; "build" lessons are hands-on, with
 * code and commands the reader runs.
 */
export interface LearningPath {
  id: PathId;
  title: string;
  summary: string;
  anatomy: "design" | "build";
}

export type LabId =
  | "capacity"
  | "load-balancer"
  | "consistent-hashing"
  | "cache"
  | "rate-limiter"
  | "quorum"
  | "queue"
  | "tail-latency"
  | "availability"
  | "llm-cost";

export interface LessonMeta {
  /** File name without extension: content/lessons/<track>/<slug>.mdx */
  slug: string;
  title: string;
  /** One sentence: what the reader can do after this lesson. */
  summary: string;
  /** Honest reading time in minutes. */
  minutes: number;
  level: "core" | "advanced";
  /** Labs this lesson sends the reader to. */
  labs?: LabId[];
}

export interface Track {
  id: TrackId;
  path: PathId;
  /** Drawing number shown in the register, e.g. "01". */
  number: string;
  title: string;
  summary: string;
  lessons: LessonMeta[];
}

export interface CaseStudyMeta {
  /** content/case-studies/<slug>.mdx */
  slug: string;
  title: string;
  summary: string;
  minutes: number;
  kind: "classic" | "ai";
  /** Lessons worth reading first, as "<track>/<slug>". */
  prerequisites: string[];
}

export interface LabMeta {
  id: LabId;
  title: string;
  summary: string;
  /** What the reader should come away able to reason about. */
  teaches: string;
}

export interface ExerciseMeta {
  /** content/practice/<slug>.mdx */
  slug: string;
  title: string;
  summary: string;
  difficulty: "warm-up" | "standard" | "stretch";
  minutes: number;
}

export interface SheetMeta {
  /** content/reference/<slug>.mdx */
  slug: string;
  title: string;
  summary: string;
}

/** Stable ids used by the progress store and the database. */
export const lessonId = (track: TrackId, slug: string) => `lesson:${track}/${slug}`;
export const caseStudyId = (slug: string) => `case:${slug}`;
export const exerciseId = (slug: string) => `exercise:${slug}`;
