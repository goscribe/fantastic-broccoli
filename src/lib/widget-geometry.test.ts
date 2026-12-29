import assert from "node:assert/strict";
import { test } from "node:test";
import { BELL, GAS, PENDULUM, PROJECTILE, VECTORS, bellPoints, fixed3, gasParticles, gasPistonY, pendulumLength, projectilePoints, vectorScale } from "./widget-geometry";

const inside = (p: readonly [number, number], box: { w: number; h: number }) => p[0] >= 0 && p[0] <= box.w && p[1] >= 0 && p[1] <= box.h;

test("a projectile lands on the ground and stays in the picture at every angle and speed", () => {
  for (let angle = 5; angle <= 85; angle++)
    for (let speed = 5; speed <= 40; speed++) {
      const pts = projectilePoints(angle, speed);
      assert.ok(pts.every((p) => inside(p, PROJECTILE)), `${angle}° at ${speed} m/s leaves the picture`);
      assert.ok(Math.abs(pts.at(-1)![1] - (PROJECTILE.h - 10)) < 0.01, `${angle}° at ${speed} m/s does not land`);
    }
});

test("the longest pendulum hangs inside the picture and lengths keep their order", () => {
  assert.ok(PENDULUM.pivotY + pendulumLength(2) + PENDULUM.bob <= PENDULUM.h);
  assert.ok(pendulumLength(0.2) > PENDULUM.bob && pendulumLength(1) < pendulumLength(1.1));
});

test("the bell curve fits at every mean and spread, and a narrower one is taller", () => {
  const top = (sd: number) => Math.min(...bellPoints(0, sd).map((p) => p[1]));
  for (let mean = -3; mean <= 3; mean += 0.1)
    for (let sd = 0.5; sd <= 2.5; sd += 0.1) assert.ok(bellPoints(mean, sd).every((p) => inside(p, BELL)), `μ ${mean}, σ ${sd}`);
  assert.ok(top(0.5) < top(1) && top(1) < top(2));
});

test("vectors in any direction stay in the picture; small ones keep the full scale", () => {
  const steps = Array.from({ length: 9 }, (_, i) => i - 4);
  for (const ax of steps) for (const ay of steps) for (const bx of steps) for (const by of steps) {
    const ends = [[ax, ay], [ax + bx, ay + by]] as const;
    const s = vectorScale([...ends]);
    assert.ok(ends.every(([x, y]) => inside([VECTORS.cx + x * s, VECTORS.cy - y * s], VECTORS)), `a (${ax}, ${ay}) b (${bx}, ${by})`);
  }
  assert.equal(vectorScale([[3, 1], [4, 3]]), 18);
});

test("gas particles stay between the piston and the floor", () => {
  for (let litres = 2; litres <= 20; litres += 0.5) {
    const dots = gasParticles(18, litres);
    const under = gasPistonY(litres) + GAS.pistonHeight;
    assert.ok(dots.every(([x, y]) => x - GAS.dot > GAS.left && x + GAS.dot < GAS.right && y - GAS.dot > under && y + GAS.dot < GAS.floor), `${litres} L`);
  }
});

test("sin 360° and cos 270° read 0.000, small real values keep their sign", () => {
  assert.equal(fixed3(Math.sin(2 * Math.PI)), "0.000");
  assert.equal(fixed3(Math.cos((3 * Math.PI) / 2)), "0.000");
  assert.equal(fixed3(-0.017), "-0.017");
});
