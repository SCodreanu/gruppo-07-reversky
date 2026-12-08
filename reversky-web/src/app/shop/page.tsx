import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { ShopExperience } from "@/components/shop/shop-experience";

export const metadata: Metadata = { title: "Shop" };

export default function ShopPage() {
  return (
    <PortalPageFrame wide startAtContent>
      <ShopExperience />
    </PortalPageFrame>
  );
}
