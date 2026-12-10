"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useSettled } from "@/lib/use-settled";
import { BarList, LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Button, Figure, Select, Slider, Stat, Stats } from "@/components/ui";
import { assign, compare, keyPositions, nodeName, RING, sweep, type Token } from "./model";
import styles from "./consistent-hashing.module.css";

const MIN_NODES = 2;
const MAX_NODES = 16;
const SAMPLE = 120;

interface Membership {
  nodes: string[];
  prev: string[];
  next: number;
}

const initialMembers: Membership = {
  nodes: Array.from({ length: 5 }, (_, i) => nodeName(i)),
  prev: Array.from({ length: 4 }, (_, i) => nodeName(i)),
  next: 5,
};

const grouped = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const short = (name: string) => name.replace("node-", "n");

const C = 240;
const R = 176;
const angle = (position: number) => (position / RING) * 2 * Math.PI - Math.PI / 2;
const at = (position: number, radius: number) => {
  const a = angle(position);
  // Rounded: Math.cos/sin can differ in the last bit between the server and the browser, which breaks hydration.
  return [Math.round((C + radius * Math.cos(a)) * 100) / 100, Math.round((C + radius * Math.sin(a)) * 100) / 100] as const;
};

function RingDrawing({ ring, highlight, keys, moved, nodes, vnodes }: { ring: Token[]; highlight: string; keys: Uint32Array; moved: Uint8Array; nodes: number; vnodes: number }) {
  const arcs: string[] = [];
  if (ring.length > 1) {
    for (let i = 0; i < ring.length; i++) {
      if (ring[i].node !== highlight) continue;
      const from = i === 0 ? ring[ring.length - 1].position - RING : ring[i - 1].position;
      const to = ring[i].position;
      const [x0, y0] = at(from < 0 ? from + RING : from, R);
      const [x1, y1] = at(to, R);
      const large = to - from > RING / 2 ? 1 : 0;
      arcs.push(`M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`);
    }
  }
  const labelled = ring.length <= 24;
  const sample = Math.min(SAMPLE, keys.length);
  let movedShown = 0;
  for (let i = 0; i < sample; i++) movedShown += moved[i];

  return (
    <svg
      className={styles.ring}
      viewBox="0 0 480 480"
      role="img"
      aria-label={`Hash ring with ${nodes} nodes and ${vnodes} virtual nodes each, ${ring.length} tokens. Heavy arcs are the ring owned by ${highlight}. ${movedShown} of the ${sample} keys drawn moved in the last change.`}
    >
      <circle className={styles.circle} cx={C} cy={C} r={R} />
      {arcs.map((d, i) => (
        <path key={i} className={styles.arc} d={d} />
      ))}
      {ring.map((t) => {
        const mine = t.node === highlight;
        const [x0, y0] = at(t.position, R - (mine ? 14 : 8));
        const [x1, y1] = at(t.position, R + (mine ? 14 : 8));
        return <line key={`${t.node}#${t.replica}`} className={styles.token} data-mine={mine} x1={x0} y1={y0} x2={x1} y2={y1} />;
      })}
      {labelled &&
        ring.map((t) => {
          const [x, y] = at(t.position, R + 30);
          return (
            <text key={`l${t.node}#${t.replica}`} className={styles.tokenLabel} x={x} y={y + 4} textAnchor="middle">
              {short(t.node)}
            </text>
          );
        })}
      {Array.from({ length: sample }, (_, i) => {
        const [x, y] = at(keys[i], R - 34);
        return <circle key={i} className={styles.key} data-moved={moved[i] === 1} cx={x} cy={y} r={3.5} />;
      })}
      <text className={styles.center} x={C} y={C - 6} textAnchor="middle">
        {nodes} nodes × {vnodes} virtual
      </text>
      <text className={styles.centerNote} x={C} y={C + 14} textAnchor="middle">
        {ring.length} tokens, first {sample} keys drawn
      </text>
    </svg>
  );
}

export default function ConsistentHashingLab() {
  const [members, setMembers] = useState<Membership>(initialMembers);
  const [vnodes, setVnodes] = useState(1);
  const [keyCount, setKeyCount] = useState(10_000);
  const [highlightChoice, setHighlightChoice] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<string | null>(null);

  const live = useDeferredValue(useSettled({ members, vnodes, keyCount }));
  const keys = useMemo(() => keyPositions(live.keyCount), [live.keyCount]);
  const model = useMemo(() => assign(live.members.nodes, live.vnodes, keys), [live.members.nodes, live.vnodes, keys]);
  const change = useMemo(() => compare(live.members.prev, live.members.nodes, live.vnodes, keys), [live.members, live.vnodes, keys]);
  const sweepData = useMemo(() => sweep(live.members.nodes, keys), [live.members.nodes, keys]);

  const { nodes, prev } = members;
  const added = nodes.filter((n) => !prev.includes(n));
  const removed = prev.filter((n) => !nodes.includes(n));
  const highlight = highlightChoice && nodes.includes(highlightChoice) ? highlightChoice : (added[0] ?? nodes[nodes.length - 1]);
  const removeTarget = toRemove && nodes.includes(toRemove) ? toRemove : nodes[0];
  // Name up to two nodes; past that a count, so the figure head stays one short line on a phone.
  const names = (list: string[]) => (list.length > 2 ? `${list.length} nodes` : list.join(", "));
  const describeChange = `${added.length ? `${names(added)} added` : ""}${added.length && removed.length ? " and " : ""}${removed.length ? `${names(removed)} removed` : ""}`;

  const setCount = (count: number) =>
    setMembers((m) => {
      if (count === m.nodes.length) return m;
      if (count < m.nodes.length) return { ...m, prev: m.nodes, nodes: m.nodes.slice(0, count) };
      const extra = Array.from({ length: count - m.nodes.length }, (_, i) => nodeName(m.next + i));
      return { prev: m.nodes, nodes: [...m.nodes, ...extra], next: m.next + extra.length };
    });
  const addNode = () => setMembers((m) => (m.nodes.length >= MAX_NODES ? m : { prev: m.nodes, nodes: [...m.nodes, nodeName(m.next)], next: m.next + 1 }));
  const removeNode = (name: string) => setMembers((m) => (m.nodes.length <= MIN_NODES ? m : { ...m, prev: m.nodes, nodes: m.nodes.filter((n) => n !== name) }));

  const n = keys.length;
  const ringShare = change.movedRing / n;
  const modShare = change.movedModulo / n;
  const s = model.spread;

  const controls = (
    <>
      <Slider id="ch-nodes" label="Nodes" value={nodes.length} min={MIN_NODES} max={MAX_NODES} display={`${nodes.length} nodes`} hint="Changing this is a membership change too" onChange={setCount} />
      <Slider id="ch-vnodes" label="Virtual nodes per node" value={vnodes} min={1} max={200} display={`${vnodes}`} onChange={setVnodes} />
      <Slider id="ch-keys" label="Keys" value={keyCount} min={1000} max={20000} step={1000} display={`${(keyCount / 1000).toFixed(0)}K keys`} onChange={setKeyCount} />
      <div className={styles.membership}>
        <Button onClick={addNode} disabled={nodes.length >= MAX_NODES}>
          Add a node
        </Button>
        <Select id="ch-remove" label="Node to remove" value={removeTarget} options={nodes.map((name) => ({ value: name, label: name }))} onChange={setToRemove} />
        <Button onClick={() => removeNode(removeTarget)} disabled={nodes.length <= MIN_NODES}>
          Remove {removeTarget}
        </Button>
        <Select id="ch-highlight" label="Highlight on the ring" value={highlight} options={nodes.map((name) => ({ value: name, label: name }))} onChange={setHighlightChoice} />
      </div>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Start as loaded: node-5 has just joined four others with one token each. Only 2.3% of keys moved on the ring, all of them to node-5, because its single token landed on a short arc. With hash mod N, 79% moved, most of them between nodes that did not change at all.",
        "Stay at one virtual node and read the bars: node-2 holds over six times as many keys as node-3, because five random points cut the ring into very uneven arcs. Joining did not fix the imbalance, it barely touched it.",
        "Drag virtual nodes to 100 or more. Each node's heavy arcs break into many short ones spread around the ring, and max over mean falls towards 1.1. The line chart shows the same fall for your current membership.",
        "Remove a node in the middle, say node-2. Only the keys it held move, and they scatter to many survivors when virtual nodes are high instead of all landing on one neighbour.",
        "Set virtual nodes to 100, then press Add a node five times. Each time the ring moves close to 1 / N of the keys, the new node's fair share, while hash mod N moves N / (N + 1) of them, 83% going from 5 nodes to 6 and more with every node after. Repeat at one virtual node: the ring's movement now swings from under 1% to over 30%, because each new token lands on an arc of random length, and 1 / N is only the average.",
      ]}
      model="Keys and tokens are placed by MurmurHash3 on a 32-bit ring and every key is the same size and equally popular, so load means key count. It leaves out replication to the next nodes clockwise, weighted nodes, hot keys and the cost of actually copying data."
    >
      <LiveRegion className={styles.block}>
        <Stats>
          <Stat label="Moved on the ring" value={pct(ringShare)} note={`${grouped(change.movedRing)} keys; an even ring would move ${pct(change.expectedRingShare)}`} />
          <Stat label="Moved with hash mod N" value={pct(modShare)} note={`${grouped(change.movedModulo)} keys, ${prev.length} to ${nodes.length} nodes`} />
          <Stat label="Busiest over mean" value={`${s.peakToMean.toFixed(2)}×`} note={`max ${s.max}, mean ${s.mean.toFixed(0)} keys`} />
          <Stat label="Spread (sd over mean)" value={pct(s.cv)} />
        </Stats>
      </LiveRegion>

      <Figure title="The ring" number={`Last change: ${describeChange || "none"}`} grid caption="Short ticks are tokens (virtual nodes). The heavy arcs and long ticks are the stretches of ring the highlighted node owns: each key belongs to the first token clockwise from it. Filled dots are keys that changed owner in the last change; outlined dots stayed put.">
        <div className={styles.ringWrap} tabIndex={0} role="group" aria-label="Ring drawing, scrolls sideways on narrow screens">
          <RingDrawing ring={model.ring} highlight={highlight} keys={keys} moved={change.movedMask} nodes={live.members.nodes.length} vnodes={live.vnodes} />
        </div>
      </Figure>

      <BarList
        title={`Keys per node, ${live.vnodes} virtual each`}
        items={live.members.nodes.map((name) => ({ label: name, value: s.counts.get(name) ?? 0, display: String(s.counts.get(name) ?? 0), strong: name === highlight }))}
      />
      <LineChart
        title="Busiest node over mean, by virtual nodes"
        series={[{ name: "Max over mean", points: sweepData.map((p) => ({ x: Math.log10(p.vnodes), y: p.peakToMean })), weight: "heavy" }]}
        xLabel="Virtual nodes per node (log scale)"
        yLabel="Max over mean"
        xFormat={(v) => String(Math.round(10 ** v))}
        yFormat={(v) => `${v.toFixed(1)}×`}
        thresholds={[{ y: 1, label: "Perfectly even" }]}
        markers={[{ x: Math.log10(live.vnodes), label: "Now" }]}
      />
    </LabShell>
  );
}
