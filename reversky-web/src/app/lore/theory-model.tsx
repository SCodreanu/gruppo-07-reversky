"use client";

import type { ModelViewerElement } from "@google/model-viewer";
import { createElement, useCallback, useEffect } from "react";
import styles from "./world.module.css";

export default function TheoryModel({
  src, reverse, onStatus,
}: {
  src: string;
  reverse: boolean;
  onStatus: (status: "ready" | "error") => void;
}) {
  useEffect(() => {
    let active = true;
    void import("@google/model-viewer").catch(() => {
      if (active) onStatus("error");
    });
    return () => { active = false; };
  }, [onStatus]);

  const connect = useCallback((viewer: ModelViewerElement | null) => {
    if (!viewer) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");

    function syncMotion() {
      if (!viewer?.loaded) return;
      const reduced = preference.matches;
      viewer.interpolationDecay = reduced ? 0 : 50;
      if (reduced) viewer.pause();
      else viewer.play();
    }

    function ready() {
      onStatus("ready");
      syncMotion();
    }

    function fail() {
      onStatus("error");
    }

    viewer.addEventListener("load", ready);
    viewer.addEventListener("error", fail);
    preference.addEventListener("change", syncMotion);
    return () => {
      viewer.removeEventListener("load", ready);
      viewer.removeEventListener("error", fail);
      preference.removeEventListener("change", syncMotion);
      viewer.pause?.();
    };
  }, [onStatus]);

  return createElement("model-viewer", {
    ref: connect,
    src,
    "aria-hidden": "true",
    tabIndex: -1,
    className: styles.model,
    "animation-name": "Float",
    "camera-orbit": reverse ? "180deg 88deg 104%" : "0deg 88deg 104%",
    "camera-controls": "",
    "disable-pan": "",
    "disable-zoom": "",
    "disable-tap": "",
    "interaction-prompt": "none",
    "touch-action": "pan-y",
    "environment-image": "neutral",
    loading: "eager",
  });
}
