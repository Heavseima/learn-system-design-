"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useSettled } from "@/lib/use-settled";
import { BarList, LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Button, Figure, Segmented, Select, Slider, Stat, Stats } from "@/components/ui";
import { ALGORITHMS, simulate, stateSize, traffic, WINDOWS, type Algorithm, type Decision, type Pattern, type RunResult } from "./model";
import styles from "./rate-limiter.module.css";

const PATTERNS: { value: Pattern; label: string }[] = [
  { value: "steady", label: "Steady" },
  { value: "burst", label: "Burst" },
  { value: "boundary", label: "Boundary" },
  { value: "random", label: "Random" },
];

const LEVEL_LABEL: Record<Algorithm, string> = {
  "token-bucket": "Tokens in the bucket",
  "leaky-bucket": "Requests waiting in the queue",
  "fixed-window": "Count in the current window",
  "sliding-log": "Timestamps in the log",
  "sliding-counter": "Weighted estimate",
};

const seconds = (ms: number) => `${+(ms / 1000).toFixed(2)} s`;

// Timeline geometry, in viewBox units.
const W = 720;
const X0 = 12;
const X1 = W - 12;
const BIN = 8;
const STEP = 7;
const MARK = 6;
const ROWS = 17;
const BAND_A = 150;
const BAND_B = 300;
const H = 330;

interface Bin {
  allowed: number;
  rejected: number;
}

function binDecisions(decisions: Decision[], horizon: number, key: "at" | "passAt", onlyAllowed: boolean): Bin[] {
  const count = Math.ceil((X1 - X0) / BIN);
  const bins: Bin[] = Array.from({ length: count }, () => ({ allowed: 0, rejected: 0 }));
  for (const d of decisions) {
    if (onlyAllowed && !d.allowed) continue;
    const t = d[key];
    if (t > horizon) continue;
    const b = Math.min(count - 1, Math.floor(((t / horizon) * (X1 - X0)) / BIN));
    if (d.allowed) bins[b].allowed++;
    else bins[b].rejected++;
  }
  return bins;
}

function Stack({ bins, baseline, showRejected }: { bins: Bin[]; baseline: number; showRejected: boolean }) {
  const marks: ReactNode[] = [];
  bins.forEach((bin, b) => {
    const x = X0 + b * BIN + (BIN - MARK) / 2;
    const total = bin.allowed + (showRejected ? bin.rejected : 0);
    const shown = Math.min(total, ROWS);
    for (let row = 0; row < shown; row++) {
      const y = baseline - (row + 1) * STEP;
      const allowed = row < bin.allowed;
      marks.push(
        allowed ? (
          <rect key={`${b}-${row}`} className={styles.allowed} x={x} y={y} width={MARK} height={MARK} />
        ) : (
          <rect key={`${b}-${row}`} className={styles.rejected} x={x + 0.5} y={y + 0.5} width={MARK - 1} height={MARK - 1} />
        ),
      );
    }
    if (total > ROWS) {
      marks.push(
        <text key={`${b}-more`} className={styles.overflow} x={x + MARK / 2} y={baseline - ROWS * STEP - 4} textAnchor="middle">
          +{total - ROWS}
        </text>,
      );
    }
  });
  return <>{marks}</>;
}

function Timeline({ run, windowMs, limit }: { run: RunResult; windowMs: number; limit: number }) {
  const horizon = WINDOWS * windowMs;
  const sx = (t: number) => X0 + (t / horizon) * (X1 - X0);
  const offered = useMemo(() => binDecisions(run.decisions, horizon, "at", false), [run, horizon]);
  const passed = useMemo(() => binDecisions(run.decisions, horizon, "passAt", true), [run, horizon]);
  const { count, start } = run.maxInWindow;
  const bracketEnd = Math.min(start + windowMs, horizon);
  const label = `Timeline of ${run.decisions.length} requests over ${seconds(horizon)}: ${run.allowed} allowed, ${run.rejected} rejected. The most reaching the backend in one ${seconds(windowMs)} interval is ${count}, from ${seconds(start)}, against a limit of ${limit}.`;

  return (
    <div className={styles.scroll} role="region" aria-label="Request timeline, scrolls sideways on narrow screens" tabIndex={0}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {Array.from({ length: WINDOWS + 1 }, (_, k) => (
          <g key={k}>
            <path className={styles.boundary} d={`M${sx(k * windowMs)} 14 V${BAND_B}`} />
            <text className={styles.tick} x={sx(k * windowMs)} y={H - 8} textAnchor={k === 0 ? "start" : k === WINDOWS ? "end" : "middle"}>
              {seconds(k * windowMs)}
            </text>
          </g>
        ))}
        <text className={styles.bandLabel} x={X0 + 4} y={12}>
          Requests as they arrive
        </text>
        <Stack bins={offered} baseline={BAND_A} showRejected />
        <path className={styles.baseline} d={`M${X0} ${BAND_A} H${X1}`} />
        <text className={styles.bandLabel} x={X0 + 4} y={BAND_A + 18}>
          Requests reaching the backend
        </text>
        <Stack bins={passed} baseline={BAND_B} showRejected={false} />
        <path className={styles.baseline} d={`M${X0} ${BAND_B} H${X1}`} />
        {count > 0 && (
          <g>
            <path className={styles.bracket} d={`M${sx(start)} ${BAND_B + 6} V${BAND_B + 10} H${sx(bracketEnd)} V${BAND_B + 6}`} />
          </g>
        )}
      </svg>
    </div>
  );
}

export default function RateLimiterLab() {
  const [algorithm, setAlgorithm] = useState<Algorithm>("fixed-window");
  const [pattern, setPattern] = useState<Pattern>("boundary");
  const [limit, setLimit] = useState(10);
  const [windowS, setWindowS] = useState(1);
  const [burst, setBurst] = useState(10);
  const [seed, setSeed] = useState(1);

  const windowMs = windowS * 1000;
  const usesBurst = algorithm === "token-bucket" || algorithm === "leaky-bucket";

  // The four simulations run once the sliders pause, not on every step of a drag.
  const sim = useSettled({ pattern, limit, windowMs, seed, burst });
  const arrivals = useMemo(() => traffic(sim.pattern, sim.limit, sim.windowMs, sim.seed), [sim.pattern, sim.limit, sim.windowMs, sim.seed]);
  const runs = useMemo(() => {
    const config = { limit: sim.limit, windowMs: sim.windowMs, burst: sim.burst };
    return Object.fromEntries(ALGORITHMS.map(({ value }) => [value, simulate(value, config, arrivals)])) as Record<Algorithm, RunResult>;
  }, [arrivals, sim.limit, sim.windowMs, sim.burst]);
  const run = runs[algorithm];
  const memory = stateSize(algorithm, limit);
  const name = ALGORITHMS.find((a) => a.value === algorithm)?.label ?? algorithm;

  const levelSeries = useMemo(() => [{ name: LEVEL_LABEL[algorithm], points: run.levels.map((p) => ({ x: p.t / 1000, y: p.level })), weight: "heavy" as const }], [run, algorithm]);

  return (
    <LabShell
      controls={
        <>
          <Select id="rl-algorithm" label="Limiter" value={algorithm} options={ALGORITHMS} onChange={setAlgorithm} />
          <Segmented name="rl-pattern" legend="Traffic" value={pattern} options={PATTERNS} onChange={setPattern} />
          <Slider id="rl-limit" label="Limit" value={limit} min={2} max={30} display={`${limit} req`} onChange={setLimit} />
          <Slider id="rl-window" label="Window" value={windowS} min={1} max={10} display={`${windowS} s`} hint={`Rate ${+(limit / windowS).toFixed(2)} req/s`} onChange={setWindowS} />
          <Slider
            id="rl-burst"
            label="Bucket capacity"
            value={burst}
            min={1}
            max={60}
            display={`${burst} ${algorithm === "leaky-bucket" ? "slots" : "tokens"}`}
            hint={usesBurst ? "Tokens for the token bucket, queue slots for the leaky bucket" : "Only the two bucket limiters use a capacity"}
            disabled={!usesBurst}
            onChange={setBurst}
          />
          <Button type="button" disabled={pattern !== "random"} onClick={() => setSeed((s) => s + 1)}>
            New random traffic
          </Button>
        </>
      }
      notice={[
        "Fixed window counter with Boundary traffic: all 20 requests get through inside 0.2 s, twice the limit. Switch to Sliding window log and the most in any window drops to 10.",
        "Token bucket with Burst traffic: the burst passes in a tall stack as long as tokens last. Switch to Leaky bucket: about as many requests get through, but they reach the backend spread out at the drain rate, and the longest added delay grows to almost a second.",
        "Token bucket with Burst traffic, raise Bucket capacity from 10 to 30: the most in one window goes from 15 to 25, every request offered in that second. The ceiling is capacity plus limit, 40 here. The capacity is the burst you are agreeing to accept.",
        "Sliding window counter with Boundary traffic: it admits only about one request after the boundary, because it assumes the previous window's requests were spread evenly. It keeps 24 bytes per client where the log keeps one timestamp per request.",
        "Random traffic, then New random traffic a few times: compare the bars. Two limiters never go over the limit in any window. The sliding log counts exactly; the leaky bucket, run here as a queue, sends one request every window / limit, so the price is delay instead of memory. The fixed window can reach twice the limit across a boundary, the sliding window counter goes over, by up to about half the limit, when the previous window's requests were bunched instead of even, and the token bucket goes over by design, up to capacity plus limit, while holding the same long-run rate.",
      ]}
      model={
        <>
          Illustrative model, not a benchmark: one client, one limiter on one node, no clock skew or shared store. Requests have no cost beyond being counted; a leaky bucket queue holds requests instead of rejecting them until its slots fill. A leaky bucket used as a meter, which rejects instead of queueing, is not shown: it admits a burst up to its depth and behaves like a token bucket of the same size. Four windows are simulated.
        </>
      }
    >
      <LiveRegion>
        <Stats>
          <Stat label="Allowed" value={run.allowed} unit="req" note={`of ${run.decisions.length} offered`} />
          <Stat label="Rejected" value={run.rejected} unit="req" />
          <Stat label={`Most in any ${windowS} s`} value={run.maxInWindow.count} unit="req" note={`limit ${limit}, ${(run.maxInWindow.count / limit).toFixed(1)}× the limit`} />
          <Stat label="Longest added delay" value={Math.round(run.maxDelay)} unit="ms" note={algorithm === "leaky-bucket" ? "time spent queued" : "this limiter never queues"} />
        </Stats>
      </LiveRegion>
      <Figure title={`${name}: each square is one request`} number="Fig. 1" grid caption="Filled squares were allowed, outlined squares were rejected. Dashed lines are window boundaries. The heavy bracket marks the window-long interval in which the most requests reached the backend.">
        <Timeline run={run} windowMs={windowMs} limit={limit} />
      </Figure>
      <LineChart
        title={`${LEVEL_LABEL[algorithm]} over time`}
        series={levelSeries}
        xLabel="Time (s)"
        yLabel={algorithm === "sliding-counter" ? "Estimated requests" : algorithm === "token-bucket" ? "Tokens" : "Requests"}
        xFormat={(x) => `${+x.toFixed(1)}`}
        thresholds={[usesBurst ? { y: burst, label: `capacity ${burst}` } : { y: limit, label: `limit ${limit}` }]}
      />
      <BarList
        title={`Most requests reaching the backend in any ${windowS} s, same traffic, every limiter`}
        items={ALGORITHMS.map(({ value, label }) => ({
          label,
          value: runs[value].maxInWindow.count,
          display: `${runs[value].maxInWindow.count} req`,
          strong: value === algorithm,
        }))}
        max={Math.max(limit * 2, ...ALGORITHMS.map(({ value }) => runs[value].maxInWindow.count))}
      />
      <p className={styles.memory}>
        State per client for the {name.toLowerCase()}: {memory.describe}, about {memory.bytes} bytes. A sliding window log at a limit of 1,000 requests per window holds up to 8,000 bytes per client; the sliding window counter holds 24 bytes at any limit, which is why large systems approximate with it.
      </p>
    </LabShell>
  );
}
