"use client";

import { PortalLoading } from "@/components/portal-loading";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePaged } from "@/components/cards/use-paged";
import { gameFetch, needsLogin, problemMessage } from "@/lib/api/browser";
import type { PortalNotification } from "@/lib/api/contracts";
import { notificationsChanged } from "./notification-link";
import styles from "./notifications.module.css";

const titles = new Map([
  ["FRIEND_REQUEST_RECEIVED", "New friend request"],
  ["FRIEND_REQUEST_ACCEPTED", "Friend request accepted"],
  ["BATTLE_INVITE_RECEIVED", "New battle invitation"],
  ["BATTLE_INVITE_ACCEPTED", "Battle invitation accepted"],
  ["MATCH_FOUND", "Ranked match found"],
  ["BATTLE_COMPLETED", "Battle completed"],
  ["TRADE_PROPOSED", "New trade proposal"],
  ["TRADE_COUNTERED", "Trade counteroffer received"],
  ["TRADE_ACCEPTED", "Trade accepted"],
  ["TRADE_REJECTED", "Trade declined"],
]);

function battleDestination({ type, payload }: PortalNotification) {
  if (type === "BATTLE_INVITE_RECEIVED") return { href: "/battles", label: "View invitations" };
  const id = payload.battleId;
  if (typeof id !== "string" || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null;
  if (type === "BATTLE_COMPLETED") return { href: `/battles/${id}`, label: "View result" };
  if (type === "MATCH_FOUND" || type === "BATTLE_INVITE_ACCEPTED") {
    return { href: `/battles/${id}/play`, label: "Open battle" };
  }
  return null;
}

export function NotificationList() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const { page, loading, error, reload } = usePaged<PortalNotification>("notifications", `?page=${index}&size=20`, "/notifications");

  async function markRead(id?: number) {
    setSaving(true);
    setActionError("");
    const path = id === undefined ? "notifications/read-all" : `notifications/${id}/read`;
    const result = await gameFetch<null>(path, { method: "POST" });
    if (result.ok) {
      window.dispatchEvent(new Event(notificationsChanged));
      reload();
    } else if (needsLogin(result)) {
      router.replace("/login?next=%2Fnotifications");
    } else {
      setActionError(problemMessage(result.problem));
    }
    setSaving(false);
  }

  if (loading) return <PortalLoading label="Loading notifications…" />;
  if (error) return <div role="alert"><p>{error}</p><button className="button" onClick={reload}>Try again</button></div>;
  if (!page?.totalElements) return <p role="status">You have no notifications yet.</p>;

  return (
    <section className={styles.center} aria-label="Notification list">
      <button className="button" disabled={saving} onClick={() => void markRead()}>Mark all as read</button>
      {actionError && <p role="alert">{actionError}</p>}
      <ul className={styles.list}>
        {page.content.map((item) => {
          const destination = battleDestination(item);
          return (
            <li key={item.id} className={styles.row} data-unread={!item.read}>
              <div>
                <small>{item.read ? "Read" : "Unread"} · <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></small>
                <h2>{titles.get(item.type) ?? "Portal update"}</h2>
                {typeof item.payload.username === "string" && <p>{item.payload.username}</p>}
              </div>
              <div className={styles.actions}>
                {destination && <Link href={destination.href}>{destination.label}</Link>}
                {!item.read && <button className="button" disabled={saving} onClick={() => void markRead(item.id)}>Mark as read</button>}
              </div>
            </li>
          );
        })}
      </ul>
      {page.totalPages > 1 && (
        <nav className={styles.actions} aria-label="Notification pages">
          <button className="button" disabled={saving || index === 0} onClick={() => { setActionError(""); setIndex(index - 1); }}>Previous</button>
          <span>Page {index + 1} of {page.totalPages}</span>
          <button className="button" disabled={saving || index + 1 >= page.totalPages} onClick={() => { setActionError(""); setIndex(index + 1); }}>Next</button>
        </nav>
      )}
    </section>
  );
}
