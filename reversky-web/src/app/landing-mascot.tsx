"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PortalIcon } from "@/components/portal-icon";
import styles from "./page.module.css";

const poses = [
  { art: "/images/landing/mascot-calm.webp", line: "Watch your step. The rain goes the other way here." },
  { art: "/images/landing/mascot-wink.webp", line: "I know a shortcut through the Rift. Probably." },
  { art: "/images/landing/mascot-reading.webp", line: "The Archive says this page used to be a door." },
  { art: "/images/home/inventory.webp", line: "Hear that rustle? One of these packs is wide awake." },
  { art: "/images/home/pose-dizzy.webp", line: "I tried to count the Theories twice. I got five." },
] as const;

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function LandingMascot() {
  const stage = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [frame, setFrame] = useState<{ turn: number; count: number } | null>(null);
  const reduced = useSyncExternalStore(subscribeToMotion, () => window.matchMedia(motionQuery).matches, () => false);
  const index = reduced ? 0 : (frame?.turn ?? 0) % poses.length;
  const pose = poses[index];
  const visibleImages = [index];
  if (frame && !reduced) {
    visibleImages.push((index + 1) % poses.length);
    if (frame.turn > 0) visibleImages.push((index + poses.length - 1) % poses.length);
  }

  useEffect(() => {
    if (!stage.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || paused || reduced) return;
    const timer = window.setTimeout(() => {
      if (!frame) {
        setFrame({ turn: 0, count: 1 });
      } else if (frame.count < pose.line.length) {
        setFrame({ turn: frame.turn, count: frame.count + 1 });
      } else {
        setFrame({ turn: frame.turn + 1, count: 1 });
      }
    }, !frame ? 300 : frame.count < pose.line.length ? 29 : 4200);
    return () => window.clearTimeout(timer);
  }, [frame, paused, pose.line.length, reduced, visible]);

  const text = frame && !reduced ? pose.line.slice(0, frame.count) : pose.line;
  return (
    <figure className={styles.mascot} ref={stage} data-mascot-pose={index}>
      <figcaption className={styles.speech}>
        <span className={styles.srOnly}>{poses[0].line}</span>
        <span className={styles.speechText} aria-hidden="true">“{text}{text === pose.line ? "”" : ""}</span>
        {!reduced && (
          <button type="button" className={styles.mascotPlayback} aria-label={paused ? "Resume mascot" : "Pause mascot"}
            onClick={() => setPaused((value) => !value)}>
            <PortalIcon name={paused ? "play" : "pause"} />
          </button>
        )}
      </figcaption>
      <div className={styles.mascotArt} aria-hidden="true">
        {poses.map(({ art }, position) => visibleImages.includes(position) && (
          <Image key={art} className={styles.mascotImage} data-active={position === index || undefined}
            src={art} alt="" fill sizes="(max-width: 600px) 174px, (max-width: 760px) 220px, (max-width: 1024px) 255px, 350px"
            loading={position === index ? "eager" : "lazy"} />
        ))}
      </div>
    </figure>
  );
}
