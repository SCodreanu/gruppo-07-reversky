"use client";

import type { ModelViewerElement } from "@google/model-viewer";
import Image from "next/image";
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import styles from "./reversky-seal.module.css";

type ModelStatus = "idle" | "loading" | "ready" | "error";

const orbitSteps: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-0.2, 0],
  ArrowRight: [0.2, 0],
  ArrowUp: [0, -0.2],
  ArrowDown: [0, 0.2],
};

export function ReverskySeal() {
  const stage = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<ModelStatus>("idle");
  const started = status === "loading" || status === "ready";

  useEffect(() => {
    if (!stage.current) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setStatus((current) => current === "idle" ? "loading" : current);
    }, { rootMargin: "140px 0px" });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return;
    let active = true;
    void import("@google/model-viewer").catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; };
  }, [started]);

  const connect = useCallback((viewer: ModelViewerElement | null) => {
    if (!viewer) return;
    const onLoad = () => setStatus("ready");
    const onError = () => setStatus("error");
    const onKeyDown = (event: KeyboardEvent) => {
      const step = orbitSteps[event.key];
      if (!step || event.defaultPrevented || !viewer.loaded) return;
      event.preventDefault();
      const { theta, phi, radius } = viewer.getCameraOrbit();
      const elevation = Math.min(Math.PI - 0.05, Math.max(0.05, phi + step[1]));
      viewer.cameraOrbit = `${theta + step[0]}rad ${elevation}rad ${radius}m`;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) viewer.jumpCameraToGoal();
    };
    viewer.addEventListener("load", onLoad);
    viewer.addEventListener("error", onError);
    viewer.addEventListener("keydown", onKeyDown);
    return () => {
      viewer.removeEventListener("load", onLoad);
      viewer.removeEventListener("error", onError);
      viewer.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <figure className={styles.sealFigure} data-state={status}>
      <div className={styles.sealStage} ref={stage}>
        <Image className={styles.sealPoster} src="/images/reversky-seal-red.svg" alt={status === "ready" ? "" : "Red Reversky emblem"}
          width={270} height={270} unoptimized />
        {started && createElement("model-viewer", {
          ref: connect,
          src: "/images/reversky-seal-red.glb",
          alt: "Red Reversky emblem in 3D",
          "aria-hidden": status !== "ready" || undefined,
          "aria-describedby": "reversky-seal-hint",
          tabIndex: status === "ready" ? 0 : -1,
          className: styles.sealModel,
          "camera-orbit": "0deg 86deg 117%",
          "camera-controls": "",
          "disable-pan": "",
          "disable-tap": "",
          "disable-zoom": "",
          "environment-image": "neutral",
          "interaction-prompt": "none",
          "touch-action": "pan-y",
        })}
      </div>
      <figcaption className={styles.sealCaption} id="reversky-seal-hint" aria-live="polite">
        {status === "ready" && "Drag or use the arrow keys to rotate"}
        {status === "loading" && "Loading the 3D emblem…"}
        {status === "error" && "3D preview unavailable"}
        {status === "idle" && <button className="text-link" type="button" onClick={() => setStatus("loading")}>View in 3D</button>}
      </figcaption>
    </figure>
  );
}
