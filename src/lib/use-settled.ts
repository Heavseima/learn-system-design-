"use client";

import { useEffect, useState } from "react";

function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * The value once it has stopped changing for `delay` ms. A lab's simulation is
 * one synchronous run that useDeferredValue cannot interrupt, so feeding it every
 * position of a slider drag queues up long tasks; feeding it the settled value
 * runs it once when the thumb pauses. A single keyboard step settles at once in
 * practice. Shallow-equal values keep the previous reference, so an object built
 * fresh each render does not loop.
 */
export function useSettled<T>(value: T, delay = 120): T {
  const [settled, setSettled] = useState(value);
  const same = shallowEqual(value, settled);
  useEffect(() => {
    if (same) return;
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, same, delay]);
  return settled;
}
