import assert from "node:assert/strict";
import { test } from "node:test";
import { currentLink, portalLocation } from "../src/components/home/portal-location.ts";

test("navigation distinguishes the current page from its parent section", () => {
  assert.equal(currentLink("/decks", "/decks"), "page");
  assert.equal(currentLink("/decks/42", "/decks"), "location");
  assert.equal(currentLink("/deckshop", "/decks"), undefined);
  assert.equal(currentLink("/rules", "/"), undefined);
});

test("deck, trade and battle screens show their specific location", () => {
  assert.deepEqual(portalLocation("/decks/new"), { section: "Decks", label: "New deck", desktop: true });
  assert.deepEqual(portalLocation("/decks/42"), { section: "Decks", label: "Edit deck", desktop: true });
  assert.deepEqual(portalLocation("/battles/history"), { section: "Play", label: "Match history", desktop: true });
  assert.deepEqual(portalLocation("/trades/42"), { section: "Trades", label: "Trade details", desktop: true });
});

test("pages outside the main navbar have a visible location of their own", () => {
  assert.deepEqual(portalLocation("/friends"), { label: "Friends", desktop: true });
  assert.deepEqual(portalLocation("/home"), { label: "Home" });
  assert.equal(portalLocation("/rules"), undefined);
});
