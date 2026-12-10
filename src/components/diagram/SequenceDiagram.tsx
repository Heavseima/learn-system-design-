import { useId } from "react";
import type { SequenceDiagramProps } from "./types";
import styles from "./diagram.module.css";

const COL = 176;
const PAD = 24;
const HEAD_H = 40;
const ROW = 46;

/** A message sequence between participants, top to bottom in time. Static SVG. */
export function SequenceDiagram({ title, actors, messages, caption }: SequenceDiagramProps) {
  const uid = useId();
  const width = PAD * 2 + actors.length * COL;
  const top = PAD + HEAD_H;
  const height = top + messages.length * ROW + PAD + 12;
  const x = (actor: string) => PAD + Math.max(0, actors.indexOf(actor)) * COL + COL / 2;
  const solid = `${uid}-solid`;
  const open = `${uid}-open`;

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
          aria-label={`${title}. Participants: ${actors.join(", ")}.`}
        >
          <defs>
            <marker id={solid} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
              <path className={styles.arrowHead} d="M0 1 L10 5 L0 9 Z" />
            </marker>
            <marker id={open} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto">
              <path className={styles.arrowOpen} d="M0 1 L10 5 L0 9" />
            </marker>
          </defs>

          {actors.map((actor) => (
            <g key={actor} className={styles.node}>
              <path className={styles.lifeline} d={`M${x(actor)} ${top} V${height - PAD}`} />
              <rect x={x(actor) - 70} y={PAD} width={140} height={HEAD_H} />
              <text className={styles.nodeLabel} x={x(actor)} y={PAD + HEAD_H / 2 + 5} textAnchor="middle">
                {actor}
              </text>
            </g>
          ))}

          {messages.map((message, i) => {
            const y = top + (i + 1) * ROW - 8;
            if ("note" in message) {
              return (
                <g key={i}>
                  <rect className={styles.edgeLabelBg} x={PAD + 8} y={y - 14} width={width - PAD * 2 - 16} height={22} />
                  <text className={styles.seqNote} x={width / 2} y={y + 2} textAnchor="middle">
                    {message.note}
                  </text>
                </g>
              );
            }
            const from = x(message.from);
            const to = x(message.to);
            const kind = message.kind ?? "call";
            const dashed = kind === "reply" ? styles.dashed : undefined;
            if (message.from === message.to) {
              return (
                <g key={i} className={styles.edge}>
                  <path d={`M${from} ${y - 12} H${from + 34} V${y + 4} H${from + 2}`} markerEnd={`url(#${solid})`} />
                  <text className={styles.edgeLabel} x={from + 42} y={y}>
                    {message.label}
                  </text>
                </g>
              );
            }
            const dir = Math.sign(to - from);
            const end = kind === "fail" ? to - dir * 14 : to - dir * 2;
            return (
              <g key={i} className={styles.edge} data-kind={kind}>
                <path className={dashed} d={`M${from} ${y} H${end}`} markerEnd={kind === "fail" ? undefined : `url(#${kind === "async" ? open : solid})`} />
                {kind === "fail" && <path className={styles.cross} d={`M${end - 5} ${y - 5} L${end + 5} ${y + 5} M${end - 5} ${y + 5} L${end + 5} ${y - 5}`} />}
                <text className={styles.edgeLabel} x={(from + to) / 2} y={y - 7} textAnchor="middle">
                  {message.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
