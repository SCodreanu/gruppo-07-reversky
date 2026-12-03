import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { AdminCatalog } from "@/components/admin/admin-catalog";

export const metadata: Metadata = { title: "Manage card catalog" };

export default function AdminCardsPage() {
  return (
    <PortalPageFrame eyebrow="Manage account / Administration" title="Card catalog">
      <AdminCatalog />
    </PortalPageFrame>
  );
}
