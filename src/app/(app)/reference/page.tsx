import type { Metadata } from "next";
import { Rows } from "@/components/register";
import { Page } from "@/components/shell/AppShell";
import { sheets } from "@/content/catalog";

export const metadata: Metadata = {
  title: "Reference",
  description: "Cheat sheets to keep open while you design: numbers, formulas, datastore choices, failure modes and review checklists.",
};

export default function ReferencePage() {
  return (
    <Page title="Reference" lead="Sheets to keep open while you design. Every figure carries its source and the year it holds for.">
      <Rows flat rows={sheets.map((sheet) => ({ href: `/reference/${sheet.slug}`, title: sheet.title, summary: sheet.summary, facts: [] }))} />
    </Page>
  );
}
