"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { PackArt, packArtSource } from "./pack-carousel";
import type { createPackFoilScene } from "./pack-foil-scene.js";
import { sampleVelocity } from "./spring.js";
import ui from "./pack-ui.module.css";
import styles from "./pack-opening.module.css";

const CARD_BACK = "/images/inventory/card-back-v1.webp";
const TEAR_THRESHOLD = .57;
type Scene = Awaited<ReturnType<typeof createPackFoilScene>>;
type Sample = { value: number; time: number; velocity: number };
type Drag = { id: number; start: number; travel: number; side: 1 | -1; sample: Sample };

function FoilStatus({ text }: { text: string }) {
  return (
    <p role="status">
      {text}<span aria-hidden="true" className={styles.loadingDots}><span>.</span><span>.</span><span>.</span></span>
    </p>
  );
}

function cornerSide(button: HTMLButtonElement): 1 | -1 {
  return button.dataset.side === "left" ? 1 : -1;
}

export function PackFoil({
  name, automatic, opening, cardsCount, onCommit, onCards,
}: {
  name: string;
  automatic: boolean;
  opening: boolean;
  cardsCount: number | null;
  onCommit: () => void;
  onCards: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const foil = useRef<Scene | null>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const active = useRef<Drag | null>(null);
  const committed = useRef(false);
  const callbacks = useRef({ onCommit, onCards });
  const [mode, setMode] = useState<"loading" | "webgl" | "static">("loading");
  const [hasPulled, setHasPulled] = useState(false);

  useEffect(() => { callbacks.current = { onCommit, onCards }; }, [onCommit, onCards]);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) {
      const frame = requestAnimationFrame(() => setMode("static"));
      return () => cancelAnimationFrame(frame);
    }

    const controller = new AbortController();
    const showWithoutWebGL = () => {
      if (controller.signal.aborted) return;
      foil.current = null;
      active.current = null;
      setMode("static");
    };
    const markReady = async () => {
      try {
        const { createPackFoilScene } = await import("./pack-foil-scene.js");
        if (controller.signal.aborted) return;
        const scene = await createPackFoilScene(node, packArtSource(name), CARD_BACK, {
          committed: () => {
            if (committed.current) return;
            committed.current = true;
            navigator.vibrate?.(15);
            callbacks.current.onCommit();
          },
          revealed: () => callbacks.current.onCards(),
          failure: showWithoutWebGL,
        }, controller.signal);
        if (controller.signal.aborted) return;
        foil.current = scene;
        setMode("webgl");
      } catch {
        showWithoutWebGL();
      }
    };
    void markReady();
    const orient = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null || active.current) return;
      foil.current?.tilt(Math.max(-.12, Math.min(.12, (event.beta - 35) / 300)), Math.max(-.17, Math.min(.17, event.gamma / 160)));
    };
    window.addEventListener("deviceorientation", orient);
    return () => {
      window.removeEventListener("deviceorientation", orient);
      controller.abort();
      foil.current = null;
    };
  }, [name]);

  const tear = (side: 1 | -1 = -1) => {
    if (opening || committed.current || active.current) return;
    if (mode === "static") {
      committed.current = true;
      callbacks.current.onCommit();
      return;
    }
    setHasPulled(true);
    foil.current?.begin(side);
    foil.current?.release(.75, true);
  };

  useEffect(() => {
    if (mode !== "loading" && !automatic && !opening) actionRef.current?.focus({ preventScroll: true });
  }, [automatic, mode, opening]);

  useEffect(() => {
    if (!automatic || mode === "loading" || opening || committed.current) return;
    if (mode === "webgl") {
      foil.current?.begin(-1);
      foil.current?.release(.65, true);
    } else {
      committed.current = true;
      callbacks.current.onCommit();
    }
  }, [automatic, mode, opening]);

  useEffect(() => {
    if (cardsCount === null) return;
    if (mode === "webgl") foil.current?.showCards(cardsCount);
    else if (mode === "static") {
      const timer = window.setTimeout(() => callbacks.current.onCards(), 140);
      return () => window.clearTimeout(timer);
    }
  }, [cardsCount, mode]);

  function dragValue(drag: Drag, event: PointerEvent<HTMLButtonElement>) {
    return Math.max(0, Math.min(1, (event.clientX - drag.start) * drag.side / drag.travel));
  }

  function activateCorner(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail === 0) tear(cornerSide(event.currentTarget));
  }

  function tearWithArrow(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowUp") return;
    event.preventDefault();
    tear(cornerSide(event.currentTarget));
  }

  function openCornerHint(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && !active.current) foil.current?.hover(cornerSide(event.currentTarget));
  }

  function closeCornerHint(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && !active.current) foil.current?.hover(0);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    const side = cornerSide(event.currentTarget);
    if (!foil.current || opening || committed.current || active.current || event.button !== 0 || !event.isPrimary) return;
    active.current = {
      id: event.pointerId, start: event.clientX, side,
      travel: Math.max(70, (host.current?.clientWidth ?? 200) * .45),
      sample: { value: 0, time: event.timeStamp, velocity: 0 },
    };
    setHasPulled(true);
    foil.current.begin(side);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = active.current;
    if (drag?.id !== event.pointerId) return;
    const value = dragValue(drag, event);
    drag.sample = { value, time: event.timeStamp, velocity: sampleVelocity(drag.sample, value, event.timeStamp) };
    foil.current?.drag(value);
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const drag = active.current;
    if (drag?.id !== event.pointerId) return;
    active.current = null;
    const value = dragValue(drag, event);
    const velocity = event.timeStamp - drag.sample.time > 90 ? 0 : drag.sample.velocity;
    foil.current?.release(velocity, !cancelled && value >= TEAR_THRESHOLD);
  }

  return (
    <>
      <div
        className={styles.foilViewport}
        onPointerLeave={() => { if (!active.current) foil.current?.tilt(0, 0); }}
        onPointerMove={(event) => {
          if (active.current || event.pointerType !== "mouse") return;
          const scene = event.currentTarget.getBoundingClientRect();
          foil.current?.tilt((.5 - (event.clientY - scene.top) / scene.height) * .24, ((event.clientX - scene.left) / scene.width - .5) * .38);
        }}
        ref={host}
      />
      {mode !== "webgl" && <span aria-hidden="true" className={styles.foilPlaceholder} data-opening={opening}><PackArt name={name} /></span>}
      {mode === "webgl" && !opening && ([-1, 1] as const).map((side) => (
        <button
          aria-label={side === 1 ? "Tear from the left corner" : "Tear from the right corner"}
          className={styles.tearTab}
          data-side={side === 1 ? "left" : "right"}
          key={side}
          onClick={activateCorner}
          onKeyDown={tearWithArrow}
          onLostPointerCapture={(event) => finishDrag(event, true)}
          onPointerCancel={(event) => finishDrag(event, true)}
          onPointerDown={startDrag}
          onPointerEnter={openCornerHint}
          onPointerLeave={closeCornerHint}
          onPointerMove={moveDrag}
          onPointerUp={finishDrag}
          type="button"
        />
      ))}
      <div className={`${styles.foilAction} ${styles.tearActions}`}>
        {opening ? <FoilStatus text="Opening your pack" /> : (
          <>
            {mode === "loading" ? <FoilStatus text="Preparing the wrapper" /> : (
              <p className={styles.tearHint} data-hidden={hasPulled}>
                {mode === "webgl" ? "Pull either corner across the top seam." : "Open the pack to reveal your cards."}
              </p>
            )}
            <button
              className={`${ui.secondary} ${styles.tearButton}`}
              disabled={mode === "loading"}
              onClick={() => tear()}
              onKeyDown={tearWithArrow}
              ref={actionRef}
              type="button"
            >Tear open</button>
          </>
        )}
      </div>
    </>
  );
}
