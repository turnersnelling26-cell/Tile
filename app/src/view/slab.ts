// The look of stone and of hand-made faces: a seamless slab of color and relief worked out from a material's own settings,
// which every tile is then cut from at a place of its own. Made from random noise, never from a maker's pictures.
// Everything is in millimetres, so a finer slab shows the same veins, only sharper. Needs no browser and no 3D code.
import type { Material } from '../core/job.ts';

export type Skin = {
  /** Pixels along each side, and the millimetres they cover before the pattern repeats. */
  px: number; world: number;
  /** RGBA rows from the bottom up. */
  data: Uint8Array;
};
export type Slab = {
  color: (Skin & { /** Lightest value in it, 0 to 1, as light and not as sRGB. */ lightest: number }) | null;
  /** Which way the face leans: red and green hold the slope across and up, as a share of `steepest` (mm per mm). */
  relief: (Skin & { steepest: number }) | null;
};

/** Same text, same number, every time. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ h >>> 15, 2246822507);
  return (h ^ h >>> 13) >>> 0;
}
/** A run of numbers from 0 to 1 that is always the same for the same seed (mulberry32). */
export function randoms(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = (t + Math.imul(t ^ t >>> 7, 61 | t)) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** "#8090a0" as amounts of light, 0 to 1, and one such amount back as sRGB, 0 to 255 (IEC 61966-2-1). */
const lightOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

const count = (n: number) => Math.max(1, Math.round(n));
/** Adds `size` times Perlin's gradient noise (about -0.7 to 0.7) to a square of pixels: `nx` bumps across and `ny` up, joined
 *  up over the edges. Goes row by row, because a fine slab has four million pixels. */
function addNoise(out: Float32Array, px: number, random: () => number, nx: number, ny: number, size = 1): Float32Array {
  const gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny);
  for (let i = 0; i < gx.length; i++) { const a = random() * 2 * Math.PI; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  // For each column: the bump to its left and right, how far along it is, and how much the right one counts.
  const left = new Int32Array(px), right = new Int32Array(px), along = new Float32Array(px), share = new Float32Array(px);
  for (let k = 0; k < px; k++) { const x = (k + 0.5) / px * nx, l = Math.floor(x); left[k] = l; right[k] = (l + 1) % nx; along[k] = x - l; share[k] = ease(x - l); }
  for (let j = 0, i = 0; j < px; j++) {
    const y = (j + 0.5) / px * ny, y0 = Math.floor(y), fy = y - y0, sy = ease(fy), b = y0 * nx, t = (y0 + 1) % ny * nx;
    for (let k = 0; k < px; k++, i++) {
      const l = left[k], r = right[k], fx = along[k], sx = share[k];
      const p = gx[b + l] * fx + gy[b + l] * fy, q = gx[t + l] * fx + gy[t + l] * (fy - 1);
      const low = p + (gx[b + r] * (fx - 1) + gy[b + r] * fy - p) * sx, high = q + (gx[t + r] * (fx - 1) + gy[t + r] * (fy - 1) - q) * sx;
      out[i] += size * (low + (high - low) * sy);
    }
  }
  return out;
}
/** Slope across and up at pixel (k, j). Joined up over the edges, where the value has risen by `riseU` and `riseV`. */
const slope = (f: Float32Array, px: number, step: number, k: number, j: number, riseU = 0, riseV = 0): [number, number] => {
  const row = j * px, last = px - 1;
  return [((k === last ? f[row] + riseU : f[row + k + 1]) - (k === 0 ? f[row + last] - riseU : f[row + k - 1])) / (2 * step),
    ((j === last ? f[k] + riseV : f[row + px + k]) - (j === 0 ? f[last * px + k] - riseV : f[row - px + k])) / (2 * step)];
};

function colors(m: Material, px: number, random: () => number): Slab['color'] {
  const { amount, clouds, spacing } = m.veins;
  if (!amount && !clouds) return null;
  // Large enough that one tile never shows the pattern repeating.
  const world = Math.max(500, 5 * spacing, 1.5 * Math.hypot(...m.size)), step = world / px, n = world / spacing;
  const part = new Float32Array(px * px); // how far each pixel is from `color` to the marking color
  if (clouds) {
    [1, 2, 4, 8, 16].forEach((k, i) => addNoise(part, px, random, count(n * 0.5 * k), count(n * 0.8 * k), 0.6 ** i));
    for (let i = 0; i < part.length; i++) part[i] = clouds / 100 * Math.min(1, Math.max(0, 0.4 + 0.7 * part[i]));
  }
  // Each set of veins starts as straight lines, `up` of them from bottom to top while they climb `across` steps from side to
  // side. Pushing them about makes them wander, split and cross without closing into rings.
  if (amount) for (const [lines, lean, wide, share] of [[1, 0, 0.02, 1], [1.1, 0.7, 0.012, 0.7], [1.6, -0.8, 0.005, 0.5], [2.6, 0.5, 0.0035, 0.4]]) {
    const up = count(n * lines), across = Math.round(n * lean), f = new Float32Array(px * px), fade = new Float32Array(px * px);
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++) f[i++] = ((j + 0.5) * up + (k + 0.5) * across) / px;
    const push = (k: number, a: number) => addNoise(f, px, random, count(n * k), count(n * k), a * lines);
    push(0.35, 1.5); push(0.9, 0.55); push(2.5, 0.2);
    addNoise(fade, px, random, count(n * 0.6), count(n * lines));
    // Veins fade in and out. Where the lines are pushed so far that they turn back, fine jitter would curl them into islands, so
    // they fade there too.
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
      const steep = Math.hypot(...slope(f, px, step, k, j, across, up)) * world / Math.hypot(up, across);
      fade[i] = Math.min(1, 0.3 + 1.7 * fade[i]) * Math.min(1, Math.max(0, (steep - 0.25) / 0.6));
    }
    push(7, 0.07); push(18, 0.025);
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
      const strong = fade[i];
      if (strong <= 0) continue;
      // Millimetres to the middle of the nearest vein, near enough: the value over how fast it changes.
      const [sx, sy] = slope(f, px, step, k, j, across, up), away = Math.abs(f[i] - Math.round(f[i])) / (Math.hypot(sx, sy) + 1e-6);
      const w = wide * spacing * (0.35 + strong);
      if (away > 15 * w) continue;
      part[i] += (1 - part[i]) * amount / 100 * share * strong * Math.min(1, Math.exp(-((away / w) ** 2)) + 0.3 * Math.exp(-away / (3 * w)));
    }
  }
  const base = lightOf(m.color), vein = lightOf(m.veins.color), mix = (p: number) => base.map((v, i) => v + (vein[i] - v) * p), data = new Uint8Array(px * px * 4);
  // Turned into sRGB through a table: one step of it is far finer than 8 bits can hold.
  const table = Array.from({ length: 4097 }, (_, i) => mix(i / 4096).map(srgb));
  let least = 1, most = 0;
  for (let i = 0; i < part.length; i++) {
    const [r, g, b] = table[Math.round(part[i] * 4096)];
    data[4 * i] = r; data[4 * i + 1] = g; data[4 * i + 2] = b; data[4 * i + 3] = 255;
    if (part[i] < least) least = part[i];
    if (part[i] > most) most = part[i];
  }
  const lightest = Math.max(...[least, most].flatMap(mix));
  return { px, world, data, lightest };
}

function relief(m: Material, px: number, random: () => number): Slab['relief'] {
  const { height, spacing } = m.relief;
  if (!height) return null;
  // A textured face is rough at every scale and breaks off in steps, like split stone. Any other only rolls, like glaze.
  const scales = m.finish === 'textured' ? [1, 2, 4, 8] : [1, 2], fall = m.finish === 'textured' ? 0.5 : 0.25;
  // Six pixels for the smallest bump, at the size used for the live view, so both views show the same face.
  const n = Math.max(2, Math.min(COARSE / 6 / scales.at(-1)!, Math.max(12, 1.5 * Math.hypot(...m.size) / spacing))), cells = count(n);
  const world = cells * spacing, step = world / px, h = new Float32Array(px * px);
  scales.forEach((k, i) => addNoise(h, px, random, cells * k, cells * k, fall ** i));
  if (m.finish === 'textured') {
    // Ragged breaks between thin layers, high in some places and gone in others.
    const broken = addNoise(new Float32Array(px * px), px, random, count(cells * 0.7), count(cells * 0.7));
    for (let i = 0; i < h.length; i++) {
      const t = h[i] * 2 + 0.5, level = Math.floor(t), part = Math.min(1, Math.max(0, (t - level - 0.4) / 0.2));
      h[i] = 0.4 * h[i] + 0.35 * Math.min(1, Math.max(0, 0.35 + 1.8 * broken[i])) * (level + part * part * (3 - 2 * part));
    }
  }
  let low = Infinity, high = -Infinity;
  for (const v of h) { if (v < low) low = v; if (v > high) high = v; }
  const scale = height / (high - low), data = new Uint8Array(px * px * 4), slopes = new Float32Array(px * px * 2);
  let steepest = 0;
  for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i += 2) {
    const [sx, sy] = slope(h, px, step, k, j);
    slopes[i] = sx * scale; slopes[i + 1] = sy * scale;
    steepest = Math.max(steepest, Math.abs(slopes[i]), Math.abs(slopes[i + 1]));
  }
  // Stored as a share of the steepest slope, because the slopes of a wavy glaze are too small for 8 bits.
  const code = (v: number) => Math.round((1 - v / steepest) * 127.5);
  for (let i = 0; i < px * px; i++) { data[4 * i] = code(slopes[2 * i]); data[4 * i + 1] = code(slopes[2 * i + 1]); data[4 * i + 2] = data[4 * i + 3] = 255; }
  return { px, world, data, steepest };
}

/** Boards with a grain along them, for the floor of the room round a job: `lines` streaks side by side that hardly change along the board. */
export function grain(color: string, dark: string, px: number): Skin & { lightest: number } {
  const random = randoms(hash(`grain:${color}`)), f = new Float32Array(px * px), a = lightOf(color), b = lightOf(dark), data = new Uint8Array(px * px * 4);
  addNoise(f, px, random, 2, 24, 0.55); addNoise(f, px, random, 3, 70, 0.4); addNoise(f, px, random, 6, 190, 0.3); addNoise(f, px, random, 3, 5, 0.25);
  let lightest = 0;
  for (let i = 0; i < f.length; i++) {
    const p = Math.min(1, Math.max(0, 0.32 + 0.8 * f[i]));
    for (let c = 0; c < 3; c++) { const v = a[c] + (b[c] - a[c]) * p; if (v > lightest) lightest = v; data[4 * i + c] = srgb(v); }
    data[4 * i + 3] = 255;
  }
  return { px, world: 1600, data, lightest };
}

/** Pixels along a slab: enough for moving round in 3D, and for a 4K picture. */
export const COARSE = 1024, FINE = 2048;
const kept = new Map<string, Slab>();
/** The slab for a material, kept while its look stays the same: a fine one takes about a second to work out. */
export function slabOf(m: Material, px: number): Slab {
  const key = JSON.stringify([px, m.id, m.color, m.size, m.finish, m.veins, m.relief]);
  let slab = kept.get(key);
  if (!slab) {
    slab = { color: colors(m, px, randoms(hash(`${m.id}:color`))), relief: relief(m, px, randoms(hash(`${m.id}:relief`))) };
    if (kept.size >= 8) kept.delete(kept.keys().next().value!);
  } else kept.delete(key);
  kept.set(key, slab); // the last used go last
  return slab;
}
