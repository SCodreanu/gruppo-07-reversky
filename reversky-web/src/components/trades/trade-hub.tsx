"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useState } from "react";
import { usePaged } from "@/components/cards/use-paged";
import type { Trade, FriendSummary } from "@/lib/api/contracts";
import { TradeEditor } from "./trade-editor";
import { useTradeResource } from "./use-trade-resource";
import styles from "./trades.module.css";

function TradeBox({ box }: { box: "incoming" | "outgoing" }) {
  const [index, setIndex] = useState(0);
  const { page, loading, error, reload } = usePaged<Trade>("trades", `?box=${box}&page=${index}&size=10`, "/trades");
  return (
    <section className={styles.panel}>
      <h2>{box === "incoming" ? "Received proposals" : "Sent proposals"}</h2>
      {loading ? <PortalLoading label="Loading proposals…" /> : error ? (
        <p role="alert">{error} <button onClick={reload}>Retry</button></p>
      ) : (
        <>
          {!page?.content.length && <p>No open proposals on this page.</p>}
          {page?.content.map((trade) => (
            <Link className={styles.row} key={trade.id} href={`/trades/${trade.id}`}>
              <strong>{trade.other.username}</strong>
              <span>{trade.myTurn ? "Your turn" : "Awaiting reply"} →</span>
            </Link>
          ))}
        </>
      )}
      <div className={styles.actions}>
        {index > 0 && <button onClick={() => setIndex(index - 1)}>Previous</button>}
        {!loading && !error && page && index + 1 < page.totalPages && <button onClick={() => setIndex(index + 1)}>Next</button>}
      </div>
    </section>
  );
}

function NewProposal() {
  const friends = useTradeResource<FriendSummary[]>("friends");
  const [id, setId] = useState("");
  const friend = friends.data?.find((item) => String(item.userId) === id);
  return (
    <section className={styles.panel}>
      <h2>New proposal</h2>
      {friends.error ? <p role="alert">{friends.error} <button onClick={friends.reload}>Retry</button></p>
        : !friends.data ? <p role="status">Loading friends…</p>
        : !friends.data.length ? <p>You have no friends to trade with yet.</p>
        : <label>Choose a friend <select value={id} onChange={(event) => setId(event.target.value)}>
            <option value="">Select a friend</option>
            {friends.data.map((item) => <option key={item.userId} value={item.userId}>{item.username}</option>)}
          </select></label>}
      {friend && <TradeEditor key={id} other={{ id: friend.userId, username: friend.username }} />}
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
