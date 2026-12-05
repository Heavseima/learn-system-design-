"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Lab results that change while a control moves. A raw aria-live block would
 * re-read every figure on every slider step; this renders the block normally
 * and announces its text once, after the values have stopped changing.
 */
export function LiveRegion({ children, className, delay = 700 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let timer: number | undefined;
    let last = node.innerText;
    const observer = new MutationObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const text = node.innerText;
        if (text === last) return;
        last = text;
        // Lines become short sentences so a screen reader pauses between figures.
        setMessage(
          text
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean)
            .join(". "),
        );
      }, delay);
    });
    observer.observe(node, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [delay]);

  return (
    <>
      <div ref={ref} className={className}>
        {children}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {message}
      </p>
    </>
  );
}
