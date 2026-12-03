import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { TradeDetail } from "@/components/trades/trade-detail";

export const metadata: Metadata = { title: "Trade details" };

export default async function TradePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <PortalPageFrame eyebrow="Your portal / Trades" title="Trade details">
      <TradeDetail key={id} id={id} />
    </PortalPageFrame>
  );
}
