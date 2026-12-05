import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Neighbours, Reader } from "@/components/lesson";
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
 * Content pages are fully static, one prerendered document per URL. Reading
 * params at the top (no Suspense fallback) keeps the whole lesson in the HTML,
 * so it is readable with scripting off; `instant = false` tells Next that a
 * navigation here waits for that document instead of showing a shared shell.
 */
export const instant = false;

export default function ExercisePage({ params }: PageProps<"/practice/[exercise]">) {
  return <ExerciseContent params={params} />;
}
