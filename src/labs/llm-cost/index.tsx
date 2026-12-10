"use client";

import { useMemo, useState } from "react";
import { BarList, LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Figure, Notice, NumberField, Segmented, Select, Slider, Stat, Stats } from "@/components/ui";
import {
  cost,
  dollars,
  LEVER_LABELS,
  latency,
  NO_LEVERS,
  PRESETS,
  savings,
  type LeverId,
  type Levers,
  type ModelSpec,
  type PresetId,
  type Tokens,
} from "./model";
import { KINDS, Patterns, PatternSwatch, TokenStrip, usePatternId } from "./TokenStrip";
import styles from "./llm-cost.module.css";

type PresetChoice = PresetId | "custom";
const PRESET_OPTIONS: { value: PresetChoice; label: string }[] = [
  ...(Object.keys(PRESETS) as PresetId[]).map((id) => ({ value: id as PresetChoice, label: `${PRESETS[id].label} (placeholder)` })),
  { value: "custom", label: "Custom" },
];

const shareText = (value: number) => `${Math.round(value * 100)}%`;
const grouped = (value: number) => Math.round(value).toLocaleString("en-US");
const seconds = (value: number) => (Number.isFinite(value) ? (value >= 10 ? value.toFixed(1) : value.toFixed(2)) : "∞");
/** The shared chart clips at its top tick, so hand it a round ceiling above the data. */
const niceCeil = (value: number) => {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((c) => c >= value) ?? value;
};
const n = (value: number) => Number(value.toPrecision(6)).toString();

function ModelFields({ prefix, legend, preset, spec, onPreset, onSpec }: { prefix: string; legend: string; preset: PresetChoice; spec: ModelSpec; onPreset: (id: PresetChoice) => void; onSpec: (patch: Partial<ModelSpec>) => void }) {
  const positive = (v: number) => Math.max(0, v);
  return (
    <fieldset className={styles.group}>
      <legend>{legend}</legend>
      <Select id={`${prefix}-preset`} label="Preset" value={preset} options={PRESET_OPTIONS} onChange={onPreset} />
      <div className={styles.pair}>
        <NumberField id={`${prefix}-in`} label="Input, $ per M tokens" value={spec.inputPrice} min={0} step={0.05} onChange={(v) => onSpec({ inputPrice: positive(v) })} />
        <NumberField id={`${prefix}-out`} label="Output, $ per M tokens" value={spec.outputPrice} min={0} step={0.05} onChange={(v) => onSpec({ outputPrice: positive(v) })} />
        <NumberField id={`${prefix}-ttft`} label="First token, s" value={spec.ttft} min={0} step={0.05} onChange={(v) => onSpec({ ttft: positive(v) })} />
        <NumberField id={`${prefix}-tps`} label="Output tokens per s" value={spec.tokensPerSecond} min={1} step={5} onChange={(v) => onSpec({ tokensPerSecond: Math.max(1, v) })} />
      </div>
    </fieldset>
  );
}

export default function LlmCostLab() {
  const patternId = usePatternId();
  const [requestsPerDay, setRequestsPerDay] = useState(100_000);
  const [tokens, setTokens] = useState<Tokens>({ prefix: 2000, context: 3000, input: 200, output: 400 });
  const [mainPreset, setMainPreset] = useState<PresetChoice>("mid");
  const [main, setMain] = useState<ModelSpec>(PRESETS.mid.spec);
  const [routedPreset, setRoutedPreset] = useState<PresetChoice>("small");
  const [routed, setRouted] = useState<ModelSpec>(PRESETS.small.spec);
  const [levers, setLevers] = useState<Levers>({ ...NO_LEVERS, promptCache: true, cacheHit: 0.8, batchShare: 0.2, routedShare: 0.3, outputCap: Infinity, semanticHit: 0.05 });

  const workload = useMemo(() => ({ requestsPerDay, tokens, main, routed }), [requestsPerDay, tokens, main, routed]);
  const result = useMemo(() => savings(workload, levers), [workload, levers]);
  const billedOutput = Math.min(tokens.output, levers.outputCap);
  const mainLatency = useMemo(() => latency(main, billedOutput), [main, billedOutput]);
  const routedLatency = useMemo(() => latency(routed, billedOutput), [routed, billedOutput]);
  const mainCall = useMemo(() => cost({ ...workload, routed: main }, { ...levers, routedShare: 0, semanticHit: 0 }), [workload, main, levers]);
  const latencySeries = useMemo(() => {
    const top = Math.max(200, tokens.output * 2);
    const xs = Array.from({ length: 41 }, (_, i) => (top * i) / 40);
    return [
      { name: "Main model, whole answer done, streamed or not", points: xs.map((x) => ({ x, y: latency(main, x).complete })), weight: "heavy" as const },
      { name: "Smaller model, whole answer done", points: xs.map((x) => ({ x, y: latency(routed, x).complete })), style: "dashed" as const },
      { name: "Main model, streamed: first text appears", points: xs.map((x) => ({ x, y: latency(main, x).firstToken })), style: "dotted" as const },
    ];
  }, [main, routed, tokens.output]);

  const setToken = (key: keyof Tokens) => (value: number) => setTokens((t) => ({ ...t, [key]: Math.max(0, Math.round(value)) }));
  const setLever = (patch: Partial<Levers>) => setLevers((l) => ({ ...l, ...patch }));
  const choosePreset = (setPreset: (id: PresetChoice) => void, setSpec: (spec: ModelSpec) => void) => (id: PresetChoice) => {
    setPreset(id);
    if (id !== "custom") setSpec(PRESETS[id].spec);
  };
  const editSpec = (setPreset: (id: PresetChoice) => void, setSpec: (fn: (s: ModelSpec) => ModelSpec) => void) => (patch: Partial<ModelSpec>) => {
    setPreset("custom");
    setSpec((s) => ({ ...s, ...patch }));
  };

  const { baseline, combined } = result;
  const money = combined.breakdown;
  const callTokens = { prefix: tokens.prefix, context: tokens.context, input: tokens.input, output: billedOutput };
  const totalMoney = money.prefix + money.context + money.input + money.output;
  const savedShare = baseline.perDay > 0 ? result.together / baseline.perDay : 0;
  const leverIds = Object.keys(LEVER_LABELS) as LeverId[];

  const inputTokens = tokens.context + tokens.input;
  const batchFactor = 1 - levers.batchShare * levers.batchDiscount;
  const formula = [
    `Prefix factor = ${levers.promptCache ? `${n(levers.cacheHit)} × ${n(levers.cacheReadMultiplier)} + ${n(1 - levers.cacheHit)} × ${n(levers.cacheWriteMultiplier)}` : "1 (caching off)"} = ${n(combined.prefixFactor)}`,
    `Batch factor = 1 − ${n(levers.batchShare)} × ${n(levers.batchDiscount)} = ${n(batchFactor)}`,
    `Main call = (${grouped(tokens.prefix)} × ${n(combined.prefixFactor)} + ${grouped(inputTokens)}) × $${n(main.inputPrice)}/M + ${grouped(billedOutput)} × $${n(main.outputPrice)}/M, × ${n(batchFactor)} = ${dollars(mainCall.perRequest)}`,
    `Per request = ${n(1 - levers.semanticHit)} model calls × (${n(1 - levers.routedShare)} × main + ${n(levers.routedShare)} × smaller) = ${dollars(combined.perRequest)}`,
    `Per day = ${dollars(combined.perRequest)} × ${grouped(requestsPerDay)} = ${dollars(combined.perDay)};  per month × 30.44 d = ${dollars(combined.perMonth)}`,
    `Latency, main = ${n(main.ttft)} s + ${grouped(billedOutput)} tok / ${n(main.tokensPerSecond)} tok/s = ${seconds(mainLatency.complete)} s to the whole answer, streamed or not; streamed, the first text shows at ${seconds(mainLatency.firstToken)} s`,
  ].join("\n");

  const controls = (
    <>
      <fieldset className={styles.group}>
        <legend>Traffic and tokens</legend>
        <NumberField id="rpd" label="Requests per day" value={requestsPerDay} min={0} step={1000} onChange={(v) => setRequestsPerDay(Math.max(0, Math.round(v)))} />
        <div className={styles.pair}>
          <NumberField id="tok-prefix" label="Stable prefix, tokens" value={tokens.prefix} min={0} step={100} onChange={setToken("prefix")} />
          <NumberField id="tok-context" label="Retrieved context, tokens" value={tokens.context} min={0} step={100} onChange={setToken("context")} />
          <NumberField id="tok-input" label="User input, tokens" value={tokens.input} min={0} step={10} onChange={setToken("input")} />
          <NumberField id="tok-output" label="Output, tokens" value={tokens.output} min={0} step={50} onChange={setToken("output")} />
        </div>
      </fieldset>
      <ModelFields prefix="main" legend="Main model" preset={mainPreset} spec={main} onPreset={choosePreset(setMainPreset, setMain)} onSpec={editSpec(setMainPreset, setMain)} />
      <ModelFields prefix="routed" legend="Smaller model for routing" preset={routedPreset} spec={routed} onPreset={choosePreset(setRoutedPreset, setRouted)} onSpec={editSpec(setRoutedPreset, setRouted)} />
      <p className={styles.groupNote}>Presets are round placeholders, not a price list. Replace them with your provider&rsquo;s current prices and measured speeds.</p>
      <fieldset className={styles.group}>
        <legend>Levers</legend>
        <Segmented
          name="prompt-cache"
          legend="Prompt caching on the prefix"
          value={levers.promptCache ? "on" : "off"}
          options={[
            { value: "off", label: "Off" },
            { value: "on", label: "On" },
          ]}
          onChange={(v) => setLever({ promptCache: v === "on" })}
        />
        <Slider id="cache-hit" label="Prefix cache hit share" value={Math.round(levers.cacheHit * 100)} min={0} max={100} display={shareText(levers.cacheHit)} disabled={!levers.promptCache} onChange={(v) => setLever({ cacheHit: v / 100 })} />
        <div className={styles.pair}>
          <NumberField id="cache-read" label="Cached read, × input" value={levers.cacheReadMultiplier} min={0} step={0.05} onChange={(v) => setLever({ cacheReadMultiplier: Math.max(0, v) })} />
          <NumberField id="cache-write" label="Cache write, × input" value={levers.cacheWriteMultiplier} min={0} step={0.05} onChange={(v) => setLever({ cacheWriteMultiplier: Math.max(0, v) })} />
        </div>
        <Slider id="batch-share" label="Share sent to the batch tier" value={Math.round(levers.batchShare * 100)} min={0} max={100} display={shareText(levers.batchShare)} onChange={(v) => setLever({ batchShare: v / 100 })} />
        <Slider id="batch-discount" label="Batch discount" value={Math.round(levers.batchDiscount * 100)} min={0} max={90} step={5} display={shareText(levers.batchDiscount)} onChange={(v) => setLever({ batchDiscount: v / 100 })} />
        <Slider id="routed-share" label="Share routed to the smaller model" value={Math.round(levers.routedShare * 100)} min={0} max={100} display={shareText(levers.routedShare)} onChange={(v) => setLever({ routedShare: v / 100 })} />
        <Slider
          id="output-cap"
          label="Output token cap"
          value={Number.isFinite(levers.outputCap) ? levers.outputCap : 0}
          min={0}
          max={4000}
          step={50}
          display={Number.isFinite(levers.outputCap) ? `${grouped(levers.outputCap)} tok` : "No cap"}
          hint="Drag to 0 for no cap"
          onChange={(v) => setLever({ outputCap: v === 0 ? Infinity : v })}
        />
        <Slider id="semantic" label="Semantic cache hit share" value={Math.round(levers.semanticHit * 100)} min={0} max={60} display={shareText(levers.semanticHit)} onChange={(v) => setLever({ semanticHit: v / 100 })} />
      </fieldset>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Leave prompt caching on and drag the hit share to 0%: the prefix now costs 25% more than with caching off, because every miss pays the write multiplier. At 0.1 read and 1.25 write, caching breaks even at a hit share of about 22%.",
        "Choose the Large preset and set output to 1,500 tokens: output is under a quarter of the tokens but over half the money, and the answer takes about 39 s to finish. Streaming shows the first text at 1.2 s, but the streamed answer still ends at about 39 s: it changes when reading can start, not when the answer is done.",
        "Route 60% of traffic to the smaller model: on its own it saves more than any other lever here, and it is only safe if an eval shows the smaller model answers that slice well enough.",
        "Send 100% to the batch tier: that lever alone cuts the bill by the discount, and every answer now arrives within the provider's batch window, often minutes, up to a day. Fine for nightly summaries, useless for a chat reply.",
        "Compare the levers alone with all together: the combined saving is less than their sum, because a request answered by the semantic cache has no prefix left to cache and no output left to cap.",
      ]}
      model={
        <>
          A cost model, not a bill. Prices and speeds are your assumptions; the presets are round placeholders. Prompt caching only works on a byte-identical
          prefix (tools, then system prompt, then earlier messages) above a provider minimum length, and entries expire after a time to live, minutes by default,
          refreshed on each hit: hit share falls when traffic is sparse or the prefix changes per user. Misses pay the write multiplier. Batch is asynchronous with a
          completion window of up to a day. Routing needs an eval to prove quality on the routed slice; an output cap truncates answers that need more. The semantic
          cache&rsquo;s own embedding and lookup cost, the latency saving from cache hits, longer prefill for longer prompts, retries, rate limits and tokenizer
          differences between models are left out. The model assumes caching and batch discounts stack; check your provider.
        </>
      }
    >
      <Patterns id={patternId} />
      <Notice title="Prices and speeds here are placeholders">
        The presets are round illustrative numbers, not any provider&rsquo;s price list or benchmark. Replace them with your provider&rsquo;s current prices and your
        own measured speeds before you quote a figure.
      </Notice>

      <LiveRegion>
        <Stats>
          <Stat label="Cost per request" value={dollars(combined.perRequest)} note={`${dollars(combined.perRequest * 1000)} per 1,000`} />
          <Stat label="Per day" value={dollars(combined.perDay)} note={`${grouped(requestsPerDay)} requests`} />
          <Stat label="Per month" value={dollars(combined.perMonth)} note="30.44 days" />
          <Stat label="Saved by the levers" value={`${Math.round(savedShare * 100)}`} unit="%" note={`${dollars(result.together)} a day of ${dollars(baseline.perDay)}`} />
        </Stats>
      </LiveRegion>

      <Figure title="Where the tokens go, and where the money goes" number="Fig. 1" grid caption="Top: tokens in one model call after the output cap. Bottom: dollars per request averaged over all traffic, after every lever. Same width, so a thin slice of tokens can be a thick slice of money.">
        <TokenStrip id={patternId} tokens={callTokens} money={money} />
      </Figure>

      <ul className={styles.key} aria-label="Key and figures for the drawing">
        {KINDS.map((k) => (
          <li key={k.key}>
            <PatternSwatch pattern={k.pattern} id={patternId} />
            <span>{k.label}</span>
            <span className={styles.keyNum}>{grouped(callTokens[k.key])} tok</span>
            <span className={styles.keyNum}>{dollars(money[k.key])}</span>
            <span className={styles.keyNum}>{totalMoney > 0 ? Math.round((money[k.key] / totalMoney) * 100) : 0}%</span>
          </li>
        ))}
      </ul>

      <pre className={styles.formula} aria-label="Working">
        {formula}
      </pre>

      <div className={styles.twoUp}>
        <BarList title="Where the money goes, $ a day" items={KINDS.map((k) => ({ label: k.label, value: money[k.key] * requestsPerDay, display: dollars(money[k.key] * requestsPerDay), strong: k.key === "output" }))} />
        <BarList
          title="Saving a day, each lever alone and all together"
          items={[
            ...leverIds.map((id) => ({
              label: LEVER_LABELS[id],
              value: Math.max(0, result.alone[id]),
              display: result.alone[id] < 0 ? `${dollars(result.alone[id])}, costs more` : id === "outputCap" && !Number.isFinite(levers.outputCap) ? "Off" : dollars(result.alone[id]),
            })),
            { label: "All together", value: Math.max(0, result.together), display: dollars(result.together), strong: true },
          ]}
        />
      </div>

      <section className={styles.section} aria-labelledby="latency-title">
        <h2 id="latency-title" className={styles.sectionTitle}>
          Latency
        </h2>
        <LiveRegion>
          <Stats>
            <Stat label="Main, first text if streamed" value={seconds(mainLatency.firstToken)} unit="s" note="time to first token" />
            <Stat label="Main, whole answer" value={seconds(mainLatency.complete)} unit="s" note={`streamed or not, ${grouped(billedOutput)} tok at ${n(main.tokensPerSecond)} tok/s`} />
            <Stat label="Smaller, first text if streamed" value={seconds(routedLatency.firstToken)} unit="s" />
            <Stat label="Smaller, whole answer" value={seconds(routedLatency.complete)} unit="s" note="streamed or not" />
          </Stats>
        </LiveRegion>
        <Figure title="Response time against output length" number="Fig. 2" caption="The dotted line is when streamed text first appears. The heavy line is when the whole answer is done, streamed or not; without streaming the user sees nothing until then.">
          <LineChart
            title="Seconds until the first text, and until the whole answer"
            series={latencySeries}
            xLabel="Output tokens"
            yLabel="Seconds"
            yFormat={(v) => `${+v.toFixed(1)} s`}
            yMax={niceCeil(Math.max(...latencySeries.flatMap((s) => s.points.map((p) => p.y))))}
            markers={[{ x: billedOutput, label: `${grouped(billedOutput)} tok` }]}
          />
        </Figure>
      </section>
    </LabShell>
  );
}
