"use client";

import { useId, useState } from "react";
import { CELL_H, CELL_W, NODE_H, NODE_W, PAD, centre, findEdge, placeLabels, route, toPath, wrapLabel, type Point } from "./geometry";
import type { ArchDiagramProps, DiagramNode, NodeKind } from "./types";
import styles from "./diagram.module.css";

const HW = NODE_W / 2;
const HH = NODE_H / 2;
const NOTE_CHAR = 6.7;

/** The outline of one node, centred on the origin. The shape names the kind; the stylesheet adds its hue. */
function Shape({ kind }: { kind: NodeKind }) {
  const box = <rect x={-HW} y={-HH} width={NODE_W} height={NODE_H} />;
  switch (kind) {
    case "database": {
      const ry = 7;
      return (
        <>
          <path d={`M${-HW} ${-HH + ry} A${HW} ${ry} 0 0 1 ${HW} ${-HH + ry} V${HH - ry} A${HW} ${ry} 0 0 1 ${-HW} ${HH - ry} Z`} />
          <path className={styles.detail} d={`M${-HW} ${-HH + ry} A${HW} ${ry} 0 0 0 ${HW} ${-HH + ry}`} />
        </>
      );
    }
    case "cache":
      return (
        <>
          {box}
          <rect className={styles.detail} x={-HW + 4} y={-HH + 4} width={NODE_W - 8} height={NODE_H - 8} />
        </>
      );
    case "queue":
      return (
        <>
          {box}
          <path className={styles.detail} d={`M${HW - 10} ${-HH} V${HH} M${HW - 20} ${-HH} V${HH} M${HW - 30} ${-HH} V${HH}`} />
        </>
      );
    case "balancer":
      return <path d={`M${-HW + 12} ${-HH} H${HW - 12} L${HW} 0 L${HW - 12} ${HH} H${-HW + 12} L${-HW} 0 Z`} />;
    case "storage":
      return (
        <>
          <path d={`M${-HW + 12} ${-HH} H${HW} V${HH} H${-HW} V${-HH + 12} Z`} />
          <path className={styles.detail} d={`M${-HW} ${-HH + 12} H${-HW + 12} V${-HH}`} />
        </>
      );
    case "external":
      return <rect className={styles.dashed} x={-HW} y={-HH} width={NODE_W} height={NODE_H} />;
    case "worker":
      return <path d={`M${-HW} ${-HH} H${HW - 12} L${HW} ${-HH + 12} V${HH} H${-HW} Z`} />;
    case "model":
      return (
        <>
          {box}
          <path
            className={styles.detail}
            d={`M${-HW - 6} ${-HH} H${-HW - 1} M${-HW} ${-HH - 6} V${-HH - 1} M${HW + 6} ${-HH} H${HW + 1} M${HW} ${-HH - 6} V${-HH - 1} M${-HW - 6} ${HH} H${-HW - 1} M${-HW} ${HH + 6} V${HH + 1} M${HW + 6} ${HH} H${HW + 1} M${HW} ${HH + 6} V${HH + 1}`}
          />
        </>
      );
    case "gateway":
      return (
        <>
          {box}
          <path className={styles.detail} d={`M${-HW + 5} ${-HH} V${HH}`} />
        </>
      );
    case "client":
      return (
        <>
          {box}
          <path className={styles.detail} d={`M-18 ${HH + 6} H18`} />
        </>
      );
    default:
      return box;
  }
}

function NodeMark({ node, dim }: { node: DiagramNode; dim: boolean }) {
  const c = centre(node);
  const lines = wrapLabel(node.label);
  return (
    <g transform={`translate(${c.x} ${c.y})`} className={styles.node} data-dim={dim} data-kind={node.kind ?? "service"}>
      <Shape kind={node.kind ?? "service"} />
      <text className={styles.nodeLabel} textAnchor="middle">
        {lines.map((line, i) => (
          <tspan key={i} x={0} y={lines.length === 1 ? 5 : i === 0 ? -3 : 13}>
            {line}
          </tspan>
        ))}
      </text>
      {node.note && (
        <>
          {/* A paper backing so an edge leaving the bottom of the box does not run through the note. Mono at 11px is about 6.7px a character. */}
          <rect className={styles.nodeNoteBg} x={-(node.note.length * NOTE_CHAR + 8) / 2} y={HH + 7} width={node.note.length * NOTE_CHAR + 8} height={15} />
          <text className={styles.nodeNote} textAnchor="middle" y={HH + 18}>
            {node.note}
          </text>
        </>
      )}
    </g>
  );
}

function startUnlessReduced(element: SVGAnimationElement | null) {
  if (element && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) element.beginElement();
}

/**
 * A declarative architecture drawing with optional step-through paths.
 * Rendered on the server as plain SVG; the steps are progressive enhancement.
 */
export function ArchDiagram({ title, nodes, edges, groups = [], steps = [], caption, initialStep }: ArchDiagramProps) {
  const uid = useId();
  const [active, setActive] = useState<number | null>(initialStep ?? null);

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const cols = Math.max(...nodes.map((n) => n.col), ...groups.map((g) => g.col + g.cols - 1));
  const rows = Math.max(...nodes.map((n) => n.row), ...groups.map((g) => g.row + g.rows - 1));
  const width = PAD * 2 + cols * CELL_W;
  const height = PAD * 2 + rows * CELL_H;

  const routed = edges.flatMap((edge) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    return from && to ? [{ edge, points: route(from, to, edge.via) }] : [];
  });

  const labels = placeLabels(routed.map(({ edge, points }) => ({ points, label: edge.label })), nodes);

  const step = active === null ? undefined : steps[active];
  const onPathNodes = new Set(step?.path ?? []);
  const onPathEdges = new Set<number>();
  const travel: Point[] = [];
  if (step) {
    for (let i = 0; i < step.path.length - 1; i++) {
      const found = findEdge(edges, step.path[i], step.path[i + 1]);
      if (!found) continue;
      onPathEdges.add(found.index);
      const from = byId.get(found.edge.from);
      const to = byId.get(found.edge.to);
      if (!from || !to) continue;
      const points = route(from, to, found.edge.via);
      travel.push(...(found.reversed ? [...points].reverse() : points));
    }
  }

  const arrow = `${uid}-arrow`;
  const arrowOn = `${uid}-arrow-on`;
  return (
    <figure className={styles.figure}>
      <div className={styles.head}>
        <span className={styles.title}>{title}</span>
      </div>
      <div className={styles.scroll}>
        <svg
          className={styles.svg}
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          style={{ minWidth: Math.min(width, 620) }}
          role="img"
          aria-label={`${title}. ${nodes.map((n) => n.label).join(", ")}.`}
        >
          <defs>
            <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path className={styles.arrowHead} d="M0 1 L10 5 L0 9 Z" />
            </marker>
            {/* A second head in the accent for edges on the highlighted path. */}
            <marker id={arrowOn} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path className={styles.arrowHeadOn} d="M0 1 L10 5 L0 9 Z" />
            </marker>
          </defs>

          {groups.map((group) => (
            <g key={group.label}>
              <rect
                className={styles.group}
                x={PAD + (group.col - 1) * CELL_W + 6}
                y={PAD + (group.row - 1) * CELL_H + 6}
                width={group.cols * CELL_W - 12}
                height={group.rows * CELL_H - 12}
              />
              <text className={styles.groupLabel} x={PAD + (group.col - 1) * CELL_W + 14} y={PAD + (group.row - 1) * CELL_H + 22}>
                {group.label}
              </text>
            </g>
          ))}

          {routed.map(({ edge, points }, index) => {
            const dim = step !== undefined && !onPathEdges.has(index);
            const at = labels[index];
            const on = step !== undefined && !dim;
            const head = `url(#${on ? arrowOn : arrow})`;
            return (
              <g key={`${edge.from}-${edge.to}-${index}`} className={styles.edge} data-dim={dim} data-on={on}>
                <path
                  className={edge.style === "async" ? styles.dashed : undefined}
                  d={toPath(points)}
                  markerEnd={head}
                  markerStart={edge.both ? head : undefined}
                />
                {edge.label && at && (
                  <>
                    {!at.above && <rect className={styles.edgeLabelBg} x={at.x - at.width / 2} y={at.y - 9} width={at.width} height={18} />}
                    <text className={styles.edgeLabel} x={at.x} y={at.y + 4} textAnchor="middle">
                      {edge.label}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {nodes.map((node) => (
            <NodeMark key={node.id} node={node} dim={step !== undefined && !onPathNodes.has(node.id)} />
          ))}

          {travel.length > 1 && (
            // One pass along the path, skipped entirely under reduced motion (see diagram.module.css).
            // It fades out on arrival instead of parking on top of the last node's label.
            <rect key={active} className={styles.packet} x={-5} y={-5} width={10} height={10} opacity={0}>
              <animateMotion ref={startUnlessReduced} dur={`${Math.min(2.4, 0.5 + travel.length * 0.25)}s`} begin="indefinite" fill="freeze" path={toPath(travel)} />
              <animate ref={startUnlessReduced} attributeName="opacity" values="1;1;0" keyTimes="0;0.85;1" dur={`${Math.min(2.4, 0.5 + travel.length * 0.25)}s`} begin="indefinite" fill="freeze" />
            </rect>
          )}
        </svg>
      </div>

      {steps.length > 0 && (
        <div className={styles.steps}>
          <div className={styles.stepButtons} role="group" aria-label="Walk through the drawing">
            {steps.map((item, i) => (
              <button key={item.title} type="button" className={styles.stepButton} aria-pressed={active === i} onClick={() => setActive(active === i ? null : i)}>
                <span className={styles.stepNo}>{i + 1}</span>
                {item.title}
              </button>
            ))}
          </div>
          <p className={styles.stepText} aria-live="polite">
            {step ? step.text : "Pick a path to trace it through the drawing."}
          </p>
          {/* Without scripting the paths still read as a list. */}
          <noscript>
            <ol className={styles.stepList}>
              {steps.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}.</strong> {item.text}
                </li>
              ))}
            </ol>
          </noscript>
        </div>
      )}
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
