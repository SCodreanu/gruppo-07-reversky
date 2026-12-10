import assert from "node:assert/strict";
import { test } from "node:test";
import { copyLimit, requiredByType } from "../src/components/decks/deck-rules.ts";

const card = (rarityId, limit) => ({ rarity: { id: rarityId }, copyLimit: limit });
const rarities = [{ id: 1, deckLimit: 3 }, { id: 2, deckLimit: 1 }];

test("copyLimit takes the stricter of the rarity and card limits", () => {
  assert.equal(copyLimit(card(1, null), rarities), 3);
  assert.equal(copyLimit(card(1, 2), rarities), 2);
  assert.equal(copyLimit(card(2, 2), rarities), 1);
});

test("copyLimit is unlimited when neither limit is known", () => {
  assert.equal(copyLimit(card(9, null), rarities), Number.POSITIVE_INFINITY);
});

test("requiredByType maps the deck rules to each card type", () => {
  const rules = { deckCreatures: 1, deckSpells: 2, deckHidden: 3, deckItems: 4, deckTerrains: 5 };
  assert.deepEqual(requiredByType(rules), { CREATURE: 1, SPELL: 2, HIDDEN: 3, ITEM: 4, TERRAIN: 5 });
});
