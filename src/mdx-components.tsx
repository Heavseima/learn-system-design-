import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import type { ComponentProps } from "react";
import { ArchDiagram } from "@/components/diagram/ArchDiagram";
import { SequenceDiagram } from "@/components/diagram/SequenceDiagram";
import { Callout, Lab } from "@/components/lesson";
import { CodeBlock, Quiz } from "@/components/lesson/client";
import { AnswerPad, ModelAnswer, Rubric } from "@/components/practice";
import { table } from "@/components/ui";

/** Internal links use the router; external links open as plain anchors. */
function Anchor({ href = "", ...rest }: ComponentProps<"a">) {
  if (href.startsWith("/")) return <Link href={href} {...rest} />;
  if (href.startsWith("#")) return <a href={href} {...rest} />;
  return <a href={href} rel="noreferrer" {...rest} />;
}

/**
 * Everything content authors can use without importing. Markdown tables are
 * wrapped so they scroll sideways on narrow screens instead of breaking the page.
 */
const components: MDXComponents = {
  a: Anchor,
  pre: CodeBlock,
  // GFM task lists render a bare checkbox; wrapping the item in a label gives it the item's text as its name.
  li: ({ className, children, ...rest }) =>
    className?.includes("task-list-item") ? (
      <li className={className} {...rest}>
        <label>{children}</label>
      </li>
    ) : (
      <li className={className} {...rest}>
        {children}
      </li>
    ),
  table: (props) => (
    <div className={table.wrap}>
      <table className={table.table} {...props} />
    </div>
  ),
  ArchDiagram,
  SequenceDiagram,
  Callout,
  Lab,
  Quiz,
  AnswerPad,
  Rubric,
  ModelAnswer,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
