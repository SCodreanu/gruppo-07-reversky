"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { mountProjection } from "./arena-projection";

type Motion = { clash: boolean; arrivals: string[]; duration: number };

/** Fixed projection and WebGL canvas, with the live cards in the same scaled world. */
export function ArenaViewport({ children, animation, onReady }: { children: ReactNode; animation: Motion; onReady: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useRef<ReturnType<typeof mountProjection> | null>(null);

  useLayoutEffect(() => {
    const element = root.current;
    const surface = canvas.current;
    if (!element || !surface) return;
    const cancel = new AbortController();
    const stage = mountProjection(element, cancel.signal);
    layout.current = stage;
    function withTimeout(promise: Promise<unknown>, duration: number) {
      let timeout: number;
      const deadline = new Promise<void>(resolve => { timeout = window.setTimeout(resolve, duration); });
      return Promise.race([promise, deadline]).finally(() => window.clearTimeout(timeout));
    }
    const art = withTimeout(Promise.allSettled(Array.from(
      element.querySelectorAll<HTMLImageElement>("img[data-card-art], img.arena-back"), image => image.decode(),
    )), 2500);
    const fallback = new window.Image();
    fallback.src = "/images/arena/stone-fallback.webp";
    async function reveal() {
      await art;
      if (element?.dataset.table3d === "fallback") {
        await withTimeout(fallback.decode().catch(() => {}), 800);
      }
      if (!cancel.signal.aborted) onReady();
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void import("./arena-scene").then(({ mountArenaScene }) => {
        if (!cancel.signal.aborted) mountArenaScene(element, surface, stage, cancel.signal, reveal);
      }).catch(() => {
        element.dataset.table3d = "fallback";
        void reveal();
      });
    });
    observer.observe(element);
    return () => { observer.disconnect(); cancel.abort(); layout.current = null; };
  }, [onReady]);

  useLayoutEffect(() => { layout.current?.syncCards(); });
  useLayoutEffect(() => { layout.current?.play(animation.clash, animation.arrivals, animation.duration); }, [animation]);

  return (
    <div className="arena-viewport" ref={root}>
      <div className="arena-world">
        <div className="arena-stone-fallback" aria-hidden="true" />
        <canvas className="arena-stone" aria-hidden="true" ref={canvas} />
        <div className="arena-seats">{children}</div>
      </div>
    </div>
  );
}
