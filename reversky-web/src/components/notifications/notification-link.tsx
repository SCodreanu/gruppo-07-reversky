"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { gameFetch } from "@/lib/api/browser";
import styles from "./notifications.module.css";

export const notificationsChanged = "reversky:notifications-changed";

export function NotificationLink() {
  const [count, setCount] = useState<number | null | undefined>(undefined);

  useEffect(() => {
    let request: AbortController;
    async function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const result = await gameFetch<{ count: number }>("notifications/unread-count", { signal: controller.signal });
      if (!controller.signal.aborted) setCount(result.ok ? result.data.count : null);
    }
    void refresh();
    window.addEventListener(notificationsChanged, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      request.abort();
      window.removeEventListener(notificationsChanged, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const status = count === undefined ? "Loading unread count" : count === null ? "Unread count unavailable" : `${count} unread`;
  return (
    <Link href="/notifications" className={styles.badge} aria-label={`Notifications, ${status}`} title={`Notifications · ${status}`}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M5 16c2-2 2-4 2-7a5 5 0 0 1 10 0c0 3 0 5 2 7l1 2H4zM10 20a2 2 0 0 0 4 0" />
      </svg>
      <span>{count === undefined ? "…" : count === null ? "—" : count > 99 ? "99+" : count}</span>
    </Link>
  );
}
