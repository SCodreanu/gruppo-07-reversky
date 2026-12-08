"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePaged } from "@/components/cards/use-paged";
import { CardFace, cardFrameClass } from "@/components/cards/card-tile";
import { gameFetch, problemMessage, queryString } from "@/lib/api/browser";
import type { AvailableCard, CollectionEntry, Trade, TradeCard } from "@/lib/api/contracts";
import { TradeCardVisual } from "./trade-card-visual";
import styles from "./trades.module.css";

type PickerProps = {
  title: string;
  description: string;
  path: string;
  selected: TradeCard[];
  opposite: TradeCard[];
  change: (cards: TradeCard[]) => void;
};

function CollectionPicker({ title, description, path, selected, opposite, change }: PickerProps) {
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const query = queryString({ page: index, size: 8, name });
  const { page, error, loading, reload } = usePaged<CollectionEntry | AvailableCard>(path, query, "/trades");
  const add = (card: CollectionEntry["card"], available: number) => {
    if (available < 1) return;
    change([...selected, { card, quantity: 1 }]);
  };

  return (
    <section className={styles.offerBuilderSide}>
      <div className={styles.builderHeading}>
        <div><h3>{title}</h3><p>{description}</p></div>
        <span className={styles.countBadge}>{selected.length}</span>
      </div>
      {selected.length ? <div className={styles.selectedCards}>
        {selected.map(({ card, quantity }) => (
          <div className={styles.selectedCard} key={card.id}>
            <TradeCardVisual card={card} quantity={quantity} className={styles.selectedCardVisual} />
            <div className={styles.selectedCardInfo}>
              <strong>{card.name}</strong>
              <label>Copies
                <input aria-label={`Quantity of ${card.name} · ${title}`} type="number" min="1" step="1" required
                  value={quantity || ""} onChange={(event) => change(selected.map((item) => item.card.id === card.id
                    ? { card, quantity: Number(event.target.value) } : item))} />
              </label>
              <button type="button" className={styles.removeCard} aria-label={`Remove ${card.name}`} onClick={() => change(selected.filter((item) => item.card.id !== card.id))}>Remove</button>
            </div>
          </div>
        ))}
      </div> : <p className={styles.emptySelection}>Add cards to this side of the offer.</p>}

      <label className={styles.searchLabel}>{title === "You give" ? "Search your collection" : "Search their collection"}
        <input className={styles.searchInput} type="search" value={name} placeholder="Type a card name…"
          onChange={(event) => { setName(event.target.value); setIndex(0); }} />
      </label>
      {loading ? <p className={styles.stateMessage} role="status">Loading cards…</p> : error ? (
        <div className={styles.stateBlock}><p role="alert">{error}</p><button type="button" className="button button--quiet" onClick={reload}>Try again</button></div>
      ) : <>
        {!page?.content.length && <p className={styles.stateMessage}>No matching cards.</p>}
        {!!page?.content.length && <div className={styles.pickerGrid}>
          {page.content.map((entry) => {
            const { card } = entry;
            const available = "availableQuantity" in entry ? entry.availableQuantity : entry.quantity - entry.reservedQuantity;
            const used = [...selected, ...opposite].some((item) => item.card.id === card.id);
            const disabled = used || available <= 0;
            return (
              <button className={`${cardFrameClass(card, styles.pickerCard)} ${disabled ? styles.pickerCardDisabled : ""}`} key={card.id} type="button" disabled={disabled}
                aria-label={`${disabled ? "Unavailable" : "Add"} ${card.name}, ${available} ${available === 1 ? "copy" : "copies"} available`}
                onClick={() => add(card, available)}>
                <CardFace card={card} compact badge={disabled ? (used ? "Added" : "Reserved") : `${available} left`} sizes="100px" />
              </button>
            );
          })}
        </div>}
      </>}
      {page && page.totalPages > 1 && <div className={styles.pager}>
        <button type="button" className="button button--quiet" disabled={index === 0 || loading} onClick={() => setIndex(index - 1)}>Previous</button>
        <span>{index + 1} / {page.totalPages}</span>
        <button type="button" className="button button--quiet" disabled={index + 1 >= page.totalPages || loading} onClick={() => setIndex(index + 1)}>More cards</button>
      </div>}
    </section>
  );
}

type EditorProps = {
  other: Trade["other"];
  trade?: Trade;
  onSaved?: (result: Trade) => void;
  onCancel?: () => void;
  onConflict?: (message: string) => void;
};

export function TradeEditor({ other, trade, onSaved, onCancel, onConflict }: EditorProps) {
  const router = useRouter();
  const [give, setGive] = useState(trade?.give ?? []);
  const [receive, setReceive] = useState(trade?.receive ?? []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const requests = (items: TradeCard[]) => items.map(({ card, quantity }) => ({ cardId: card.id, quantity }));
    const response = await gameFetch<Trade>(trade ? `trades/${trade.id}/counter` : "trades", {
      method: "POST", body: { recipientId: trade ? undefined : other.id, give: requests(give), receive: requests(receive) },
    });
    if (response.ok) {
      if (onSaved) onSaved(response.data);
      else router.push(`/trades/${response.data.id}`);
      return;
    }
    if (response.status === 401) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    const message = problemMessage(response.problem);
    if (response.status === 409 && onConflict) onConflict(message);
    else setError(message);
    setPending(false);
  }

  return (
    <form className={styles.editorForm} onSubmit={submit}>
      <fieldset disabled={pending}>
        <legend>{trade ? `Counteroffer to ${other.username}` : `Build your offer for ${other.username}`}</legend>
        <div className={styles.columns}>
          <CollectionPicker title="You give" description="From your collection" path="collection" selected={give} opposite={receive} change={setGive} />
          <CollectionPicker title="You receive" description={`From ${other.username}’s collection`} path={`users/${other.id}/collection`} selected={receive} opposite={give} change={setReceive} />
        </div>
        {error && <p role="alert" className={styles.feedbackError}>{error}</p>}
        <div className={styles.formActions}>
          <button type="submit" className="button" disabled={(!give.length && !receive.length) || pending}>
            {pending ? "Sending…" : trade ? "Send counteroffer" : "Send proposal"}
          </button>
          {onCancel && <button type="button" className="button button--quiet" onClick={onCancel}>Cancel</button>}
        </div>
      </fieldset>
    </form>
  );
}
