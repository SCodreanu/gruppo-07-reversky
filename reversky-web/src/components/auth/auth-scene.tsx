"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef } from "react";
import styles from "./auth-scene.module.css";

export type AuthView = "login" | "register" | "forgot" | "reset";

const cardCount = { login: 3, register: 4, forgot: 2 };
const particles = Array.from({ length: 12 }, (_, index) => ({
  "--rain-x": `${59 + ((index * 17) % 27)}%`,
  "--rain-y": `${26 + ((index * 13) % 29)}%`,
  "--rain-delay": `-${index * 197}ms`,
  "--rain-duration": `${2300 + (index % 5) * 180}ms`,
})) as CSSProperties[];

export function AuthScene({ view, children }: { view: AuthView; children: ReactNode }) {
  const sceneRef = useRef<HTMLElement>(null);
  const scene = view === "reset" ? "forgot" : view;

  useEffect(() => {
    const element = sceneRef.current;
    if (!element) return;
    const scene = element;

    const motion = window.matchMedia("(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)");
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function render() {
      frame = 0;
      const bounds = scene.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(1, (pointerX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (pointerY - bounds.top) / bounds.height));

      if (!scene.hasAttribute("data-tracking")) scene.dataset.tracking = "true";
      scene.style.setProperty("--px", String(x * 2 - 1));
      scene.style.setProperty("--py", String(y * 2 - 1));
      scene.style.setProperty("--glow-x", `${x * bounds.width}px`);
      scene.style.setProperty("--glow-y", `${y * bounds.height}px`);
      scene.style.setProperty("--rift-response", String(.08 + x * .14));
    }

    function move(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!frame) frame = requestAnimationFrame(render);
    }

    function leave() {
      cancelAnimationFrame(frame);
      frame = 0;
      delete scene.dataset.tracking;
      for (const property of ["--px", "--py", "--glow-x", "--glow-y", "--rift-response"]) scene.style.removeProperty(property);
    }

    function syncListeners() {
      scene.removeEventListener("pointermove", move);
      scene.removeEventListener("pointerleave", leave);
      leave();
      if (motion.matches) {
        scene.addEventListener("pointermove", move, { passive: true });
        scene.addEventListener("pointerleave", leave);
      }
    }

    syncListeners();
    motion.addEventListener("change", syncListeners);
    return () => {
      motion.removeEventListener("change", syncListeners);
      scene.removeEventListener("pointermove", move);
      scene.removeEventListener("pointerleave", leave);
      leave();
    };
  }, []);

  return (
    <section ref={sceneRef} className={styles.scene} data-auth-scene={scene} aria-label="Reversky">
      <div className={styles.art} aria-hidden="true">
        <div className={styles.landscape}>
          <div className={styles.riftLight} />
          <div className={styles.rain}>
            {particles.map((particle, index) => <span key={index} style={particle} />)}
          </div>
        </div>
        <span className={styles.pointerGlow} />
        {view === "register" && <div className={styles.ground}><span /><span /><span /><span /><span /></div>}
        <div className={styles.cards}>
          {Array.from({ length: cardCount[scene] }, (_, index) => (
            <span className={styles.card} key={index}>
              <span className={styles.cardBody}><span className={styles.cardFace} /></span>
            </span>
          ))}
          {[0, 1, 2].map((slot) => (
            <span className={styles.coin} data-coin-slot={slot} key={`coin-${slot}`}>
              <span className={styles.coinDrift}>
                <span className={styles.coinSpin}><span /><span /></span>
              </span>
            </span>
          ))}
        </div>
      </div>
      <div className={styles.copy}>{children}</div>
    </section>
  );
}
