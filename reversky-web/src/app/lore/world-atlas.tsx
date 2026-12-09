"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import TheoryModel from "./theory-model";
import styles from "./world.module.css";

const theories = [
  {
    id: "wound",
    name: "The Wound",
    card: "Hollow Wyrm",
    description: "Something beyond the world has scratched it open. The Reverse Rain may be the way it bleeds.",
    position: [28, 29],
    orbit: .625,
  },
  {
    id: "invitation",
    name: "The Invitation",
    card: "Queen of Lost Paths",
    description: "Someone once asked for something to come. Now, at last, something has answered.",
    position: [73, 27],
    orbit: .875,
  },
  {
    id: "archive",
    name: "The Archive",
    card: "Epicenter",
    description: "The Reverse is the world’s memory. The Rifts are memories demanding to be lived again.",
    position: [25, 72],
    orbit: .375,
  },
  {
    id: "dream",
    name: "The Dream",
    card: "Kitsune",
    description: "Perhaps we are the Reverse, and the ordinary world is only a dream beyond the rain.",
    position: [71, 72],
    orbit: .125,
  },
] as const;

type Theory = (typeof theories)[number];
type ModelStatus = "idle" | "loading" | "ready" | "error";
const assets = "/images/world";
const panelId = "world-theory-detail";

function TheoryCard({ theory }: { theory: Theory }) {
  const [status, setStatus] = useState<ModelStatus>("idle");
  const [reverse, setReverse] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const ready = status === "ready";
  const showModel = status === "loading" || ready;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let timer: number | undefined;

    function scheduleModel() {
      window.clearTimeout(timer);
      if (!visible || motion.matches) return;
      timer = window.setTimeout(() => {
        setStatus("loading");
        observer.disconnect();
        motion.removeEventListener("change", scheduleModel);
      }, 520);
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .35;
      scheduleModel();
    }, { threshold: .35 });
    observer.observe(element);
    motion.addEventListener("change", scheduleModel);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", scheduleModel);
      window.clearTimeout(timer);
    };
  }, []);

  function turn() {
    setReverse((face) => !face);
  }

  function rememberPosition(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }

  function releaseCard(event: PointerEvent<HTMLDivElement>) {
    const pointer = start.current;
    start.current = null;
    if (!pointer || pointer.id !== event.pointerId) return;
    const horizontal = Math.abs(event.clientX - pointer.x);
    const vertical = Math.abs(event.clientY - pointer.y);
    if (Math.hypot(horizontal, vertical) < 9 || (!ready && horizontal > 25 && horizontal > vertical)) turn();
  }

  return (
    <figure className={styles.card}>
      <div
        ref={stage}
        className={styles.cardStage}
        role="button"
        tabIndex={0}
        aria-label={`Turn ${theory.card}`}
        aria-pressed={reverse}
        aria-describedby="world-card-hint"
        data-model-ready={ready || undefined}
        data-card-side={reverse ? "reverse" : "front"}
        onPointerDownCapture={rememberPosition}
        onPointerUpCapture={releaseCard}
        onPointerCancel={() => { start.current = null; }}
        onClickCapture={(event) => {
          if (event.detail === 0) turn();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          if (!event.repeat) turn();
        }}
      >
        <div className={styles.poster} aria-hidden="true">
          <div className={styles.cardFaces}>
            <Image className={styles.cardArtwork} src={`${assets}/${theory.id}-card.webp`} alt="" fill unoptimized />
            <span className={styles.cardReverse}>
              <Image src={`${assets}/${theory.id}-emblem.webp`} alt="" width={100} height={138} unoptimized />
            </span>
          </div>
        </div>
        {showModel && (
          <TheoryModel
            src={`${assets}/${theory.id}.glb`}
            reverse={reverse}
            onStatus={setStatus}
          />
        )}
      </div>
      <figcaption className={styles.cardCaption}>
        <span className="display-type">{theory.card}</span>
        <span className={styles.cardHint} id="world-card-hint">
          Drag or tap to turn<span className={styles.visuallyHidden}>. Press Enter to turn with the keyboard.</span>
        </span>
      </figcaption>
    </figure>
  );
}

export function WorldAtlas() {
  const [active, setActive] = useState(0);
  const markers = useRef<Array<HTMLButtonElement | null>>([]);
  const hoverTimer = useRef<number | undefined>(undefined);
  const selected = theories[active];

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  function choose(index: number) {
    window.clearTimeout(hoverTimer.current);
    setActive(index);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let target: number;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        target = (index + theories.length - 1) % theories.length;
        break;
      case "ArrowRight":
      case "ArrowDown":
        target = (index + 1) % theories.length;
        break;
      case "Home":
        target = 0;
        break;
      case "End":
        target = theories.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    choose(target);
    markers.current[target]?.focus();
  }

  return (
    <section
      className={styles.atlas}
      id="theories"
      data-theory={selected.id}
      aria-label="The four Theories"
    >
      <div className={styles.scene}>
        <Image
          className={styles.sceneImage}
          src={`${assets}/orbital-rift.webp`}
          alt=""
          fill
          unoptimized
          loading="eager"
          fetchPriority="high"
        />
        <div className={styles.markers} role="tablist" aria-label="Theories of the Reverse Rain">
          {theories.map((theory, index) => (
            <button
              type="button"
              role="tab"
              id={`world-tab-${theory.id}`}
              aria-selected={active === index}
              aria-controls={panelId}
              className={styles.marker}
              data-marker={theory.id}
              tabIndex={active === index ? 0 : -1}
              ref={(element) => { markers.current[index] = element; }}
              onClick={() => choose(index)}
              onPointerEnter={(event) => {
                if (event.pointerType !== "mouse" || index === active) return;
                window.clearTimeout(hoverTimer.current);
                hoverTimer.current = window.setTimeout(() => choose(index), 150);
              }}
              onPointerLeave={() => window.clearTimeout(hoverTimer.current)}
              onKeyDown={(event) => navigate(event, index)}
              style={{
                "--marker-x": `${theory.position[0]}%`,
                "--marker-y": `${theory.position[1]}%`,
                "--orbit-phase": theory.orbit,
              } as CSSProperties}
              key={theory.id}
            >
              <span className={styles.markerContent}>
                <span className={styles.markerIcon}>
                  <Image src={`${assets}/${theory.id}-emblem.webp`} alt="" width={160} height={210} unoptimized />
                </span>
                <span className="display-type">{theory.name}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <section
        role="tabpanel"
        className={styles.detail}
        id={panelId}
        aria-labelledby={`world-tab-${selected.id}`}
        tabIndex={0}
      >
        <p className="eyebrow">Four Theories</p>
        <h2 className="display-type">{selected.name}</h2>
        <TheoryCard key={selected.id} theory={selected} />
        <p className={styles.description}>{selected.description}</p>
      </section>
    </section>
  );
}
