"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { clearLesson, markLesson, saveQuiz, useProgress } from "@/lib/progress/store";
import { useScrollFocus } from "@/lib/use-scroll-focus";
import styles from "./lesson.module.css";

/** The stable id of the lesson, case study or exercise being read. */
const ContentIdContext = createContext<string | null>(null);

export function ContentProvider({ id, children }: { id: string; children: ReactNode }) {
  return <ContentIdContext.Provider value={id}>{children}</ContentIdContext.Provider>;
}

export function useContentId(): string | null {
  return useContext(ContentIdContext);
}

/** Records that the reader opened this item. Renders nothing. */
export function TrackVisit() {
  const id = useContentId();
  useEffect(() => {
    if (id) markLesson(id, "started");
  }, [id]);
  return null;
}

export function ProgressMark({ id }: { id: string }) {
  const status = useProgress().lessons[id]?.status ?? "none";
  const label = status === "done" ? "Completed" : status === "started" ? "In progress" : "Not started";
  return <span className={styles.mark} data-status={status} role="img" aria-label={label} title={label} />;
}

export function CompleteButton() {
  const id = useContentId();
  const done = useProgress().lessons[id ?? ""]?.status === "done";
  const box = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  // The clicked button is replaced by the other one; without this, focus falls back to the page.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    box.current?.querySelector("button")?.focus();
  }, [done]);
  if (!id) return null;
  return (
    <div className={styles.finish} ref={box}>
      {done ? (
        <>
          <p className={styles.finishText}>Marked complete. It counts toward your progress.</p>
          <Button
            size="sm"
            onClick={() => {
              moved.current = true;
              clearLesson(id);
            }}
          >
            Mark as not done
          </Button>
        </>
      ) : (
        <>
          <Button
            variant="primary"
            onClick={() => {
              moved.current = true;
              markLesson(id, "done");
            }}
          >
            Mark complete
          </Button>
          <p className={styles.finishText}>Saved in this browser. Sign in to keep it across devices.</p>
        </>
      )}
    </div>
  );
}

export interface QuizQuestion {
  /** The question. Ask for a decision or a prediction, not a definition. */
  q: string;
  /** Three or four options. Wrong options should be mistakes people really make. */
  options: string[];
  /** Index of the correct option, from 0. */
  answer: number;
  /** Why the right answer is right, and where the tempting wrong one fails. */
  why: string;
}

/** A self-check at the end of a lesson. The score is saved against the current content id. */
export function Quiz({ questions }: { questions: QuizQuestion[] }) {
  const id = useContentId();
  const saved = useProgress().quizzes[id ?? ""];
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const [checked, setChecked] = useState(false);
  const draftKey = `loadbearing.quiz-draft:${id ?? ""}:${questions.length}`;

  // Picks made before checking survive a reload for this tab. Storage can be blocked; then they last for the page view.
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      const draft: unknown = raw ? JSON.parse(raw) : null;
      if (Array.isArray(draft) && draft.length === questions.length && draft.every((v) => v === null || Number.isInteger(v))) {
        // A one-off restore after hydration; the server cannot know the draft.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPicked(draft as (number | null)[]);
      }
    } catch {
      // No draft to restore.
    }
  }, [draftKey, questions.length]);

  function pick(next: (number | null)[]) {
    setPicked(next);
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify(next));
    } catch {
      // The draft is a convenience; the quiz works without it.
    }
  }
  const form = useRef<HTMLFormElement>(null);
  const scoreRef = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  // Checking disables every option and swaps the submit button out, so focus goes to the score;
  // trying again sends it back to the first question.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (checked) scoreRef.current?.focus();
    else form.current?.querySelector<HTMLInputElement>("input[type=radio]")?.focus();
  }, [checked]);

  const answered = picked.every((p) => p !== null);
  const score = picked.reduce<number>((sum, p, i) => sum + (p === questions[i].answer ? 1 : 0), 0);

  function check() {
    moved.current = true;
    setChecked(true);
    try {
      window.sessionStorage.removeItem(draftKey);
    } catch {
      // Nothing to clear.
    }
    if (id) saveQuiz(id, score, questions.length);
  }

  function retry() {
    moved.current = true;
    pick(questions.map(() => null));
    setChecked(false);
  }

  return (
    <form
      ref={form}
      className={styles.quiz}
      onSubmit={(event) => {
        event.preventDefault();
        if (answered) check();
      }}
    >
      {questions.map((question, qi) => (
        <fieldset key={qi} className={styles.question} disabled={checked}>
          <legend>
            <span className={styles.qNo}>{qi + 1}</span>
            {question.q}
          </legend>
          <div className={styles.options}>
            {question.options.map((option, oi) => {
              const state = !checked ? undefined : oi === question.answer ? "right" : picked[qi] === oi ? "wrong" : undefined;
              return (
                <label key={oi} className={styles.option} data-state={state}>
                  <input
                    type="radio"
                    name={`q${qi}`}
                    checked={picked[qi] === oi}
                    onChange={() => pick(picked.map((p, i) => (i === qi ? oi : p)))}
                  />
                  <span>{option}</span>
                </label>
              );
            })}
          </div>
          {checked && (
            <p className={styles.verdict}>
              <strong>{picked[qi] === question.answer ? "Correct." : `Not quite. The answer is option ${question.answer + 1}.`}</strong> {question.why}
            </p>
          )}
        </fieldset>
      ))}
      <div className={styles.quizFoot}>
        {checked ? (
          <>
            <p className={styles.score} role="status" ref={scoreRef} tabIndex={-1}>
              You scored <b>{score} of {questions.length}</b>.
            </p>
            <Button onClick={retry}>Try again</Button>
          </>
        ) : (
          <>
            <Button type="submit" variant="primary" disabled={!answered}>
              Check answers
            </Button>
            <p className={styles.score}>
              {saved ? (
                <>
                  Last attempt <b>{saved.score} of {saved.total}</b>.
                </>
              ) : (
                "Answer every question to check."
              )}
            </p>
          </>
        )}
      </div>
    </form>
  );
}

interface OutlineItem {
  id: string;
  href: string;
  title: string;
}

/** The lesson list of the current track, with a progress mark per lesson. Collapsed behind a button on narrow screens. */
export function Outline({ title, href, items, current }: { title: string; href: string; items: OutlineItem[]; current: string }) {
  const [open, setOpen] = useState(false);
  return (
    <nav className={styles.outline} aria-label={title}>
      <button type="button" className={styles.outlineToggle} aria-expanded={open} aria-controls="track-outline" onClick={() => setOpen(!open)}>
        Lessons in this track
      </button>
      <div id="track-outline" className={styles.outlineBody} data-open={open}>
        {/* Not a heading: it sits before the page's h1, and the nav is already named by aria-label. */}
        <p className={styles.outlineTitle}>
          <Link href={href}>{title}</Link>
        </p>
        <ol className={styles.outlineList}>
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href} className={styles.outlineLink} aria-current={item.id === current ? "page" : undefined}>
                <ProgressMark id={item.id} />
                <span>{item.title}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}

/** "On this page": built from the article's h2 headings after mount. */
export function Toc({ target }: { target: string }) {
  const [heads, setHeads] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLHeadingElement>(`#${target} h2[id]`);
    // Reading the rendered headings is a one-off sync from the DOM after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHeads(Array.from(nodes, (node) => ({ id: node.id, text: node.textContent ?? "" })));
  }, [target]);
  if (heads.length < 2) return null;
  return (
    <nav className={styles.toc} aria-label="On this page">
      <p className={styles.tocTitle}>On this page</p>
      <ul className={styles.tocList}>
        {heads.map((head) => (
          <li key={head.id}>
            <a href={`#${head.id}`}>{head.text}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A fenced code block with a copy control. Maps to `pre` in MDX. */
export function CodeBlock(props: ComponentProps<"pre">) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  useScrollFocus(ref);

  async function copy() {
    try {
      await navigator.clipboard.writeText(ref.current?.innerText ?? "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be refused; the text is still selectable.
    }
  }

  return (
    <div className={styles.code}>
      <pre ref={ref} {...props} />
      <button type="button" className={styles.copy} onClick={copy} aria-live="polite">
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
