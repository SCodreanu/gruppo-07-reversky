import type { Metadata } from "next";
import { AdminPacks } from "@/components/admin/admin-packs";
import { PortalPageFrame } from "@/components/home/portal-page-frame";

export const metadata: Metadata = { title: "Manage packs" };

export default function AdminPacksPage() {
  return (
    <PortalPageFrame eyebrow="Manage account / Administration" title="Packs">
      <AdminPacks />
    </PortalPageFrame>
  );
}
