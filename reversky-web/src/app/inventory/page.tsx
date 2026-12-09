import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { InventoryView } from "@/components/inventory/inventory-view";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ pack?: string | string[] }> }) {
  const { pack } = await searchParams;
  const packId = typeof pack === "string" && /^\d+$/.test(pack) ? Number(pack) : null;
  return (
    <PortalPageFrame wide>
      <InventoryView initialPackId={Number.isSafeInteger(packId) ? packId : null} />
    </PortalPageFrame>
  );
}
