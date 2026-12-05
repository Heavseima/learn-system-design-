"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { flatten, group, KINDS, search, step, type Entry, type Group } from "./search";
import styles from "./search.module.css";

const noop = () => () => {};
const EMPTY: Entry[] = [];
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** True when a key press belongs to a text field, so "/" types a slash there. */
function inField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT";
}

type Loaded = { index: Entry[]; suggested: Entry[] };
type IndexState = Loaded | "loading" | "error";

// Shared across mounts (the bar renders one palette) so the index is fetched at most once per page view.
let pending: Promise<Loaded> | null = null;
function fetchIndex(): Promise<Loaded> {
  pending ??= fetch("/api/search-index").then((res) => {
    if (!res.ok) throw new Error(`search index: ${res.status}`);
    return res.json() as Promise<Loaded>;
  });
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

export function SearchPalette() {
  const router = useRouter();
  const ids = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [data, setData] = useState<IndexState>("loading");
  const index = typeof data === "object" ? data.index : EMPTY;
  const suggested = typeof data === "object" ? data.suggested : EMPTY;

  // Starts the fetch early (hover, focus) or on open; a failed fetch can be retried by opening again.
  const load = useCallback(() => {
    if (typeof data === "object") return;
    setData("loading");
    fetchIndex().then(setData, () => setData("error"));
  }, [data]);
  // The server renders "Ctrl K"; the client swaps in the Mac glyph after hydration.
  const shortcut = useSyncExternalStore(noop, () => (isMac() ? "⌘ K" : "Ctrl K"), () => "Ctrl K");

  const groups: Group[] = useMemo(() => {
    if (!query.trim()) return [{ kind: "lesson", label: "Places to start", hits: suggested.map((entry) => ({ entry, score: 0 })) }];
    return group(search(index, query));
  }, [index, query, suggested]);
  const flat = useMemo(() => flatten(groups), [groups]);
  // Row number where each group starts, so options get stable positions.
  const starts = useMemo(() => groups.map((_, gi) => groups.slice(0, gi).reduce((sum, g) => sum + g.hits.length, 0)), [groups]);
  const total = query.trim() ? flat.length : 0;
  const active = flat.length ? Math.min(selected, flat.length - 1) : -1;
  const optionId = (i: number) => `${ids}-opt-${i}`;

  const open = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    load();
    dialog.showModal();
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [load]);

  const close = useCallback(() => {
    dialogRef.current?.close();
  }, []);

  const go = (entry: Entry) => {
    close();
    router.push(entry.h);
  };

  // One global listener: Ctrl+K or Cmd+K anywhere, "/" outside fields.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialogRef.current?.open) close();
        else open();
      } else if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !inField(event.target) && !dialogRef.current?.open) {
        event.preventDefault();
        open();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  // Keep the selected row in view as the arrows move it.
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector(`[id="${ids}-opt-${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, ids]);

  const onInputKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setSelected(step(active, event.key === "ArrowDown" ? 1 : -1, flat.length));
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0) go(flat[active]);
    }
  };

  const kindLabel = (k: Entry["k"]) => KINDS.find((x) => x.id === k)?.one ?? k;

  return (
    <>
      <button ref={buttonRef} type="button" className={styles.trigger} onClick={open} onPointerEnter={load} onFocus={load} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K /">
        <span>Search</span>
        <kbd className={styles.hint} aria-hidden="true">{shortcut}</kbd>
      </button>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={`${ids}-title`}
        onClose={() => {
          setQuery("");
          setSelected(0);
          buttonRef.current?.focus();
        }}
        onClick={(event) => {
          // A click on the backdrop lands on the dialog element itself.
          if (event.target === dialogRef.current) close();
        }}
      >
        <div className={styles.panel}>
          <div className={styles.head}>
            <h2 id={`${ids}-title`} className={styles.title}>
              Search
            </h2>
            <button type="button" className={styles.close} onClick={close}>
              Close
            </button>
          </div>
          <label className={styles.label} htmlFor={`${ids}-input`}>
            Lessons, labs, case studies, practice and reference
          </label>
          <input
            ref={inputRef}
            id={`${ids}-input`}
            className={styles.input}
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Try “error budget” or “kafka”"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls={`${ids}-list`}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={onInputKey}
          />
          <p className={styles.status} aria-live="polite">
            {data === "error"
              ? "The search index did not load. Close search and open it again to retry."
              : data === "loading"
                ? "Loading the index"
                : query.trim()
                  ? total === 1
                    ? "1 result"
                    : `${total} results`
                  : "Type to search titles and summaries"}
          </p>

          {typeof data === "object" && query.trim() && total === 0 && (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Nothing matches &ldquo;{query.trim()}&rdquo;</p>
              <p>Every word has to appear in a title or summary. Try fewer words, a broader term such as &ldquo;cache&rdquo; or &ldquo;replication&rdquo;, or browse the Learn page.</p>
            </div>
          )}
          <div ref={listRef} id={`${ids}-list`} role="listbox" aria-label="Results" className={styles.list}>
            {groups.map((g, gi) => (
              <div key={g.kind + g.label} role="group" aria-labelledby={`${ids}-${g.kind}-${g.label.length}`} className={styles.group}>
                <p id={`${ids}-${g.kind}-${g.label.length}`} className={styles.groupHead}>
                  <span>{g.label}</span>
                  {query.trim() && <span className={styles.count}>{g.hits.length}</span>}
                </p>
                {g.hits.map(({ entry }, hi) => {
                  const i = starts[gi] + hi;
                  return (
                    <div
                      key={`${entry.k}:${entry.h}:${entry.t}`}
                      id={optionId(i)}
                      role="option"
                      aria-selected={i === active}
                      className={styles.option}
                      onMouseMove={() => i !== active && setSelected(i)}
                      onClick={() => go(entry)}
                    >
                      <span className={styles.optionTitle}>{entry.t}</span>
                      <span className={styles.optionSummary}>{entry.s}</span>
                      {!query.trim() && <span className={styles.optionKind}>{kindLabel(entry.k)}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className={styles.keys} aria-hidden="true">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> move
            </span>
            <span>
              <kbd>Enter</kbd> open
            </span>
            <span>
              <kbd>Esc</kbd> close
            </span>
          </p>
        </div>
      </dialog>
    </>
  );
}
