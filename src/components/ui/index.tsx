import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import styles from "./ui.module.css";

/**
 * The shared control and surface kit. Every screen in the app is built from
 * these so the sheet reads as one drawing. No colours or fonts are set outside
 * src/styles/tokens.css.
 */

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "quiet";

interface ButtonOwnProps {
  variant?: Variant;
  size?: "md" | "sm";
  /** For toggle buttons: draws the pressed state and sets aria-pressed. */
  pressed?: boolean;
}

const buttonClass = ({ variant = "secondary", size = "md", pressed }: ButtonOwnProps, extra?: string) =>
  cx(
    styles.button,
    variant === "primary" && styles.primary,
    variant === "quiet" && styles.quiet,
    size === "sm" && styles.small,
    pressed && styles.pressed,
    extra,
  );

export function Button({ variant, size, pressed, className, type = "button", ...rest }: ButtonOwnProps & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, pressed }, className)}
      aria-pressed={pressed === undefined ? undefined : pressed}
      {...rest}
    />
  );
}

export function ButtonLink({ variant, size, className, ...rest }: ButtonOwnProps & ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant, size }, className)} {...rest} />;
}

export function Field({ label, value, hint, htmlFor, children }: { label: string; value?: ReactNode; hint?: ReactNode; htmlFor: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={htmlFor}>
        <span>{label}</span>
        {value !== undefined && <output className={styles.value} htmlFor={htmlFor}>{value}</output>}
      </label>
      {children}
      {hint !== undefined && <p className={styles.hint}>{hint}</p>}
    </div>
  );
}

interface SliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Text shown beside the label, e.g. "250 ms". Defaults to the raw value. */
  display?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export function Slider({ id, label, value, min, max, step = 1, display, hint, disabled, onChange }: SliderProps) {
  return (
    <Field label={label} value={display ?? value} hint={hint} htmlFor={id}>
      <input
        id={id}
        className={styles.range}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </Field>
  );
}

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  hint?: ReactNode;
  onChange: (value: number) => void;
}

export function NumberField({ id, label, value, min, max, step, hint, onChange }: NumberFieldProps) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <input
        id={id}
        name={id}
        className={styles.input}
        type="number"
        inputMode="decimal"
        autoComplete="off"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </Field>
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
}

export function Select<T extends string>({ id, label, value, options, hint, onChange }: { id: string; label: string; value: T; options: Option<T>[]; hint?: ReactNode; onChange: (value: T) => void }) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <select id={id} name={id} className={styles.select} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A radio group drawn as one strip. Use for two to five mutually exclusive modes. */
export function Segmented<T extends string>({ name, legend, value, options, onChange }: { name: string; legend: string; value: T; options: Option<T>[]; onChange: (value: T) => void }) {
  return (
    <fieldset className={styles.segmented}>
      <legend>{legend}</legend>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option.value} className={styles.segment}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function TextInput({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(styles.input, className)} {...rest} />;
}

export function TextArea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cx(styles.textarea, className)} {...rest} />;
}

/** A row of figures. Children are <Stat> elements. */
export function Stats({ children }: { children: ReactNode }) {
  return <dl className={styles.stats}>{children}</dl>;
}

export function Stat({ label, value, unit, note }: { label: string; value: ReactNode; unit?: string; note?: ReactNode }) {
  return (
    <div className={styles.stat}>
      <dt className={styles.statLabel}>{label}</dt>
      <dd className={styles.statValue}>
        {value}
        {/* The hidden space keeps "389 requests" from being read as one word; the gap on screen comes from the margin. */}
        {unit && <span className="visually-hidden"> </span>}
        {unit && <span className={styles.statUnit}>{unit}</span>}
      </dd>
      {note && <dd className={styles.statNote} style={{ margin: 0 }}>{note}</dd>}
    </div>
  );
}

/** The bordered frame a drawing, chart or simulation sits in. */
export function Figure({ title, number, caption, grid, children, className }: { title?: string; number?: string; caption?: ReactNode; grid?: boolean; children: ReactNode; className?: string }) {
  return (
    <figure className={cx(styles.figure, className)}>
      {(title || number) && (
        <div className={styles.figureHead}>
          {title && <span className={styles.figureTitle}>{title}</span>}
          {number && <span className={styles.figureNo}>{number}</span>}
        </div>
      )}
      <div className={cx(styles.figureBody, grid && styles.gridded)}>{children}</div>
      {caption && <figcaption className={styles.figureCaption}>{caption}</figcaption>}
    </figure>
  );
}

/** Empty, error and info states. Say what is here, why, and the one next action. */
export function Notice({
  kind = "info",
  title,
  children,
  action,
  level = 3,
}: {
  kind?: "info" | "empty" | "error";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** Heading level of the title. Use 2 when the notice sits straight under the page's h1. */
  level?: 2 | 3;
}) {
  const Title = level === 2 ? "h2" : "h3";
  return (
    <div className={cx(styles.notice, kind === "error" && styles.noticeError, kind === "info" && styles.noticeInfo)} role={kind === "error" ? "alert" : undefined}>
      <Title className={styles.noticeTitle}>{title}</Title>
      {children && <div className={styles.noticeBody}>{children}</div>}
      {action && <div className={styles.noticeAction}>{action}</div>}
    </div>
  );
}

export function Skeleton({ width, height }: { width?: string; height?: string }) {
  return <span className={styles.skeleton} style={{ width, height }} aria-hidden="true" />;
}

/** Class names for hand-built tables: <div className={table.wrap}><table className={table.table}>. */
export const table = { wrap: styles.tableWrap, table: styles.table, num: styles.numCell };
