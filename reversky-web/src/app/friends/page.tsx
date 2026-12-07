import type { Metadata } from "next";
import { FriendsExperience } from "@/components/friends/friends-experience";
import { PortalPageFrame } from "@/components/home/portal-page-frame";

export const metadata: Metadata = { title: "Friends" };

export default function FriendsPage() {
  return (
    <PortalPageFrame eyebrow="Your portal / Friends" title="Friends" description="Send a request using a player’s exact username.">
      <FriendsExperience />
    </PortalPageFrame>
  );
}
