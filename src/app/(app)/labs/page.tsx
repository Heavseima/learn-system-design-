import type { Metadata } from "next";
import { Rows } from "@/components/register";
import { Page } from "@/components/shell/AppShell";
import { labs } from "@/content/catalog";

export const metadata: Metadata = {
  title: "Labs",
  description: "Ten simulators for the behaviour that is hard to see on paper: queues, caches, quorums, tail latency and LLM cost.",
};

export default function LabsPage() {
  return (
    <Page title="Labs" lead="Simulators for behaviour that is hard to believe until you watch it. Each one is a model with its assumptions stated.">
      <Rows flat rows={labs.map((lab) => ({ href: `/labs/${lab.id}`, title: lab.title, summary: lab.summary, facts: [] }))} />
    </Page>
  );
}
