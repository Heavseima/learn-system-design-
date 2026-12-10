"use client";

import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSettled } from "@/lib/use-settled";
import { LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Button, Figure, Segmented, Slider, Stat, Stats } from "@/components/ui";
import { deadShare, expectedAttempts, mgcWait, mmcWait, quantile, simulate, snapshotAt, type Policy, type QueueConfig, type QueueRun } from "./model";
import styles from "./queue.module.css";

const MESSAGES = 5000;
const PLAY_MS = 15000; // one run plays back in 15 s
const SLOTS_DRAWN = 40;

const POLICIES: { value: Policy; label: string }[] = [
  { value: "unbounded", label: "Unbounded" },
  { value: "drop", label: "Drop newest" },
  { value: "backpressure", label: "Backpressure" },
];

const fmtMs = (value: number) => (!Number.isFinite(value) ? "∞" : value >= 10000 ? `${+(value / 1000).toFixed(1)}k` : value >= 100 ? `${Math.round(value)}` : `${+value.toFixed(1)}`);
const fmtS = (ms: number) => `${+(ms / 1000).toFixed(1)} s`;

// prefers-reduced-motion as an external store, so the server render (false) and the first client render agree.
const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (onChange: () => void) => {
  const mq = window.matchMedia(motionQuery);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );

function QueueDrawing({ run, config, at }: { run: QueueRun; config: QueueConfig; at: number }) {
  const s = snapshotAt(run.snapshots, at);
  const bounded = config.policy !== "unbounded";
  const slots = bounded ? config.capacity : SLOTS_DRAWN;
  const qx0 = 132;
  const qx1 = 472;
  const cell = (qx1 - qx0) / slots;
  const shown = Math.min(s.queued, slots);
  const c = config.consumers;
  const ch = Math.min(24, (176 - (c - 1) * 4) / c);
  const cTop = 120 - (c * ch + (c - 1) * 4) / 2;
  const label = `At ${fmtS(at)}: ${s.queued} messages waiting${bounded ? ` in ${config.capacity} slots` : ""}, ${s.busy} of ${c} consumers busy, producer ${s.blocked ? "blocked by backpressure" : "sending"}. ${s.done} done, ${s.dropped} dropped, ${s.dead} dead-lettered.`;

  return (
    <div className={styles.scroll} role="region" aria-label="Queue drawing, scrolls sideways on narrow screens" tabIndex={0}>
      <svg className={styles.svg} viewBox="0 0 720 240" role="img" aria-label={label}>
        {/* Producer */}
        <rect className={styles.box} data-state={s.blocked ? "blocked" : "sending"} x={4} y={88} width={104} height={64} />
        <text className={styles.label} x={14} y={110}>
          Producer
        </text>
        <text className={styles.figure} x={14} y={128}>
          λ {config.lambda}/s
        </text>
        <text className={styles.small} x={14} y={144}>
          {s.blocked ? "blocked" : "sending"}
        </text>
        <path className={styles.flow} d="M108 120 H124" />
        <path className={styles.arrow} d="M124 116 L130 120 L124 124 Z" />

        {/* Queue: the head is on the right, next to the consumers. */}
        <text className={styles.label} x={qx0} y={70}>
          Queue, {s.queued} waiting
        </text>
        <text className={styles.small} x={qx1} y={70} textAnchor="end">
          {bounded ? `bound ${config.capacity}` : "unbounded"}
        </text>
        {Array.from({ length: slots }, (_, i) => (
          <rect key={i} className={styles.slot} data-full={i < shown} x={qx1 - (i + 1) * cell + 1} y={92} width={Math.max(1, cell - 2)} height={56} />
        ))}
        {!bounded && s.queued > slots && (
          <text className={styles.figure} x={qx0} y={170}>
            + {s.queued - slots} more waiting beyond the drawing
          </text>
        )}
        {config.policy === "drop" && (
          <text className={styles.small} x={qx0} y={170}>
            Dropped at the door: <tspan className={styles.figure}>{s.dropped}</tspan>
          </text>
        )}
        <path className={styles.flow} d={`M${qx1} 120 H${494}`} />
        <path className={styles.arrow} d="M494 116 L500 120 L494 124 Z" />

        {/* Consumers */}
        <text className={styles.label} x={504} y={cTop - 10}>
          {s.busy} of {c} busy
        </text>
        {Array.from({ length: c }, (_, i) => (
          <rect key={i} className={i < s.busy ? styles.busy : styles.idle} x={504} y={cTop + i * (ch + 4)} width={86} height={ch} />
        ))}
        <path className={styles.flow} d="M590 120 H604" />
        <path className={styles.arrow} d="M604 116 L610 120 L604 124 Z" />

        {/* Outcomes */}
        <rect className={styles.box} x={614} y={70} width={102} height={56} />
        <text className={styles.label} x={624} y={92}>
          Done
        </text>
        <text className={styles.figure} x={624} y={112}>
          {s.done}
        </text>
        <rect className={styles.heavy} x={614} y={140} width={102} height={56} />
        <text className={styles.label} x={624} y={162}>
          Dead letters
        </text>
        <text className={styles.figure} x={624} y={182}>
          {s.dead}
        </text>
        <text className={styles.small} x={4} y={230}>
          Filled slots hold a waiting message. Filled consumers are busy, dashed ones idle. A heavy dashed producer is blocked.
        </text>
      </svg>
    </div>
  );
}

/** Owns playback state so animation frames re-render only the drawing, not the charts. */
const QueueStage = memo(function QueueStage({ run, config }: { run: QueueRun; config: QueueConfig }) {
  const end = run.snapshots[run.snapshots.length - 1].t;
  // Until the reader plays or scrubs, show the busiest moment of the run: the end state is always a drained queue.
  const busiest = useMemo(() => run.snapshots.reduce((best, s) => (s.queued > best.queued ? s : best), run.snapshots[0]).t, [run]);
  const [cursor, setCursor] = useState<number | null>(null); // null shows the busiest moment
  const [playing, setPlaying] = useState(false);
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const at = cursor ?? busiest;

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let t = cursor !== null && cursor < end ? cursor : 0;
    const tick = (now: number) => {
      t = Math.min(end, t + ((now - last) * end) / PLAY_MS);
      last = now;
      setCursor(t);
      if (t >= end) setPlaying(false);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // cursor is read once when play starts; including it would restart the loop every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, end]);

  // Stop when the drawing scrolls out of view.
  useEffect(() => {
    if (!playing || !box.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setPlaying(false);
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [playing]);

  const step = Math.max(1, Math.round(end / 500));
  return (
    <div className={styles.stage} ref={box}>
      <QueueDrawing run={run} config={config} at={at} />
      <div className={styles.playback}>
        <Button type="button" disabled={reduced} pressed={playing} onClick={() => setPlaying((p) => !p)}>
          {playing ? "Pause" : "Play the run"}
        </Button>
        <Slider
          id="queue-time"
          label="Time in the run"
          value={Math.round(at)}
          min={0}
          max={Math.ceil(end)}
          step={step}
          display={`${fmtS(at)} of ${fmtS(end)}`}
          hint={`${cursor === null ? "Showing the busiest moment. " : ""}${reduced ? "Animation is off because your system asks for reduced motion; drag to move through the run." : "Drag to scrub, or play the whole run in 15 seconds."}`}
          onChange={(value) => {
            setPlaying(false);
            setCursor(value);
          }}
        />
      </div>
    </div>
  );
});

export default function QueueLab() {
  const [lambda, setLambda] = useState(8);
  const [consumers, setConsumers] = useState(1);
  const [serviceMs, setServiceMs] = useState(100);
  const [cv, setCv] = useState(1);
  const [policy, setPolicy] = useState<Policy>("unbounded");
  const [capacity, setCapacity] = useState(20);
  const [failPct, setFailPct] = useState(0);
  const [retries, setRetries] = useState(3);
  const [seed, setSeed] = useState(1);

  const config: QueueConfig = useMemo(
    () => ({ lambda, consumers, serviceMs, cv, capacity, policy, failRate: failPct / 100, retries, messages: MESSAGES, seed }),
    [lambda, consumers, serviceMs, cv, capacity, policy, failPct, retries, seed],
  );
  const settled = useSettled(config);
  const run = useMemo(() => simulate(settled), [settled]);

  const mu = 1000 / serviceMs;
  const rho = lambda / (consumers * mu);
  const attemptsPer = expectedAttempts(failPct / 100, retries);
  const rhoEff = rho * attemptsPer;
  const exact = Math.abs(cv - 1) < 1e-9;
  const theoryMs = (exact ? mmcWait(consumers, lambda * attemptsPer, mu) : mgcWait(consumers, lambda * attemptsPer, mu, cv)) * 1000;
  const theoryName = exact ? (consumers === 1 ? "M/M/1" : "M/M/c") : "M/G/c, Allen-Cunneen approximation";

  const waits = useMemo(() => run.waits.map((w) => w.wait).sort((a, b) => a - b), [run]);
  const meanWait = waits.length ? waits.reduce((s, v) => s + v, 0) / waits.length : 0;
  const p99 = quantile(waits, 0.99);
  const throughput = run.completed / (run.duration / 1000);

  const depthSeries = useMemo(() => {
    const end = run.snapshots[run.snapshots.length - 1].t;
    const points = Array.from({ length: 301 }, (_, i) => {
      const t = (end * i) / 300;
      return { x: t / 1000, y: snapshotAt(run.snapshots, t).queued };
    });
    return [{ name: "Messages waiting", points, weight: "heavy" as const }];
  }, [run]);

  const waitSeries = useMemo(() => {
    const end = run.snapshots[run.snapshots.length - 1].t;
    const buckets = 100;
    const sums = new Array<number>(buckets).fill(0);
    const counts = new Array<number>(buckets).fill(0);
    for (const w of run.waits) {
      const b = Math.min(buckets - 1, Math.floor((w.at / end) * buckets));
      sums[b] += w.wait;
      counts[b]++;
    }
    const points = sums.flatMap((s, b) => (counts[b] ? [{ x: (((b + 0.5) / buckets) * end) / 1000, y: s / counts[b] }] : []));
    return [{ name: "Mean wait of messages arriving then", points, weight: "heavy" as const }];
  }, [run]);

  // Wait against utilisation for the current consumers and service time: theory and a short simulation per point.
  const curve = useMemo(() => {
    const rhos = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95];
    const theory = Array.from({ length: 95 }, (_, i) => {
      const r = 0.01 * (i + 1);
      const l = r * consumers * mu;
      return { x: r, y: (exact ? mmcWait(consumers, l, mu) : mgcWait(consumers, l, mu, cv)) * 1000 };
    });
    const simulated = rhos.map((r) => {
      const sim = simulate({ lambda: r * consumers * mu, consumers, serviceMs, cv, capacity: 0, policy: "unbounded", failRate: 0, retries: 0, messages: 3000, seed: 7 });
      return { x: r, y: sim.waits.reduce((s, w) => s + w.wait, 0) / sim.waits.length };
    });
    return [
      { name: `Theory, ${exact ? (consumers === 1 ? "M/M/1" : "M/M/c") : "Allen-Cunneen"}`, points: theory, weight: "heavy" as const },
      { name: "Simulated, 3,000 messages per point", points: simulated, style: "dashed" as const },
    ];
  }, [consumers, mu, serviceMs, cv, exact]);

  // Keyed and drawn from the settled config, so the drawing always matches the run it replays.
  const stageKey = `${settled.lambda}-${settled.consumers}-${settled.serviceMs}-${settled.cv}-${settled.policy}-${settled.capacity}-${settled.failRate}-${settled.retries}-${settled.seed}`;

  return (
    <LabShell
      controls={
        <>
          <Slider id="queue-lambda" label="Arrival rate, λ" value={lambda} min={1} max={40} step={0.5} display={`${lambda} msg/s`} onChange={setLambda} />
          <Slider id="queue-consumers" label="Consumers, c" value={consumers} min={1} max={8} display={consumers} onChange={setConsumers} />
          <Slider id="queue-service" label="Mean service time" value={serviceMs} min={10} max={500} step={10} display={`${serviceMs} ms`} hint={`μ = ${+mu.toFixed(2)} msg/s per consumer`} onChange={setServiceMs} />
          <Slider id="queue-cv" label="Service time variability" value={cv} min={0} max={2} step={0.1} display={`CV ${cv.toFixed(1)}`} hint="0 constant, 1 exponential (M/M/c), 2 bursty" onChange={setCv} />
          <Segmented name="queue-policy" legend="When the queue is full" value={policy} options={POLICIES} onChange={setPolicy} />
          <Slider id="queue-capacity" label="Queue bound" value={capacity} min={1} max={40} display={`${capacity} slots`} disabled={policy === "unbounded"} hint={policy === "unbounded" ? "An unbounded queue has no bound to set" : "Messages that can wait at once"} onChange={setCapacity} />
          <Slider id="queue-fail" label="Failure rate per attempt" value={failPct} min={0} max={50} display={`${failPct}%`} onChange={setFailPct} />
          <Slider id="queue-retries" label="Retry limit" value={retries} min={0} max={5} display={retries} disabled={failPct === 0} hint={`Then to the dead-letter queue: expect ${(deadShare(failPct / 100, retries) * 100).toFixed(2)}% of messages`} onChange={setRetries} />
          <Button type="button" onClick={() => setSeed((s) => s + 1)}>
            New random run
          </Button>
        </>
      }
      notice={[
        "Raise λ from 5 to 9.5 msg/s with one consumer at 100 ms: ρ goes from 0.5 to 0.95 and the theoretical mean wait goes from 100 ms to 1,900 ms. Halving the remaining headroom at least doubles the wait, every time.",
        "Push λ past 10 msg/s with Unbounded: nothing is dropped and throughput stays at 10 msg/s, but the queue depth climbs in a straight line and the wait chart becomes a ramp. The overload is still there, it is just showing up as latency.",
        "Same overload with Drop newest and a bound of 20: the p99 wait stops growing at around 3 s, set by the bound (20 queued messages at 100 ms each is 2 s on average, more when service times vary), and the shed messages appear as Dropped. Switch to Backpressure: nothing is dropped, and the producer is blocked for the share of the run it would have overloaded the consumer, about 15% at 12 msg/s.",
        "Set variability to 0 and then to 2 at ρ 0.8: the theoretical mean wait goes from 400 ms to 200 ms with constant service and to 1,000 ms with bursty service, half and two and a half times. The simulated wait follows, but at variability 2 one run of 5,000 messages is noisy: anywhere from about 770 to 1,220 ms depending on the seed.",
        "Set failure rate to 20% with 3 retries: retries add load, so effective ρ rises above the offered ρ, and about 0.16% of messages end in the dead-letter queue.",
      ]}
      model={
        <>
          Illustrative model, not a benchmark. Poisson arrivals, one FIFO queue shared by identical consumers, gamma-distributed service times with the chosen mean and variability. A failed attempt goes straight to the back of the queue, bypassing the bound, with no backoff. {MESSAGES.toLocaleString("en-US")} messages per run, so tail figures are noisy near ρ = 1. The theory assumes an unbounded queue in steady state.
        </>
      }
    >
      <LiveRegion>
        <Stats>
          <Stat label="Utilisation, ρ" value={rho.toFixed(2)} note={`λ / cμ = ${lambda} / (${consumers} × ${+mu.toFixed(2)})${failPct > 0 ? `, ${rhoEff.toFixed(2)} with retries` : ""}${rho >= 1 ? ", overloaded" : ""}`} />
          <Stat label="Mean wait" value={fmtMs(meanWait)} unit="ms" note={`simulated; theory ${fmtMs(theoryMs)} ms, ${theoryName}`} />
          <Stat label="p99 wait" value={fmtMs(p99)} unit="ms" note="simulated" />
          <Stat label="Throughput" value={throughput.toFixed(1)} unit="msg/s" note={policy === "backpressure" ? `producer blocked ${(run.blockedShare * 100).toFixed(0)}% of the time` : `${run.completed} completed`} />
          <Stat label="Dropped" value={run.dropped} unit="msg" note={`of ${run.offered} offered`} />
          <Stat label="Dead-lettered" value={run.dead} unit="msg" />
        </Stats>
      </LiveRegion>
      <Figure title="Producer, queue and consumers" number="Fig. 1" grid>
        <QueueStage key={stageKey} run={run} config={settled} />
      </Figure>
      <LineChart
        title="Queue depth over the run"
        series={depthSeries}
        xLabel="Time (s)"
        yLabel="Messages waiting"
        xFormat={(x) => `${Math.round(x)}`}
        thresholds={policy !== "unbounded" ? [{ y: capacity, label: `bound ${capacity}` }] : []}
      />
      <LineChart
        title="Waiting time over the run"
        series={waitSeries}
        xLabel="Arrival time (s)"
        yLabel="Wait (ms)"
        xFormat={(x) => `${Math.round(x)}`}
        thresholds={Number.isFinite(theoryMs) && policy === "unbounded" ? [{ y: theoryMs, label: `theory ${fmtMs(theoryMs)} ms` }] : []}
      />
      <LineChart
        title={`Mean wait against utilisation, ${consumers} consumer${consumers > 1 ? "s" : ""} at ${serviceMs} ms`}
        series={curve}
        xLabel="Utilisation, ρ"
        yLabel="Mean wait (ms)"
        xFormat={(x) => x.toFixed(2)}
        markers={rho <= 0.95 ? [{ x: rho, label: `now, ρ ${rho.toFixed(2)}` }] : []}
      />
      <p className={styles.theory}>
        <strong>Theory, labelled as such.</strong> For M/M/c the mean wait is <span className={styles.mono}>C(c, a) / (cμ − λ)</span>, where C is the Erlang C probability that an arrival has to wait and a = λ / μ. With one consumer this is <span className={styles.mono}>ρ / (μ − λ)</span>, which grows without bound as ρ approaches 1. Other variability uses the Allen-Cunneen approximation, the M/M/c wait times (1 + CV²) / 2.
      </p>
    </LabShell>
  );
}
