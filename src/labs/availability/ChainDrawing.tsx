import type { Component } from "./model";
import { formatPercent } from "./model";
import styles from "./availability.module.css";

/**
 * The chain drawn as reliability blocks: each component is a stack of
 * replicas between two rails (parallel), and the stacks sit on one wire
 * (series). A dashed diamond is the failover element every request passes.
 * The weakest block is filled; everything else is outlined.
 */

const BW = 136; // block width
const GAP = 30; // wire between blocks
const PAD = 56; // room for the terminals
const BOX_H = 30;
const BOX_GAP = 8;
const MAX_DRAWN = 4;
const TOP = 46; // room for the name above the stack
const BOTTOM = 64; // room for the figures below

const truncate = (text: string, max = 17) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function ChainDrawing({ components, blocks, weakest }: { components: Component[]; blocks: number[]; weakest: number }) {
  const rows = Math.max(1, ...components.map((c) => Math.min(c.replicas, MAX_DRAWN)));
  const stackH = rows * BOX_H + (rows - 1) * BOX_GAP;
  const H = TOP + stackH + BOTTOM;
  const W = PAD * 2 + Math.max(1, components.length) * BW + Math.max(0, components.length - 1) * GAP;
  const mid = TOP + stackH / 2;
  const x0 = (i: number) => PAD + i * (BW + GAP);

  const label =
    components.length === 0
      ? "An empty chain."
      : `Dependency chain in series: ${components
          .map((c, i) => `${c.name}, ${c.replicas} replica${c.replicas === 1 ? "" : "s"} at ${formatPercent(c.availability)}%${c.failover !== null && c.replicas > 1 ? ` behind a ${formatPercent(c.failover)}% failover` : ""}, block ${formatPercent(blocks[i])}%${i === weakest ? ", the weakest" : ""}`)
          .join("; then ")}.`;

  return (
    <div className={styles.drawing} tabIndex={0} role="group" aria-label="Dependency chain drawing, scrolls sideways on narrow screens">
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} style={{ minWidth: `${Math.round(W * 0.72)}px` }} role="img" aria-label={label}>
        {/* Terminals and the main wire */}
        <circle className={styles.terminal} cx={PAD - 34} cy={mid} r={5} />
        <text className={styles.small} x={PAD - 34} y={mid - 12} textAnchor="middle">
          In
        </text>
        <circle className={styles.terminal} cx={W - PAD + 34} cy={mid} r={5} />
        <text className={styles.small} x={W - PAD + 34} y={mid - 12} textAnchor="middle">
          Out
        </text>
        <path className={styles.wire} d={`M${PAD - 29} ${mid} H${PAD}`} />
        <path className={styles.wire} d={`M${W - PAD} ${mid} H${W - PAD + 29}`} />
        {components.map((c, i) => {
          const x = x0(i);
          const weak = i === weakest;
          const hasFailover = c.failover !== null && c.replicas > 1;
          const drawn = c.replicas > MAX_DRAWN ? MAX_DRAWN - 1 : c.replicas;
          const extra = c.replicas - drawn;
          const slots = drawn + (extra > 0 ? 1 : 0);
          const h = slots * BOX_H + (slots - 1) * BOX_GAP;
          const top = mid - h / 2;
          const railL = x + (hasFailover ? 40 : 12);
          const railR = x + BW - 12;
          const boxL = railL + 10;
          const boxR = railR - 10;
          const centres = Array.from({ length: slots }, (_, k) => top + k * (BOX_H + BOX_GAP) + BOX_H / 2);
          return (
            <g key={c.id}>
              {i > 0 && <path className={styles.wire} d={`M${x - GAP} ${mid} H${x}`} />}
              <text className={styles.name} x={x + BW / 2} y={TOP - 26} textAnchor="middle">
                {truncate(c.name)}
              </text>
              <text className={styles.small} x={x + BW / 2} y={TOP - 10} textAnchor="middle">
                {c.replicas === 1 ? "1 replica" : `${c.replicas} in parallel`}
              </text>
              {hasFailover ? (
                <>
                  <path className={styles.wire} d={`M${x} ${mid} H${x + 8}`} />
                  <path className={styles.diamond} d={`M${x + 8} ${mid} L${x + 18} ${mid - 10} L${x + 28} ${mid} L${x + 18} ${mid + 10} Z`} />
                  <path className={styles.wire} d={`M${x + 28} ${mid} H${railL}`} />
                </>
              ) : (
                <path className={styles.wire} d={`M${x} ${mid} H${railL}`} />
              )}
              <path className={styles.wire} d={`M${railR} ${mid} H${x + BW}`} />
              {slots > 1 && (
                <>
                  <path className={styles.rail} d={`M${railL} ${centres[0]} V${centres[slots - 1]}`} />
                  <path className={styles.rail} d={`M${railR} ${centres[0]} V${centres[slots - 1]}`} />
                </>
              )}
              {centres.map((cy, k) => {
                const isMore = extra > 0 && k === slots - 1;
                return (
                  <g key={k}>
                    <path className={styles.wire} d={`M${railL} ${cy} H${boxL} M${boxR} ${cy} H${railR}`} />
                    <rect className={styles.box} data-weak={weak && !isMore} x={boxL} y={cy - BOX_H / 2} width={boxR - boxL} height={BOX_H} />
                    <text className={styles.boxText} data-weak={weak && !isMore} x={(boxL + boxR) / 2} y={cy + 4} textAnchor="middle">
                      {isMore ? `+${extra} more` : `${formatPercent(c.availability)}%`}
                    </text>
                  </g>
                );
              })}
              <text className={styles.figure} x={x + BW / 2} y={TOP + stackH + 20} textAnchor="middle">
                {`${formatPercent(blocks[i])}%`}
              </text>
              {hasFailover && (
                <text className={styles.small} x={x + BW / 2} y={TOP + stackH + 37} textAnchor="middle">
                  {`failover ${formatPercent(c.failover as number)}%`}
                </text>
              )}
              {weak && (
                <text className={styles.weakTag} x={x + BW / 2} y={TOP + stackH + 55} textAnchor="middle">
                  Weakest block
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
