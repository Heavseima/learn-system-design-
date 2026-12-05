import type { Metadata } from "next";
import { Rows, Section } from "@/components/register";
import { Page } from "@/components/shell/AppShell";
import { caseStudies } from "@/content/catalog";
import { caseStudyId } from "@/content/types";

export const metadata: Metadata = {
  title: "Case studies",
  description: "Twelve systems designed end to end in design-doc form: requirements, estimates, architecture, failure modes and growth.",
};

const rows = (kind: "classic" | "ai") =>
  caseStudies
    .filter((study) => study.kind === kind)
    .map((study) => ({ href: `/case-studies/${study.slug}`, title: study.title, summary: study.summary, facts: [`${study.minutes} min`], progressId: caseStudyId(study.slug) }));

export default function CaseStudiesPage() {
  return (
    <Page title="Case studies" lead="Whole systems, designed the way a design doc is written: requirements, numbers, interfaces, the architecture, how it fails and how it grows.">
      <div>
        <Section title="Product systems" summary="The systems most products are built from. Each one leans on lessons from several tracks.">
          <Rows rows={rows("classic")} />
        </Section>
        <Section title="AI systems" summary="Systems where a model sits on the request path, with the cost, latency and safety problems that brings.">
          <Rows rows={rows("ai")} />
        </Section>
      </div>
    </Page>
  );
}
