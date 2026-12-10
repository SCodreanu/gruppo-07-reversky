import { PortalIcon } from "@/components/portal-icon";
import type { CatalogCard } from "@/lib/api/contracts";
import styles from "./decks.module.css";

export function QuantityStepper({ card, quantity, canAdd, busy, onChange }: {
  card: CatalogCard;
  quantity: number;
  canAdd: boolean;
  busy: boolean;
  onChange: (card: CatalogCard, delta: number) => void;
}) {
  return (
    <div className={styles.stepper} role="group" aria-label={`Copies of ${card.name}`}>
      <button type="button" aria-label={`Remove one ${card.name}`} disabled={busy || quantity === 0} onClick={() => onChange(card, -1)}>
        <PortalIcon name="remove" />
      </button>
      <span>{quantity}</span>
      <button type="button" aria-label={`Add one ${card.name}`} disabled={busy || !canAdd} onClick={() => onChange(card, 1)}>
        <PortalIcon name="add" />
      </button>
    </div>
  );
}
