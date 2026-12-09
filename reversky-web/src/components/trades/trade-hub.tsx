"use client";

import Link from "next/link";
import { useState } from "react";
import { DropdownSelect } from "@/components/dropdown-select";
import { usePaged } from "@/components/cards/use-paged";
import { ProfileAvatar } from "@/components/home/profile-avatar";
import type { Trade, TradeCard, FriendSummary } from "@/lib/api/contracts";
import { playerAvatar } from "@/lib/profile-avatar";
import { TradeEditor } from "./trade-editor";
import { TradeCardVisual } from "./trade-card-visual";
import { useTradeResource } from "./use-trade-resource";
import styles from "./trades.module.css";

function cardCount(cards: TradeCard[]) {
  return cards.reduce((total, item) => total + item.quantity, 0);
}

function OfferSide({ title, cards }: { title: string; cards: TradeCard[] }) {
  const visible = cards.slice(0, 3);
  return (
    <div className={styles.offerSide}>
      <div className={styles.offerSideTitle}>
        <span>{title}</span>
        <small>{cardCount(cards)} {cardCount(cards) === 1 ? "card" : "cards"}</small>
      </div>
      {visible.length ? (
        <div className={styles.miniCards}>
          {visible.map(({ card, quantity }) => <TradeCardVisual key={card.id} card={card} quantity={quantity} className={styles.previewCard} />)}
          {cards.length > visible.length && <span className={styles.moreCards}>+{cards.length - visible.length}</span>}
        </div>
      ) : <p className={styles.emptySide}>No cards offered</p>}
    </div>
  );
}

function TradeBox({ box }: { box: "incoming" | "outgoing" }) {
  const [index, setIndex] = useState(0);
  const { page, loading, error, reload } = usePaged<Trade>("trades", `?box=${box}&page=${index}&size=8`, "/trades");
  const incoming = box === "incoming";
  const title = incoming ? "Needs your reply" : "Waiting on friends";

  return (
    <section className={`${styles.panel} ${styles.tradeInbox}`} aria-label={title}>
      <div className={styles.sectionHeading}>
        <div>
          <p className="eyebrow">{incoming ? "Incoming" : "Outgoing"}</p>
          <h2>{title}</h2>
        </div>
        {page && <span className={styles.countBadge}>{page.totalElements}</span>}
      </div>
      {loading ? <p className={styles.stateMessage} role="status">Loading offers…</p> : error ? (
        <div className={styles.stateBlock}>
          <p role="alert">{error}</p>
          <button type="button" className="button button--quiet" onClick={reload}>Try again</button>
        </div>
      ) : page?.content.length ? (
        <div className={styles.tradeList}>
          {page.content.map((trade) => (
            <Link className={styles.tradeCard} key={trade.id} href={`/trades/${trade.id}`}>
              <span className={styles.tradeCardTop}>
                <span className={styles.playerIdentity}>
                  <ProfileAvatar index={playerAvatar(trade.other.id)} className={styles.playerAvatar} />
                  <span><strong>{trade.other.username}</strong><small>{incoming ? "sent you an offer" : "has the next move"}</small></span>
                </span>
                <span className={`${styles.turnBadge} ${incoming ? styles.turnBadgeActive : ""}`}>
                  <span aria-hidden="true">{incoming ? "●" : "◷"}</span>{incoming ? "Your turn" : "In progress"}
                </span>
              </span>
              <span className={styles.offerSides}>
                <OfferSide title="You give" cards={trade.give} />
                <span className={styles.exchangeArrow} aria-hidden="true">⇄</span>
                <OfferSide title="You receive" cards={trade.receive} />
              </span>
              <span className={styles.reviewLink}>{incoming ? "Review and respond" : "View offer"}<span aria-hidden="true">→</span></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className={styles.stateBlock}>
          <span className={styles.stateIcon} aria-hidden="true">⇄</span>
          <p>{incoming ? "No offers need your reply right now." : "You’re all caught up. Start an exchange with a friend below."}</p>
        </div>
      )}
      {page && page.totalPages > 1 && <div className={styles.pager}>
        <button type="button" className="button button--quiet" disabled={index === 0 || loading} onClick={() => setIndex(index - 1)}>Previous</button>
        <span>{index + 1} / {page.totalPages}</span>
        <button type="button" className="button button--quiet" disabled={index + 1 >= page.totalPages || loading} onClick={() => setIndex(index + 1)}>Next</button>
      </div>}
    </section>
  );
}

function NewProposal() {
  const friends = useTradeResource<FriendSummary[]>("friends");
  const [id, setId] = useState("");
  const friend = friends.data?.find((item) => String(item.userId) === id);
  return (
    <section className={`${styles.panel} ${styles.proposalPanel}`}>
      <div className={styles.sectionHeading}>
        <div><p className="eyebrow">Start a trade</p><h2>Make an offer</h2></div>
        <span className={styles.proposalIcon} aria-hidden="true">✦</span>
      </div>
      <p className={styles.intro}>Choose a friend, then add cards to both sides of the exchange.</p>
      {friends.error ? <div className={styles.stateBlock}><p role="alert">{friends.error}</p><button type="button" className="button button--quiet" onClick={friends.reload}>Try again</button></div>
        : !friends.data ? <p className={styles.stateMessage} role="status">Loading friends…</p>
        : !friends.data.length ? <div className={styles.stateBlock}><p>You need a friend before you can trade.</p><Link className="button button--quiet" href="/friends">Find friends</Link></div>
        : <>
          <label className={styles.friendSelect}>Choose a friend
            <DropdownSelect
              value={id}
              onChange={setId}
              options={[
                { value: "", label: "Select a friend" },
                ...friends.data.map((item) => ({ value: String(item.userId), label: item.username })),
              ]}
            />
          </label>
          {friend && <TradeEditor key={id} other={{ id: friend.userId, username: friend.username }} />}
        </>}
    </section>
  );
}

export function TradeHub() {
  return (
    <div className={styles.stack}>
      <div className={styles.columns}><TradeBox box="incoming" /><TradeBox box="outgoing" /></div>
      <NewProposal />
    </div>
  );
}
