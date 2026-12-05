"use client";

import { useEffect, type RefObject } from "react";

/**
 * A box that scrolls sideways has to be reachable by keyboard to be scrolled
 * (WCAG 2.1.1); one that fits stays out of the tab order so it is not an empty stop.
 */
export function useScrollFocus(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const sync = () => {
      if (node.scrollWidth > node.clientWidth + 1) node.tabIndex = 0;
      else node.removeAttribute("tabindex");
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
}
