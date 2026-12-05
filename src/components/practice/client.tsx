"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { useContentId } from "@/components/lesson/client";
import { Button, TextArea } from "@/components/ui";
import { getProgress, saveExercise, useProgress } from "@/lib/progress/store";
import { countWords, coveredCount, hasWritten, needsSave, PAD_ID, withAnswer, withTick, type ExerciseRecord } from "./answer";
import styles from "./practice.module.css";

/** Quiet enough not to write on every keystroke, short enough that a closed tab loses little. */
const SAVE_DELAY = 700;

const noopSubscribe = () => () => {};
/** False on the server and during hydration, true after. Saved state only appears once this is true. */
function useHydrated() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** Write the answer text into the stored record, keeping the rubric ticks already there. */
function commitAnswer(id: string, text: string) {
  const current = getProgress().exercises[id];
  if (needsSave(current, text)) saveExercise(id, withAnswer(current, text));
}

const COVERS = [
  "Requirements restated, with the numbers that size the design",
  "The interface: endpoints or calls, and what they return",
  "The data model, with the key choices justified",
  "The architecture, walked one request at a time",
  "What fails, what the user sees, and how you contain it",
  "What you would measure to know it is healthy",
];

export function AnswerPad() {
  const id = useContentId();
  const hydrated = useHydrated();
  const saved = useProgress().exercises[id ?? ""];
  // null until the learner types: until then the pad shows whatever is stored.
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const hintId = useId();

  const value = draft ?? saved?.answer ?? "";
  const pending = draft !== null && draft !== (saved?.answer ?? "");
  const words = countWords(value);

  useEffect(() => {
    if (!id || draft === null) return;
    const timer = window.setTimeout(() => commitAnswer(id, draft), SAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [id, draft]);

  // Leaving the page (a link, a closed tab, a hidden tab) writes whatever the debounce has not.
  useEffect(() => {
    if (!id) return;
    const ref = latest;
    const flush = () => {
      if (ref.current !== null) commitAnswer(id, ref.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, [id]);

  let status = "";
  if (hydrated) {
    if (!id) status = "Not saved: this pad is not inside an exercise.";
    else if (pending) status = "Saving";
    else if (hasWritten(saved?.answer)) status = "Saved in this browser";
    else status = "Nothing written yet. It saves as you type.";
  }

  return (
    <div className={styles.pad}>
      <div className={styles.covers}>
        <p className={styles.coversTitle} id={hintId}>
          A complete answer covers
        </p>
        <ol className={styles.coversList}>
          {COVERS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </div>
      <div className={styles.padField}>
        <label className={styles.padLabel} htmlFor={PAD_ID}>
          Your design
        </label>
        <TextArea
          id={PAD_ID}
          name="answer"
          className={styles.padInput}
          value={value}
          spellCheck
          aria-describedby={hintId}
          onChange={(event) => {
            latest.current = event.target.value;
            setDraft(event.target.value);
          }}
          onBlur={() => {
            if (id && latest.current !== null) commitAnswer(id, latest.current);
          }}
        />
        <div className={styles.padFoot}>
          {/* Only the settled state is announced; "Saving" would repeat on every pause. */}
          <p className={styles.status}>
            <span aria-live="polite">{pending ? "" : status}</span>
            <span aria-hidden="true">{pending ? status : ""}</span>
          </p>
          <p className={styles.count}>
            {words} {words === 1 ? "word" : "words"}
          </p>
        </div>
        <noscript>
          <p className={styles.status}>With scripting off, nothing you write here is saved.</p>
        </noscript>
      </div>
    </div>
  );
}

export interface RubricItem {
  /** Stable within the exercise; saved with the learner's self-assessment. */
  id: string;
  /** What a strong answer covers, as one checkable statement. */
  text: string;
}

export function Rubric({ items }: { items: RubricItem[] }) {
  const id = useContentId();
  const saved = useProgress().exercises[id ?? ""];
  // Outside an exercise there is nowhere to save, so ticks live in the component.
  const [local, setLocal] = useState<ExerciseRecord | undefined>(undefined);
  const rubric = id ? saved?.rubric : local?.rubric;
  const covered = coveredCount(items, rubric);
  const name = useId();

  function toggle(itemId: string, checked: boolean) {
    if (id) saveExercise(id, withTick(getProgress().exercises[id], itemId, checked));
    else setLocal((prev) => withTick(prev, itemId, checked));
  }

  return (
    <fieldset className={styles.rubric}>
      <legend className={styles.rubricLegend}>Self-assessment</legend>
      <p className={styles.rubricHint}>Tick a point only if your written design covers it. Half-covered counts as not covered.</p>
      <div className={styles.rows}>
        {items.map((item) => (
          <label key={item.id} className={styles.row}>
            <input
              type="checkbox"
              className={styles.check}
              name={name}
              value={item.id}
              checked={Boolean(rubric?.[item.id])}
              onChange={(event) => toggle(item.id, event.target.checked)}
            />
            <span>{item.text}</span>
          </label>
        ))}
      </div>
      <p className={styles.tally} aria-live="polite">
        <b>
          {covered} of {items.length}
        </b>{" "}
        covered
      </p>
    </fieldset>
  );
}

export function ModelAnswer({ children }: { children: ReactNode }) {
  const id = useContentId();
  const details = useRef<HTMLDetailsElement>(null);
  const [nudge, setNudge] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  function onSummary(event: MouseEvent<HTMLElement>) {
    if (details.current?.open || confirmed) return;
    // Read the store and the pad directly: a blur save from this same click has not re-rendered yet.
    const pad = document.getElementById(PAD_ID);
    const written = hasWritten(id ? getProgress().exercises[id]?.answer : null) || (pad instanceof HTMLTextAreaElement && hasWritten(pad.value));
    if (written) return;
    event.preventDefault();
    setNudge(true);
  }

  function showAnyway() {
    setConfirmed(true);
    setNudge(false);
    if (details.current) details.current.open = true;
  }

  function goBack() {
    setNudge(false);
    document.getElementById(PAD_ID)?.focus();
  }

  return (
    <div className={styles.model}>
      <details ref={details} className={styles.details} onToggle={(event) => event.currentTarget.open && setNudge(false)}>
        <summary className={styles.summary} onClick={onSummary}>
          <span className={styles.whenClosed}>Show the model answer</span>
          <span className={styles.whenOpen}>Hide the model answer</span>
        </summary>
        <div className={styles.body}>{children}</div>
      </details>
      <div aria-live="polite">
        {nudge && (
          <div className={styles.nudge}>
            <p>This exercise works best if you write your own design first. Even a rough outline gives you something to compare against.</p>
            <div className={styles.nudgeActions}>
              <Button size="sm" variant="primary" onClick={goBack}>
                Write my design first
              </Button>
              <Button size="sm" onClick={showAnyway}>
                Show it anyway
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
