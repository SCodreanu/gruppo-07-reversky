import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeckBuilder } from "@/components/decks/deck-builder";
import { PortalPageFrame } from "@/components/home/portal-page-frame";

export const metadata: Metadata = { title: "Edit deck" };

export default async function EditDeckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  return (
    <PortalPageFrame
      wide
      title="Refine your deck."
      description="Change the cards or the name, then save your deck when it meets the rules."
    >
      <DeckBuilder deckId={Number(id)} />
    </PortalPageFrame>
  );
}
