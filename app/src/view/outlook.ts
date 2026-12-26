// What one sees through a window: a garden far out of focus, as a camera set for the room would show it. Ours, and never a real view of the client's.
import { hash, randoms, type Skin } from './slab.ts';

const SIZE = 256, PALE = [1, 1, 1], HAZE = [0.88, 0.92, 0.94], FAR = [0.34, 0.375, 0.335], NEAR = [0.15, 0.175, 0.13], LIT = [0.4, 0.425, 0.31], LAWN = [0.29, 0.32, 0.23];
/** The sky is this much of what `windowGlow` says: still white in a picture, with the trees below it about as light as the paint of the room. */
export const SKY = 0.8;
let made: Skin | null = null;
/** Red, green and blue as light, from 0 to 1, packed for a picture with the usual curve. The same every time, and made once. */
export function outlook(): Skin {
  if (made) return made;
  const random = randoms(hash('outlook')), data = new Uint8Array(SIZE * SIZE * 4), smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t), waves = Array.from({ length: 6 }, (_, i) => ({ f: 5 + 5 * i + 3 * random(), p: random() * 7, a: 0.05 / (1 + i * 0.6) }));
  const edge = (x: number, by: number) => waves.reduce((s, { f, p, a }) => s + a * Math.sin(x * f * 0.9 + p + by), 0);
  // Round leaves of light between the trees: what a lens makes of a bright spot it is not set for.
  const spots = Array.from({ length: 70 }, () => ({ x: random(), y: 0.18 + 0.34 * random(), r: 0.03 + 0.05 * random(), lit: random() }));
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i / SIZE, y = j / SIZE; let c = mix(HAZE, PALE, smooth(0.5, 0.95, y));
    c = mix(c, FAR, 0.85 * smooth(0.09, -0.09, y - 0.62 - edge(x, 0))); // trees at the end of the garden
    c = mix(c, NEAR, 0.8 * smooth(0.08, -0.08, y - 0.4 - 1.6 * edge(x * 0.8, 2.6))); // and a hedge before them
    for (const s of spots) { const d = Math.hypot(x - s.x, y - s.y) / s.r; if (d < 1.25) c = mix(c, s.lit > 0.35 ? LIT : NEAR, 0.3 * smooth(1.25, 0.6, d)); }
    c = mix(c, LAWN, smooth(0.05, -0.07, y - 0.13));
    const k = (j * SIZE + i) * 4; c.forEach((v, n) => { data[k + n] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }); data[k + 3] = 255;
  }
  return made = { px: SIZE, world: 1000, data };
}
