import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Rows } from "@/components/register";
import { Page, PageSkeleton } from "@/components/shell/AppShell";
import { getPath, getTrack, lessonHref, tracks } from "@/content/curriculum";
import { lessonId } from "@/content/types";

export function generateStaticParams() {
  return tracks.map((track) => ({ track: track.id }));
}

export async function generateMetadata({ params }: PageProps<"/learn/[track]">): Promise<Metadata> {
  const track = getTrack((await params).track);
  return track ? { title: track.title, description: track.summary } : {};
}

async function TrackContent({ params }: Pick<PageProps<"/learn/[track]">, "params">) {
  const track = getTrack((await params).track);
  if (!track) notFound();
  return (
    <Page
      title={track.title}
      lead={track.summary}
      meta={
        <>
          <span>{getPath(track.path)?.title}</span>
          <span>Track {track.number}</span>
          <span>{track.lessons.length} lessons</span>
          <span>{track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)} min</span>
        </>
      }
    >
      <Rows
        flat
        rows={track.lessons.map((lesson) => ({
          href: lessonHref(track.id, lesson.slug),
          title: lesson.title,
          summary: lesson.summary,
          facts: [lesson.level === "advanced" ? "Advanced" : "Core", `${lesson.minutes} min`],
          progressId: lessonId(track.id, lesson.slug),
        }))}
      />
    </Page>
  );
}

/**
 * The page itself never reads params: the read happens inside the Suspense
 * boundary, so every link to this route shares one prefetched shell.
 */
export default function TrackPage({ params }: PageProps<"/learn/[track]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TrackContent params={params} />
    </Suspense>
  );
}
