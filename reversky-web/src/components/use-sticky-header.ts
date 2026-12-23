"use client";

import { useLayoutEffect, useRef } from "react";

export function useStickyHeader(enabled: boolean) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const header = ref.current;
    if (!enabled || !header) return;

    const root = document.documentElement;
    // Share the measured height with anchor scrolling and the deck builder.
    const measure = () => root.style.setProperty("--sticky-header-height", `${header.offsetHeight}px`);

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--sticky-header-height");
    };
  }, [enabled]);

  return ref;
}
