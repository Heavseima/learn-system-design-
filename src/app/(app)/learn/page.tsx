import type { Metadata } from "next";
import { Rows, Section } from "@/components/register";
import { Page } from "@/components/shell/AppShell";
import { allLessons, paths, tracks, tracksIn } from "@/content/curriculum";

export const metadata: Metadata = {
  title: "Curriculum",
  description: "Three paths: system design, backend with Spring Boot, and DevOps. Each track is a set of lessons with diagrams, hands-on work and a self-check.",
};

const hours = (minutes: number) => `${Math.round(minutes / 6) / 10} h`;

export default function LearnPage() {
  const minutes = allLessons.reduce((sum, entry) => sum + entry.lesson.minutes, 0);
  return (
    <Page
      title="The curriculum"
      lead="Three paths that meet in the same place: a service you can design, build, ship and keep running. Start anywhere; lessons link across paths where they lean on each other."
      meta={
        <>
          <span>{paths.length} paths</span>
          <span>{tracks.length} tracks</span>
          <span>{allLessons.length} lessons</span>
          <span>About {Math.round(minutes / 60)} hours of reading</span>
        </>
      }
    >
      <div>
        {paths.map((path, i) => {
          const pathTracks = tracksIn(path.id);
          const count = pathTracks.reduce((sum, track) => sum + track.lessons.length, 0);
          return (
            <Section key={path.id} path={path.id} number={`Path ${i + 1}`} title={path.title} summary={path.summary} meta={`${pathTracks.length} tracks, ${count} lessons`}>
              <Rows
                rows={pathTracks.map((track) => ({
                  href: `/learn/${track.id}`,
                  title: track.title,
                  summary: track.summary,
                  facts: [`${track.lessons.length} lessons`, hours(track.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0))],
                }))}
              />
            </Section>
          );
        })}
      </div>
    </Page>
  );
}
