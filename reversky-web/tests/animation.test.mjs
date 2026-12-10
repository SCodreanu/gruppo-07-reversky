import assert from "node:assert/strict";
import { test } from "node:test";
import { ATTACK_CONTACT, ATTACK_END, attackPose } from "../src/components/battles/arena-animation.ts";
import { spring, stepSpring } from "../src/components/packs/spring.ts";

test("an attack starts at rest, reaches the target and returns", () => {
  assert.equal(attackPose(0).reach, -0);
  assert.equal(attackPose(ATTACK_CONTACT).reach, 1);
  assert.deepEqual(attackPose(ATTACK_END), { reach: 0, lift: 0 });
});

test("a spring settles exactly on its target", () => {
  const state = spring(0, 190, 25);
  state.target = 1;
  let frames = 0;
  while (stepSpring(state, 1 / 60)) assert.ok(++frames < 600, "the spring never settles");
  assert.equal(state.value, 1);
  assert.equal(state.velocity, 0);
});
