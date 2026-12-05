import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Page } from "@/components/shell/AppShell";
import { getLab, labs } from "@/content/catalog";
import { allLessons, lessonHref } from "@/content/curriculum";
import { labComponents } from "@/labs";
import styles from "./lab-page.module.css";

export function generateStaticParams() {
  return labs.map((lab) => ({ lab: lab.id }));
}

export async function generateMetadata({ params }: PageProps<"/labs/[lab]">): Promise<Metadata> {
  const lab = getLab((await params).lab);
  return lab ? { title: `${lab.title} lab`, description: lab.summary } : {};
}

async function LabContent({ params }: Pick<PageProps<"/labs/[lab]">, "params">) {
  const lab = getLab((await params).lab);
  if (!lab) notFound();
  const LabComponent = labComponents[lab.id];
  const related = allLessons.filter((entry) => entry.lesson.labs?.includes(lab.id));
  return (
    <Page
      title={lab.title}
      lead={lab.summary}
      meta={
        <>
          <Link href="/labs">Labs</Link>
          {related.length > 0 && (
            <span className={styles.goesWith}>
              <span>Goes with</span>
              <ul className={styles.goesWithLinks}>
                {related.map(({ track, lesson }) => (
                  <li key={lesson.slug}>
                    <Link href={lessonHref(track.id, lesson.slug)}>{lesson.title}</Link>
                  </li>
                ))}
              </ul>
            </span>
          )}
        </>
      }
    >
      <LabComponent />
    </Page>
  );
}

/**
 * Content pages are fully static, one prerendered document per URL. Reading
 * params at the top (no Suspense fallback) keeps the whole lesson in the HTML,
 * so it is readable with scripting off; `instant = false` tells Next that a
 * navigation here waits for that document instead of showing a shared shell.
 */
export const instant = false;

export default function LabPage({ params }: PageProps<"/labs/[lab]">) {
  return <LabContent params={params} />;
}
