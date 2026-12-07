import assert from "node:assert/strict";
import test from "node:test";
import { initialSession, transition } from "../app/ball/session.ts";

test("arms only on accepted input", () => {
  let state = transition(initialSession, { type: "voice-start" });
  state = transition(state, { type: "voice-partial", text: "Will it rain?" });
  assert.equal(transition(state, { type: "shake", random: 0 }).phase, "listening");
  state = transition(state, { type: "voice-final", text: "Will it rain?" });
  assert.equal(state.phase, "ready");
  state = transition(state, { type: "edit", text: "Will it snow?" });
  assert.equal(transition(state, { type: "shake", random: 0 }).phase, "idle");
  assert.equal(transition(state, { type: "submit", random: 0 }).phase, "rolling");
  state = transition(state, { type: "edit", text: "?!?" });
  assert.equal(transition(state, { type: "submit", random: 0 }).phase, "idle");
});

test("ignores duplicate shake and stale reveal", () => {
  const ready = (state) => transition(transition(state, { type: "voice-start" }),
    { type: "voice-final", text: "Will it rain?" });
  const submit = { type: "submit", random: 0.5 };
  let roll = transition(transition(initialSession, { type: "edit", text: "Will it rain?" }), submit);
  assert.equal(roll.answer, 10);
  assert.equal(transition(roll, submit), roll);
  assert.equal(transition(roll, { type: "shake", random: 0 }), roll);
  assert.equal(transition(roll, { type: "reveal", rollId: roll.rollId - 1 }), roll);
  const oldId = roll.rollId;
  roll = transition(roll, { type: "reveal", rollId: oldId });
  assert.equal(roll.phase, "revealed");
  roll = transition(ready(transition(roll, { type: "reset" })), { type: "shake", random: 0 });
  assert.equal(transition(roll, { type: "reveal", rollId: oldId }), roll);
});
