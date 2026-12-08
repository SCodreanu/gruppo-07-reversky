"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import type { OpenPackResponse } from "@/lib/api/contracts";
import { sampleVelocity, spring, stepSpring } from "./spring.js";
import ui from "./pack-ui.module.css";
import styles from "./pack-opening.module.css";

type Drag = { id: number; x: number; start: number; value: number; time: number; velocity: number };

export function SpringCardReveal({
  row, position, count, showSummary, onNext,
}: {
  row: OpenPackResponse["cards"][number];
  position: number;
  count: number;
  showSummary: boolean;
  onNext: (origin?: DOMRect) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const advance = useRef(onNext);
  const offset = useRef(spring(0, 190, 25));
  const turn = useRef(spring(180, 125, 21));
  const gesture = useRef<Drag | null>(null);
  const frame = useRef(0);
  const last = useRef(0);
  const leaving = useRef(false);
  const reduced = useRef(false);
  const fade = useRef<number | null>(null);
  const wheelTime = useRef(-Infinity);
  const [hasSwiped, setHasSwiped] = useState(false);
  const label = showSummary ? "See all cards" : position + 1 < count ? "Next card" : "Next pack";

  useEffect(() => { advance.current = onNext; }, [onNext]);

  function draw(time: number) {
    frame.current = 0;
    const node = card.current;
    if (!node) return;
    const dt = last.current ? (time - last.current) / 1000 : 1 / 60;
    last.current = time;
    const slide = stepSpring(offset.current, dt);
    const flip = stepSpring(turn.current, dt);
    node.style.setProperty("--card-y", `${offset.current.value}px`);
    node.style.setProperty("--card-turn", `${turn.current.value}deg`);
    if (turn.current.value <= 15 && next.current?.hasAttribute("aria-disabled")) {
      next.current.removeAttribute("aria-disabled");
      node.removeAttribute("aria-disabled");
    }
    if (leaving.current && offset.current.value < offset.current.target * .87) {
      advance.current();
    } else if (slide || flip) {
      schedule();
    } else {
      last.current = 0;
    }
  }

  function schedule() {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }

  function dismiss(velocity = -80) {
    if (leaving.current || turn.current.value > 15) return false;
    leaving.current = true;
    if (showSummary) {
      advance.current(card.current?.getBoundingClientRect());
    } else if (reduced.current) {
      card.current?.setAttribute("data-fading", "true");
      fade.current = window.setTimeout(() => advance.current(), 120);
    } else {
      offset.current.velocity = Math.max(-1800, Math.min(1200, velocity));
      offset.current.target = -Math.max(145, (surface.current?.clientHeight ?? 230) * 1.28);
      schedule();
    }
    return true;
  }

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    reduced.current = media.matches;
    offset.current = spring(0, 190, 25);
    turn.current = spring(media.matches ? 0 : 180, 125, 21);
    turn.current.target = 0;
    last.current = 0;
    leaving.current = false;
    gesture.current = null;
    const node = card.current;
    node?.removeAttribute("data-fading");
    node?.removeAttribute("aria-disabled");
    node?.style.setProperty("--card-y", "0px");
    node?.style.setProperty("--card-turn", media.matches ? "0deg" : "180deg");
    if (media.matches) {
      next.current?.removeAttribute("aria-disabled");
    } else {
      next.current?.setAttribute("aria-disabled", "true");
      if (showSummary) node?.setAttribute("aria-disabled", "true");
    }
    next.current?.focus({ preventScroll: true });
    if (!media.matches) schedule();
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      if (fade.current !== null) window.clearTimeout(fade.current);
    };
    // Reset the same card surface when the next result replaces its face.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position]);

  useEffect(() => {
    const node = surface.current;
    if (!node) return;
    const wheel = (event: WheelEvent) => {
      if (event.deltaY >= 0 || event.ctrlKey) return;
      event.preventDefault();
      const time = performance.now();
      const fresh = time - wheelTime.current > 180;
      wheelTime.current = time;
      if (fresh) dismiss(-Math.min(950, Math.abs(event.deltaY) * 7));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
    // The animation and its callback live in refs across cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSummary]);

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const drag = gesture.current;
    if (drag?.id !== event.pointerId) return;
    gesture.current = null;
    const velocity = event.timeStamp - drag.time > 90 ? 0 : drag.velocity;
    const dy = drag.start - event.clientY;
    const tap = Math.abs(dy) < 8 && Math.abs(event.clientX - drag.x) < 8 && Math.abs(drag.value) < 8;
    if (!cancelled && dy >= 42 && !hasSwiped) setHasSwiped(true);
    if (!cancelled && (dy >= 42 || (showSummary && tap)) && dismiss(velocity)) return;
    offset.current.target = 0;
    offset.current.velocity = velocity;
    if (!reduced.current) schedule();
  }

  function activateCard(event: KeyboardEvent<HTMLDivElement>) {
    if (!showSummary || ![" ", "Enter", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    dismiss();
  }

  return (
    <div className={styles.revealLayout}>
      <div className={styles.cardSurface} data-depth={Math.min(2, count - position - 1)} ref={surface}>
        <div
          aria-label={showSummary ? `See all cards, ${row.card.name}` : undefined}
          className={styles.springCard}
          data-final={showSummary}
          onClick={(event) => { if (showSummary && event.detail === 0) dismiss(); }}
          onDragStart={(event) => event.preventDefault()}
          onKeyDown={activateCard}
          onLostPointerCapture={(event) => finish(event, true)}
          onPointerCancel={(event) => finish(event, true)}
          onPointerDown={(event) => {
            if (leaving.current || gesture.current || event.button !== 0 || !event.isPrimary) return;
            gesture.current = { id: event.pointerId, x: event.clientX, start: event.clientY, value: 0, time: event.timeStamp, velocity: 0 };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const drag = gesture.current;
            if (drag?.id !== event.pointerId) return;
            const value = Math.min(0, event.clientY - drag.start);
            if (value < -12 && !hasSwiped) setHasSwiped(true);
            drag.velocity = sampleVelocity(drag, value, event.timeStamp);
            drag.value = value;
            drag.time = event.timeStamp;
            if (!reduced.current) {
              offset.current.target = value;
              schedule();
            }
          }}
          onPointerUp={finish}
          ref={card}
          role={showSummary ? "button" : undefined}
          tabIndex={showSummary ? 0 : undefined}
        >
          <div className={styles.cardTurn}>
            <div className={cardFrameClass(row.card, styles.cardFront, "artwork")}>
              <CardFace card={row.card} badge={row.isNew ? "NEW" : undefined} sizes="(max-width: 520px) 174px, 380px" priority />
            </div>
            <div aria-hidden="true" className={styles.cardBack} />
          </div>
        </div>
      </div>
      <div className={styles.revealControls}>
        <p className={styles.revealName} aria-live="polite">
          <strong>{row.card.name}</strong> <span>{position + 1} / {count}</span>
        </p>
        <div className={styles.progressDots} aria-hidden="true">
          {Array.from({ length: count }, (_, index) => (
            <span data-state={index === position ? "current" : index < position ? "seen" : "unseen"} key={index} />
          ))}
        </div>
        <button
          className={`${showSummary ? ui.primary : ui.secondary} ${styles.revealButton}`}
          data-summary={showSummary}
          onClick={() => dismiss()}
          onKeyDown={(event) => { if (event.key === "ArrowUp") { event.preventDefault(); dismiss(); } }}
          ref={next}
          type="button"
        >
          {label}
          <span aria-hidden="true" className={styles.revealChevron} />
        </button>
        {!hasSwiped && <span className={styles.swipePrompt}><span aria-hidden="true" /> Swipe up on the card</span>}
      </div>
    </div>
  );
}
