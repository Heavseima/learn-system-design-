/**
 * Back-of-envelope capacity estimate. Pure arithmetic on the inputs, in the
 * order an engineer would write it on a whiteboard. Units are decimal
 * (1 KB = 1,000 bytes, 1 GB = 10^9 bytes) because that is how estimates are
 * usually done and how bandwidth is sold.
 */

export interface CapacityInputs {
  /** Daily active users. */
  dau: number;
  /** Requests each active user makes per day. */
  requestsPerUser: number;
  /** Peak RPS divided by average RPS. */
  peakRatio: number;
  /** Share of requests that are reads, 0 to 1. */
  readShare: number;
  /** Average request size in bytes before any upload: headers, URL and parameters. */
  requestBytes: number;
  /** Average response size in bytes (what the server sends back). */
  responseBytes: number;
  /** Bytes persisted per write request. The client uploads them with the write, on top of the request size. */
  bytesPerWrite: number;
  retentionYears: number;
  replication: number;
  /** Requests per second one server sustains at 100% utilisation. */
  rpsPerServer: number;
  /** Target utilisation at peak, 0 to 1. 0.6 leaves 40% headroom. */
  targetUtilisation: number;
}

export const SECONDS_PER_DAY = 86_400;
export const DAYS_PER_YEAR = 365;
/** The rule of thumb: cache the hottest 20% of a day's reads. */
export const HOT_SHARE = 0.2;

export interface CapacityResult {
  requestsPerDay: number;
  readsPerDay: number;
  writesPerDay: number;
  avgRps: number;
  avgReadRps: number;
  avgWriteRps: number;
  peakRps: number;
  peakReadRps: number;
  peakWriteRps: number;
  storagePerDay: number;
  storagePerYear: number;
  storageRaw: number;
  storageTotal: number;
  /** Bits per second at peak: every request's own bytes plus the payload each write uploads. */
  inboundBps: number;
  /** The part of inboundBps that is request headers and parameters. */
  inboundRequestBps: number;
  /** The part of inboundBps that is uploaded write payload. */
  inboundUploadBps: number;
  outboundBps: number;
  usableRpsPerServer: number;
  servers: number;
  /** Peak load on each server as a share of its capacity, with the computed fleet. */
  peakUtilisation: number;
  cacheBytes: number;
}

export function estimate(i: CapacityInputs): CapacityResult {
  const requestsPerDay = i.dau * i.requestsPerUser;
  const readsPerDay = requestsPerDay * i.readShare;
  const writesPerDay = requestsPerDay - readsPerDay;
  const avgRps = requestsPerDay / SECONDS_PER_DAY;
  const peakRps = avgRps * i.peakRatio;
  const storagePerDay = writesPerDay * i.bytesPerWrite;
  const storagePerYear = storagePerDay * DAYS_PER_YEAR;
  const storageRaw = storagePerYear * i.retentionYears;
  const usableRpsPerServer = i.rpsPerServer * i.targetUtilisation;
  // A tiny epsilon keeps 3.0000000001 servers from rounding up to 4 through float noise.
  const peakWriteRps = peakRps * (1 - i.readShare);
  const inboundRequestBps = peakRps * i.requestBytes * 8;
  const inboundUploadBps = peakWriteRps * i.bytesPerWrite * 8;
  const servers = peakRps > 0 ? Math.max(1, Math.ceil(peakRps / usableRpsPerServer - 1e-9)) : 0;
  return {
    requestsPerDay,
    readsPerDay,
    writesPerDay,
    avgRps,
    avgReadRps: avgRps * i.readShare,
    avgWriteRps: avgRps * (1 - i.readShare),
    peakRps,
    peakReadRps: peakRps * i.readShare,
    peakWriteRps,
    storagePerDay,
    storagePerYear,
    storageRaw,
    storageTotal: storageRaw * i.replication,
    inboundBps: inboundRequestBps + inboundUploadBps,
    inboundRequestBps,
    inboundUploadBps,
    outboundBps: peakRps * i.responseBytes * 8,
    usableRpsPerServer,
    servers,
    peakUtilisation: servers > 0 ? peakRps / (servers * i.rpsPerServer) : 0,
    cacheBytes: readsPerDay * HOT_SHARE * i.responseBytes,
  };
}

/* ---------- Formatting: deterministic, no locale, so server and client agree. ---------- */

/** 1234567.8 -> "1,234,568". */
export function group(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return "n/a";
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, frac] = fixed.split(".");
  const withCommas = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${value < 0 ? "-" : ""}${withCommas}${frac ? `.${frac}` : ""}`;
}

/** Up to four significant figures, so a chained step reproduces its own result. */
function sig(value: number): string {
  if (value === 0) return "0";
  const abs = Math.abs(value);
  const decimals = abs >= 1000 ? 0 : abs >= 100 ? 1 : abs >= 10 ? 2 : 3;
  return String(Number(value.toFixed(decimals)));
}

function scaled(value: number, units: [number, string][]): { text: string; unit: string } {
  for (const [size, unit] of units) {
    if (Math.abs(value) >= size) return { text: sig(value / size), unit };
  }
  const last = units[units.length - 1];
  return { text: sig(value / last[0]), unit: last[1] };
}

const COUNT_UNITS: [number, string][] = [
  [1e12, "T"],
  [1e9, "B"],
  [1e6, "M"],
  [1e3, "K"],
  [1, ""],
];
const BYTE_UNITS: [number, string][] = [
  [1e18, "EB"],
  [1e15, "PB"],
  [1e12, "TB"],
  [1e9, "GB"],
  [1e6, "MB"],
  [1e3, "KB"],
  [1, "B"],
];
const BIT_UNITS: [number, string][] = [
  [1e12, "Tbps"],
  [1e9, "Gbps"],
  [1e6, "Mbps"],
  [1e3, "Kbps"],
  [1, "bps"],
];

export const count = (n: number) => {
  const { text, unit } = scaled(n, COUNT_UNITS);
  return unit ? `${text}${unit}` : text;
};
export const bytes = (n: number) => scaled(n, BYTE_UNITS);
export const bits = (n: number) => scaled(n, BIT_UNITS);
export const bytesText = (n: number) => {
  const b = bytes(n);
  return `${b.text} ${b.unit}`;
};
/** Three significant figures, for narrow columns such as bar labels. */
export const bytesShort = (n: number) => {
  const b = bytes(n);
  return `${Number(Number(b.text).toPrecision(3))} ${b.unit}`;
};
export const bitsText = (n: number) => {
  const b = bits(n);
  return `${b.text} ${b.unit}`;
};
export const percent = (share: number) => `${sig(share * 100)}%`;

/* ---------- The worked estimate, step by step. ---------- */

export interface Step {
  id: string;
  /** What is being computed. */
  label: string;
  /** The formula in words. */
  formula: string;
  /** The same formula with this estimate's numbers in it. */
  working: string;
  /** The answer, with units. */
  result: string;
}

export function workedSteps(i: CapacityInputs, r: CapacityResult): Step[] {
  const rs = percent(i.readShare);
  const ws = percent(1 - i.readShare);
  return [
    {
      id: "per-day",
      label: "Requests per day",
      formula: "daily active users × requests per user",
      working: `${group(i.dau)} × ${group(i.requestsPerUser)}`,
      result: `${group(r.requestsPerDay)} req/day`,
    },
    {
      id: "avg",
      label: "Average load",
      formula: "requests per day ÷ 86,400 s per day",
      working: `${group(r.requestsPerDay)} ÷ ${group(SECONDS_PER_DAY)}`,
      result: `${group(r.avgRps, r.avgRps < 10 ? 2 : 0)} req/s`,
    },
    {
      id: "peak",
      label: "Peak load",
      formula: "average × peak-to-average ratio",
      working: `${group(r.avgRps, 1)} × ${i.peakRatio}`,
      result: `${group(r.peakRps, r.peakRps < 10 ? 2 : 0)} req/s`,
    },
    {
      id: "split",
      label: "Peak reads and writes",
      formula: "peak × read share, peak × (1 − read share)",
      working: `${group(r.peakRps, 1)} × ${rs}, ${group(r.peakRps, 1)} × ${ws}`,
      result: `${group(r.peakReadRps, r.peakReadRps < 10 ? 2 : 0)} reads/s, ${group(r.peakWriteRps, r.peakWriteRps < 10 ? 2 : 0)} writes/s`,
    },
    {
      id: "store-day",
      label: "New data per day",
      formula: "requests per day × write share × bytes per write",
      working: `${group(r.requestsPerDay)} × ${ws} × ${group(i.bytesPerWrite)} B`,
      result: bytesText(r.storagePerDay),
    },
    {
      id: "store-year",
      label: "New data per year",
      formula: "per day × 365",
      working: `${bytesText(r.storagePerDay)} × 365`,
      result: bytesText(r.storagePerYear),
    },
    {
      id: "store-total",
      label: "Stored over retention, replicated",
      formula: "per year × retention years × replication factor",
      working: `${bytesText(r.storagePerYear)} × ${i.retentionYears} × ${i.replication}`,
      result: bytesText(r.storageTotal),
    },
    {
      id: "in",
      label: "Inbound bandwidth at peak",
      formula: "(peak req/s × request size + peak writes/s × bytes per write) × 8 bits per byte",
      working: `(${group(r.peakRps, 1)} × ${group(i.requestBytes)} B + ${group(r.peakWriteRps, 1)} × ${group(i.bytesPerWrite)} B) × 8 = ${bitsText(r.inboundRequestBps)} + ${bitsText(r.inboundUploadBps)} uploaded`,
      result: bitsText(r.inboundBps),
    },
    {
      id: "out",
      label: "Outbound bandwidth at peak",
      formula: "peak req/s × response size × 8 bits per byte",
      working: `${group(r.peakRps, 1)} × ${group(i.responseBytes)} B × 8`,
      result: bitsText(r.outboundBps),
    },
    {
      id: "servers",
      label: "Servers at peak",
      formula: "⌈peak req/s ÷ (req/s per server × target utilisation)⌉",
      working: `⌈${group(r.peakRps, 1)} ÷ (${group(i.rpsPerServer)} × ${percent(i.targetUtilisation)})⌉ = ⌈${group(r.peakRps / r.usableRpsPerServer, 2)}⌉`,
      result: `${group(r.servers)} servers`,
    },
    {
      id: "cache",
      label: "Cache for the hot 20% of a day's reads",
      formula: "requests per day × read share × 0.2 × response size",
      working: `${group(r.requestsPerDay)} × ${rs} × 0.2 × ${group(i.responseBytes)} B`,
      result: bytesText(r.cacheBytes),
    },
  ];
}

/* ---------- Presets: illustrative assumptions, not any company's real figures. ---------- */

export interface Preset {
  id: string;
  label: string;
  inputs: CapacityInputs;
}

export const PRESETS: Preset[] = [
  {
    id: "shortener",
    label: "URL shortener",
    inputs: {
      dau: 20_000_000,
      requestsPerUser: 5,
      peakRatio: 3,
      readShare: 0.99,
      requestBytes: 500,
      responseBytes: 500,
      bytesPerWrite: 500,
      retentionYears: 5,
      replication: 3,
      rpsPerServer: 2_000,
      targetUtilisation: 0.6,
    },
  },
  {
    id: "chat",
    label: "Chat app",
    inputs: {
      dau: 50_000_000,
      requestsPerUser: 40,
      peakRatio: 2,
      readShare: 0.5,
      requestBytes: 300,
      responseBytes: 1_000,
      bytesPerWrite: 200,
      retentionYears: 3,
      replication: 3,
      rpsPerServer: 5_000,
      targetUtilisation: 0.6,
    },
  },
  {
    id: "photos",
    label: "Photo feed",
    inputs: {
      dau: 10_000_000,
      requestsPerUser: 30,
      peakRatio: 3,
      readShare: 0.99,
      requestBytes: 1_000,
      responseBytes: 20_000,
      bytesPerWrite: 2_000_000,
      retentionYears: 5,
      replication: 3,
      rpsPerServer: 1_000,
      targetUtilisation: 0.6,
    },
  },
];
