"use client";

import { useRef, type CSSProperties } from "react";
import { useScrollFocus } from "@/lib/use-scroll-focus";
import styles from "./lab.module.css";

/**
 * Chart primitives for labs. Series take the chart palette in order and keep a
 * line style as a second cue. Pure render: pass data, get SVG.
 */

export interface Series {
  name: string;
  points: { x: number; y: number }[];
  style?: "solid" | "dashed" | "dotted";
  /** "heavy" for the one series the chart argues from. */
  weight?: "normal" | "heavy";
}

export interface LineChartProps {
  /** Read by screen readers and shown above the chart. */
  title: string;
  series: Series[];
  xLabel: string;
  yLabel: string;
  xFormat?: (value: number) => string;
  yFormat?: (value: number) => string;
  /** Fix the y range; defaults to 0 up to the data maximum. */
  yMax?: number;
  /** Vertical reference lines, e.g. a limit or the current setting. */
  markers?: { x: number; label: string }[];
  /** Horizontal reference lines, e.g. an SLO. */
  thresholds?: { y: number; label: string }[];
}

const W = 720;
const H = 300;
const M = { top: 16, right: 20, bottom: 44, left: 60 };

function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  // The last tick is the first one at or above the maximum, so no data is clipped at the top.
  for (let value = 0; ticks.length === 0 || ticks[ticks.length - 1] < max - step * 1e-9; value += step) ticks.push(Number(value.toPrecision(12)));
  return ticks;
}

const compact = (value: number) =>
  Math.abs(value) >= 1e9 ? `${+(value / 1e9).toFixed(1)}B` : Math.abs(value) >= 1e6 ? `${+(value / 1e6).toFixed(1)}M` : Math.abs(value) >= 1e3 ? `${+(value / 1e3).toFixed(1)}k` : `${+value.toFixed(2)}`;

export function LineChart({ title, series, xLabel, yLabel, xFormat = compact, yFormat = compact, yMax, markers = [], thresholds = [] }: LineChartProps) {
  const all = series.flatMap((s) => s.points);
  const xMin = Math.min(...all.map((p) => p.x), 0);
  const xMax = Math.max(...all.map((p) => p.x), 1);
  const dataMax = Math.max(...all.map((p) => p.y), ...thresholds.map((t) => t.y), 0);
  const yTicks = niceTicks(yMax ?? (dataMax || 1));
  const top = yMax ?? yTicks[yTicks.length - 1];
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;
  const sx = (x: number) => M.left + ((x - xMin) / (xMax - xMin || 1)) * innerW;
  const sy = (y: number) => M.top + innerH - (Math.min(y, top) / (top || 1)) * innerH;
  const xTicks = Array.from({ length: 5 }, (_, i) => xMin + ((xMax - xMin) * i) / 4);
  const scroller = useRef<HTMLDivElement>(null);
  useScrollFocus(scroller);

  return (
    <div className={styles.chart}>
      <p className={styles.chartTitle}>{title}</p>
      {/* Below its minimum width the chart scrolls in this box instead of shrinking its text past legibility. */}
      <div className={styles.chartScroll} ref={scroller} role="group" aria-label={title}>
      <svg className={styles.chartSvg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}. ${yLabel} against ${xLabel}. Series: ${series.map((s) => s.name).join(", ")}.`}>
        {yTicks.map((tick) => (
          <g key={`y${tick}`}>
            <path className={styles.gridLine} d={`M${M.left} ${sy(tick)} H${W - M.right}`} />
            <text className={styles.tick} x={M.left - 8} y={sy(tick) + 4} textAnchor="end">
              {yFormat(tick)}
            </text>
          </g>
        ))}
        {xTicks.map((tick) => (
          <text key={`x${tick}`} className={styles.tick} x={sx(tick)} y={H - M.bottom + 18} textAnchor="middle">
            {xFormat(tick)}
          </text>
        ))}
        <path className={styles.axis} d={`M${M.left} ${M.top} V${H - M.bottom} H${W - M.right}`} />
        <text className={styles.axisLabel} x={M.left + innerW / 2} y={H - 6} textAnchor="middle">
          {xLabel}
        </text>
        <text className={styles.axisLabel} x={14} y={M.top + innerH / 2} textAnchor="middle" transform={`rotate(-90 14 ${M.top + innerH / 2})`}>
          {yLabel}
        </text>
        {thresholds.map((threshold) => (
          <g key={threshold.label}>
            <path className={styles.reference} d={`M${M.left} ${sy(threshold.y)} H${W - M.right}`} />
            <text className={styles.referenceLabel} x={W - M.right - 4} y={sy(threshold.y) - 5} textAnchor="end">
              {threshold.label}
            </text>
          </g>
        ))}
        {markers.map((marker) => {
          // A marker near the right edge puts its label on its left, so the label is not cut off by the frame.
          const flip = sx(marker.x) > M.left + innerW * 0.8;
          return (
            <g key={marker.label}>
              <path className={styles.reference} d={`M${sx(marker.x)} ${M.top} V${H - M.bottom}`} />
              <text className={styles.referenceLabel} x={sx(marker.x) + (flip ? -5 : 5)} y={M.top + 10} textAnchor={flip ? "end" : "start"}>
                {marker.label}
              </text>
            </g>
          );
        })}
        {series.map((s, i) => (
          <path
            key={s.name}
            className={styles.line}
            data-series={i + 1}
            data-style={s.style ?? "solid"}
            data-weight={s.weight ?? "normal"}
            d={s.points.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(" ")}
          />
        ))}
      </svg>
      </div>
      {series.length > 1 && (
        <ul className={styles.legend}>
          {series.map((s, i) => (
            <li key={s.name}>
              <svg viewBox="0 0 28 8" width="28" height="8" aria-hidden="true">
                <path className={styles.line} data-series={i + 1} data-style={s.style ?? "solid"} data-weight={s.weight ?? "normal"} d="M0 4 H28" />
              </svg>
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface BarItem {
  label: string;
  value: number;
  /** Text shown at the end of the bar; defaults to the value. */
  display?: string;
  /** Draw this bar filled; the rest are outlined. Use for the row that matters. */
  strong?: boolean;
}

/** Horizontal bars for comparing a handful of quantities. */
export function BarList({ title, items, max }: { title: string; items: BarItem[]; max?: number }) {
  const top = max ?? Math.max(...items.map((item) => item.value), 1);
  return (
    <div className={styles.chart}>
      <p className={styles.chartTitle}>{title}</p>
      <dl className={styles.bars}>
        {items.map((item) => (
          <div key={item.label} className={styles.barRow}>
            <dt>{item.label}</dt>
            <dd>
              <span className={styles.barTrack}>
                <span className={styles.bar} data-strong={item.strong ?? false} style={{ "--v": Math.max(0, Math.min(1, item.value / top)) } as CSSProperties} />
              </span>
              <span className={styles.barValue}>{item.display ?? compact(item.value)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
