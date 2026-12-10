import assert from "node:assert/strict";
import { test } from "node:test";
import { arrivalSeatForEvent, eventIsForSide, eventPrefix, seatIsOccupied } from "../src/components/battles/battle-events.ts";

test("events are attributed to the player's side or the rival's", () => {
  assert.equal(eventPrefix({ side: "OPPONENT" }, "OPPONENT"), "my");
  assert.equal(eventPrefix({ side: "CHALLENGER" }, "OPPONENT"), "rival");
  assert.equal(eventPrefix({}, "OPPONENT"), null);
  assert.equal(eventIsForSide({ side: "CHALLENGER" }, "opponent", "OPPONENT"), true);
});

test("a drawn card arrives on the seat of its type", () => {
  const drawn = (cardType) => ({ type: "CARD_DRAWN", side: "CHALLENGER", data: { cardType } });
  assert.equal(arrivalSeatForEvent(drawn("SPELL"), "CHALLENGER"), "my-spell");
  assert.equal(arrivalSeatForEvent(drawn("ITEM"), "OPPONENT"), "rival-item");
  assert.equal(arrivalSeatForEvent(drawn("OTHER"), "CHALLENGER"), null);
});

test("an eliminated creature leaves its seat free", () => {
  const phase = { board: { me: { creature: { eliminated: true } }, opponent: { hidden: 1 } } };
  assert.equal(seatIsOccupied(phase, "my-creature"), false);
  assert.equal(seatIsOccupied(phase, "rival-hidden"), true);
});
