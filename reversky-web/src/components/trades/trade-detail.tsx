"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CardDetailDialog } from "@/components/cards/card-detail-dialog";
import { gameFetch, problemMessage } from "@/lib/api/browser";
import type { CatalogCard, Trade, TradeCard } from "@/lib/api/contracts";
import { TradeEditor } from "./trade-editor";
import { useTradeResource } from "./use-trade-resource";
import styles from "./trades.module.css";

function CardList({ title, cards, select }: { title: string; cards: TradeCard[]; select: (card: CatalogCard) => void }) {
  return (
    <section>
      <h3>{title}</h3>
      {!cards.length && <p>No cards</p>}
      {cards.map(({ card, quantity }) => (
        <button className={styles.row} key={card.id} onClick={() => select(card)}>
          <span>{card.name} · {card.rarity.name}</span><strong>×{quantity}</strong>
        </button>
      ))}
    </section>
  );
}

export function TradeDetail({ id }: { id: string }) {
  const router = useRouter();
  const resource = useTradeResource<Trade>(`trades/${encodeURIComponent(id)}`);
  const [updated, setUpdated] = useState<Trade>();
  const [card, setCard] = useState<CatalogCard>();
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const trade = updated ?? resource.data;
  const open = trade?.status === "WAITING_RECIPIENT" || trade?.status === "WAITING_REQUESTER";

  function refresh() {
    setUpdated(undefined);
    setEditing(false);
    resource.reload();
  }

  async function act(action: "accept" | "reject") {
    setPending(true);
    setError("");
    const response = await gameFetch<Trade>(`trades/${id}/${action}`, { method: "POST" });
    if (response.ok) setUpdated(response.data);
    else if (response.status === 401) router.replace(`/login?next=/trades/${id}`);
    else {
      setError(problemMessage(response.problem));
      refresh();
    }
    setPending(false);
  }

  return (
    <div className={styles.stack}>
      <Link href="/trades">← All trades</Link>
      {error && <p role="alert">{error}</p>}
      {resource.error && <p role="alert">{resource.error} <button onClick={refresh}>Retry</button></p>}
      {!trade && !resource.error && <PortalLoading label="Loading trade…" />}
      {trade && <section className={styles.panel}>
        <h2>Trade with {trade.other.username}</h2>
        <p role="status">{open ? (trade.myTurn ? "Your turn to respond" : "Waiting for their reply")
          : trade.status === "ACCEPTED" ? "Accepted" : "Rejected or withdrawn"}</p>
        <div className={styles.columns}>
          <CardList title="You give" cards={trade.give} select={setCard} />
          <CardList title="You receive" cards={trade.receive} select={setCard} />
        </div>
        {open && !editing && <div className={styles.actions}>
          {trade.myTurn && <>
            <button disabled={pending} onClick={() => void act("accept")}>Accept trade</button>
            <button disabled={pending} onClick={() => { setError(""); setEditing(true); }}>Counteroffer</button>
          </>}
          <button disabled={pending} onClick={() => void act("reject")}>{trade.myTurn ? "Reject" : "Withdraw"}</button>
        </div>}
        {editing && open && trade.myTurn && <TradeEditor other={trade.other} trade={trade}
          onCancel={() => setEditing(false)} onConflict={(message) => { setError(message); refresh(); }}
          onSaved={(result) => { setUpdated(result); setEditing(false); }} />}
      </section>}
      {card && <CardDetailDialog card={card} onClose={() => setCard(undefined)} />}
    </div>
  );
}
