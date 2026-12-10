/**
 * Cost and latency of an LLM-backed feature. Pure and deterministic.
 *
 * Every price and speed here is an assumption the reader supplies. The presets
 * are round placeholders, not any vendor's price list.
 */

export interface ModelSpec {
  /** Dollars per million input tokens. */
  inputPrice: number;
  /** Dollars per million output tokens. */
  outputPrice: number;
  /** Time to first token, seconds. */
  ttft: number;
  /** Output tokens per second once streaming starts. */
  tokensPerSecond: number;
}

export type PresetId = "small" | "mid" | "large";

/** Round, illustrative placeholders. Replace with your provider's current price list. */
export const PRESETS: Record<PresetId, { label: string; spec: ModelSpec }> = {
  small: { label: "Small model", spec: { inputPrice: 0.2, outputPrice: 1, ttft: 0.3, tokensPerSecond: 150 } },
  mid: { label: "Mid model", spec: { inputPrice: 2, outputPrice: 10, ttft: 0.6, tokensPerSecond: 80 } },
  large: { label: "Large model", spec: { inputPrice: 10, outputPrice: 50, ttft: 1.2, tokensPerSecond: 40 } },
};

export interface Tokens {
  /** System prompt and tool definitions: identical on every request. */
  prefix: number;
  /** Retrieved documents. */
  context: number;
  /** The user's own message. */
  input: number;
  /** Tokens the model writes back. */
  output: number;
}

export interface Levers {
  /** Prompt caching marked on the stable prefix. */
  promptCache: boolean;
  /** Share of requests whose prefix is read from cache, 0 to 1. */
  cacheHit: number;
  /** Cached read price as a multiple of the input price, e.g. 0.1. */
  cacheReadMultiplier: number;
  /** Cache write price as a multiple of the input price, e.g. 1.25. */
  cacheWriteMultiplier: number;
  /** Share of model calls sent to an asynchronous batch tier, 0 to 1. */
  batchShare: number;
  /** Batch discount on input and output, 0 to 1 (0.5 is half price). */
  batchDiscount: number;
  /** Share of model calls routed to the cheaper model, 0 to 1. */
  routedShare: number;
  /** Hard cap on output tokens; Infinity for none. */
  outputCap: number;
  /** Share of requests answered from a semantic cache with no model call, 0 to 1. */
  semanticHit: number;
}

export const NO_LEVERS: Levers = {
  promptCache: false,
  cacheHit: 0,
  cacheReadMultiplier: 0.1,
  cacheWriteMultiplier: 1.25,
  batchShare: 0,
  batchDiscount: 0.5,
  routedShare: 0,
  outputCap: Infinity,
  semanticHit: 0,
};

export interface Workload {
  requestsPerDay: number;
  tokens: Tokens;
  main: ModelSpec;
  routed: ModelSpec;
}

export interface Breakdown {
  prefix: number;
  context: number;
  input: number;
  output: number;
}

export interface CostResult {
  /** Expected dollars per request, averaged over all traffic. */
  perRequest: number;
  perDay: number;
  /** A mean month of 30.44 days. */
  perMonth: number;
  /** Dollars per request split by token kind. */
  breakdown: Breakdown;
  /** Output tokens actually billed per model call after the cap. */
  billedOutput: number;
  /** Multiplier on prefix input price from caching: h·r + (1 − h)·w, or 1 when off. */
  prefixFactor: number;
}

export const DAYS_PER_MONTH = 365.25 / 12;

/** Price-weighted cost of one model call on one model, split by token kind. */
export function callCost(tokens: Tokens, spec: ModelSpec, levers: Levers): Breakdown {
  const perIn = spec.inputPrice / 1e6;
  const perOut = spec.outputPrice / 1e6;
  const prefixFactor = cacheFactor(levers);
  const batch = 1 - levers.batchShare * levers.batchDiscount;
  return {
    prefix: tokens.prefix * perIn * prefixFactor * batch,
    context: tokens.context * perIn * batch,
    input: tokens.input * perIn * batch,
    output: Math.min(tokens.output, levers.outputCap) * perOut * batch,
  };
}

/**
 * Hits pay the read multiplier; misses pay the write multiplier because they
 * write the prefix into the cache. With caching off the prefix is plain input.
 */
export function cacheFactor(levers: Levers): number {
  if (!levers.promptCache) return 1;
  return levers.cacheHit * levers.cacheReadMultiplier + (1 - levers.cacheHit) * levers.cacheWriteMultiplier;
}

const sum = (b: Breakdown) => b.prefix + b.context + b.input + b.output;

export function cost(workload: Workload, levers: Levers): CostResult {
  const main = callCost(workload.tokens, workload.main, levers);
  const routed = callCost(workload.tokens, workload.routed, levers);
  const calls = 1 - levers.semanticHit;
  const mix = (key: keyof Breakdown) => calls * ((1 - levers.routedShare) * main[key] + levers.routedShare * routed[key]);
  const breakdown = { prefix: mix("prefix"), context: mix("context"), input: mix("input"), output: mix("output") };
  const perRequest = sum(breakdown);
  const perDay = perRequest * workload.requestsPerDay;
  return {
    perRequest,
    perDay,
    perMonth: perDay * DAYS_PER_MONTH,
    breakdown,
    billedOutput: Math.min(workload.tokens.output, levers.outputCap),
    prefixFactor: cacheFactor(levers),
  };
}

export type LeverId = "promptCache" | "batch" | "routing" | "outputCap" | "semanticCache";

export const LEVER_LABELS: Record<LeverId, string> = {
  promptCache: "Prompt cache",
  batch: "Batch tier",
  routing: "Route to smaller model",
  outputCap: "Output cap",
  semanticCache: "Semantic cache",
};

/** The levers with only one of them applied, everything else off. */
export function only(lever: LeverId, levers: Levers): Levers {
  const base: Levers = { ...NO_LEVERS, cacheReadMultiplier: levers.cacheReadMultiplier, cacheWriteMultiplier: levers.cacheWriteMultiplier, batchDiscount: levers.batchDiscount };
  switch (lever) {
    case "promptCache":
      return { ...base, promptCache: levers.promptCache, cacheHit: levers.cacheHit };
    case "batch":
      return { ...base, batchShare: levers.batchShare };
    case "routing":
      return { ...base, routedShare: levers.routedShare };
    case "outputCap":
      return { ...base, outputCap: levers.outputCap };
    case "semanticCache":
      return { ...base, semanticHit: levers.semanticHit };
  }
}

export interface Savings {
  baseline: CostResult;
  combined: CostResult;
  /** Dollars per day saved by each lever alone. Negative means it costs more. */
  alone: Record<LeverId, number>;
  /** Dollars per day saved with every lever applied together. */
  together: number;
}

export function savings(workload: Workload, levers: Levers): Savings {
  const baseline = cost(workload, NO_LEVERS);
  const combined = cost(workload, levers);
  const ids = Object.keys(LEVER_LABELS) as LeverId[];
  const alone = Object.fromEntries(ids.map((id) => [id, baseline.perDay - cost(workload, only(id, levers)).perDay])) as Record<LeverId, number>;
  return { baseline, combined, alone, together: baseline.perDay - combined.perDay };
}

/* Latency ----------------------------------------------------------------- */

/**
 * Streaming changes when the first words appear, not how fast the model
 * generates. A streamed answer and an unstreamed one both finish at
 * ttft + output tokens / tokens per second; the unstreamed one shows nothing
 * until then.
 */
export interface Latency {
  /** Time to first token: when a streamed answer starts to appear. */
  firstToken: number;
  /** When the last token is generated. The whole answer is done at this time, streamed or not. */
  complete: number;
}

export function latency(spec: ModelSpec, outputTokens: number): Latency {
  const generation = spec.tokensPerSecond > 0 ? outputTokens / spec.tokensPerSecond : Infinity;
  return { firstToken: spec.ttft, complete: spec.ttft + generation };
}

/* Formatting --------------------------------------------------------------- */

/** Dollars with enough precision for fractions of a cent per request. */
export function dollars(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs === 0) return "$0";
  if (abs < 1) return `${sign}$${Number(abs.toPrecision(3))}`;
  if (abs < 100) return `${sign}$${abs.toFixed(2)}`;
  if (abs < 1e6) return `${sign}$${Math.round(abs).toLocaleString("en-US")}`;
  return `${sign}$${(abs / 1e6).toFixed(2)}M`;
}
