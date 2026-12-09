import type { CSSProperties, ReactNode } from "react";
import type { CatalogCard } from "@/lib/api/contracts";
import { CardArt, type CardStats } from "./card-art";
import { factionLine, rarityTone, subtypeLabel, typeLabel } from "./card-meta";
import styles from "./cards.module.css";

/**
 * The inside of a card: the text face, covered by the illustration when the card has one.
 * `badge` (e.g. "×3") stays on top of both.
 */
export function CardFace({
  card,
  badge,
  sizes,
  priority,
  compact = false,
  stats,
}: {
  card: CatalogCard;
  badge?: ReactNode;
  sizes?: string;
  priority?: boolean;
  /** Small thumbnails: rarity, name and type only. */
  compact?: boolean;
  /** Current ATK/DEF (e.g. during a battle); the orbs default to the card's base values. */
  stats?: CardStats;
}) {
  const subtype = subtypeLabel(card.subtype);
  const atk = stats?.atk ?? card.atk;
  const def = stats?.def ?? card.def;
  const countAtk = stats?.atkFrom !== undefined && stats.atkFrom !== atk;
  const countDef = stats?.defFrom !== undefined && stats.defFrom !== def;
  return (
    <>
      <span className={`${styles.cardTop} ${compact ? styles.cardTopCompact : ""}`}>
        <span className={`${styles.rarity} ${compact ? styles.rarityCompact : ""}`}>{card.rarity.name}</span>
      </span>
      <span className={styles.cardMark} aria-hidden="true">✦</span>
      <strong className={`display-type ${styles.cardName} ${compact ? styles.cardNameCompact : ""}`}>{card.name}</strong>
      <span className={`${styles.cardType} ${compact ? styles.cardTypeCompact : ""}`}>{typeLabel(card.type)}{subtype ? ` · ${subtype}` : ""}</span>
      {!compact && <span className={styles.cardFaction}>{factionLine(card)}</span>}
      {compact ? null : atk !== null && def !== null ? (
        <span className={styles.stats} aria-label={`ATK ${atk}, DEF ${def}`}>
          <span><small>ATK</small>{countAtk ? <span
            key={`atk-${stats?.atkKey ?? stats?.defKey ?? atk}`}
            className="arena-atk-count"
            style={{ "--arena-atk-count": String(atk), "--arena-atk-from": String(stats!.atkFrom), "--arena-atk-to": String(atk) } as CSSProperties}
            data-atk-counting="true"
            data-after-entry={stats?.atkAfterEntry ? "true" : undefined}
          ><span className="arena-atk-count-value">{atk}</span></span> : atk}</span>
          <span><small>DEF</small>{countDef ? <span
            key={`def-${stats?.defKey ?? def}`}
            className="arena-def-count"
            style={{ "--arena-def-count": String(def), "--arena-def-from": String(stats!.defFrom), "--arena-def-to": String(def) } as CSSProperties}
            data-def-counting="true"
            data-after-entry={stats?.defAfterEntry ? "true" : undefined}
          ><span className="arena-def-count-value">{def}</span></span> : def}</span>
        </span>
      ) : (
        <span className={styles.effectPreview}>{card.effectDescription ?? ""}</span>
      )}
      {!card.active && <span className={styles.inactive}>No longer in packs</span>}
      <CardArt card={card} sizes={sizes} priority={priority} stats={stats} />
      {badge !== undefined && <span className={styles.badge}>{badge}</span>}
    </>
  );
}

export function cardFrameClass(card: CatalogCard, extra = "", appearance: "default" | "artwork" = "default"): string {
  const tone = styles[`tone-${rarityTone(card.rarity.name)}`];
  return `${styles.card} ${tone} ${appearance === "artwork" ? styles.artwork : ""} ${extra}`;
}

/** One card in a grid. `footer` goes under the card (e.g. deck controls). */
export function CardTile({
  card,
  badge,
  footer,
  onSelect,
  dimmed = false,
  appearance = "default",
}: {
  card: CatalogCard;
  badge?: ReactNode;
  footer?: ReactNode;
  onSelect?: (card: CatalogCard) => void;
  dimmed?: boolean;
  appearance?: "default" | "artwork";
}) {
  const className = cardFrameClass(card, dimmed ? styles.dimmed : "", appearance);
  const face = <CardFace card={card} badge={badge} sizes="(max-width: 640px) 50vw, 200px" />;
  return (
    <article className={styles.cardCell}>
      {onSelect ? (
        <button className={className} type="button" onClick={() => onSelect(card)} aria-label={`${card.name}, ${card.rarity.name} ${typeLabel(card.type)}. Show details`}>
          {face}
        </button>
      ) : (
        <div className={className}>{face}</div>
      )}
      {footer && <div className={styles.cardFooter}>{footer}</div>}
    </article>
  );
}
