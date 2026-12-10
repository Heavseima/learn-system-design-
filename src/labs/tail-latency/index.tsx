"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useSettled } from "@/lib/use-settled";
import { LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Figure, Segmented, Select, Slider, Stat, Stats, table } from "@/components/ui";
import {
  callsFor,
  fanoutQuantile,
  fit,
  HEDGE_QUANTILE,
  hedgedFanoutQuantile,
  kOfNQuantile,
  quantile,
  quantileOf,
  simulate,
  slowShare,
  type Call,
  type HedgeAt,
  type TailConfig,
} from "./model";
import styles from "./tail-latency.module.css";

const HEDGES: { value: HedgeAt; label: string }[] = [
  { value: "p50", label: "p50 of one backend" },
  { value: "p90", label: "p90 of one backend" },
  { value: "p95", label: "p95 of one backend" },
  { value: "p99", label: "p99 of one backend" },
];

const ms = (value: number) => `${value >= 100 ? Math.round(value) : +value.toFixed(1)}`;
const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;

// Fan-out drawing geometry, viewBox units.
const W = 720;
const LX = 84;
const RX = 704;
const TOP = 52;

function FanOut({ calls, hedgeDelay, kth, k, label }: { calls: Call[]; hedgeDelay: number | null; kth: number | null; k: number; label: string }) {
  const n = calls.length;
  let critical = 0;
  calls.forEach((c, i) => {
    if (c.done > calls[critical].done) critical = i;
  });
  const end = calls[critical].done;
  const tmax = end * 1.12;
  const sx = (t: number) => LX + (Math.min(t, tmax) / tmax) * (RX - LX);
  const lane = Math.max(3, Math.min(18, 300 / n));
  const height = TOP + n * lane + 34;
  const axisY = TOP + n * lane + 6;
  const named = n <= 16;
  const events = [
    ...(hedgeDelay !== null ? [{ t: hedgeDelay, text: `hedges sent at ${ms(hedgeDelay)} ms`, y: 14 }] : []),
    ...(kth !== null ? [{ t: kth, text: `fastest ${k} answered, ${ms(kth)} ms`, y: 14 }] : []),
    { t: end, text: `request done, ${ms(end)} ms`, y: 30 },
  ];

  return (
    <div className={styles.scroll} role="region" aria-label="Fan-out drawing, scrolls sideways on narrow screens" tabIndex={0}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
        {events.map((e) => (
          <g key={e.text}>
            <path className={styles.event} d={`M${sx(e.t)} ${e.y + 4} V${axisY}`} />
            <text className={styles.eventLabel} x={sx(e.t) + (e.t > tmax * 0.7 ? -4 : 4)} y={e.y} textAnchor={e.t > tmax * 0.7 ? "end" : "start"}>
              {e.text}
            </text>
          </g>
        ))}
        {!named && (
          <text className={styles.name} x={4} y={TOP + 10}>
            {n} backends
          </text>
        )}
        {calls.map((c, i) => {
          const y = TOP + i * lane + lane / 2;
          const isCritical = i === critical;
          return (
            <g key={i}>
              {named && (
                <text className={styles.name} x={4} y={y + 4}>
                  Backend {i + 1}
                </text>
              )}
              <path className={styles.call} data-critical={isCritical && c.duplicate === null} d={`M${sx(0)} ${y} H${sx(c.first)}`} />
              {c.duplicate !== null && hedgeDelay !== null && (
                <path className={styles.duplicate} data-critical={isCritical} d={`M${sx(hedgeDelay)} ${y + Math.min(4, lane / 3)} H${sx(hedgeDelay + c.duplicate)}`} />
              )}
              {lane >= 6 && c.done <= tmax && <circle className={styles.end} cx={sx(c.done)} cy={y} r={Math.min(3, lane / 3)} />}
            </g>
          );
        })}
        <path className={styles.axis} d={`M${LX} ${axisY} H${RX}`} />
        {Array.from({ length: 5 }, (_, i) => (tmax * i) / 4).map((t, i) => (
          <text key={i} className={styles.tick} x={sx(t)} y={axisY + 16} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>
            {Math.round(t)} ms
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function TailLatencyLab() {
  const [p50, setP50] = useState(10);
  const [p99Setting, setP99] = useState(100);
  const [n, setN] = useState(40);
  const [hedging, setHedging] = useState<"off" | "on">("off");
  const [hedgeAt, setHedgeAt] = useState<HedgeAt>("p95");
  const [kSetting, setK] = useState(40);
  const [show, setShow] = useState<"p50" | "p99">("p99");

  const p99 = Math.max(p99Setting, p50 + 1);
  const k = Math.min(kSetting, n);
  const hedge = hedging === "on" ? hedgeAt : null;
  const config: TailConfig = useMemo(() => ({ p50, p99, n, hedge, k, seed: 1 }), [p50, p99, n, hedge, k]);
  // The simulation takes tens of milliseconds at large fan-out; let slider drags stay ahead of it.
  const deferred = useDeferredValue(useSettled(config));
  const run = useMemo(() => simulate(deferred), [deferred]);

  const dist = fit(p50, p99);
  const d = hedge ? quantileOf(dist, HEDGE_QUANTILE[hedge]) : null;
  const exactP99 = fanoutQuantile(dist, n, 0.99);
  const exactHedged = d !== null ? hedgedFanoutQuantile(dist, n, 0.99, d) : null;
  const exactK = kOfNQuantile(dist, n, k, 0.99);
  const share = slowShare(n);

  const drawnIndex = run.order[Math.max(0, Math.ceil((show === "p50" ? 0.5 : 0.99) * run.requests) - 1)];
  const calls = useMemo(() => callsFor(deferred, drawnIndex), [deferred, drawnIndex]);
  const kth = hedge === null && k < n ? [...calls.map((c) => c.first)].sort((a, b) => a - b)[k - 1] : null;

  const qs = [0.5, 0.99, 0.999];
  const rows = [
    { name: "One backend", values: qs.map((q) => quantile(run.single, q)) },
    { name: "One backend, exact", values: qs.map((q) => quantileOf(dist, q)), exact: true },
    { name: `Request, waits for all ${n}`, values: qs.map((q) => quantile(run.all, q)) },
    { name: `Request, waits for all ${n}, exact`, values: qs.map((q) => fanoutQuantile(dist, n, q)), exact: true },
    ...(run.hedged && d !== null
      ? [
          { name: `Request, hedged at ${hedgeAt}`, values: qs.map((q) => quantile(run.hedged!, q)) },
          { name: `Request, hedged at ${hedgeAt}, exact`, values: qs.map((q) => hedgedFanoutQuantile(dist, n, q, d)), exact: true },
        ]
      : []),
    ...(k < n
      ? [
          { name: `Request, fastest ${k} of ${n}`, values: qs.map((q) => quantile(run.kOfN, q)) },
          { name: `Request, fastest ${k} of ${n}, exact`, values: qs.map((q) => kOfNQuantile(dist, n, k, q)), exact: true },
        ]
      : []),
  ];

  const curve = useMemo(() => {
    const ns = Array.from({ length: 100 }, (_, i) => i + 1);
    const hd = hedge ? quantileOf(dist, HEDGE_QUANTILE[hedge]) : null;
    return [
      { name: "Request p99, waits for all", points: ns.map((x) => ({ x, y: fanoutQuantile(dist, x, 0.99) })), weight: "heavy" as const },
      { name: "Request p50, waits for all", points: ns.map((x) => ({ x, y: fanoutQuantile(dist, x, 0.5) })), style: "dotted" as const },
      ...(hd !== null ? [{ name: `Request p99, hedged at ${hedge}`, points: ns.map((x) => ({ x, y: hedgedFanoutQuantile(dist, x, 0.99, hd) })), style: "dashed" as const }] : []),
    ];
    // dist is derived from p50 and p99.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p50, p99, hedge]);

  const drawnLatency = calls.reduce((m, c) => Math.max(m, c.done), 0);
  const label = `One request at the ${show} of ${run.requests} simulated, fanned out to ${n} backends${hedge ? ` with hedging at the backend ${hedge}` : ""}. It finished at ${ms(drawnLatency)} ms, set by its slowest call; a single backend's p99 is ${ms(p99)} ms.`;

  return (
    <LabShell
      controls={
        <>
          <Slider id="tail-p50" label="Backend p50" value={p50} min={1} max={100} display={`${p50} ms`} onChange={setP50} />
          <Slider id="tail-p99" label="Backend p99" value={p99} min={2} max={1000} step={1} display={`${p99} ms`} hint={`p99.9 then ${ms(quantileOf(dist, 0.999))} ms on the fitted lognormal`} onChange={setP99} />
          <Slider id="tail-n" label="Fan-out, N" value={n} min={1} max={100} display={`${n} backends`} onChange={setN} />
          <Slider id="tail-k" label="Wait for the fastest K" value={k} min={1} max={n} display={`${k} of ${n}`} hint={k === n ? "Waiting for every reply" : "The rest are ignored, so the answer is partial"} onChange={setK} />
          <Segmented name="tail-hedge" legend="Hedged requests" value={hedging} options={[{ value: "off", label: "Off" }, { value: "on", label: "On" }]} onChange={setHedging} />
          {hedging === "on" && <Select id="tail-hedge-at" label="Send the duplicate after" value={hedgeAt} options={HEDGES} onChange={setHedgeAt} />}
          <Segmented name="tail-show" legend="Draw one request at" value={show} options={[{ value: "p50", label: "Median" }, { value: "p99", label: "p99" }]} onChange={setShow} />
        </>
      }
      notice={[
        "Set N to 1: the request p99 is the backend's 100 ms. Slide N to 100: the request p99 climbs to about 396 ms and even the median request takes about 114 ms, slower than 99% of single calls.",
        "Watch the slow-call share at N 100: about 63% of requests include at least one call slower than the backend's p99. Rare per call is common per request.",
        "Turn hedging on at p95 with N 40: the request p99 falls from about 313 ms to about 112 ms for about 5% more backend calls. In the drawing, dashed lines are duplicates sent for calls that had not answered by the hedge delay; where a duplicate ends first, it rescued a slow call, and where the original still ends first, the duplicate was wasted.",
        "Move the hedge to p50: 50% more calls buys only a further drop to about 89 ms. Move it to p99: 1% more calls and the p99 is still about 143 ms. A late hedge is cheap and catches most of the tail, which is the trade The Tail at Scale describes.",
        "With hedging off, set Wait for the fastest K to 38 of 40: ignoring the two slowest replies pulls the p99 from about 313 ms to about 96 ms. That only works when a partial answer is acceptable, as in search.",
      ]}
      model={
        <>
          Illustrative model, not a benchmark. Every backend call is an independent draw from one lognormal fitted to the p50 and p99 you set; real tails are often heavier and correlated (a garbage collection pause hits many requests at once). Duplicates are never cancelled and add no load to the backends. Framing after Dean and Barroso, The Tail at Scale (2013); every number here is this simulation&apos;s own.
        </>
      }
    >
      <LiveRegion>
        <Stats>
          <Stat label="Request p99" value={ms(quantile(run.all, 0.99))} unit="ms" note={`exact ${ms(exactP99)} ms; one backend ${ms(p99)} ms`} />
          <Stat label="With a slow call" value={pct(run.slowShare)} note={`1 − 0.99^${n} = ${pct(share)}`} />
          <Stat
            label="Hedged p99"
            value={run.hedged ? ms(quantile(run.hedged, 0.99)) : "Off"}
            unit={run.hedged ? "ms" : undefined}
            note={run.hedged && exactHedged !== null ? `exact ${ms(exactHedged)} ms, +${pct(run.extraLoad)} calls` : "turn hedging on to compare"}
          />
          <Stat label={`Fastest ${k} of ${n}, p99`} value={ms(quantile(run.kOfN, 0.99))} unit="ms" note={`exact ${ms(exactK)} ms`} />
        </Stats>
      </LiveRegion>
      <Figure
        title={`One request at the ${show === "p50" ? "median" : "p99"}, fanned out to ${n} backend${n > 1 ? "s" : ""}`}
        number="Fig. 1"
        grid
        caption="Each line is one backend call, from sent to answered; the heavy line is the slowest call, which sets the response time. Dashed lines are hedged duplicates, sent when a call has not answered by the hedge delay; the call takes whichever reply comes first."
      >
        <FanOut calls={calls} hedgeDelay={d} kth={kth} k={k} label={label} />
      </Figure>
      <section className={styles.section} aria-labelledby="tail-table">
        <h3 id="tail-table" className={styles.sectionTitle}>
          Percentiles over {run.requests.toLocaleString("en-US")} simulated requests, each beside the exact value for the fitted lognormal
        </h3>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Latency</th>
                <th scope="col" className={table.num}>
                  p50
                </th>
                <th scope="col" className={table.num}>
                  p99
                </th>
                <th scope="col" className={table.num}>
                  p99.9
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name}>
                  <td className={row.exact ? styles.exactRow : undefined}>{row.name}</td>
                  {row.values.map((value, i) => (
                    <td key={i} className={table.num}>
                      {ms(value)} ms
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className={styles.formula}>
        Requests that include at least one call slower than the backend&apos;s p99: <span className={styles.mono}>1 − 0.99^N = 1 − 0.99^{n} = {share.toFixed(3)}</span>. Simulated: <span className={styles.mono}>{run.slowShare.toFixed(3)}</span>. A request that waits for all N is as slow as the slowest of N, so its p-th percentile is the backend&apos;s <span className={styles.mono}>p^(1/N)</span> percentile.
        {d !== null && (
          <>
            {" "}
            Hedging sends a duplicate once a call has waited {ms(d)} ms, the backend&apos;s {hedgeAt}, so <span className={styles.mono}>1 − {HEDGE_QUANTILE[hedgeAt]} = {pct(1 - HEDGE_QUANTILE[hedgeAt], 0)}</span> of calls are duplicated; simulated {pct(run.extraLoad, 2)} extra calls.
          </>
        )}
      </p>
      <LineChart
        title="Request latency against fan-out, exact for the fitted lognormal"
        series={curve}
        xLabel="Fan-out, N backends"
        yLabel="Latency (ms)"
        xFormat={(x) => `${Math.round(x)}`}
        thresholds={[{ y: p99, label: `one backend p99, ${ms(p99)} ms` }]}
        markers={[{ x: n, label: `N = ${n}` }]}
      />
    </LabShell>
  );
}
