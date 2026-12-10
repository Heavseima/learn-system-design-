import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Neighbours, Reader } from "@/components/lesson";
import { getSheet, sheets } from "@/content/catalog";
import { loadSheet } from "@/lib/content";

export function generateStaticParams() {
  return sheets.map((sheet) => ({ sheet: sheet.slug }));
}

export async function generateMetadata({ params }: PageProps<"/reference/[sheet]">): Promise<Metadata> {
  const sheet = getSheet((await params).sheet);
  return sheet ? { title: sheet.title, description: sheet.summary } : {};
}

async function SheetContent({ params }: Pick<PageProps<"/reference/[sheet]">, "params">) {
  const sheet = getSheet((await params).sheet);
  if (!sheet) notFound();
  const mod = loadSheet(sheet.slug);
  const Content = mod?.default;
  const at = sheets.indexOf(sheet);
  const prev = sheets[at - 1];
  const next = sheets[at + 1];
  return (
    <Reader
      id={`sheet:${sheet.slug}`}
      title={sheet.title}
      summary={sheet.summary}
      crumbs={[{ href: "/reference", label: "Reference" }, { label: "Sheet" }]}
      facts={mod?.reviewed ? [{ label: "Last reviewed", value: mod.reviewed }] : []}
      completable={false}
      after={
        <Neighbours
          prev={prev && { href: `/reference/${prev.slug}`, title: prev.title }}
          next={next && { href: `/reference/${next.slug}`, title: next.title }}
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

export default function SheetPage({ params }: PageProps<"/reference/[sheet]">) {
  return <SheetContent params={params} />;
}
