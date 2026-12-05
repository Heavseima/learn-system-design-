import { useId } from "react";
import type { Breakdown } from "./model";
import { dollars } from "./model";
import styles from "./llm-cost.module.css";

/**
 * One request drawn twice on the same width: once by tokens, once by dollars.
 * The connectors show how a thin slice of tokens (output) can become a thick
 * slice of money. Kinds differ by fill pattern, never colour.
 */

export const KINDS = [
  { key: "prefix", label: "Stable prefix", pattern: "hatch" },
  { key: "context", label: "Retrieved context", pattern: "open" },
  { key: "input", label: "User input", pattern: "dots" },
  { key: "output", label: "Output", pattern: "solid" },
] as const;

const W = 720;
const L = 92; // label column
const R = W - 10;
const TOP = { y: 28, h: 36 };
const BOT = { y: 118, h: 36 };
const H = 184;
/** Width a 12px mono label needs, in viewBox units, with a little air. */
const fits = (text: string) => text.length * 7.4 + 8;

function segments(values: number[]) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  let x = L;
  return values.map((v) => {
    const w = ((R - L) * v) / total;
    const seg = { x, w };
    x += w;
    return seg;
  });
}

export function PatternSwatch({ pattern, id }: { pattern: (typeof KINDS)[number]["pattern"]; id: string }) {
  return (
    <svg className={styles.swatch} viewBox="0 0 24 14" width="24" height="14" aria-hidden="true">
      <SegmentRect pattern={pattern} id={id} x={0.75} y={0.75} w={22.5} h={12.5} />
    </svg>
  );
}

function SegmentRect({ pattern, id, x, y, w, h }: { pattern: (typeof KINDS)[number]["pattern"]; id: string; x: number; y: number; w: number; h: number }) {
  const fill = pattern === "hatch" ? `url(#${id}-hatch)` : pattern === "dots" ? `url(#${id}-dots)` : undefined;
  return <rect className={styles.segment} data-pattern={pattern} x={x} y={y} width={Math.max(0, w)} height={h} fill={fill} />;
}

export function Patterns({ id }: { id: string }) {
  return (
    <svg width="0" height="0" className={styles.defs} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={`${id}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect className={styles.patternGround} width="6" height="6" />
          <path className={styles.patternInk} d="M0 0 V6" />
        </pattern>
        <pattern id={`${id}-dots`} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect className={styles.patternGround} width="6" height="6" />
          <circle className={styles.patternDot} cx="3" cy="3" r="1.1" />
        </pattern>
      </defs>
    </svg>
  );
}

export function usePatternId() {
  return `p${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
}

export function TokenStrip({ id, tokens, money }: { id: string; tokens: Breakdown; money: Breakdown }) {
  const tokenValues = KINDS.map((k) => tokens[k.key]);
  const moneyValues = KINDS.map((k) => money[k.key]);
  const top = segments(tokenValues);
  const bot = segments(moneyValues);
  const totalTokens = tokenValues.reduce((a, b) => a + b, 0);
  const totalMoney = moneyValues.reduce((a, b) => a + b, 0);
  const share = (v: number, t: number) => (t > 0 ? `${Math.round((v / t) * 100)}%` : "0%");
  const label = `One model call. By tokens: ${KINDS.map((k, i) => `${k.label} ${share(tokenValues[i], totalTokens)}`).join(", ")}. By cost: ${KINDS.map((k, i) => `${k.label} ${share(moneyValues[i], totalMoney)}`).join(", ")}.`;

  return (
    <div className={styles.drawing} tabIndex={0} role="group" aria-label="Tokens against dollars drawing, scrolls sideways on narrow screens">
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <text className={styles.rowLabel} x={0} y={TOP.y + TOP.h / 2 + 4}>
          Tokens
        </text>
        <text className={styles.rowLabel} x={0} y={BOT.y + BOT.h / 2 + 4}>
          Dollars
        </text>
        {KINDS.map((k, i) => (
          <path
            key={`c${k.key}`}
            className={styles.connector}
            d={`M${top[i].x} ${TOP.y + TOP.h} L${bot[i].x} ${BOT.y} M${top[i].x + top[i].w} ${TOP.y + TOP.h} L${bot[i].x + bot[i].w} ${BOT.y}`}
          />
        ))}
        {KINDS.map((k, i) => (
          <g key={k.key}>
            <SegmentRect pattern={k.pattern} id={id} x={top[i].x} y={TOP.y} w={top[i].w} h={TOP.h} />
            <SegmentRect pattern={k.pattern} id={id} x={bot[i].x} y={BOT.y} w={bot[i].w} h={BOT.h} />
            {top[i].w > fits(`${Math.round(tokenValues[i]).toLocaleString("en-US")} tok`) && (
              <text className={styles.segLabel} x={top[i].x + 2} y={TOP.y - 8}>
                {`${Math.round(tokenValues[i]).toLocaleString("en-US")} tok`}
              </text>
            )}
            {/* Share and amount are two pieces of text with a gap, not one string joined by a separator. */}
            {bot[i].w > fits(`${share(moneyValues[i], totalMoney)}   ${dollars(moneyValues[i])}`) && (
              <text className={styles.segLabel} x={bot[i].x + 2} y={BOT.y + BOT.h + 18}>
                <tspan>{share(moneyValues[i], totalMoney)}</tspan>
                <tspan dx={12}>{dollars(moneyValues[i])}</tspan>
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
