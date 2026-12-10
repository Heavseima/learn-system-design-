"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useSettled } from "@/lib/use-settled";
import { LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Figure, Segmented, Slider, Stat, Stats } from "@/components/ui";
import { arrivalsInWindow, averageLatency, DEFAULTS, idealHitRatio, POLICIES, rankBins, runAll, stampede, type CacheInputs, type Outcome, type Policy, type RankBin, type StampedeInputs } from "./model";
import styles from "./cache.module.css";

const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const grouped = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const rank = (r: number) => (r >= 1000 ? `${+(r / 1000).toFixed(1)}K` : String(r));
const policyLabel = (p: Policy) => POLICIES.find((x) => x.value === p)!.label;
const STYLE: Record<Policy, "solid" | "dashed" | "dotted"> = { lru: "solid", lfu: "dashed", fifo: "dotted" };

const W = 720;

function Holdings({ bins, policy, capacity }: { bins: RankBin[]; policy: Policy; capacity: number }) {
  const left = 44;
  const right = 12;
  const colW = (W - left - right) / bins.length;
  const demandTop = 28;
  const demandH = 70;
  const heldTop = 128;
  const heldH = 60;
  const maxDemand = Math.max(...bins.map((b) => b.demand), 1e-9);
  const labelled = new Set<number>();
  const marks = [1, 10, 100, 1000, 10000, 100000];
  const heldHead = bins.filter((b) => b.to <= capacity).reduce((a, b) => a + b.cached * (b.to - b.from + 1), 0);
  const headSize = bins.filter((b) => b.to <= capacity).reduce((a, b) => a + (b.to - b.from + 1), 0);

  return (
    <div className={styles.scroll} tabIndex={0} role="group" aria-label="Cache contents drawing, scrolls sideways on narrow screens">
      <svg
        className={styles.drawing}
        viewBox={`0 0 ${W} 230`}
        role="img"
        aria-label={`Keys ranked by popularity on a log scale. Top: share of reads per group of ranks. Bottom: share of each group held by ${policyLabel(policy)} at the end of the run. ${headSize ? `${grouped(heldHead)} of the ${grouped(headSize)} most popular keys are held.` : ""}`}
      >
        <text className={styles.title} x={left} y={16}>
          Share of reads
        </text>
        <text className={styles.title} x={left} y={heldTop - 10}>
          Share of keys held by {policyLabel(policy)}
        </text>
        <rect className={styles.frame} x={left} y={heldTop} width={W - left - right} height={heldH} />
        {bins.map((b, i) => {
          const x = left + i * colW;
          const dh = (b.demand / maxDemand) * demandH;
          const show = marks.find((m) => m >= b.from && m <= b.to && !labelled.has(m));
          if (show) labelled.add(show);
          return (
            <g key={b.from}>
              <rect className={styles.demand} x={x + 1} y={demandTop + demandH - dh} width={colW - 2} height={Math.max(dh, 0.5)} />
              <rect className={styles.held} x={x + 1} y={heldTop + heldH * (1 - b.cached)} width={colW - 2} height={heldH * b.cached} />
              {show !== undefined && (
                <>
                  <path className={styles.axis} d={`M${x + 1} ${heldTop + heldH} v6`} />
                  <text className={styles.num} x={x + 1} y={heldTop + heldH + 20} textAnchor="start">
                    {rank(show)}
                  </text>
                </>
              )}
            </g>
          );
        })}
        <path className={styles.axis} d={`M${left} ${demandTop + demandH} H${W - right}`} />
        <text className={styles.num} x={left - 6} y={heldTop + 10} textAnchor="end">
          100%
        </text>
        <text className={styles.num} x={left - 6} y={heldTop + heldH} textAnchor="end">
          0%
        </text>
        <text className={styles.label} x={W - right} y={226} textAnchor="end">
          Popularity rank, most popular on the left (log scale)
        </text>
      </svg>
    </div>
  );
}

const KIND_H: Record<Outcome, number> = { rebuild: 34, wait: 22, stale: 12, hit: 6 };
const ROWS: { strategy: "none" | "coalesce" | "swr"; label: string }[] = [
  { strategy: "none", label: "No protection" },
  { strategy: "coalesce", label: "Request coalescing" },
  { strategy: "swr", label: "Stale while revalidate" },
];

function Timeline({ inputs, results }: { inputs: StampedeInputs; results: ReturnType<typeof stampede>[] }) {
  const left = 12;
  const right = 12;
  const rowH = 76;
  const total = results[0].outcomes.length;
  const every = Math.max(1, Math.ceil(total / 240));
  const horizonMs = inputs.rebuildMs * 1.5;
  const sx = (ms: number) => left + (ms / horizonMs) * (W - left - right);
  const height = ROWS.length * rowH + 28;
  return (
    <div className={styles.scroll} tabIndex={0} role="group" aria-label="Stampede timeline, scrolls sideways on narrow screens">
      <svg
        className={styles.drawing}
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={`Reads of one hot key after it expires, over ${horizonMs} ms. ${results.map((r, i) => `${ROWS[i].label}: ${r.rebuilds} rebuilds, ${r.waited} reads wait, ${r.stale} served stale`).join(". ")}.`}
      >
        {ROWS.map((row, ri) => {
          const base = ri * rowH + 60;
          const r = results[ri];
          return (
            <g key={row.strategy}>
              <text className={styles.title} x={left} y={base - 40}>
                {row.label}: {grouped(r.rebuilds)} {r.rebuilds === 1 ? "rebuild" : "rebuilds"}
              </text>
              <path className={styles.axis} d={`M${left} ${base} H${W - right}`} />
              {r.outcomes.map((o, k) =>
                k % every === 0 ? <path key={k} className={styles.tick} data-kind={o} d={`M${sx((k * 1000) / inputs.readsPerSec).toFixed(1)} ${base} v-${KIND_H[o]}`} /> : null,
              )}
            </g>
          );
        })}
        <path className={styles.done} d={`M${sx(inputs.rebuildMs)} 14 V${ROWS.length * rowH + 8}`} />
        <text className={styles.label} x={sx(inputs.rebuildMs) + 6} y={height - 8}>
          First rebuild lands, {inputs.rebuildMs} ms
        </text>
        <text className={styles.num} x={left} y={height - 8}>
          0 ms
        </text>
        {every > 1 && (
          <text className={styles.label} x={W - right} y={20} textAnchor="end">
            1 tick = {every} reads
          </text>
        )}
      </svg>
    </div>
  );
}

const TICK_LEGEND: { kind: Outcome; label: string }[] = [
  { kind: "rebuild", label: "Starts a rebuild" },
  { kind: "wait", label: "Waits for one" },
  { kind: "stale", label: "Served the old value" },
  { kind: "hit", label: "Hit" },
];

export default function CacheLab() {
  const [inputs, setInputs] = useState<CacheInputs>(DEFAULTS);
  const set = <K extends keyof CacheInputs>(key: K) => (value: CacheInputs[K]) => setInputs((prev) => ({ ...prev, [key]: value }));
  const [storm, setStorm] = useState<StampedeInputs>({ readsPerSec: 2000, rebuildMs: 200, instances: 8 });

  const sim = useDeferredValue(useSettled(inputs));
  const results = useMemo(() => runAll(sim), [sim]);
  const ideal = useMemo(() => idealHitRatio(sim.keys, sim.skew, sim.capacity), [sim.keys, sim.skew, sim.capacity]);
  const current = results.find((r) => r.policy === sim.policy)!;
  const bins = useMemo(() => rankBins(sim.keys, sim.skew, current.contents), [sim.keys, sim.skew, current.contents]);
  const h = current.steady;
  const latency = averageLatency(h, sim.tCacheMs, sim.tDbMs);
  const series = useMemo(
    () => results.map((r) => ({ name: policyLabel(r.policy), points: r.series, style: STYLE[r.policy], weight: r.policy === sim.policy ? ("heavy" as const) : ("normal" as const) })),
    [results, sim.policy],
  );

  const stormResults = useMemo(() => ROWS.map((row) => stampede(row.strategy, storm)), [storm]);
  const windowReads = arrivalsInWindow(storm);

  const controls = (
    <>
      <Segmented name="cache-policy" legend="Eviction policy" value={inputs.policy} options={POLICIES} onChange={set("policy")} />
      <Slider id="cache-size" label="Cache size" value={inputs.capacity} min={10} max={5000} step={10} display={`${grouped(inputs.capacity)} entries`} hint={`${pct(inputs.capacity / inputs.keys)} of the key space`} onChange={set("capacity")} />
      <Slider id="cache-ttl" label="Time to live" value={inputs.ttlS} min={0} max={60} display={inputs.ttlS === 0 ? "none" : `${inputs.ttlS} s`} hint={`Reads arrive at ${inputs.rate} a second for ${inputs.requests / inputs.rate} s`} onChange={set("ttlS")} />
      <Slider id="cache-skew" label="Workload skew (Zipf s)" value={inputs.skew} min={0} max={1.5} step={0.05} display={inputs.skew.toFixed(2)} hint="0 is uniform; 1 makes key 1 twice as popular as key 2" onChange={set("skew")} />
      <Slider id="cache-keys" label="Key space" value={inputs.keys} min={1000} max={50000} step={1000} display={`${grouped(inputs.keys)} keys`} onChange={set("keys")} />
      <Slider id="cache-tc" label="Cache latency" value={inputs.tCacheMs} min={0.1} max={5} step={0.1} display={`${inputs.tCacheMs.toFixed(1)} ms`} onChange={set("tCacheMs")} />
      <Slider id="cache-tdb" label="Database latency" value={inputs.tDbMs} min={1} max={200} display={`${inputs.tDbMs} ms`} onChange={set("tDbMs")} />
      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Stampede on one hot key</h3>
        <Slider id="storm-r" label="Reads of the hot key" value={storm.readsPerSec} min={100} max={5000} step={100} display={`${grouped(storm.readsPerSec)} req/s`} onChange={(v) => setStorm((s) => ({ ...s, readsPerSec: v }))} />
        <Slider id="storm-t" label="Time to rebuild" value={storm.rebuildMs} min={20} max={1000} step={10} display={`${storm.rebuildMs} ms`} onChange={(v) => setStorm((s) => ({ ...s, rebuildMs: v }))} />
        <Slider id="storm-i" label="Application instances" value={storm.instances} min={1} max={32} display={`${storm.instances}`} hint="Coalescing happens inside each instance" onChange={(v) => setStorm((s) => ({ ...s, instances: v }))} />
      </div>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Start as loaded: LRU with 500 entries, 5% of 10,000 keys. It settles near 59% hits. Switch the drawing to LFU: it holds almost exactly the most popular keys and reaches about 66%, close to the 69% ceiling of holding the top 500.",
        "Lower the skew to 0.7. The same cache now hits only about 23%, because reads spread into the tail; raise it to 1.2 and hits pass 80% without adding a byte.",
        "Double the cache from 500 to 1,000 and then to 2,000 entries. LRU goes from about 59% to 68% to 78%: each doubling buys about the same number of points, so every extra point costs twice the memory of the one before. That is the long tail the lesson warns about.",
        "Set a TTL of 5 seconds. Every policy drops to between 51% and 54%, and LFU loses its lead because its counts are forgotten each time a key expires.",
        "LFU wins here only because popularity never changes in this lab. Plain LFU with no ageing keeps keys that were popular once: when the hot set moves, the old keys keep their large counts and their slots, and each new hot key arrives with a count of 1 and is the first evicted. Replay this lab's reads with the hot set moved to other keys halfway through (the model tests do this) and LFU's second half falls to about 42% hits while LRU recovers to 59%. Real implementations age their counts: W-TinyLFU, used by Caffeine, halves its frequency counters periodically, and Redis's LFU policy decays each key's counter as time passes. In this lab the TTL is the only thing that makes LFU forget.",
        "In the stampede panel, set 3,000 reads a second and a 300 ms rebuild: 900 rebuilds start with no protection. Coalescing cuts that to one per instance, and stale while revalidate to one in total with nobody waiting.",
      ]}
      model="An illustrative simulation, not a benchmark: each read independently picks a key from a fixed Zipf distribution, every entry is the same size, expiry is checked when a key is read, and latency follows the lesson's average formula. The stampede assumes evenly spaced reads, a rebuild that always takes exactly T, and a lock in the cache that lets only one refresh run for stale while revalidate."
    >
      <LiveRegion className={styles.block}>
        <Stats>
          <Stat label={`Hit ratio, ${policyLabel(sim.policy)}`} value={pct(h)} note={`after warm-up; ${pct(current.overall)} over the whole run`} />
          <Stat label="Average read latency" value={latency.toFixed(1)} unit="ms" note={`${sim.tCacheMs} + ${(1 - h).toFixed(3)} × ${sim.tDbMs}`} />
          <Stat label="Reads on the database" value={pct(1 - h)} note={`${grouped((1 - h) * sim.rate)} of ${sim.rate} req/s`} />
          <Stat label="Ceiling, top keys held" value={pct(ideal)} note={sim.ttlS ? "without the TTL" : "best possible at this size"} />
        </Stats>
      </LiveRegion>

      <Figure title="What the cache holds at the end of the run" number="Fig. 1" grid caption="Outlined bars are how many reads each band of keys receives. Filled bars are how much of that band the cache holds. A good policy fills the left and leaves the right empty.">
        <Holdings bins={bins} policy={sim.policy} capacity={sim.capacity} />
      </Figure>

      <LineChart
        title="Hit ratio over time, three policies on the same reads"
        series={series}
        xLabel="Time (s)"
        yLabel="Hit ratio"
        yMax={1}
        xFormat={(v) => String(Math.round(v))}
        yFormat={(v) => `${Math.round(v * 100)}%`}
        thresholds={sim.ttlS === 0 ? [{ y: ideal, label: `Top ${grouped(sim.capacity)} keys: ${pct(ideal)}` }] : []}
      />

      <section className={styles.section} aria-labelledby="storm-title">
        <h2 id="storm-title" className={styles.sectionTitle}>
          When the hot key expires
        </h2>
        <LiveRegion className={styles.block}>
          <Stats>
            <Stat label="Reads in the rebuild window" value={grouped(windowReads)} note={`${grouped(storm.readsPerSec)} req/s × ${storm.rebuildMs / 1000} s`} />
            <Stat label="No protection" value={grouped(stormResults[0].rebuilds)} unit="rebuilds" />
            <Stat label="Coalescing" value={grouped(stormResults[1].rebuilds)} unit="rebuilds" note={`${grouped(stormResults[1].waited)} reads wait`} />
            <Stat label="Stale while revalidate" value={grouped(stormResults[2].rebuilds)} unit="rebuild" note="no reads wait" />
          </Stats>
        </LiveRegion>
        <Figure title="Every read of the hot key after it expires" number="Fig. 2" grid>
          <Timeline inputs={storm} results={stormResults} />
          <ul className={styles.legend}>
            {TICK_LEGEND.map((item) => (
              <li key={item.kind}>
                <svg className={styles.swatch} viewBox="0 0 10 24" width="10" height="24" aria-hidden="true">
                  <path className={styles.tick} data-kind={item.kind} d={`M5 24 v-${Math.min(24, Math.max(12, KIND_H[item.kind]))}`} />
                </svg>
                {item.label}
              </li>
            ))}
          </ul>
        </Figure>
      </section>
    </LabShell>
  );
}
