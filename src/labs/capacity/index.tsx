"use client";

import { useMemo, useState } from "react";
import { BarList, LabShell, LiveRegion } from "@/components/lab";
import { Button, Figure, NumberField, Slider, Stat, Stats } from "@/components/ui";
import { bits, bitsText, bytes, bytesShort, bytesText, count, estimate, group, percent, PRESETS, workedSteps, type CapacityInputs, type CapacityResult } from "./model";
import styles from "./capacity.module.css";

const MAX_DRAWN = 40;
const PER_ROW = 14;

function Fleet({ inputs, result }: { inputs: CapacityInputs; result: CapacityResult }) {
  const perBox = Math.max(1, Math.ceil(result.servers / MAX_DRAWN));
  const drawn = Math.ceil(result.servers / perBox);
  const cols = Math.min(Math.max(drawn, 1), PER_ROW);
  const rows = Math.max(1, Math.ceil(drawn / PER_ROW));
  const boxW = 40;
  const boxH = 88;
  const gap = 10;
  const left = 8;
  const top = 8;
  // The key sits under the boxes, not beside them, so a small fleet fits a phone at full size.
  const width = Math.max(left + cols * (boxW + gap), 240);
  const keyY = top + rows * (boxH + 30) + 12;
  const height = keyY + (perBox > 1 ? 22 : 4);
  const used = Math.min(1, result.peakUtilisation);
  const per = result.servers > 0 ? result.peakRps / result.servers : 0;
  const summary = `${group(result.servers)} servers, each taking ${group(per)} of its ${group(inputs.rpsPerServer)} req/s at peak, ${percent(result.peakUtilisation)} busy against a target of ${percent(inputs.targetUtilisation)}.`;

  return (
    <div className={styles.fleetScroll} tabIndex={0} role="group" aria-label="Fleet drawing, scrolls sideways on narrow screens">
      <svg className={styles.fleet} style={{ minWidth: Math.min(width, 520) }} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary}>
        {Array.from({ length: drawn }, (_, i) => {
          const col = i % PER_ROW;
          const row = Math.floor(i / PER_ROW);
          const x = left + col * (boxW + gap);
          const y = top + row * (boxH + 30);
          return (
            <g key={i}>
              <rect className={styles.box} x={x} y={y} width={boxW} height={boxH} />
              <rect className={styles.used} x={x} y={y + boxH * (1 - used)} width={boxW} height={boxH * used} />
              <path className={styles.target} d={`M${x - 3} ${y + boxH * (1 - inputs.targetUtilisation)} h${boxW + 6}`} />
              {(drawn <= PER_ROW || col % 5 === 0) && (
                <text className={styles.label} x={x + boxW / 2} y={y + boxH + 16} textAnchor="middle">
                  {perBox === 1 ? i + 1 : `${i * perBox + 1}`}
                </text>
              )}
            </g>
          );
        })}
        {result.servers === 0 && (
          <text className={styles.label} x={left} y={top + 20}>
            No traffic, no servers.
          </text>
        )}
        <text className={styles.label} x={left} y={keyY}>
          Fill: peak load. Dashes: target.
        </text>
        {perBox > 1 && (
          <text className={styles.label} x={left} y={keyY + 18}>
            1 box = {perBox} servers
          </text>
        )}
      </svg>
    </div>
  );
}

const shortener = PRESETS[0].inputs;

export default function CapacityLab() {
  const [inputs, setInputs] = useState<CapacityInputs>(shortener);
  const [preset, setPreset] = useState<string | null>(PRESETS[0].id);
  const set = <K extends keyof CapacityInputs>(key: K) => (value: CapacityInputs[K]) => {
    setPreset(null);
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const result = useMemo(() => estimate(inputs), [inputs]);
  const steps = useMemo(() => workedSteps(inputs, result), [inputs, result]);
  const total = bytes(result.storageTotal);
  const inBw = bits(result.inboundBps);
  const outBw = bits(result.outboundBps);
  const cache = bytes(result.cacheBytes);
  const years = useMemo(
    () =>
      Array.from({ length: Math.min(inputs.retentionYears, 10) }, (_, i) => {
        const value = result.storagePerYear * (i + 1) * inputs.replication;
        return { label: `End of year ${i + 1}`, value, display: bytesShort(value), strong: i + 1 === inputs.retentionYears };
      }),
    [inputs.retentionYears, inputs.replication, result.storagePerYear],
  );

  const controls = (
    <>
      <div className={styles.presets} role="group" aria-labelledby="cap-presets">
        <span id="cap-presets" className={styles.presetsLabel}>
          Starting points
        </span>
        <div className={styles.presetRow}>
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              size="sm"
              pressed={preset === p.id}
              onClick={() => {
                setPreset(p.id);
                setInputs(p.inputs);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <p className={styles.presetHint}>Illustrative assumptions for each kind of product, not any company&apos;s real figures.</p>
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Traffic</h3>
        <NumberField id="cap-dau" label="Daily active users" value={inputs.dau} min={0} step={100000} hint={`${count(inputs.dau)} users`} onChange={set("dau")} />
        <NumberField id="cap-rpu" label="Requests per user per day" value={inputs.requestsPerUser} min={0} step={1} onChange={set("requestsPerUser")} />
        <Slider id="cap-peak" label="Peak to average" value={inputs.peakRatio} min={1} max={10} step={0.5} display={`${inputs.peakRatio}×`} onChange={set("peakRatio")} />
        <Slider id="cap-read" label="Read share" value={Math.round(inputs.readShare * 100)} min={0} max={100} display={`${Math.round(inputs.readShare * 100)}% reads`} onChange={(v) => set("readShare")(v / 100)} />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Payloads and storage</h3>
        <NumberField id="cap-req" label="Request size before uploads (bytes)" value={inputs.requestBytes} min={0} step={100} hint={bytesText(inputs.requestBytes)} onChange={set("requestBytes")} />
        <NumberField id="cap-res" label="Response size (bytes)" value={inputs.responseBytes} min={0} step={100} hint={bytesText(inputs.responseBytes)} onChange={set("responseBytes")} />
        <NumberField id="cap-write" label="Bytes stored per write" value={inputs.bytesPerWrite} min={0} step={100} hint={`${bytesText(inputs.bytesPerWrite)}, uploaded with each write`} onChange={set("bytesPerWrite")} />
        <Slider id="cap-ret" label="Retention" value={inputs.retentionYears} min={1} max={10} display={`${inputs.retentionYears} yr`} onChange={set("retentionYears")} />
        <Slider id="cap-rep" label="Replication factor" value={inputs.replication} min={1} max={5} display={`${inputs.replication}×`} onChange={set("replication")} />
      </div>

      <div className={styles.group}>
        <h3 className={styles.groupTitle}>Servers</h3>
        <NumberField id="cap-rps" label="Requests per second one server handles" value={inputs.rpsPerServer} min={1} step={100} hint={`${group(inputs.rpsPerServer)} req/s at 100% busy`} onChange={(v) => set("rpsPerServer")(Math.max(1, v))} />
        <Slider
          id="cap-util"
          label="Target utilisation at peak"
          value={Math.round(inputs.targetUtilisation * 100)}
          min={30}
          max={100}
          step={5}
          display={`${Math.round(inputs.targetUtilisation * 100)}%`}
          hint={`${100 - Math.round(inputs.targetUtilisation * 100)}% headroom for spikes and a lost server`}
          onChange={(v) => set("targetUtilisation")(v / 100)}
        />
      </div>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Load the URL shortener, then move the read share from 99% to 90%. Writes go up tenfold, and so does storage per day; peak requests per second do not change at all.",
        "Double the peak-to-average ratio. Servers and bandwidth roughly double; storage and cache memory do not move, because they are driven by daily totals, not by the peak.",
        "On the photo feed, bytes per write drives both storage and inbound bandwidth: every upload carries 2 MB, so 104 writes a second at peak are 1.67 Gbps of the 1.75 Gbps inbound. Halve it and the multi-petabyte total halves and inbound falls to about 917 Mbps; doubling the request size adds only 83 Mbps.",
        "Raise target utilisation from 60% to 100%. The server count falls by about 40%, and the fleet in the drawing is left with no room for a spike or for losing a machine.",
        "Check step 2 by hand: requests per day divided by 86,400 seconds. Every other number on this page is that one multiplied by a ratio you chose.",
      ]}
      model="An illustrative back-of-envelope estimate, not a benchmark. It assumes traffic spreads evenly over servers, every write uploads and stores the same number of bytes, decimal units (1 GB = 10^9 bytes), and caching 20% of a day's read responses as the hot set; it leaves out indexes, compaction overhead, protocol headers, data growth over time and the extra server you need to survive a failure."
    >
      <LiveRegion className={styles.block}>
      <Stats>
        <Stat label="Peak load" value={group(result.peakRps)} unit="req/s" note={`${group(result.avgRps)} req/s average`} />
        <Stat label="Storage, replicated" value={total.text} unit={total.unit} note={`over ${inputs.retentionYears} yr at ${inputs.replication}×`} />
        <Stat label="Inbound at peak" value={inBw.text} unit={inBw.unit} note={`${bitsText(result.inboundUploadBps)} of it uploads`} />
        <Stat label="Outbound at peak" value={outBw.text} unit={outBw.unit} />
        <Stat label="Servers at peak" value={group(result.servers)} note={`at ${percent(inputs.targetUtilisation)} target`} />
        <Stat label="Cache for hot reads" value={cache.text} unit={cache.unit} />
      </Stats>
      </LiveRegion>

      <Figure title="The fleet at peak" number="Fig. 1" grid caption="Each box is a server. The filled part is its share of peak load; the dashed line is the utilisation you are willing to run at.">
        <Fleet inputs={inputs} result={result} />
      </Figure>

      <Figure title="The worked estimate" number="Fig. 2" caption="Every result is a formula on the inputs, in the order you would write it on a whiteboard.">
        <ol className={styles.steps}>
          {steps.map((step) => (
            <li key={step.id} className={styles.step}>
              <span className={styles.stepLabel}>{step.label}</span>
              <span className={styles.stepResult}>{step.result}</span>
              <span className={styles.stepMath}>
                <span className={styles.formula}>{step.formula}</span>
                <span className={styles.working}>= {step.working}</span>
              </span>
            </li>
          ))}
        </ol>
      </Figure>

      <BarList title="Stored data at the end of each year, replicated" items={years} />
    </LabShell>
  );
}
