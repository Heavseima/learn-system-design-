import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Neighbours, Reader, ReaderSkeleton } from "@/components/lesson";
import { exercises, getExercise } from "@/content/catalog";
import { exerciseId } from "@/content/types";
import { loadExercise } from "@/lib/content";

export function generateStaticParams() {
  return exercises.map((exercise) => ({ exercise: exercise.slug }));
}

export async function generateMetadata({ params }: PageProps<"/practice/[exercise]">): Promise<Metadata> {
  const exercise = getExercise((await params).exercise);
  return exercise ? { title: exercise.title, description: exercise.summary } : {};
}

const LEVEL = { "warm-up": "Warm-up", standard: "Standard", stretch: "Stretch" } as const;

async function ExerciseContent({ params }: Pick<PageProps<"/practice/[exercise]">, "params">) {
  const exercise = getExercise((await params).exercise);
  if (!exercise) notFound();
  const mod = loadExercise(exercise.slug);
  const Content = mod?.default;
  const index = exercises.indexOf(exercise);
  const prev = exercises[index - 1];
  const next = exercises[index + 1];

  return (
    <Reader
      id={exerciseId(exercise.slug)}
      title={exercise.title}
      summary={exercise.summary}
      crumbs={[{ href: "/practice", label: "Practice" }, { label: LEVEL[exercise.difficulty] }]}
      facts={[{ label: "Time box", value: `${exercise.minutes} min` }]}
      completable={false}
      after={
        <Neighbours
          prev={prev && { href: `/practice/${prev.slug}`, title: prev.title }}
          next={next && { href: `/practice/${next.slug}`, title: next.title }}
        />
      }
    >
      {Content ? <Content /> : null}
    </Reader>
  );
}

/**
 * The page itself never reads params: the read happens inside the Suspense
 * boundary, so every link to this route shares one prefetched shell.
 */
export default function ExercisePage({ params }: PageProps<"/practice/[exercise]">) {
  return (
    <Suspense fallback={<ReaderSkeleton />}>
      <ExerciseContent params={params} />
    </Suspense>
  );
}
