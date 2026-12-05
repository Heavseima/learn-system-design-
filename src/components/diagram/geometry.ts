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
