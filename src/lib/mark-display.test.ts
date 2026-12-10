import test from "node:test";
import assert from "node:assert/strict";
import { MARK_ICON_PATH, MARK_STYLE, binaryTone, markDisplay, markLabel, markTone, ringFill, type MarkTone } from "./mark-display";

const CASES: { achieved: number | null | undefined; total: number; tone: MarkTone; icon: string; colour: string; label: string }[] = [
  { achieved: 6, total: 6, tone: "correct", icon: "check", colour: "green", label: "6/6" },
  { achieved: 1, total: 1, tone: "correct", icon: "check", colour: "green", label: "1/1" },
  { achieved: 7, total: 6, tone: "correct", icon: "check", colour: "green", label: "7/6" },
  { achieved: 4, total: 6, tone: "partial", icon: "partial", colour: "amber", label: "4/6" },
  { achieved: 1, total: 2, tone: "partial", icon: "partial", colour: "amber", label: "1/2" },
  { achieved: 0.5, total: 1, tone: "partial", icon: "partial", colour: "amber", label: "0.5/1" },
  { achieved: 1.3333333, total: 2, tone: "partial", icon: "partial", colour: "amber", label: "1.33/2" },
  { achieved: 0, total: 6, tone: "wrong", icon: "cross", colour: "red", label: "0/6" },
  { achieved: -1, total: 3, tone: "wrong", icon: "cross", colour: "red", label: "-1/3" },
  { achieved: null, total: 4, tone: "unanswered", icon: "none", colour: "grey", label: "0/4" },
  { achieved: undefined, total: 4, tone: "unanswered", icon: "none", colour: "grey", label: "0/4" },
  { achieved: 0, total: 0, tone: "unanswered", icon: "none", colour: "grey", label: "0/0" },
  { achieved: Number.NaN, total: 2, tone: "unanswered", icon: "none", colour: "grey", label: "0/2" },
];

for (const c of CASES) {
  test(`markDisplay(${c.achieved}, ${c.total}) is ${c.tone}: ${c.colour} ${c.icon}, "${c.label}"`, () => {
    const d = markDisplay(c.achieved, c.total);
    assert.equal(d.tone, c.tone);
    assert.equal(d.icon, c.icon);
    assert.equal(d.colour, c.colour);
    assert.equal(d.label, c.label);
    assert.equal(markTone(c.achieved, c.total), c.tone);
    assert.equal(markLabel(c.achieved, c.total), c.label);
  });
}

test("invariant: a tick is only ever green, a cross only ever red", () => {
  for (const [tone, s] of Object.entries(MARK_STYLE)) {
    if (s.icon === "check") assert.equal(s.colour, "green", `${tone}: tick must be green`);
    if (s.icon === "cross") assert.equal(s.colour, "red", `${tone}: cross must be red`);
    if (s.colour === "red") assert.notEqual(s.icon, "check", "never a red tick");
    if (s.colour === "amber") assert.equal(s.icon, "partial");
  }
});

test("invariant: badge, field and text classes match the tone's colour", () => {
  const family: Record<string, RegExp> = { green: /emerald/, amber: /amber/, red: /rose/ };
  for (const [tone, s] of Object.entries(MARK_STYLE)) {
    const want = family[s.colour];
    if (!want) continue;
    assert.match(s.badge, want, `${tone} badge`);
    assert.match(s.field, want, `${tone} field`);
    assert.match(s.text, want, `${tone} text`);
    for (const other of Object.entries(family).filter(([c]) => c !== s.colour)) {
      assert.doesNotMatch(`${s.badge} ${s.field} ${s.text}`, other[1], `${tone} mixes in ${other[0]}`);
    }
  }
});

test("invariant: every score from 0 to total maps to exactly one tone and the label is marks/total", () => {
  for (let total = 1; total <= 12; total++) {
    for (let got = 0; got <= total; got++) {
      const d = markDisplay(got, total);
      assert.equal(d.label, `${got}/${total}`);
      assert.equal(d.tone, got === total ? "correct" : got === 0 ? "wrong" : "partial");
    }
  }
});

test("each glyph has a path, and the tick and cross differ", () => {
  assert.ok(MARK_ICON_PATH.check && MARK_ICON_PATH.cross && MARK_ICON_PATH.partial);
  assert.notEqual(MARK_ICON_PATH.check, MARK_ICON_PATH.cross);
});

test("binaryTone: right is correct, wrong is wrong, unanswered stays grey", () => {
  assert.equal(binaryTone(true), "correct");
  assert.equal(binaryTone(false), "wrong");
  assert.equal(binaryTone(null), "unanswered");
  assert.equal(MARK_STYLE[binaryTone(false)].icon, "cross");
});

test("ringFill: clamps to the circle", () => {
  assert.equal(ringFill(0, 6), 0);
  assert.equal(ringFill(6, 6), 1);
  assert.equal(ringFill(9, 6), 1);
  assert.equal(ringFill(3, 6), 0.5);
  assert.equal(ringFill(null, 6), 0);
  assert.equal(ringFill(2, 0), 0);
});
