import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { TradeHub } from "@/components/trades/trade-hub";

export const metadata: Metadata = { title: "Trades" };

export default function TradesPage() {
  return (
    <PortalPageFrame eyebrow="Your portal / Trades" title="Trades" description="Review open offers or propose an exchange with a friend.">
      <TradeHub />
    </PortalPageFrame>
  );
}
