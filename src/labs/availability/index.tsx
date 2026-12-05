"use client";

import { useMemo, useState } from "react";
import { BarList, LabShell, LineChart, LiveRegion } from "@/components/lab";
import { Button, Field, Figure, Notice, NumberField, Segmented, Select, Slider, Stat, Stats, TextInput, table } from "@/components/ui";
import { ChainDrawing } from "./ChainDrawing";
import {
  alertTable,
  durationText,
  errorBudget,
  evaluateChain,
  formatDuration,
  formatPercent,
  PERIODS,
  type Component,
} from "./model";
import styles from "./availability.module.css";

const PRESETS = ["0.99", "0.995", "0.999", "0.9995", "0.9999"] as const;
const AVAILABILITY_OPTIONS = [...PRESETS.map((value) => ({ value: value as string, label: `${formatPercent(Number(value))}%` })), { value: "custom", label: "Custom" }];
const FAILOVER_OPTIONS = [
  { value: "none", label: "None" },
  { value: "0.999", label: "99.9%" },
  { value: "0.9999", label: "99.99%" },
  { value: "0.99999", label: "99.999%" },
];
const SLO_OPTIONS = ["0.99", "0.995", "0.999", "0.9995", "0.9999"].map((value) => ({ value, label: `${formatPercent(Number(value))}%` }));
const PERIOD_LABEL = { year: "a year", month: "a month", week: "a week", day: "a day" } as const;

interface Row extends Component {
  /** The custom field is shown even when its value happens to match a preset. */
  custom: boolean;
}

const INITIAL: Row[] = [
  { id: "c1", name: "Load balancer", availability: 0.9999, replicas: 1, failover: null, custom: false },
  { id: "c2", name: "API", availability: 0.999, replicas: 3, failover: null, custom: false },
  { id: "c3", name: "Cache", availability: 0.999, replicas: 1, failover: null, custom: false },
  { id: "c4", name: "Database", availability: 0.9995, replicas: 1, failover: null, custom: false },
  { id: "c5", name: "Payment provider", availability: 0.995, replicas: 1, failover: null, custom: false },
];

const num = (value: number, digits = 6) => Number(value.toPrecision(digits)).toString();
/** A small percentage such as an error rate, to three significant figures. */
const pct = (fraction: number) => `${+(fraction * 100).toPrecision(3)}%`;
const grouped = (value: number) => Math.round(value).toLocaleString("en-US");

export default function AvailabilityLab() {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  const [slo, setSlo] = useState("0.999");
  const [windowDays, setWindowDays] = useState<"28" | "30">("30");
  const [rps, setRps] = useState(200);
  const [errorPct, setErrorPct] = useState(0.5);
  const [spentPct, setSpentPct] = useState(20);

  const chain = useMemo(() => evaluateChain(rows), [rows]);
  const budget = useMemo(
    () => errorBudget({ slo: Number(slo), windowDays: Number(windowDays), requestsPerSecond: rps, errorRate: errorPct / 100, spent: spentPct / 100 }),
    [slo, windowDays, rps, errorPct, spentPct],
  );
  const alerts = useMemo(() => alertTable(Number(slo), Number(windowDays), budget.burnRate), [slo, windowDays, budget.burnRate]);
  const burnSeries = useMemo(() => {
    const days = Number(windowDays);
    const remaining = 100 - spentPct;
    const perDay = budget.burnRate * (100 / days);
    const points = Array.from({ length: 61 }, (_, i) => {
      const x = (days * i) / 60;
      return { x, y: Math.max(0, remaining - perDay * x) };
    });
    const steady = Array.from({ length: 61 }, (_, i) => {
      const x = (days * i) / 60;
      return { x, y: Math.max(0, remaining - (100 / days) * x) };
    });
    return [
      { name: "At the current error rate", points, weight: "heavy" as const },
      { name: "At burn rate 1, the budget lasts the window", points: steady, style: "dashed" as const },
    ];
  }, [windowDays, spentPct, budget.burnRate]);

  const update = (id: string, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const move = (index: number, by: -1 | 1) =>
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row);
      return next;
    });
  const add = () =>
    setRows((current) => {
      const id = `c${Math.max(0, ...current.map((row) => Number(row.id.slice(1)) || 0)) + 1}`;
      return [...current, { id, name: "Service", availability: 0.999, replicas: 1, failover: null, custom: false }];
    });

  const weakestName = chain.weakest >= 0 ? rows[chain.weakest].name : "none";
  const blockFormula = rows
    .map((row, i) => {
      const stack = row.replicas > 1 ? `(1 − (1 − ${num(row.availability)})^${row.replicas})` : num(row.availability);
      const withFailover = row.failover !== null && row.replicas > 1 ? `${stack} × ${num(row.failover)}` : stack;
      return `${row.name}: ${withFailover} = ${num(chain.blocks[i], 12)}`;
    })
    .join("\n");
  const sloFraction = Number(slo);

  const controls = (
    <>
      <ol className={styles.editor} aria-label="Components in the chain, in request order">
        {rows.map((row, i) => {
          const choice = row.custom || !PRESETS.includes(String(row.availability) as (typeof PRESETS)[number]) ? "custom" : String(row.availability);
          return (
            <li key={row.id}>
              <fieldset className={styles.component} data-weak={i === chain.weakest}>
                <legend>
                  <span className={styles.legendNo}>{String(i + 1).padStart(2, "0")}</span>
                  {row.name || "Unnamed"}
                </legend>
                <Field label="Name" htmlFor={`${row.id}-name`}>
                  <TextInput id={`${row.id}-name`} value={row.name} maxLength={40} autoComplete="off" onChange={(event) => update(row.id, { name: event.target.value })} />
                </Field>
                <div className={styles.pair}>
                  <Select
                    id={`${row.id}-avail`}
                    label="Availability"
                    value={choice}
                    options={AVAILABILITY_OPTIONS}
                    onChange={(value) => (value === "custom" ? update(row.id, { custom: true }) : update(row.id, { custom: false, availability: Number(value) }))}
                  />
                  <NumberField id={`${row.id}-replicas`} label="Replicas" value={row.replicas} min={1} max={9} step={1} onChange={(value) => update(row.id, { replicas: Math.min(9, Math.max(1, Math.round(value))) })} />
                </div>
                {choice === "custom" && (
                  <NumberField
                    id={`${row.id}-custom`}
                    label="Custom availability, %"
                    value={Number((row.availability * 100).toFixed(6))}
                    min={50}
                    max={99.99999}
                    step={0.001}
                    onChange={(value) => update(row.id, { availability: Math.min(0.9999999, Math.max(0.5, value / 100)) })}
                  />
                )}
                {row.replicas > 1 && (
                  <Select
                    id={`${row.id}-failover`}
                    label="Failover element in the path"
                    hint="None when clients can reach any replica directly"
                    value={row.failover === null ? "none" : String(row.failover)}
                    options={FAILOVER_OPTIONS}
                    onChange={(value) => update(row.id, { failover: value === "none" ? null : Number(value) })}
                  />
                )}
                <div className={styles.actions}>
                  <Button size="sm" variant="quiet" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move up: ${row.name}`}>
                    Move up
                  </Button>
                  <Button size="sm" variant="quiet" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move down: ${row.name}`}>
                    Move down
                  </Button>
                  <Button size="sm" variant="quiet" onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))} aria-label={`Remove: ${row.name}`}>
                    Remove
                  </Button>
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      <div className={styles.chainActions}>
        <Button onClick={add} disabled={rows.length >= 8}>
          Add component
        </Button>
        <Button variant="quiet" onClick={() => setRows(INITIAL)}>
          Reset chain
        </Button>
      </div>
    </>
  );

  return (
    <LabShell
      controls={controls}
      notice={[
        "Set the database to 2 replicas behind a 99.99% failover: the block rises to about 99.99%, capped by the failover element, not to the 99.99998% the parallel formula alone promises.",
        "Raise the API from 3 replicas to 9: the composite does not move, because three 99.9% replicas are already 99.9999999% and the rest of the chain sets the total.",
        "Set the payment provider to 99%: it now accounts for most of the yearly downtime in the bar list, and no redundancy in your own components wins that back.",
        "Remove the cache. If the service can still answer from the database while the cache is down, the cache was never a hard dependency and did not belong in the series chain.",
        "In the error budget, set the error rate to 1.44% against a 99.9% SLO: burn rate 14.4, the fast page fires after one hour, and a full 30-day budget is gone in about 2.1 days.",
      ]}
      model={
        <>
          This is a steady-state model, not a measurement. It assumes every component is a hard dependency in series, replicas are identical and{" "}
          <strong>fail independently</strong>, and a failover element switches instantly and perfectly. Real outages are correlated: a bad deploy, a shared
          zone, a full disk or an expired certificate takes every replica down at once, which is why measured availability sits well below these figures.
          Retries, partial degradation, detection and switch-over time are left out. Downtime per period uses a 365.25-day year and a 30.44-day month and is
          an expected value, not a forecast. The error budget assumes a request-based SLO and a constant error rate.
        </>
      }
    >
      <Figure title="Dependency chain" number="Fig. 1" grid caption="Each block is a component: replicas in parallel between two rails, blocks in series on one wire. A dashed diamond is a failover element every request passes. The weakest block is filled.">
        <ChainDrawing components={rows} blocks={chain.blocks} weakest={chain.weakest} />
      </Figure>

      {rows.length === 0 ? (
        <Notice kind="empty" title="The chain is empty" action={<Button onClick={add}>Add component</Button>}>
          Add the components a request must pass through, in order: the load balancer, your service, its database and any third party it calls.
        </Notice>
      ) : (
        <>
          <LiveRegion>
            <Stats>
              <Stat label="Composite availability" value={formatPercent(chain.composite)} unit="%" note={`${chain.nines.toFixed(2)} nines, a model`} />
              {PERIODS.map((period) => {
                const d = formatDuration(chain.downtime[period]);
                return <Stat key={period} label={`Downtime ${PERIOD_LABEL[period]}`} value={d.value} unit={d.unit} />;
              })}
            </Stats>
          </LiveRegion>

          <pre className={styles.formula} aria-label="Working">
            {`Parallel: 1 − (1 − a)^n.  Series: multiply.\n${blockFormula}\nComposite = ${chain.blocks.map((b) => num(b, 12)).join(" × ")} = ${num(chain.composite, 8)}\nDowntime a year = (1 − ${num(chain.composite, 8)}) × 8,766 h = ${durationText(chain.downtime.year)}`}
          </pre>

          <Notice title="This assumes failures are independent">
            The parallel formula only holds when replicas fail for unrelated reasons. Replicas that share a zone, a deploy, a config push or a dependency fail
            together, and then n replicas behave like one. Treat every figure here as an upper bound.
          </Notice>

          <BarList
            title="Downtime a year each block is responsible for (what it would save if it never failed)"
            items={rows.map((row, i) => ({ label: row.name || `Component ${i + 1}`, value: chain.attributable[i], display: durationText(chain.attributable[i]), strong: i === chain.weakest }))}
          />

          <div className={table.wrap}>
            <table className={table.table}>
              <caption className={styles.source}>Each block, in request order. The weakest is {weakestName}.</caption>
              <thead>
                <tr>
                  <th scope="col">Component</th>
                  <th scope="col" className={table.num}>Per replica</th>
                  <th scope="col" className={table.num}>Replicas</th>
                  <th scope="col" className={table.num}>Block</th>
                  <th scope="col" className={table.num}>Downtime a year alone</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.id}>
                    <td>
                      {row.name}
                      {i === chain.weakest && <span className={styles.yes}> weakest</span>}
                    </td>
                    <td className={table.num}>{formatPercent(row.availability)}%</td>
                    <td className={table.num}>
                      {row.replicas}
                      {row.failover !== null && row.replicas > 1 ? `, failover ${formatPercent(row.failover)}%` : ""}
                    </td>
                    <td className={table.num}>{formatPercent(chain.blocks[i])}%</td>
                    <td className={table.num}>{durationText((1 - chain.blocks[i]) * 365.25 * 86_400)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <section className={styles.section} aria-labelledby="budget-title">
        <h2 id="budget-title" className={styles.sectionTitle}>
          Error budget and burn rate
        </h2>
        <p className={styles.sectionLead}>
          An SLO of {formatPercent(sloFraction)}% leaves {pct(1 - sloFraction)} of requests in the window free to fail. Burn rate is how fast you spend
          that: 1 means the budget lasts exactly the window.
        </p>
        <div className={styles.inputs}>
          <Select id="slo" label="SLO" value={slo} options={SLO_OPTIONS} onChange={setSlo} />
          <Segmented
            name="window"
            legend="Window"
            value={windowDays}
            options={[
              { value: "28", label: "28 days" },
              { value: "30", label: "30 days" },
            ]}
            onChange={setWindowDays}
          />
          <NumberField id="rps" label="Requests per second" value={rps} min={0} step={10} onChange={(v) => setRps(Math.max(0, v))} />
          <NumberField id="error-rate" label="Current error rate, %" value={errorPct} min={0} max={100} step={0.01} onChange={(v) => setErrorPct(Math.min(100, Math.max(0, v)))} />
          <Slider id="spent" label="Budget already spent" value={spentPct} min={0} max={100} step={1} display={`${spentPct}%`} onChange={setSpentPct} />
        </div>

        <LiveRegion>
          <Stats>
            <Stat label="Allowed bad minutes" value={budget.allowedBadMinutes.toFixed(1)} unit="min" note={`in ${windowDays} days`} />
            <Stat label="Allowed bad requests" value={grouped(budget.allowedBadRequests)} unit="req" note={`of ${grouped(budget.totalRequests)}`} />
            <Stat label="Burn rate" value={Number.isFinite(budget.burnRate) ? budget.burnRate.toFixed(2) : "∞"} unit="×" />
            <Stat label="A full budget lasts" value={formatDuration(budget.exhaustFullSeconds).value} unit={formatDuration(budget.exhaustFullSeconds).unit} />
            <Stat label="What is left runs out in" value={formatDuration(budget.exhaustRemainingSeconds).value} unit={formatDuration(budget.exhaustRemainingSeconds).unit} />
          </Stats>
        </LiveRegion>

        <pre className={styles.formula} aria-label="Working">
          {`Budget = (1 − ${num(sloFraction)}) × ${windowDays} d × 1,440 min/d = ${budget.allowedBadMinutes.toFixed(2)} min\nBad requests = ${num(1 - sloFraction)} × ${rps} req/s × ${grouped(budget.windowSeconds)} s = ${grouped(budget.allowedBadRequests)}\nBurn rate = ${num(errorPct / 100)} / ${num(1 - sloFraction)} = ${budget.burnRate.toFixed(2)}\nFull budget lasts ${windowDays} d / ${budget.burnRate.toFixed(2)} = ${durationText(budget.exhaustFullSeconds)}; ${100 - spentPct}% left lasts ${durationText(budget.exhaustRemainingSeconds)}`}
        </pre>

        <Figure title="Budget remaining over the window" number="Fig. 2">
          <LineChart
            title={`Share of the ${windowDays}-day error budget left, starting from ${100 - spentPct}%`}
            series={burnSeries}
            xLabel="Days from now"
            yLabel="Budget left, %"
            yMax={100}
            xFormat={(v) => `${+v.toFixed(0)} d`}
            yFormat={(v) => `${v}%`}
          />
        </Figure>

        <div className={table.wrap}>
          <table className={table.table}>
            <caption className={styles.source}>
              Multiwindow, multi-burn-rate alerts. Thresholds from the Google SRE Workbook, chapter &ldquo;Alerting on SLOs&rdquo;, table 5-8 (
              <a href="https://sre.google/workbook/alerting-on-slos/">sre.google/workbook/alerting-on-slos</a>), recommended there for a 99.9% SLO and a 30-day
              window. Both windows must exceed the burn rate to fire. Budget consumed is recomputed for your window.
            </caption>
            <thead>
              <tr>
                <th scope="col">Severity</th>
                <th scope="col" className={table.num}>Long window</th>
                <th scope="col" className={table.num}>Short window</th>
                <th scope="col" className={table.num}>Burn rate</th>
                <th scope="col" className={table.num}>Error rate</th>
                <th scope="col" className={table.num}>Budget consumed</th>
                <th scope="col">At the current rate</th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((alert) => (
                <tr key={`${alert.severity}${alert.longHours}`}>
                  <td>{alert.severity}</td>
                  <td className={table.num}>{alert.longHours >= 24 ? `${alert.longHours / 24} d` : `${alert.longHours} h`}</td>
                  <td className={table.num}>{alert.shortMinutes >= 60 ? `${alert.shortMinutes / 60} h` : `${alert.shortMinutes} min`}</td>
                  <td className={table.num}>{alert.burnRate}</td>
                  <td className={table.num}>{pct(alert.errorRateThreshold)}</td>
                  <td className={table.num}>{(alert.budgetConsumed * 100).toFixed(1)}%</td>
                  <td>{alert.detectionSeconds === null ? "Does not fire" : <span className={styles.yes}>Fires after {durationText(alert.detectionSeconds)}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </LabShell>
  );
}
