import type { CatalogCard } from "@/lib/api/contracts";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import styles from "./trades.module.css";

export function TradeCardVisual({ card, quantity, className = "", onSelect }: {
  card: CatalogCard;
  quantity: number;
  className?: string;
  onSelect?: (card: CatalogCard) => void;
}) {
  const contents = <CardFace card={card} compact badge={`×${quantity}`} sizes="110px" />;
  const classNames = cardFrameClass(card, `${styles.visualCard} ${className}`);

  if (onSelect) {
    return <button type="button" className={classNames} onClick={() => onSelect(card)}
      aria-label={`${card.name}, ${card.rarity.name}, quantity ${quantity}. Show card details`}>
      {contents}
    </button>;
  }

  return <div className={classNames} role="img" aria-label={`${card.name}, ${card.rarity.name}, quantity ${quantity}`}>
    {contents}
  </div>;
}
