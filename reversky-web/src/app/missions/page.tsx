import type { Metadata } from "next";
import { PortalPageFrame } from "@/components/home/portal-page-frame";
import { MissionsView } from "@/components/missions/missions-view";

export const metadata: Metadata = { title: "Missions" };

export default function MissionsPage() {
  return (
    <PortalPageFrame
      eyebrow="Your portal"
      title="Missions"
      description="Three daily missions picked for you each day, weekly goals that reset on Monday, and milestones that stay with you. Claim each reward once it is complete."
    >
      <MissionsView />
    </PortalPageFrame>
  );
}
