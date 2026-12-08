"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import styles from "./pack-carousel.module.css";

type PackOption = { id: string | number; name: string; event?: boolean; quantity?: number };
const packFinishes = new Set(["mini", "standard", "premium"]);

function packFinish(name: string) {
  const finish = name.trim().toLowerCase();
  return packFinishes.has(finish) ? finish : "blank";
}

export function packArtSource(name: string, event = false) {
  return `/images/shop/${event ? "event" : packFinish(name)}.webp`;
}

export function PackArt({ name, event = false }: { name: string; event?: boolean }) {
  const finish = event ? "event" : packFinish(name);
  return (
    <span aria-hidden="true" className={styles.art} data-finish={finish}>
      <Image className={styles.foil} src={packArtSource(name, event)} alt="" width={560} height={840} unoptimized draggable={false} />
      {event ? <span className={styles.eventMark}>?</span> : finish === "blank" && <span className={styles.packName}>{name}</span>}
    </span>
  );
}

export function PackCarousel<T extends PackOption>({
  label,
  packs,
  selectedId,
  onSelect,
  activeContent,
  inventory = false,
}: {
  label: string;
  packs: T[];
  selectedId: T["id"];
  onSelect: (pack: T) => void;
  activeContent?: ReactNode;
  inventory?: boolean;
}) {
  if (!packs.length) return null;

  const selectedIndex = Math.max(0, packs.findIndex((pack) => pack.id === selectedId));
  const interactive = packs.length > 1 && !activeContent;
  const step = (direction: -1 | 1) => onSelect(packs[(selectedIndex + direction + packs.length) % packs.length]);

  return (
    <div
      aria-label={label}
      className={styles.carousel}
      data-inventory={inventory}
      onKeyDown={(event) => {
        if (!interactive || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        step(event.key === "ArrowLeft" ? -1 : 1);
        if (event.target instanceof HTMLElement && event.target.hasAttribute("aria-pressed")) {
          const carousel = event.currentTarget;
          requestAnimationFrame(() => carousel.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }));
        }
      }}
      role="group"
    >
      {interactive && <button aria-label="Previous pack" className={`${styles.arrow} ${styles.previous}`} onClick={() => step(-1)} type="button"><span aria-hidden="true" /></button>}
      <div className={styles.packTrack}>
        {packs.map((pack, index) => {
          const offset = (index - selectedIndex + packs.length) % packs.length;
          const position = offset === packs.length - 1 && offset > 1 ? -1 : offset;
          const active = position === 0;
          if (activeContent && !active) return null;
          const visible = position <= 1;
          const finish = pack.event ? "event" : packFinish(pack.name);
          if (active && activeContent) {
            return <div className={styles.packOption} data-finish={finish} data-position={0} key={pack.id}>{activeContent}</div>;
          }
          return (
            <button
              aria-hidden={!visible}
              aria-label={inventory && pack.quantity !== undefined ? `${pack.name}, ${pack.quantity} sealed` : pack.name}
              aria-pressed={active}
              className={styles.packOption}
              data-finish={finish}
              data-position={position}
              key={pack.id}
              onClick={() => onSelect(pack)}
              tabIndex={active ? 0 : -1}
              type="button"
            >
              <span className={styles.packFace}>
                <PackArt name={pack.name} event={pack.event} />
              </span>
            </button>
          );
        })}
      </div>
      {interactive && <button aria-label="Next pack" className={`${styles.arrow} ${styles.next}`} onClick={() => step(1)} type="button"><span aria-hidden="true" /></button>}
    </div>
  );
}
