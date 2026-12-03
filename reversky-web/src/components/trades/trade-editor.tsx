"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePaged } from "@/components/cards/use-paged";
import { gameFetch, problemMessage, queryString } from "@/lib/api/browser";
import type { AvailableCard, CollectionEntry, Trade, TradeCard } from "@/lib/api/contracts";
import styles from "./trades.module.css";

type PickerProps = {
  title: string;
  path: string;
  selected: TradeCard[];
  opposite: TradeCard[];
  change: (cards: TradeCard[]) => void;
};

function CollectionPicker({ title, path, selected, opposite, change }: PickerProps) {
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const query = queryString({ page: index, size: 8, name });
  const { page, error, loading, reload } = usePaged<CollectionEntry | AvailableCard>(path, query, "/trades");
  return (
    <section>
      <h3>{title}</h3>
      {selected.map(({ card, quantity }) => (
        <div className={styles.row} key={card.id}>
          <label>{card.name} <input aria-label={`Quantity of ${card.name} · ${title}`} type="number" min="1" step="1" required
            value={quantity || ""} onChange={(event) => change(selected.map((item) => item.card.id === card.id
              ? { card, quantity: Number(event.target.value) } : item))} /></label>
          <button type="button" aria-label={`Remove ${card.name}`} onClick={() => change(selected.filter((item) => item.card.id !== card.id))}>Remove</button>
        </div>
      ))}
      <label>Find a card <input type="search" value={name} onChange={(event) => { setName(event.target.value); setIndex(0); }} /></label>
      {loading ? <p role="status">Loading cards…</p> : error ? <p role="alert">{error} <button type="button" onClick={reload}>Retry</button></p> : <>
        {!page?.content.length && <p>No matching cards.</p>}
        {page?.content.map((entry) => {
          const { card } = entry;
          const available = "availableQuantity" in entry ? entry.availableQuantity : entry.quantity - entry.reservedQuantity;
          const used = [...selected, ...opposite].some((item) => item.card.id === card.id);
          return <button className={styles.row} key={card.id} type="button" disabled={used || available <= 0}
            onClick={() => change([...selected, { card, quantity: 1 }])}>
            <span>{card.name}</span><small>{available} available</small>
          </button>;
        })}
      </>}
      <div className={styles.actions}>
        {index > 0 && <button type="button" onClick={() => setIndex(index - 1)}>Previous cards</button>}
        {!loading && !error && page && index + 1 < page.totalPages && <button type="button" onClick={() => setIndex(index + 1)}>More cards</button>}
      </div>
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
    <form onSubmit={submit}>
      <fieldset disabled={pending}>
        <legend>{trade ? "Counteroffer" : `Offer to ${other.username}`}</legend>
        <div className={styles.columns}>
          <CollectionPicker title="You give" path="collection" selected={give} opposite={receive} change={setGive} />
          <CollectionPicker title="You receive" path={`users/${other.id}/collection`} selected={receive} opposite={give} change={setReceive} />
        </div>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="submit" disabled={!give.length && !receive.length}>{pending ? "Sending…" : trade ? "Send counteroffer" : "Send proposal"}</button>
          {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        </div>
      </fieldset>
    </form>
  );
}
