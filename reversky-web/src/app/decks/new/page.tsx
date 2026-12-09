import type { Metadata } from "next";
import { DeckBuilder } from "@/components/decks/deck-builder";
import { PortalPageFrame } from "@/components/home/portal-page-frame";

export const metadata: Metadata = { title: "New deck" };

export default function NewDeckPage() {
  return (
    <PortalPageFrame
      wide
      title="Build a deck."
      description="Choose cards from your collection and save your deck when it meets the rules."
    >
      <DeckBuilder deckId={null} />
    </PortalPageFrame>
  );
}
