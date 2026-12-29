/**
 * Where the interactive widgets draw (components/interactive). An <svg> cuts
 * off whatever leaves its picture, so each of these keeps the whole drawing
 * inside for every setting of the sliders (widget-geometry.test.ts walks them).
 */

type Point = readonly [number, number];

const PAD = 10;

export const toPath = (points: Point[]) => "M" + points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L");

export const PROJECTILE = { w: 260, h: 120 };

/** The flight from launch to landing, to one scale both ways: a steep throw is fitted by its height. */
export function projectilePoints(angleDeg: number, speed: number, g = 9.8): Point[] {
  const { w, h } = PROJECTILE;
  const rad = (angleDeg * Math.PI) / 180;
  const vx = speed * Math.cos(rad);
  const vy = speed * Math.sin(rad);
  const flight = (2 * vy) / g;
  const scale = Math.min((w - 2 * PAD) / Math.max(vx * flight, 20), (h - 2 * PAD) / ((vy * vy) / (2 * g)));
  // Counted, not added up: adding flight/40 forty times can overshoot and lose the landing.
  return Array.from({ length: 41 }, (_, i) => {
    const t = (flight * i) / 40;
    return [PAD + vx * t * scale, h - PAD - (vy * t - 0.5 * g * t * t) * scale] as const;
  });
}

export const PENDULUM = { w: 260, h: 130, pivotX: 130, pivotY: 12, bob: 10 };

/** Drawn length of a string of 0.2 to 2 m. */
export const pendulumLength = (metres: number) => 30 + metres * 37;

export const BELL = { w: 260, h: 140 };

/** One vertical scale for every spread, so a narrower curve is taller (the area stays 1). Fits σ ≥ 0.5. */
export function bellPoints(mean: number, sd: number): Point[] {
  const { w, h } = BELL;
  return Array.from({ length: 201 }, (_, i) => {
    const x = -5 + i / 20;
    const y = Math.exp(-((x - mean) ** 2) / (2 * sd * sd)) / (sd * Math.sqrt(2 * Math.PI));
    return [PAD + ((x + 5) / 10) * (w - 2 * PAD), h - PAD - y * 150] as const;
  });
}

export const VECTORS = { w: 260, h: 160, cx: 130, cy: 80 };

/** Pixels per unit: 18, or less when the arrows would leave the picture. */
export function vectorScale(ends: Point[]): number {
  const reach = (k: 0 | 1) => Math.max(0.001, ...ends.map((p) => Math.abs(p[k])));
  return Math.min(18, (VECTORS.w / 2 - PAD) / reach(0), (VECTORS.h / 2 - PAD) / reach(1));
}

/** The cylinder's floor, and where the piston sits for 0 to 20 litres. */
export const GAS = { left: 18, right: 72, floor: 120, pistonHeight: 14, dot: 2.4 };
export const gasPistonY = (litres: number) => 12 + (1 - Math.min(litres, 20) / 20) * 90;

/** Particles spread through the space between the piston and the floor. */
export function gasParticles(count: number, litres: number): Point[] {
  const top = gasPistonY(litres) + GAS.pistonHeight + GAS.dot + 1;
  const room = GAS.floor - GAS.dot - 1 - top;
  return Array.from({ length: count }, (_, i) => [26 + ((i * 13) % 40), top + ((i * 17) % room)] as const);
}

/** The wire itself, from the battery up through the resistor and round: the charges move along this. */
export const CIRCUIT_WIRE = "M10,45 V18 Q10,10 18,10 H242 Q250,10 250,18 V72 Q250,80 242,80 H18 Q10,80 10,72 Z";

/** Three decimals, and never "-0.000" (sin 360° is a hair below zero in floating point). */
export const fixed3 = (value: number) => (Math.abs(value) < 0.0005 ? 0 : value).toFixed(3);
