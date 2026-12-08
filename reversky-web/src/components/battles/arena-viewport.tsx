"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { mountProjection } from "./arena-projection";

type Motion = { clash: boolean; impact: "light" | "heavy" | "crushing"; impactStrength: number; arrivals: string[]; duration: number; drawn: { my: number; rival: number } };
type Inspection = { seatId: string; x: number; y: number; scale: number; returning?: boolean } | null;
type EffectLink = { sourceSeat?: string; targetSeat: string; tone: "down" | "up" | "neutral"; afterEntry?: boolean };
type PositionedEffectLink = EffectLink & { x1: number; y1: number; x2: number; y2: number };

/** Fixed projection and WebGL canvas, with the live cards in the same scaled world. */
export function ArenaViewport({ children, animation, onReady, inspection, effectLinks, effectDuration }: { children: ReactNode; animation: Motion; onReady: () => void; inspection: Inspection; effectLinks: EffectLink[]; effectDuration: number }) {
  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layout = useRef<ReturnType<typeof mountProjection> | null>(null);
  const [positionedEffects, setPositionedEffects] = useState<PositionedEffectLink[]>([]);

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

  useLayoutEffect(() => { layout.current?.syncCards(animation.drawn); });
  useLayoutEffect(() => { layout.current?.play(animation.clash, animation.arrivals, animation.duration, animation.impactStrength); }, [animation]);
  useLayoutEffect(() => {
    const viewport = root.current;
    if (!viewport) return;
    const desktopPointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!desktopPointer.matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;
    let enabled = !reducedMotion.matches;
    const paint = () => {
      frame = 0;
      const backX = enabled ? -x * 4 : 0;
      const backY = enabled ? -y * 2.5 : 0;
      const frontX = enabled ? x * 5 : 0;
      const frontY = enabled ? y * 3.5 : 0;
      viewport.style.setProperty("--arena-stone-x", `${backX}px`);
      viewport.style.setProperty("--arena-stone-y", `${backY}px`);
      viewport.style.setProperty("--arena-atmosphere-x", `${frontX}px`);
      viewport.style.setProperty("--arena-atmosphere-y", `${frontY}px`);
    };
    const schedulePaint = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const onPointerMove = (event: PointerEvent) => {
      if (!enabled || event.pointerType === "touch") return;
      const bounds = viewport.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      x = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - 0.5) * 2));
      y = Math.max(-1, Math.min(1, ((event.clientY - bounds.top) / bounds.height - 0.5) * 2));
      schedulePaint();
    };
    const reset = () => { x = 0; y = 0; schedulePaint(); };
    const updateMotion = () => {
      enabled = desktopPointer.matches && !reducedMotion.matches;
      if (!enabled) { x = 0; y = 0; }
      schedulePaint();
    };
    viewport.addEventListener("pointermove", onPointerMove, { passive: true });
    viewport.addEventListener("pointerleave", reset);
    desktopPointer.addEventListener("change", updateMotion);
    reducedMotion.addEventListener("change", updateMotion);
    return () => {
      viewport.removeEventListener("pointermove", onPointerMove);
      viewport.removeEventListener("pointerleave", reset);
      desktopPointer.removeEventListener("change", updateMotion);
      reducedMotion.removeEventListener("change", updateMotion);
      if (frame) cancelAnimationFrame(frame);
      viewport.style.removeProperty("--arena-stone-x");
      viewport.style.removeProperty("--arena-stone-y");
      viewport.style.removeProperty("--arena-atmosphere-x");
      viewport.style.removeProperty("--arena-atmosphere-y");
    };
  }, []);
  useLayoutEffect(() => {
    const viewport = root.current;
    const stage = world.current;
    if (!viewport || !stage || !effectLinks.length) {
      setPositionedEffects([]);
      return;
    }
    let active = true;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delayedUntil = performance.now() + (reducedMotion ? 0 : effectDuration + 25);
    const measure = () => {
      if (!active) return;
      const bounds = stage.getBoundingClientRect();
      const scale = bounds.width / 1600;
      if (!scale) return;
      const now = performance.now();
      const positioned = effectLinks.flatMap(link => {
        if (!link.sourceSeat || (link.afterEntry && now < delayedUntil)) return [];
        const source = viewport.querySelector<HTMLElement>(`.arena-seat[data-seat="${link.sourceSeat}"]`);
        const target = viewport.querySelector<HTMLElement>(`.arena-seat[data-seat="${link.targetSeat}"]`);
        if (!source || !target || source.dataset.occupied === "false" || target.dataset.occupied === "false") return [];
        const from = source.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const point = (rect: DOMRect) => ({
          x: (rect.left + rect.width / 2 - bounds.left) / scale,
          y: (rect.top + rect.height / 2 - bounds.top) / scale,
        });
        const a = point(from);
        const b = point(to);
        return [{ ...link, x1: a.x, y1: a.y, x2: b.x, y2: b.y }];
      });
      setPositionedEffects(positioned);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    measure();
    const timer = !reducedMotion && effectLinks.some(link => link.afterEntry) ? window.setTimeout(measure, effectDuration + 35) : undefined;
    return () => {
      active = false;
      observer.disconnect();
      window.removeEventListener("resize", measure);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [effectDuration, effectLinks]);

  return (
    <div className="arena-viewport" ref={root}>
      <div className="arena-world" ref={world} data-impact={animation.clash ? animation.impact : undefined} data-inspecting={inspection?.seatId} data-inspection-returning={inspection?.returning ? "true" : undefined} style={inspection ? { "--arena-inspect-x": `${inspection.x}px`, "--arena-inspect-y": `${inspection.y}px`, "--arena-inspect-scale": String(inspection.scale) } as CSSProperties : undefined}>
        <div className="arena-stone-fallback" aria-hidden="true" />
        <canvas className="arena-stone" aria-hidden="true" ref={canvas} />
        <div className="arena-atmosphere" aria-hidden="true" />
        <svg className="arena-effect-links" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
          {positionedEffects.map((link, index) => <g className={`arena-effect-link is-${link.tone}`} data-after-entry={link.afterEntry ? "true" : undefined} key={`${link.sourceSeat}-${link.targetSeat}-${link.tone}-${index}`}>
            <line x1={link.x1} y1={link.y1} x2={link.x2} y2={link.y2} />
            <circle className="arena-effect-source" cx={link.x1} cy={link.y1} r="3" />
            <circle className="arena-effect-target" cx={link.x2} cy={link.y2} r="5" />
          </g>)}
        </svg>
        <div className="arena-seats">{children}</div>
      </div>
    </div>
  );
}
