"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSettled } from "@/lib/use-settled";
import { BarList, LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Button, Figure, Segmented, Select, Slider, Stat, Stats } from "@/components/ui";
import { ALGORITHMS, compareAll, DEFAULTS, FRAMES, queueSeries, simulate, WORKERS, type Algorithm, type Frame, type LbInputs } from "./model";
import styles from "./load-balancer.module.css";

const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const label = (a: Algorithm) => ALGORITHMS.find((x) => x.value === a)!.label;

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const W = 720;
const H = 336;
const Q_COLS = 4;
const Q_ROWS = 10;
const Q_CELL = 8;
const Q_GAP = 3;

function Pool({ frame, slowFactor, algorithm }: { frame: Frame; slowFactor: number; algorithm: Algorithm }) {
  const S = frame.servers.length;
  const colW = W / S;
  const boxW = Math.min(72, colW - 16);
  const summary = frame.servers
    .map((s, i) => `Server ${i + 1}${i === 0 && slowFactor > 1 ? ` (${slowFactor} times slower)` : ""}: ${s.state === "up" ? `${s.inFlight} of ${WORKERS} workers busy, ${s.queued} queued` : s.state === "down" ? "down, balancer has not noticed" : "down, removed from the pool"}`)
    .join("; ");

  return (
    <div className={styles.poolScroll} tabIndex={0} role="group" aria-label="Server pool drawing, scrolls sideways on narrow screens">
      <svg className={styles.pool} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`At ${frame.t.toFixed(1)} s. ${summary}.`}>
        <rect className={styles.lb} x={W / 2 - 110} y={8} width={220} height={36} />
        <text className={styles.name} x={W / 2} y={31} textAnchor="middle">
          {label(algorithm)}
        </text>
        {frame.servers.map((s, i) => {
          const cx = colW * i + colW / 2;
          const x = cx - boxW / 2;
          const qx = cx - (Q_COLS * (Q_CELL + Q_GAP) - Q_GAP) / 2;
          const shown = Math.min(s.queued, Q_COLS * Q_ROWS);
          const slot = 12;
          const slotsW = WORKERS * slot + (WORKERS - 1) * 4;
          const note = s.state === "down" ? "down" : s.state === "removed" ? "out of pool" : i === 0 && slowFactor > 1 ? `${slowFactor}× slower` : "healthy";
          return (
            <g key={i}>
              <path className={styles.wire} data-state={s.state} d={`M${W / 2} 44 L${cx} 100`} />
              <rect className={styles.server} data-state={s.state} data-slow={i === 0 && slowFactor > 1} x={x} y={100} width={boxW} height={50} />
              {Array.from({ length: WORKERS }, (_, w) => (
                <rect key={w} className={styles.slot} data-busy={w < s.inFlight} x={cx - slotsW / 2 + w * (slot + 4)} y={119} width={slot} height={slot} />
              ))}
              <rect className={styles.queueFrame} x={qx - 4} y={160} width={Q_COLS * (Q_CELL + Q_GAP) - Q_GAP + 8} height={Q_ROWS * (Q_CELL + Q_GAP) - Q_GAP + 8} />
              {Array.from({ length: shown }, (_, q) => (
                <rect
                  key={q}
                  className={styles.queued}
                  x={qx + (q % Q_COLS) * (Q_CELL + Q_GAP)}
                  y={164 + (Q_ROWS - 1 - Math.floor(q / Q_COLS)) * (Q_CELL + Q_GAP)}
                  width={Q_CELL}
                  height={Q_CELL}
                />
              ))}
              <text className={styles.name} x={cx} y={290} textAnchor="middle">
                S{i + 1}
              </text>
              <text className={styles.note} x={cx} y={307} textAnchor="middle">
                {note}
              </text>
              <text className={styles.num} x={cx} y={324} textAnchor="middle">
                {s.state === "up" ? `q ${s.queued}` : "×"}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function LoadBalancerLab() {
  const [inputs, setInputs] = useState<LbInputs>(DEFAULTS);
  const set = <K extends keyof LbInputs>(key: K) => (value: LbInputs[K]) => setInputs((prev) => ({ ...prev, [key]: value }));
  // Slider drags stay responsive: the simulation catches up on a deferred copy.
  const sim = useDeferredValue(useSettled(inputs));

  const result = useMemo(() => simulate(sim), [sim]);
  const all = useMemo(() => compareAll(sim), [sim]);
  const reference = useMemo<Algorithm>(() => (sim.algorithm === "round-robin" ? "least-connections" : "round-robin"), [sim.algorithm]);
  const referenceResult = useMemo(() => simulate({ ...sim, algorithm: reference }), [sim, reference]);

  // Playback: null shows the settled state at the end of the run.
  const [frameIndex, setFrameIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const reduce = useSyncExternalStore(subscribeReducedMotion, reducedMotion, () => false);
  const stageRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef(0);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    if (stageRef.current) observer.observe(stageRef.current);
    const tick = (now: number) => {
      // About 30 frames a second: a run plays back in four seconds.
      if (visible && now - last >= 33) {
        last = now;
        const next = indexRef.current + 1;
        if (next >= FRAMES - 1) {
          setFrameIndex(null);
          setPlaying(false);
          return;
        }
        indexRef.current = next;
        setFrameIndex(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [playing]);

  const shownIndex = frameIndex ?? FRAMES - 1;
  const frame = result.frames[shownIndex];

  const series = useMemo(
    () => [
      { name: label(result.algorithm), points: queueSeries(result), weight: "heavy" as const },
      { name: label(reference), points: queueSeries(referenceResult), style: "dashed" as const },
    ],
    [result, reference, referenceResult],
  );

  const controls = (
    <>
      <Select id="lb-algo" label="Algorithm" value={inputs.algorithm} options={ALGORITHMS} onChange={set("algorithm")} />
      {inputs.algorithm === "weighted" && (
        <Segmented
          name="lb-weights"
          legend="Weights"
          value={inputs.weightsKnowSlow ? "known" : "equal"}
          options={[
            { value: "known", label: "Match real speed" },
            { value: "equal", label: "All equal" },
          ]}
          onChange={(v) => set("weightsKnowSlow")(v === "known")}
        />
      )}
      <Slider id="lb-servers" label="Servers" value={inputs.servers} min={2} max={8} display={`${inputs.servers} × ${WORKERS} workers`} onChange={set("servers")} />
      <Slider
        id="lb-rate"
        label="Arrival rate"
        value={inputs.arrivalRate}
        min={20}
        max={1000}
        step={10}
        display={`${inputs.arrivalRate} req/s`}
        hint={`Offered load ${Math.round(result.utilisation * 100)}% of the pool's capacity`}
        onChange={set("arrivalRate")}
      />
      <Slider id="lb-svc" label="Service time, mean" value={inputs.serviceMs} min={5} max={200} step={5} display={`${inputs.serviceMs} ms`} onChange={set("serviceMs")} />
      <Slider id="lb-cv" label="Service time variability" value={inputs.cv} min={0} max={2} step={0.1} display={`CV ${inputs.cv.toFixed(1)}`} hint="Standard deviation over mean; 0 means every request takes the same time" onChange={set("cv")} />
      <Slider id="lb-slow" label="Server 1 slowdown" value={inputs.slowFactor} min={1} max={8} display={inputs.slowFactor === 1 ? "none" : `${inputs.slowFactor}× slower`} onChange={set("slowFactor")} />
      <Segmented
        name="lb-down"
        legend={`Server ${inputs.servers}`}
        value={inputs.serverDown ? "down" : "up"}
        options={[
          { value: "up", label: "Stays up" },
          { value: "down", label: "Dies at 25%" },
        ]}
        onChange={(v) => set("serverDown")(v === "down")}
      />
      <Slider
        id="lb-health"
        label="Health-check interval"
        value={inputs.healthIntervalS}
        min={0.5}
        max={10}
        step={0.5}
        disabled={!inputs.serverDown}
        display={`${inputs.healthIntervalS} s`}
        hint="The balancer keeps sending to a dead server until the next check"
        onChange={set("healthIntervalS")}
      />
      <Button size="sm" onClick={() => set("seed")((inputs.seed * 48271) % 2147483647)}>
        Draw new traffic
      </Button>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Start as loaded: round robin with server 1 three times slower. It still gets one request in six, more than it can finish, so its queue climbs for the whole run and p99 lands in the seconds while the other five servers sit at 60% busy.",
        "Switch to least connections, then to power of two choices. The slow server's queue stays at a few requests and p99 drops by more than ten times, because both algorithms react to queue length instead of taking turns. Here least connections does as well or better, because this balancer is alone and sees exact live counts.",
        "Why power of two choices exists at all: real balancers see connection counts that are a moment old, and a fleet usually has several balancers. If each one sends to the server it believes is least loaded, they all pick the same server until their counts refresh, and it is flooded. Sampling two servers at random and taking the less loaded one spreads those picks while keeping most of the benefit. This lab has one balancer with exact counts, so it cannot show the herd.",
        "Set the slowdown to none and the arrival rate near 500 req/s. Now every algorithm looks similar, except random, whose unlucky streaks build short queues even on identical servers.",
        "Set server 6 to die and choose least connections. A dead server answers instantly and holds no connections, so it looks like the least loaded server and swallows most traffic until the health check removes it. Shorten the interval and watch the failure count fall.",
        "Choose weighted round robin and flip the weights to all equal. Weights fix a slow server only when someone set them to its real speed; a server that degrades on its own is still sent its full share.",
      ]}
      model="An illustrative simulation, not a benchmark: Poisson arrivals, lognormal service times, four workers and an unbounded first-in, first-out queue per server, a balancer that sees every server's live connection count instantly and never retries, and a dead server that refuses requests immediately. It leaves out network time, timeouts, retries, connection reuse and slow start."
    >
      <LiveRegion className={styles.block}>
        <Stats>
          <Stat label="p50 latency" value={ms(result.p50Ms)} />
          <Stat label="p99 latency" value={ms(result.p99Ms)} />
          <Stat label="Largest queue" value={result.maxQueue} unit="requests" />
          <Stat label="Failed" value={result.failed} unit={`of ${sim.requests}`} note={sim.serverDown ? `${result.sentToDead} sent to the dead server, ${result.lostInFlight} lost in flight` : "No server down"} />
        </Stats>
      </LiveRegion>

      <div ref={stageRef} className={styles.block}>
        <Figure
          title="The pool"
          number={`t = ${frame.t.toFixed(1)} s`}
          grid
          caption={`Filled squares inside a server are busy workers; the stack below it is its queue (up to ${Q_COLS * Q_ROWS} drawn). A heavy outline marks the slow server, dashes a dead one.${result.downAtS !== null ? ` Server ${sim.servers} dies at ${result.downAtS.toFixed(1)} s and is ${result.detectedAtS !== null ? `removed at ${result.detectedAtS.toFixed(1)} s` : "never noticed in this run"}.` : ""}`}
        >
          <Pool frame={frame} slowFactor={sim.slowFactor} algorithm={sim.algorithm} />
          <div className={styles.playback}>
            {!reduce && (
              <Button
                size="sm"
                pressed={playing}
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    indexRef.current = frameIndex ?? 0;
                    setFrameIndex(indexRef.current);
                    setPlaying(true);
                  }
                }}
              >
                {playing ? "Pause" : frameIndex === null ? "Replay the run" : "Resume"}
              </Button>
            )}
            <Slider
              id="lb-time"
              label="Time in the run"
              value={shownIndex}
              min={0}
              max={FRAMES - 1}
              display={`${frame.t.toFixed(1)} of ${result.durationS.toFixed(1)} s`}
              onChange={(v) => {
                setPlaying(false);
                setFrameIndex(v >= FRAMES - 1 ? null : v);
              }}
            />
          </div>
        </Figure>
      </div>

      <LineChart title="Requests waiting in queues across the pool" series={series} xLabel="Time (s)" yLabel="Queued requests" xFormat={(v) => `${v.toFixed(1)}`} />

      <div className={styles.charts}>
        <BarList
          title="p99 latency by algorithm, same traffic"
          items={all.map((r) => ({ label: label(r.algorithm), value: r.p99Ms, display: ms(r.p99Ms), strong: r.algorithm === sim.algorithm }))}
        />
        {sim.serverDown ? (
          <BarList
            title="Failed requests by algorithm, same traffic"
            items={all.map((r) => ({ label: label(r.algorithm), value: r.failed, display: String(r.failed), strong: r.algorithm === sim.algorithm }))}
          />
        ) : (
          <BarList
            title={`Requests sent to each server, ${label(sim.algorithm).toLowerCase()}`}
            items={result.perServer.map((s, i) => ({ label: `Server ${i + 1}${i === 0 && sim.slowFactor > 1 ? ", slow" : ""}`, value: s.sent, display: String(s.sent), strong: i === 0 && sim.slowFactor > 1 }))}
          />
        )}
      </div>
    </LabShell>
  );
}
