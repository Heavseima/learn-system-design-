/**
 * Availability and error-budget arithmetic. Pure and deterministic: no React,
 * no DOM, no randomness, so every figure the lab shows can be checked by hand.
 *
 * Availabilities are fractions (0.999), never percentages, inside this module.
 */

export const SECONDS = {
  day: 86_400,
  week: 7 * 86_400,
  /** A mean Gregorian month: 365.25 / 12 = 30.4375 days. */
  month: (365.25 / 12) * 86_400,
  /** A mean year including leap days: 365.25 days, 8,766 hours. */
  year: 365.25 * 86_400,
} as const;

export type Period = keyof typeof SECONDS;
export const PERIODS: Period[] = ["year", "month", "week", "day"];

export interface Component {
  id: string;
  name: string;
  /** Availability of one replica, as a fraction. */
  availability: number;
  /** Identical replicas in parallel. 1 means no redundancy. */
  replicas: number;
  /**
   * Availability of a failover element (a VIP, a DNS switch, a leader election)
   * that every request must pass to reach the replicas. null when clients can
   * reach any replica directly.
   */
  failover: number | null;
}

/** n identical, independent replicas in parallel: up while at least one is up. */
export function parallel(a: number, n: number): number {
  const replicas = Math.max(1, Math.floor(n));
  return 1 - (1 - a) ** replicas;
}

/** Elements in series: up only while every one is up. */
export function series(values: number[]): number {
  return values.reduce((product, a) => product * a, 1);
}

/** One block of the chain: its replicas in parallel, then the failover element in series. */
export function componentAvailability(component: Component): number {
  const stack = parallel(component.availability, component.replicas);
  // A failover element only exists when there is something to fail over to.
  return component.failover !== null && component.replicas > 1 ? stack * component.failover : stack;
}

export interface ChainResult {
  /** Availability of each component block, in chain order. */
  blocks: number[];
  composite: number;
  unavailability: number;
  /** Expected downtime in seconds per period. */
  downtime: Record<Period, number>;
  /** Count of leading nines, e.g. 3.0 for 99.9%. */
  nines: number;
  /** Index of the block with the lowest availability, or -1 for an empty chain. */
  weakest: number;
  /**
   * For each block, the downtime per year that would disappear if that block
   * never failed: the composite's downtime minus the downtime of the chain
   * without it. This is what fixing that one block is worth.
   */
  attributable: number[];
}

export function downtime(unavailability: number): Record<Period, number> {
  return {
    year: unavailability * SECONDS.year,
    month: unavailability * SECONDS.month,
    week: unavailability * SECONDS.week,
    day: unavailability * SECONDS.day,
  };
}

export function nines(availability: number): number {
  if (availability >= 1) return Infinity;
  return -Math.log10(1 - availability);
}

export function evaluateChain(components: Component[]): ChainResult {
  const blocks = components.map(componentAvailability);
  const composite = series(blocks);
  const unavailability = 1 - composite;
  let weakest = -1;
  blocks.forEach((a, i) => {
    if (weakest < 0 || a < blocks[weakest]) weakest = i;
  });
  const attributable = blocks.map((_, i) => {
    const without = series(blocks.filter((__, j) => j !== i));
    return (without - composite) * SECONDS.year;
  });
  return { blocks, composite, unavailability, downtime: downtime(unavailability), nines: nines(composite), weakest, attributable };
}

/* Error budgets ------------------------------------------------------------ */

export interface BudgetInput {
  /** SLO as a fraction, e.g. 0.999. */
  slo: number;
  windowDays: number;
  requestsPerSecond: number;
  /** Current share of requests that fail, as a fraction. */
  errorRate: number;
  /** Share of this window's budget already spent, 0 to 1. */
  spent: number;
}

export interface BudgetResult {
  budgetFraction: number;
  windowSeconds: number;
  /** Bad minutes allowed in the window if failure is total while it lasts. */
  allowedBadMinutes: number;
  totalRequests: number;
  allowedBadRequests: number;
  /** errorRate / (1 - slo). 1 means the budget lasts exactly the window. */
  burnRate: number;
  /** Seconds until a full budget is gone at this burn rate. Infinity at zero errors. */
  exhaustFullSeconds: number;
  /** Seconds until what is left of the budget is gone. */
  exhaustRemainingSeconds: number;
}

export function errorBudget({ slo, windowDays, requestsPerSecond, errorRate, spent }: BudgetInput): BudgetResult {
  const budgetFraction = 1 - slo;
  const windowSeconds = windowDays * SECONDS.day;
  const totalRequests = requestsPerSecond * windowSeconds;
  const burnRate = budgetFraction > 0 ? errorRate / budgetFraction : Infinity;
  const exhaustFullSeconds = burnRate > 0 ? windowSeconds / burnRate : Infinity;
  const remaining = Math.max(0, 1 - spent);
  return {
    budgetFraction,
    windowSeconds,
    allowedBadMinutes: (budgetFraction * windowSeconds) / 60,
    totalRequests,
    allowedBadRequests: budgetFraction * totalRequests,
    burnRate,
    exhaustFullSeconds,
    exhaustRemainingSeconds: burnRate > 0 ? exhaustFullSeconds * remaining : Infinity,
  };
}

/**
 * Multiwindow, multi-burn-rate alerts: Google SRE Workbook, chapter 5
 * "Alerting on SLOs", table 5-8, recommended for a 99.9% SLO. Both windows
 * must exceed the burn rate for the alert to fire; the short window is 1/12
 * of the long one so the alert resets soon after the burn stops.
 */
export const SRE_ALERTS = [
  { severity: "Page", longHours: 1, shortMinutes: 5, burnRate: 14.4 },
  { severity: "Page", longHours: 6, shortMinutes: 30, burnRate: 6 },
  { severity: "Ticket", longHours: 72, shortMinutes: 360, burnRate: 1 },
] as const;

export interface AlertRow {
  severity: string;
  longHours: number;
  shortMinutes: number;
  burnRate: number;
  /** Error rate that crosses this alert's threshold, as a fraction. */
  errorRateThreshold: number;
  /** Budget burned by the time the long window is full at threshold: burn × long / window. */
  budgetConsumed: number;
  /** Would the current error rate, sustained, fire this alert? */
  fires: boolean;
  /**
   * Seconds from a step change to the current error rate until the long
   * window's average crosses the threshold: long × threshold / current burn.
   * null when it never fires.
   */
  detectionSeconds: number | null;
}

export function alertTable(slo: number, windowDays: number, currentBurn: number): AlertRow[] {
  const windowHours = windowDays * 24;
  return SRE_ALERTS.map((alert) => {
    const fires = currentBurn >= alert.burnRate;
    return {
      ...alert,
      errorRateThreshold: alert.burnRate * (1 - slo),
      budgetConsumed: (alert.burnRate * alert.longHours) / windowHours,
      fires,
      detectionSeconds: fires ? (alert.longHours * 3600 * alert.burnRate) / currentBurn : null,
    };
  });
}

/* Formatting --------------------------------------------------------------- */

/** A duration in the largest unit that keeps the number readable. */
export function formatDuration(seconds: number): { value: string; unit: string } {
  if (!Number.isFinite(seconds)) return { value: "never", unit: "" };
  const abs = Math.abs(seconds);
  const fmt = (v: number) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  if (abs >= 2 * 86_400) return { value: fmt(seconds / 86_400), unit: "days" };
  if (abs >= 3_600) return { value: fmt(seconds / 3_600), unit: "h" };
  if (abs >= 60) return { value: fmt(seconds / 60), unit: "min" };
  if (abs >= 1) return { value: fmt(seconds), unit: "s" };
  return { value: fmt(seconds * 1000), unit: "ms" };
}

export const durationText = (seconds: number) => {
  const { value, unit } = formatDuration(seconds);
  return unit ? `${value} ${unit}` : value;
};

/** A percentage that shows enough digits to tell 99.99% from 99.995%. */
export function formatPercent(fraction: number): string {
  const pct = fraction * 100;
  if (pct >= 100) return "100";
  // Show two significant digits of the unavailability, at least one decimal.
  const missing = 100 - pct;
  const decimals = Math.min(8, Math.max(1, Math.ceil(-Math.log10(missing)) + 1));
  const text = pct.toFixed(decimals);
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}
