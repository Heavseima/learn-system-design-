import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Neighbours, Reader } from "@/components/lesson";
import { Outline } from "@/components/lesson/client";
import { allLessons, getLesson, getPath, lessonHref, neighbours } from "@/content/curriculum";
import { lessonId } from "@/content/types";
import { loadLesson } from "@/lib/content";

export function generateStaticParams() {
  return allLessons.map(({ track, lesson }) => ({ track: track.id, lesson: lesson.slug }));
}

export async function generateMetadata({ params }: PageProps<"/learn/[track]/[lesson]">): Promise<Metadata> {
  const { track, lesson } = await params;
  const found = getLesson(track, lesson);
  return found ? { title: found.lesson.title, description: found.lesson.summary } : {};
}

async function LessonContent({ params }: Pick<PageProps<"/learn/[track]/[lesson]">, "params">) {
  const { track: trackParam, lesson: slug } = await params;
  const found = getLesson(trackParam, slug);
  if (!found) notFound();
  const { track, lesson, index } = found;
  const mod = loadLesson(track.id, lesson.slug);
  const Content = mod?.default;
  const { prev, next } = neighbours(track.id, lesson.slug);
  const id = lessonId(track.id, lesson.slug);

  return (
    <Reader
      id={id}
      path={track.path}
      title={lesson.title}
      summary={lesson.summary}
      crumbs={[{ href: "/learn", label: getPath(track.path)?.title ?? "Curriculum" }, { href: `/learn/${track.id}`, label: track.title }, { label: `Lesson ${index + 1}` }]}
      facts={[
        { label: "Reading time", value: `${lesson.minutes} min` },
        { label: "Level", value: lesson.level === "advanced" ? "Advanced" : "Core" },
        ...(mod?.reviewed ? [{ label: "Last reviewed", value: mod.reviewed }] : []),
      ]}
      outline={
        <Outline
          title={`Track ${track.number}: ${track.title}`}
          href={`/learn/${track.id}`}
          current={id}
          items={track.lessons.map((item) => ({ id: lessonId(track.id, item.slug), href: lessonHref(track.id, item.slug), title: item.title }))}
        />
      }
      after={
        <Neighbours
          prev={prev && { href: lessonHref(prev.track.id, prev.lesson.slug), title: prev.lesson.title }}
          next={next && { href: lessonHref(next.track.id, next.lesson.slug), title: next.lesson.title }}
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

export default function LessonPage({ params }: PageProps<"/learn/[track]/[lesson]">) {
  return <LessonContent params={params} />;
}
