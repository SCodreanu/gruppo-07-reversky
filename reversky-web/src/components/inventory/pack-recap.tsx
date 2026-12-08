"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { rarityTone } from "@/components/cards/card-meta";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import { PackDialog } from "@/components/packs/pack-dialog";
import ui from "@/components/packs/pack-ui.module.css";
import type { OpenPackResponse } from "@/lib/api/contracts";
import styles from "./inventory.module.css";

type PackCard = OpenPackResponse["cards"][number];
const featuredRarities = ["mythic", "legendary", "mutant"];

export function PackRecap({
  cards, origin, onOpenAnother, onBack, error,
}: {
  cards: PackCard[];
  origin?: DOMRect;
  onOpenAnother?: () => void;
  onBack: () => void;
  error?: { message?: string; pending: boolean; onRefresh: () => void };
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<PackCard | null>(null);
  const interrupted = Boolean(error);
  const newCount = cards.filter((row) => row.isNew).length;
  const best = featuredRarities.reduce<PackCard | undefined>((top, rarity) =>
    cards.find((row) => rarityTone(row.card.rarity.name) === rarity) ?? top, undefined);

  useLayoutEffect(() => {
    const title = heading.current;
    if (!title) return;
    const titleRect = title.getBoundingClientRect();
    if (titleRect.top < 12 || titleRect.bottom > window.innerHeight - 100) {
      title.scrollIntoView({ block: "start", behavior: "instant" });
    }
    (interrupted ? retry.current : title)?.focus({ preventScroll: true });

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tiles = Array.from(grid.current?.children ?? []);
    const ordered = tiles.length ? [tiles[tiles.length - 1], ...tiles.slice(0, -1)] : [];
    const stage = title.closest("section")?.getBoundingClientRect();
    const animations = ordered.map((tile, index) => {
      const rect = tile.getBoundingClientRect();
      const visible = rect.bottom >= 0 && rect.top <= window.innerHeight;
      if (!rect.width || (!visible && (reduce || !origin || index !== 0))) return null;
      const delay = Math.min(index, 6) * 60;
      if (reduce || !origin) {
        return tile.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: reduce ? 135 : 220, delay: reduce ? 0 : delay, easing: "ease-out", fill: "backwards",
        });
      }
      const depth = Math.min(3, index);
      const x = origin.left + depth * 5 - rect.left;
      const y = Math.max(origin.top, stage?.top ?? origin.top) + depth * 4 - rect.top;
      const scale = origin.width / rect.width;
      return tile.animate([
        { transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`, opacity: 1 - depth * .14 },
        { transform: "none", opacity: 1 },
      ], { duration: 460, delay, easing: "cubic-bezier(.16,.76,.24,1)", fill: "backwards" });
    });
    return () => animations.forEach((animation) => animation?.cancel());
  }, [cards.length, interrupted, origin]);

  return (
    <div className={styles.recap}>
      <header className={styles.recapHeading}>
        <h2 className="display-type" ref={heading} tabIndex={-1}>{interrupted ? "Opening interrupted" : "What you found"}</h2>
        {error?.message && <p className={styles.error} role="alert">{error.message}</p>}
        {(!interrupted || cards.length > 0) && (
          <p>
            {cards.length} {cards.length === 1 ? "card" : "cards"} added <span aria-hidden="true">·</span> {newCount} new
            {best && <> <span aria-hidden="true">·</span> <strong>{best.card.rarity.name}</strong></>}
          </p>
        )}
      </header>
      {cards.length > 0 && (
        <ul aria-label="Revealed cards" className={styles.recapGrid} ref={grid}>
          {cards.map((row, index) => (
            <li className={styles.recapCell} key={index}>
              <button
                aria-label={`Enlarge ${row.card.name}, ${row.card.rarity.name}${row.isNew ? ", new" : ""}`}
                className={cardFrameClass(row.card, styles.recapCard, "artwork")}
                onClick={() => setPreview(row)}
                type="button"
              >
                <CardFace card={row.card} badge={row.isNew ? "NEW" : undefined} sizes="(max-width: 640px) 48vw, 330px" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.recapActions}>
        {error
          ? <button className={ui.primary} disabled={error.pending} onClick={error.onRefresh} ref={retry} type="button">Refresh Inventory</button>
          : onOpenAnother && (
            <button className={ui.primary} onClick={onOpenAnother} type="button">
              Open another pack
              <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
            </button>
          )}
        {error && cards.length > 0 && <Link className={ui.secondary} href="/collection">View collection</Link>}
        {error
          ? <Link className={ui.secondary} href="/shop">Buy another pack</Link>
          : (
            <button className={styles.backToInventory} onClick={onBack} type="button">
              <svg aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M20 12H5m6-6-6 6 6 6" /></svg>
              Back to inventory
            </button>
          )}
      </div>
      {preview && (
        <PackDialog className={styles.cardPreview} labelledBy="pack-card-preview-title" onClose={() => setPreview(null)} subtle>
          <div className={styles.cardPreviewContent}>
            <h2 className="display-type" id="pack-card-preview-title">{preview.card.name}</h2>
            <div className={cardFrameClass(preview.card, styles.previewFace, "artwork")}>
              <CardFace card={preview.card} badge={preview.isNew ? "NEW" : undefined} sizes="(max-width: 520px) 86vw, 340px" priority />
            </div>
            <button autoFocus className={ui.secondary} onClick={() => setPreview(null)} type="button">Close card</button>
          </div>
        </PackDialog>
      )}
    </div>
  );
}
