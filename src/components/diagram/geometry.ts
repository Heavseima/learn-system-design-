import type { DiagramEdge, DiagramNode } from "./types";

export const CELL_W = 176;
export const CELL_H = 116;
export const NODE_W = 116;
export const NODE_H = 56;
export const PAD = 24;

export interface Point {
  x: number;
  y: number;
}

export const centre = (node: Pick<DiagramNode, "col" | "row">): Point => ({
  x: PAD + (node.col - 1) * CELL_W + CELL_W / 2,
  y: PAD + (node.row - 1) * CELL_H + CELL_H / 2,
});

/**
 * Route an edge between two nodes as a polyline that starts and ends on the
 * box edges. Straight when the nodes share a row or column, one elbow otherwise.
 */
export function route(from: DiagramNode, to: DiagramNode, via: DiagramEdge["via"] = "h"): Point[] {
  const a = centre(from);
  const b = centre(to);
  const hw = NODE_W / 2;
  const hh = NODE_H / 2;
  if (from.row === to.row) {
    const dir = Math.sign(b.x - a.x) || 1;
    return [{ x: a.x + dir * hw, y: a.y }, { x: b.x - dir * hw, y: b.y }];
  }
  if (from.col === to.col) {
    const dir = Math.sign(b.y - a.y) || 1;
    return [{ x: a.x, y: a.y + dir * hh }, { x: b.x, y: b.y - dir * hh }];
  }
  const dx = Math.sign(b.x - a.x);
  const dy = Math.sign(b.y - a.y);
  if (via === "v") {
    return [{ x: a.x, y: a.y + dy * hh }, { x: a.x, y: b.y }, { x: b.x - dx * hw, y: b.y }];
  }
  return [{ x: a.x + dx * hw, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y - dy * hh }];
}

export const toPath = (points: Point[]) => points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" ");

/** Midpoint of the longest segment: where an edge label is least likely to collide. */
export function labelPoint(points: Point[]): Point {
  let best = { length: -1, x: points[0].x, y: points[0].y };
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const length = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
    if (length > best.length) best = { length, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  }
  return { x: best.x, y: best.y };
}

/** Greedy wrap to at most two lines. */
export function wrapLabel(label: string, max = 14): string[] {
  if (label.length <= max) return [label];
  const words = label.split(" ");
  const lines: string[] = [""];
  for (const word of words) {
    const current = lines[lines.length - 1];
    if (!current) lines[lines.length - 1] = word;
    else if ((current + " " + word).length <= max || lines.length === 2) lines[lines.length - 1] = current + " " + word;
    else lines.push(word);
  }
  return lines;
}

/** Find the edge joining two nodes in either direction. */
export function findEdge(edges: DiagramEdge[], a: string, b: string): { edge: DiagramEdge; index: number; reversed: boolean } | undefined {
  for (let index = 0; index < edges.length; index++) {
    const edge = edges[index];
    if (edge.from === a && edge.to === b) return { edge, index, reversed: false };
    if (edge.from === b && edge.to === a) return { edge, index, reversed: true };
  }
  return undefined;
}

export interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export const nodeRect = (node: Pick<DiagramNode, "col" | "row">): Rect => {
  const c = centre(node);
  return { x0: c.x - NODE_W / 2, x1: c.x + NODE_W / 2, y0: c.y - NODE_H / 2, y1: c.y + NODE_H / 2 };
};

export const rectsOverlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Width of an edge label in the mono face at 11px, with a little air. */
export const labelWidth = (text: string) => text.length * 6.7 + 8;

export interface PlacedLabel {
  x: number;
  y: number;
  width: number;
  /** A label riding above a short line between neighbouring boxes: drawn without a background. */
  above: boolean;
  /** True when no clear spot was found and the label may sit on a box, a line or another label. */
  collides: boolean;
}

const rectAt = (x: number, y: number, width: number): Rect => ({ x0: x - width / 2, x1: x + width / 2, y0: y - 9, y1: y + 9 });

/**
 * Choose where each edge label goes. Labels prefer the middle of their edge's
 * longest run, then other spots along it, and avoid boxes, each other, and the
 * stretch of line an edge shares with another edge (a fork out of one box).
 * The renderer and the content checker both call this, so what is checked is
 * what is drawn.
 */
export function placeLabels(edges: { points: Point[]; label?: string }[], nodes: Pick<DiagramNode, "col" | "row">[]): (PlacedLabel | null)[] {
  const boxes = nodes.map(nodeRect);
  const placed: Rect[] = [];
  const segmentsOf = (points: Point[]) => points.slice(0, -1).map((p, i) => ({ a: p, b: points[i + 1], length: Math.abs(points[i + 1].x - p.x) + Math.abs(points[i + 1].y - p.y) }));
  const all = edges.map((edge) => segmentsOf(edge.points));

  return edges.map((edge, index) => {
    if (!edge.label) return null;
    const width = labelWidth(edge.label);
    const { points } = edge;

    // Neighbouring boxes on one row: no room on the line, so the label rides above it.
    if (points.length === 2 && points[0].y === points[1].y && Math.abs(points[1].x - points[0].x) < width + 30) {
      const x = (points[0].x + points[1].x) / 2;
      const y = points[0].y - 13;
      const rect = rectAt(x, y, edge.label.length * 6.7);
      const collides = placed.some((other) => rectsOverlap(rect, other));
      placed.push(rect);
      return { x, y, width, above: true, collides };
    }

    // True when the point lies on a stretch this edge shares with another edge.
    const onSharedRun = (x: number, y: number) =>
      all.some(
        (segments, other) =>
          other !== index &&
          segments.some((g) =>
            g.a.y === g.b.y ? y === g.a.y && x > Math.min(g.a.x, g.b.x) && x < Math.max(g.a.x, g.b.x) : x === g.a.x && y > Math.min(g.a.y, g.b.y) && y < Math.max(g.a.y, g.b.y),
          ),
      );

    const candidates: { x: number; y: number; rank: number }[] = [];
    [...all[index]]
      .sort((p, q) => q.length - p.length)
      .forEach((segment, order) => {
        for (const t of [0.5, 0.3, 0.7]) {
          candidates.push({ x: segment.a.x + (segment.b.x - segment.a.x) * t, y: segment.a.y + (segment.b.y - segment.a.y) * t, rank: order * 3 + (t === 0.5 ? 0 : 1) });
        }
      });
    candidates.sort((p, q) => p.rank - q.rank);

    const clear = candidates.find((c) => {
      const rect = rectAt(c.x, c.y, width);
      return !boxes.some((box) => rectsOverlap(rect, box)) && !placed.some((other) => rectsOverlap(rect, other)) && !onSharedRun(c.x, c.y);
    });
    const spot = clear ?? candidates[0];
    placed.push(rectAt(spot.x, spot.y, width));
    return { x: spot.x, y: spot.y, width, above: false, collides: !clear };
  });
}
