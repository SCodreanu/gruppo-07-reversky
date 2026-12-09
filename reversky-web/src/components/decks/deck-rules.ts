import type { CardType, CatalogCard, DeckRules, Rarity } from "@/lib/api/contracts";

export function requiredByType(rules: DeckRules): Record<CardType, number> {
  return {
    CREATURE: rules.deckCreatures,
    SPELL: rules.deckSpells,
    HIDDEN: rules.deckHidden,
    ITEM: rules.deckItems,
    TERRAIN: rules.deckTerrains,
  };
}

/** Copies allowed by the rarity and the card's own limit; the server also checks variants and balance limits. */
export function copyLimit(card: CatalogCard, rarities: Rarity[]): number {
  const rarityLimit = rarities.find((rarity) => rarity.id === card.rarity.id)?.deckLimit ?? Number.POSITIVE_INFINITY;
  return Math.min(rarityLimit, card.copyLimit ?? Number.POSITIVE_INFINITY);
}
