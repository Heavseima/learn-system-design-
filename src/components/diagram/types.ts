/**
 * The diagram contract. Lesson authors describe a drawing as data and the kit
 * draws it, so every architecture diagram in the product shares one hand.
 */

export type NodeKind =
  | "service" // a stateless service or API (plain box)
  | "client" // browser, mobile app, caller
  | "database" // system of record (cylinder)
  | "cache" // in-memory cache (double keyline)
  | "queue" // queue, log or stream (segmented box)
  | "balancer" // load balancer, proxy, CDN edge (hexagon)
  | "storage" // object storage, file store (folded corner)
  | "external" // third party you do not operate (dashed box)
  | "worker" // background consumer or job runner (cut corner)
  | "model" // an LLM or other model endpoint (corner marks)
  | "gateway"; // API gateway, model gateway (double left edge)

export interface DiagramNode {
  /** Unique within the diagram; edges and steps refer to it. */
  id: string;
  /** One or two words read best. Wraps to two lines at about 14 characters; keep it under 28. */
  label: string;
  kind?: NodeKind;
  /** Grid position, both starting at 1. Leave empty cells for air. */
  col: number;
  row: number;
  /** A short measurement or fact set in mono under the box, e.g. "p99 4 ms". */
  note?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  /** Short: a verb, a protocol or a step number. Eight characters fit between neighbouring boxes; longer labels need an elbow or an empty cell. */
  label?: string;
  /** "async" draws a dashed line: queued, eventual or fire-and-forget. */
  style?: "sync" | "async";
  /** Arrowheads at both ends, for request and response on one line. */
  both?: boolean;
  /**
   * For nodes in different rows and columns, which way the elbow leaves the
   * source: "h" (default) runs horizontally first, "v" vertically first.
   */
  via?: "h" | "v";
}

export interface DiagramGroup {
  /** Names a boundary: a region, a VPC, a trust zone, a service. */
  label: string;
  col: number;
  row: number;
  /** Size in grid cells. */
  cols: number;
  rows: number;
}

export interface DiagramStep {
  /** Two to four words, shown on the step control. */
  title: string;
  /** One or two sentences on what happens along this path. */
  text: string;
  /** Node ids in the order the request visits them. Consecutive ids must share an edge. */
  path: string[];
}

export interface ArchDiagramProps {
  /** Names the drawing; shown above it and read by screen readers. */
  title: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  groups?: DiagramGroup[];
  /** Optional walk-throughs. Each highlights a path and explains it. */
  steps?: DiagramStep[];
  /** One sentence under the drawing saying what to notice. */
  caption?: string;
  /** Index of a step to open on. Leave unset in lessons: the reader picks. */
  initialStep?: number;
}

export interface SequenceMessage {
  from: string;
  to: string;
  label: string;
  /** "reply" is dashed, "async" has an open arrowhead, "fail" ends in a cross. */
  kind?: "call" | "reply" | "async" | "fail";
}

export interface SequenceNote {
  /** A remark spanning the diagram at this point in time. */
  note: string;
}

export interface SequenceDiagramProps {
  title: string;
  /** Participants, left to right. Messages refer to them by this exact text. */
  actors: string[];
  /** Top to bottom in time. A message from an actor to itself draws a self-call. */
  messages: (SequenceMessage | SequenceNote)[];
  caption?: string;
}
