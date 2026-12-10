"use client";

import { useMemo, useState } from "react";
import { BarList, LabShell, LiveRegion } from "@/components/lab";
import { Button, Figure, Segmented, Select, Slider, Stat, Stats, table } from "@/components/ui";
import { atLeast, meanKthFastest, overlaps, staleRate, trial, type QuorumConfig, type ReplicaStatus, type Trial } from "./model";
import styles from "./quorum.module.css";

const MEDIAN_MS = 10;
const STALE_TRIALS = 400;
const Z99 = 2.3263478740408408;

const STATUS_WORD: Record<ReplicaStatus, string> = { up: "up", down: "down", partitioned: "cut off" };
const STATUS_LONG: Record<ReplicaStatus, string> = {
  up: "up",
  down: "down, answers nothing",
  partitioned: "cut off from the writer, missed the write but answers reads",
};
const NEXT_STATUS: Record<ReplicaStatus, ReplicaStatus> = { up: "down", down: "partitioned", partitioned: "up" };

const P_OPTIONS = ["0.9", "0.95", "0.99", "0.995", "0.999"].map((value) => ({ value, label: `${+(Number(value) * 100).toFixed(1)}%` }));
const ms = (value: number) => `${value < 10 ? value.toFixed(1) : Math.round(value)} ms`;
/** Enough decimals to show the digits after the run of nines. */
const probability = (value: number) => (value >= 1 ? "1" : value.toFixed(Math.min(12, Math.max(4, Math.ceil(-Math.log10(1 - value)) + 2))));
const ordinal = (k: number) => `${k}${k === 1 ? "st" : k === 2 ? "nd" : k === 3 ? "rd" : "th"}`;

// Swimlane geometry, viewBox units.
const W = 720;
const LX = 196;
const RX = 700;
const TOP = 52;
const LANE = 36;

function Lanes({ run, n, r, w }: { run: Trial; n: number; r: number; w: number }) {
  const times = [run.readSentAt, run.writeDoneAt, ...run.replicas.flatMap((rep) => [rep.appliedAt ?? 0, rep.repliedAt ?? 0])];
  const tmax = Math.max(1, ...times) * 1.06;
  const sx = (t: number) => LX + (t / tmax) * (RX - LX);
  const height = TOP + n * LANE + 34;
  const axisY = TOP + n * LANE + 6;
  const ticks = Array.from({ length: 5 }, (_, i) => (tmax * i) / 4);
  const label = [
    `${n} replicas, R ${r}, W ${w}.`,
    run.writeOk ? `The write returned after ${ms(run.writeDoneAt)} with ${w} acknowledgements.` : `The write failed: ${run.acks} of ${w} replicas reachable.`,
    run.readOk ? `The read returned v${run.readVersion} after ${ms((run.readDoneAt ?? 0) - run.readSentAt)}${run.stale ? ", which is stale" : ""}.` : `The read failed: ${run.replies} of ${r} replicas answered.`,
    ...run.replicas.map((rep) => `Replica ${rep.index + 1} is ${STATUS_WORD[rep.status]}${rep.version ? ` and answered v${rep.version}` : ""}.`),
  ].join(" ");

  const together = run.readSentAt === run.writeDoneAt;
  const writeText = run.writeOk ? `write returns, ${ms(run.writeDoneAt)}` : "write fails";
  const events = [
    { t: run.writeDoneAt, text: together ? `${writeText}, read sent` : writeText, y: 14 },
    ...(together ? [] : [{ t: run.readSentAt, text: "read sent", y: 28 }]),
    ...(run.readDoneAt !== null ? [{ t: run.readDoneAt, text: `read returns v${run.readVersion}, ${ms(run.readDoneAt)}`, y: 42 }] : []),
  ];

  return (
    <div className={styles.scroll} role="region" aria-label="Replica timeline, scrolls sideways on narrow screens" tabIndex={0}>
      <svg className={styles.svg} viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
        {events.map((e) => (
          <g key={e.text}>
            <path className={styles.event} d={`M${sx(e.t)} ${e.y + 4} V${axisY}`} />
            <text className={styles.eventLabel} x={sx(e.t) + 4} y={e.y}>
              {e.text}
            </text>
          </g>
        ))}
        {run.replicas.map((rep) => {
          const y = TOP + rep.index * LANE + LANE / 2;
          const holds = rep.appliedAt !== null && rep.appliedAt <= (run.readDoneAt ?? run.readSentAt) ? 2 : 1;
          return (
            <g key={rep.index}>
              <text className={styles.name} x={4} y={y - 2}>
                Replica {rep.index + 1}
              </text>
              <text className={styles.status} x={4} y={y + 12}>
                {rep.status === "partitioned" ? "cut off from writer" : STATUS_WORD[rep.status]}
              </text>
              {rep.status !== "down" && (
                <g>
                  <rect className={holds === 2 ? styles.filled : styles.hollow} x={146} y={y - 10} width={30} height={20} />
                  <text className={holds === 2 ? styles.versionOn : styles.version} x={161} y={y + 4} textAnchor="middle">
                    v{holds}
                  </text>
                </g>
              )}
              <path className={styles.lane} data-status={rep.status} d={`M${LX} ${y} H${RX}`} />
              {rep.appliedAt !== null && (
                <g>
                  <path className={styles.writeLeg} d={`M${sx(0)} ${y - 6} H${sx(rep.appliedAt)}`} />
                  <rect className={rep.inWriteQuorum ? styles.filled : styles.hollow} x={sx(rep.appliedAt) - 5} y={y - 11} width={10} height={10} />
                </g>
              )}
              {rep.repliedAt !== null && (
                <g>
                  <path className={styles.readLeg} d={`M${sx(run.readSentAt)} ${y + 6} H${sx(rep.repliedAt)}`} />
                  <circle className={rep.inReadQuorum ? styles.filled : styles.hollow} cx={sx(rep.repliedAt)} cy={y + 6} r={5} />
                  <text className={styles.version} x={sx(rep.repliedAt) + 8} y={y + 10}>
                    v{rep.version}
                  </text>
                </g>
              )}
            </g>
          );
        })}
        <path className={styles.axis} d={`M${LX} ${axisY} H${RX}`} />
        {ticks.map((t, i) => (
          <text key={t} className={styles.tick} x={sx(t)} y={axisY + 16} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>
            {Math.round(t)} ms
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function QuorumLab() {
  const [nText, setNText] = useState<"3" | "5" | "7">("5");
  const [rSetting, setR] = useState(2);
  const [wSetting, setW] = useState(2);
  const [statuses, setStatuses] = useState<ReplicaStatus[]>(() => Array.from({ length: 7 }, () => "up"));
  const [spread, setSpread] = useState(0.5);
  const [lagMs, setLag] = useState(80);
  const [readDelayMs, setReadDelay] = useState(0);
  const [pText, setP] = useState("0.99");
  const [seed, setSeed] = useState(1);

  const n = Number(nText);
  const r = Math.min(rSetting, n);
  const w = Math.min(wSetting, n);
  const p = Number(pText);

  const config: QuorumConfig = useMemo(
    () => ({ n, r, w, statuses: statuses.slice(0, n), medianMs: MEDIAN_MS, spread, lagMs, readDelayMs }),
    [n, r, w, statuses, spread, lagMs, readDelayMs],
  );
  const run = useMemo(() => trial(config, seed), [config, seed]);
  const stale = useMemo(() => staleRate(config, STALE_TRIALS), [config]);
  const kth = useMemo(() => meanKthFastest(n, MEDIAN_MS, spread), [n, spread]);

  const pRead = atLeast(n, r, p);
  const pWrite = atLeast(n, w, p);
  const overlap = overlaps(n, r, w);
  const q = +(1 - p).toFixed(4);
  const yearMinutes = (prob: number) => (1 - prob) * 525600;
  const downtime = (prob: number) => {
    const m = yearMinutes(prob);
    return m >= 1 ? `${m.toFixed(0)} min a year` : `${(m * 60).toFixed(1)} s a year`;
  };

  const rows = [
    { op: "Read", k: r, prob: pRead },
    { op: "Write", k: w, prob: pWrite },
  ];

  return (
    <LabShell
      controls={
        <>
          <Segmented name="q-n" legend="Replicas, N" value={nText} options={["3", "5", "7"].map((v) => ({ value: v as "3" | "5" | "7", label: v }))} onChange={setNText} />
          <Slider id="q-r" label="Read quorum, R" value={r} min={1} max={n} display={r} onChange={setR} />
          <Slider id="q-w" label="Write quorum, W" value={w} min={1} max={n} display={w} hint={`R + W = ${r + w}, N = ${n}`} onChange={setW} />
          <fieldset className={styles.replicas}>
            <legend>Replica state</legend>
            <div className={styles.replicaButtons}>
              {statuses.slice(0, n).map((status, i) => (
                <Button
                  key={i}
                  size="sm"
                  pressed={status !== "up"}
                  aria-label={`Replica ${i + 1}: ${STATUS_LONG[status]}. Press to mark ${STATUS_WORD[NEXT_STATUS[status]]}.`}
                  onClick={() => setStatuses((all) => all.map((s, j) => (j === i ? NEXT_STATUS[s] : s)))}
                >
                  {i + 1} {STATUS_WORD[status]}
                </Button>
              ))}
            </div>
            <p className={styles.hint}>Press a replica to cycle up, down, cut off. A cut off replica misses the write but still answers the read.</p>
          </fieldset>
          <Slider id="q-spread" label="Latency spread" value={spread} min={0} max={1} step={0.05} display={`σ ${spread.toFixed(2)}`} hint={`Median ${MEDIAN_MS} ms, p99 ${ms(MEDIAN_MS * Math.exp(spread * Z99))} per replica`} onChange={setSpread} />
          <Slider id="q-lag" label="Replication lag" value={lagMs} min={0} max={300} step={5} display={`${lagMs} ms`} hint="Extra delay for replicas outside the write quorum" onChange={setLag} />
          <Slider id="q-delay" label="Read sent after the write" value={readDelayMs} min={0} max={300} step={5} display={`${readDelayMs} ms`} onChange={setReadDelay} />
          <Select id="q-p" label="Per-replica availability, p" value={pText} options={P_OPTIONS} onChange={setP} />
          <Button type="button" variant="primary" onClick={() => setSeed((s) => s + 1)}>
            Run another write and read
          </Button>
        </>
      }
      notice={[
        "Start at N 5, R 2, W 2: R + W is 4, not above 5. Press Run another write and read a few times: some reads come back v1 while the write said it succeeded. The stale read figure says how often.",
        "Set R 3, W 3: R + W is 6 and the stale share drops to 0%, whatever the lag. Every read quorum now shares a replica with the write quorum.",
        "Set R 1, W 5: reads finish at the fastest replica, but mark one replica down and every write fails. The write's P(served) falls to p to the fifth.",
        "Set R 1, W 1 and Replication lag 0, Read sent after 300 ms: zero stale reads, it looks fine. Now mark replica 1 cut off: stale reads appear at once.",
        "Raise Latency spread to 1.0 and compare the bars: waiting for the 5th fastest of 5 costs several times the 1st, which is the price of a large R or W.",
      ]}
      model={
        <>
          Illustrative model, not a benchmark. One leaderless write then one read, each sent to every reachable replica; round trips are lognormal with a 10 ms median; replicas outside the write quorum apply after the lag; replicas fail independently with probability 1 - p. No read repair, hinted handoff, sloppy quorums, clock skew or concurrent writers.
        </>
      }
    >
      <LiveRegion>
        <Stats>
          <Stat label="Overlap" value={`${r} + ${w} ${overlap ? ">" : "≤"} ${n}`} note={overlap ? "every read set includes a replica that acked the last successful write" : "a read set can miss every replica that acked"} />
          <Stat label="Write" value={run.writeOk ? "Acked" : "Failed"} note={run.writeOk ? `waited for ${w} of ${run.acks} reachable, ${ms(run.writeDoneAt)}` : `${run.acks} reachable, ${w} needed`} />
          <Stat
            label="Read returned"
            value={run.readOk ? `v${run.readVersion}` : "Failed"}
            note={run.readOk ? `${run.stale ? "stale" : run.writeOk ? "latest" : "write had failed"}, ${ms((run.readDoneAt ?? 0) - run.readSentAt)}` : `${run.replies} answered, ${r} needed`}
          />
          <Stat label="Stale reads" value={(stale.stale * 100).toFixed(1)} unit="%" note={`of ${stale.counted} trials that wrote and read`} />
        </Stats>
      </LiveRegion>
      <Figure title="One write, then one read" number="Fig. 1" grid caption="Squares mark when each replica applied the write: filled squares are the W acknowledgements the client waited for, outlined ones applied later. Circles mark read replies with the version returned: filled circles are the R replies the read used. The box beside each replica is the version it holds when the read returns, filled for the new v2.">
        <Lanes run={run} n={n} r={r} w={w} />
      </Figure>
      <section className={styles.section} aria-labelledby="q-avail">
        <h3 id="q-avail" className={styles.sectionTitle}>
          Can each operation be served? At least the quorum of N replicas must be up, each independently with p = {p}.
        </h3>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Operation and P(served)</th>
                <th scope="col" className={table.num}>
                  Value
                </th>
                <th scope="col" className={table.num}>
                  Unavailable
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.op}>
                  <td>
                    {row.op}, needs {row.k} of {n}
                    <br />
                    <span className={styles.formula}>
                      Σ k={row.k}..{n} C({n},k) × {p}^k × {q}^({n}−k)
                    </span>
                  </td>
                  <td className={table.num}>{probability(row.prob)}</td>
                  <td className={table.num}>{downtime(row.prob)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={styles.section} aria-labelledby="q-promise">
        <h3 id="q-promise" className={styles.sectionTitle}>
          What R + W &gt; N promises, and what it does not
        </h3>
        <ul className={styles.caveats}>
          <li>
            It promises overlap and nothing more: any R replicas share at least one replica with the W that acknowledged the latest successful write, so a read that
            takes the highest version it is given sees that write. That is why the stale share above is 0% whenever R + W &gt; N.
          </li>
          <li>
            A failed write is not undone. The replicas it reached keep the new value. Try N 5, R 3, W 3 with replicas 3, 4 and 5 cut off: the write fails, replicas 1
            and 2 hold v2, and some later reads return it while others do not.
          </li>
          <li>
            Sloppy quorums break the overlap. When home replicas are unreachable, Dynamo-style stores let other nodes accept the write and hand it back later, so a read
            from the home replicas can miss it even with R + W &gt; N. This lab has no sloppy quorum.
          </li>
          <li>
            Concurrent writes to the same key are not ordered by the quorum. Last write wins by timestamp can silently drop one of them when clocks disagree. This lab
            has one writer.
          </li>
          <li>
            None of this is linearizability. A read that overlaps an in-flight write can return the new value and a later read the old one, and a replica that loses
            data can leave fewer than W holders. Quorums give overlap, not a single up-to-date copy.
          </li>
        </ul>
      </section>
      <BarList
        title={`Mean latency of waiting for the k-th fastest of ${n} replicas (σ ${spread.toFixed(2)}, 2,000 simulated draws)`}
        items={kth.map((value, i) => ({
          label: `${ordinal(i + 1)} fastest${i + 1 === r ? ", R" : ""}${i + 1 === w ? ", W" : ""}`,
          value,
          display: ms(value),
          strong: i + 1 === r || i + 1 === w,
        }))}
      />
    </LabShell>
  );
}
