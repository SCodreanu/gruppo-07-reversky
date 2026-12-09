"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CardDetailDialog } from "@/components/cards/card-detail-dialog";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import { gameFetch, problemMessage } from "@/lib/api/browser";
import type { CatalogCard, Trade, TradeCard } from "@/lib/api/contracts";
import { playerAvatar } from "@/lib/profile-avatar";
import { TradeCardVisual } from "./trade-card-visual";
import { TradeEditor } from "./trade-editor";
import { useTradeResource } from "./use-trade-resource";
import styles from "./trades.module.css";

function cardCount(cards: TradeCard[]) {
  return cards.reduce((total, item) => total + item.quantity, 0);
}

function CardList({ title, cards, select }: { title: string; cards: TradeCard[]; select: (card: CatalogCard) => void }) {
  const count = cardCount(cards);
  return (
    <section className={styles.detailSide}>
      <div className={styles.detailSideHeading}>
        <div><p className="eyebrow">{title === "You give" ? "Your collection" : "Their collection"}</p><h3>{title}</h3></div>
        <span className={styles.countBadge}>{count} {count === 1 ? "card" : "cards"}</span>
      </div>
      {cards.length ? (
        <div className={styles.detailCards}>
          {cards.map(({ card, quantity }) => <TradeCardVisual key={card.id} card={card} quantity={quantity} className={styles.detailCardVisual} onSelect={select} />)}
        </div>
      ) : <p className={styles.emptySide}>No cards on this side of the offer.</p>}
    </section>
  );
}

function statusLabel(trade: Trade, open: boolean) {
  if (!open) return trade.status === "ACCEPTED" ? "Trade accepted" : "Trade closed";
  return trade.myTurn ? "Your turn to respond" : "Waiting for their reply";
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
      <Link className={styles.backLink} href="/trades"><span aria-hidden="true">←</span> All trades</Link>
      {error && <p role="alert" className={styles.feedbackError}>{error}</p>}
      {resource.error && <div className={styles.stateBlock}><p role="alert">{resource.error}</p><button className="button button--quiet" onClick={refresh}>Try again</button></div>}
      {!trade && !resource.error && <PortalLoading label="Loading trade…" />}
      {trade && <section className={`${styles.panel} ${styles.detailPanel}`}>
        <div className={styles.detailTopline}>
          <Link className={styles.backLinkCompact} href="/trades"><span aria-hidden="true">←</span> Exchanges</Link>
          <span className={`${styles.turnBadge} ${open && trade.myTurn ? styles.turnBadgeActive : ""}`}>
            <span aria-hidden="true">{open ? (trade.myTurn ? "●" : "◷") : (trade.status === "ACCEPTED" ? "✓" : "×")}</span>
            {statusLabel(trade, open)}
          </span>
        </div>
        <div className={styles.detailHero}>
          <ProfileAvatar index={playerAvatar(trade.other.id)} className={styles.detailAvatar} />
          <div><p className="eyebrow">Exchange with</p><h2>{trade.other.username}</h2></div>
        </div>

        <div className={styles.detailExchange}>
          <CardList title="You give" cards={trade.give} select={setCard} />
          <div className={styles.detailExchangeMark} aria-hidden="true">⇄</div>
          <CardList title="You receive" cards={trade.receive} select={setCard} />
        </div>

        {open && !editing && <div className={styles.detailActions}>
          {trade.myTurn && <>
            <button type="button" className="button" disabled={pending} onClick={() => void act("accept")}>Accept trade</button>
            <button type="button" className="button button--quiet" disabled={pending} onClick={() => { setError(""); setEditing(true); }}>Make a counteroffer</button>
          </>}
          <button type="button" className={styles.textAction} disabled={pending} onClick={() => void act("reject")}>{trade.myTurn ? "Reject offer" : "Withdraw offer"}</button>
        </div>}
        {editing && open && trade.myTurn && <TradeEditor other={trade.other} trade={trade}
          onCancel={() => setEditing(false)} onConflict={(message) => { setError(message); refresh(); }}
          onSaved={(result) => { setUpdated(result); setEditing(false); }} />}
      </section>}
      {card && <CardDetailDialog card={card} onClose={() => setCard(undefined)} />}
    </div>
  );
}
