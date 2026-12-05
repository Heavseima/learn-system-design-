import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Reader, ReaderSkeleton } from "@/components/lesson";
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
  return (
    <Reader
      id={`sheet:${sheet.slug}`}
      title={sheet.title}
      summary={sheet.summary}
      crumbs={[{ href: "/reference", label: "Reference" }, { label: "Sheet" }]}
      facts={mod?.reviewed ? [{ label: "Last reviewed", value: mod.reviewed }] : []}
      completable={false}
    >
      {Content ? <Content /> : null}
    </Reader>
  );
}

/**
 * The page itself never reads params: the read happens inside the Suspense
 * boundary, so every link to this route shares one prefetched shell.
 */
export default function SheetPage({ params }: PageProps<"/reference/[sheet]">) {
  return (
    <Suspense fallback={<ReaderSkeleton />}>
      <SheetContent params={params} />
    </Suspense>
  );
}
