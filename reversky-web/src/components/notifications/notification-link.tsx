"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PortalIcon } from "@/components/portal-icon";
import { useEffect, useState } from "react";
import { gameFetch } from "@/lib/api/browser";
import styles from "./notifications.module.css";

export const notificationsChanged = "reversky:notifications-changed";

export function NotificationLink() {
  const pathname = usePathname();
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
    <Link href="/notifications" className={styles.badge} aria-current={pathname === "/notifications" ? "page" : undefined} aria-label={`Notifications, ${status}`} title={`Notifications · ${status}`}>
      <PortalIcon name="bell" />
      {count != null && count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}
    </Link>
  );
}
