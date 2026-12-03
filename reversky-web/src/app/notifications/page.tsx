import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <PortalPageFrame eyebrow="Your portal" title="Notifications">
      <NotificationList />
    </PortalPageFrame>
  );
}
