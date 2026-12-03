"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef } from "react";
import styles from "./auth-scene.module.css";

export type AuthView = "login" | "register" | "forgot";

const cardCount = { login: 3, register: 4, forgot: 2 } satisfies Record<AuthView, number>;
const particles = Array.from({ length: 20 }, (_, index) => ({
  "--rain-x": `${32 + ((index * 17) % 66)}%`,
  "--rain-y": `${12 + ((index * 13) % 90)}%`,
  "--rain-delay": `-${index * 0.41}s`,
  "--rain-duration": `${5 + (index % 6) * 0.67}s`,
})) as CSSProperties[];

export function AuthScene({ view, children }: { view: AuthView; children: ReactNode }) {
  const sceneRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const motion = window.matchMedia("(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)");
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function render() {
      frame = 0;
      if (!scene) return;
      const bounds = scene.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const x = Math.max(0, Math.min(1, (pointerX - bounds.left) / bounds.width));
      const y = Math.max(0, Math.min(1, (pointerY - bounds.top) / bounds.height));

      scene.dataset.tracking = "true";
      scene.style.setProperty("--px", String(x * 2 - 1));
      scene.style.setProperty("--py", String(y * 2 - 1));
      scene.style.setProperty("--mx", `${x * 100}%`);
      scene.style.setProperty("--my", `${y * 100}%`);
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
      if (!scene) return;
      delete scene.dataset.tracking;
      for (const property of ["--px", "--py", "--mx", "--my"]) scene.style.removeProperty(property);
    }

    function syncListeners() {
      scene?.removeEventListener("pointermove", move);
      scene?.removeEventListener("pointerleave", leave);
      leave();
      if (motion.matches) {
        scene?.addEventListener("pointermove", move, { passive: true });
        scene?.addEventListener("pointerleave", leave);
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
    <section ref={sceneRef} className={styles.scene} data-auth-scene={view} aria-label="Reversky">
      <div className={styles.art} aria-hidden="true">
        <div className={styles.landscape} />
        <div className={styles.rift} />
        <div className={styles.lightField}><span /></div>
        <div className={styles.rain}>
          {particles.map((particle, index) => <span key={index} style={particle} />)}
        </div>
        <span className={styles.coin} />
        <div className={styles.cards}>
          {Array.from({ length: cardCount[view] }, (_, index) => (
            <span className={styles.card} key={index}><span className={styles.cardFace} /></span>
          ))}
        </div>
      </div>
      <div className={styles.copy}>{children}</div>
    </section>
  );
}
