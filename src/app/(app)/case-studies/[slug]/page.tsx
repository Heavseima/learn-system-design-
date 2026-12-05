import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Neighbours, Reader } from "@/components/lesson";
import { caseStudies, getCaseStudy } from "@/content/catalog";
import { caseStudyId } from "@/content/types";
import { loadCaseStudy } from "@/lib/content";

export function generateStaticParams() {
  return caseStudies.map((study) => ({ slug: study.slug }));
}

export async function generateMetadata({ params }: PageProps<"/case-studies/[slug]">): Promise<Metadata> {
  const study = getCaseStudy((await params).slug);
  return study ? { title: study.title, description: study.summary } : {};
}

async function CaseStudyContent({ params }: Pick<PageProps<"/case-studies/[slug]">, "params">) {
  const study = getCaseStudy((await params).slug);
  if (!study) notFound();
  const mod = loadCaseStudy(study.slug);
  const Content = mod?.default;
  const index = caseStudies.indexOf(study);
  const prev = caseStudies[index - 1];
  const next = caseStudies[index + 1];

  return (
    <Reader
      id={caseStudyId(study.slug)}
      title={study.title}
      summary={study.summary}
      crumbs={[{ href: "/case-studies", label: "Case studies" }, { label: study.kind === "ai" ? "AI system" : "Product system" }]}
      facts={[
        { label: "Reading time", value: `${study.minutes} min` },
        ...(mod?.reviewed ? [{ label: "Last reviewed", value: mod.reviewed }] : []),
      ]}
      after={
        <Neighbours
          prev={prev && { href: `/case-studies/${prev.slug}`, title: prev.title }}
          next={next && { href: `/case-studies/${next.slug}`, title: next.title }}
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

export default function CaseStudyPage({ params }: PageProps<"/case-studies/[slug]">) {
  return <CaseStudyContent params={params} />;
}
