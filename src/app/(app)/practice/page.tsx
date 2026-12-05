import type { Metadata } from "next";
import { Rows } from "@/components/register";
import { Page } from "@/components/shell/AppShell";
import { exercises } from "@/content/catalog";

export const metadata: Metadata = {
  title: "Practice",
  description: "Open design exercises with a rubric to grade yourself against and a worked answer to compare with.",
};

const LEVEL = { "warm-up": "Warm-up", standard: "Standard", stretch: "Stretch" } as const;

export default function PracticePage() {
  return (
    <Page title="Practice" lead="Open problems. Write your design first, grade it against the rubric, then compare with a worked answer.">
      <Rows flat rows={exercises.map((exercise) => ({ href: `/practice/${exercise.slug}`, title: exercise.title, summary: exercise.summary, facts: [LEVEL[exercise.difficulty], `${exercise.minutes} min`] }))} />
    </Page>
  );
}
