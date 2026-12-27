// The look of stone and of hand-made faces: a seamless slab of color and relief worked out from a material's own settings,
// which every tile is then cut from at a place of its own. Made from random noise, never from a maker's pictures.
// Everything is in millimetres, so a finer slab shows the same veins, only sharper. Needs no browser and no 3D code.
import { surfaceOf } from '../core/finishes.ts';
import { isShaped, type Material } from '../core/job.ts';
import { hash, veinRun } from '../core/veins.ts';
import type { Wood } from '../core/woods.ts';
import { whiteCast, whiteness } from './whites.ts';

/** What of a material its look is made from. */
export type Faced = Pick<Material, 'id' | 'color' | 'size' | 'finish' | 'veins' | 'relief' | 'marks' | 'bumps'>;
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

export { hash };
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

/** Whether its markings or relief run along the tile, so that it must not be laid askew on the slab. */
export const hasDirection = (m: Pick<Material, 'marks' | 'bumps'>): boolean => !!m.marks && m.marks !== 'chips' && m.marks !== 'trowel' && m.marks !== 'cleft' || !!m.bumps && m.bumps !== 'dots';

/** How far tiles of it lie askew on the slab (radians, from one end to the other), so that no two look alike. Large veined tile hardly does: its veins run much the same way on every
 *  piece, up or down. Small pieces are cut from anywhere. */
export const swing = (m: Faced): number => hasDirection(m) ? 0 : m.veins.amount > 0 && !m.marks && Math.max(...m.size) > 150 ? 0.24 : 1.2;

/** The way the veins of a marble run on its slab (radians): down to the right, as the bold ones in `VEINS` do and the clouds with them. Other markings run along it. */
const runsAt = (m: Faced): number => m.veins.amount > 0 && !m.marks ? -31 * Math.PI / 180 : 0;
/** Which part of its slab a piece shows: the slab is turned by `turn` (radians) on the surface and the first corner of the piece lies `u`, `v` metres along it.
 *  `run` is the way its veins have to go there (degrees), if any. */
export function partOf(m: Material, layer: string, { tile, whole }: { tile: string; whole: [number, number][] }, drawn: boolean): { turn: number; u: number; v: number } {
  const run = drawn ? veinRun(m, { tile, whole }) : null, random = randoms(hash(`${layer}:${tile}`));
  // The long side is the tile's own direction, so an upright herringbone tile is the flat one stood on end.
  const sides = whole.map((p, i) => { const q = whole[(i + 1) % whole.length]; return [q[0] - p[0], q[1] - p[1]]; }), long = sides.reduce((a, s) => Math.hypot(...s) > Math.hypot(...a) + 0.01 ? s : a), chance = random();
  const turn = (run === null ? Math.atan2(long[1], long[0]) + (chance - 0.5) * swing(m) : run * Math.PI / 180 - runsAt(m)) + (random() < 0.5 ? Math.PI : 0);
  return { turn, u: random() * 8, v: random() * 8 };
}

/** Tones a material comes in: few enough that pieces of one tone share one number. */
export const SHADES = 16;
/** How much lighter or darker than its material a piece is, from -1 to 1. */
export const toneOf = (layer: string, tile: string): number => hash(`${layer}:${tile}`) % SHADES / (SHADES - 1) * 2 - 1;

/** What decides how pieces of a glaze differ. */
export type Glazed = Pick<Material, 'color' | 'finish' | 'type' | 'surface' | 'variation'>;
/** Whether pieces of it differ as glaze does, thick on one and thin on the next. Even factory glaze (V1, V2) does not. */
export const isGlaze = (m: Glazed): boolean => { const s = surfaceOf(m); return s === 'handmade' || s === 'glazed' && m.variation > 5; };
/** The tones a glaze comes in, from pooled (-1) to thin: most pieces lie near the middle and a few are much darker, as in a box of it. They add up to nothing, so a wall keeps its color. */
const BOX = [-1, -0.69, -0.5, -0.35, -0.22, -0.11, -0.02, 0.06, 0.13, 0.2, 0.27, 0.34, 0.4, 0.46, 0.5, 0.53];
/** Which tone a piece has, by its name alone, so that drawing, pictures and 3D agree on which one is dark. Counted on along rows and columns by steps that never come out even, with chance on
 *  top: chance alone lays tiles of one tone side by side, where a setter would swap one, and the steps alone would show as a pattern. */
export function glazeStep(tile: string): number {
  const [r = 0, c = 0] = (tile.match(/-?\d+/g) ?? []).slice(0, 2).map(Number), at = r * 0.5698402910 + c * 0.7548776662 + hash(tile) % 1009 / 1009 * 0.3;
  return Math.floor((at - Math.floor(at)) * SHADES);
}
/** The color of a piece of glaze as a share of its material's, for red, green and blue as a screen counts them. `variation` is how much darker the darkest is, in percent. Thick glaze is
 *  stronger in color, thin glaze paler and a little warmer; a trace of warm and cool has nothing to do with either. White varies in its own way (whites.ts). */
export function castOf(m: Glazed, step: number): [number, number, number] {
  const own = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16) / 255), top = Math.max(...own, 0.01), v = Math.min(m.variation / 100, Math.max(0.03, (0.965 - top) / top / BOX[SHADES - 1])), t = BOX[step], mean = (own[0] + own[1] + own[2]) / 3 + 0.02;
  const warm = v * Math.min(1, 3 * (1.02 - top)) /* on white a trace of blue already shows */ * (0.07 * t + 0.03 * ((step * 7 + 3) % SHADES / 7.5 - 1));
  const cast = own.map((c, i) => Math.max(0, (1 + v * t) * ((c + 0.02) / mean) ** (-0.7 * v * t) * (1 + warm * (1 - i)))) as [number, number, number], white = whiteness(own); if (!white) return cast;
  const pale = whiteCast(own, m.variation, step, SHADES); return cast.map((c, i) => c + (pale[i] - c) * white) as [number, number, number];
}
/** The color itself of a piece in this tone. */
export const castHex = (m: Glazed, step: number): string => { const cast = castOf(m, step); return `#${[1, 3, 5].map((at, i) => Math.round(Math.min(255, parseInt(m.color.slice(at, at + 2), 16) * cast[i])).toString(16).padStart(2, '0')).join('')}`; };
/** The same as amounts of light, for 3D. */
export const lightCast = (m: Glazed, tile: string): [number, number, number] => castOf(m, glazeStep(tile)).map(v => v ** 2.2) as [number, number, number];
/** Adds other markings than veins to `part`: how far each pixel is on its way to the marking color. */
function mark(part: Float32Array, m: Faced, px: number, world: number, random: () => number): void {
  const { amount, spacing } = m.veins, step = world / px, n = world / spacing, a = amount / 100, put = (i: number, v: number) => { part[i] += (1 - part[i]) * a * Math.min(1, Math.max(0, v)); };
  switch (m.marks) {
    case 'layers': { // thin beds that thicken, thin out and end, with short open pores along them
      const beds = new Float32Array(px * px), pores = addNoise(new Float32Array(px * px), px, random, count(n * 2.2), count(n * 5));
      [[0.12, 0.5, 1.1], [0.25, 1.1, 0.8], [0.6, 2.4, 0.5], [1.6, 5, 0.3], [5, 9, 0.18]].forEach(([x, y, s]) => addNoise(beds, px, random, count(n * x), count(n * y), s));
      for (let i = 0; i < part.length; i++) put(i, 0.38 + 0.75 * beds[i] + 4 * Math.max(0, pores[i] - 0.4));
      return;
    }
    case 'trowel': { // wide strokes that cross, and a fine tooth
      const f = new Float32Array(px * px), w = addNoise(new Float32Array(px * px), px, random, count(n), count(n));
      addNoise(f, px, random, count(n * 1.2), count(n * 5), 0.8); addNoise(f, px, random, count(n * 6), count(n * 1.6), 0.6); addNoise(f, px, random, count(world / 14), count(world / 14), 0.35); addNoise(f, px, random, count(world / 5), count(world / 5), 0.25);
      for (let i = 0; i < part.length; i++) put(i, 0.4 + 1.1 * f[i] * (0.8 + w[i]));
      return;
    }
    case 'cleft': { // stone split along its layers: patches of one layer beside the next, each in a tone of its own, with ragged edges, and a fine grain over all
      const high = new Float32Array(px * px), grit = new Float32Array(px * px), tones = Float32Array.from({ length: 64 }, random);
      [[0.7, 1], [1.7, 0.5], [4, 0.24], [10, 0.13], [26, 0.07]].forEach(([x, s]) => addNoise(high, px, random, count(n * x), count(n * x), s));
      addNoise(grit, px, random, count(world / 9), count(world / 9), 0.6); addNoise(grit, px, random, count(world / 3.5), count(world / 3.5), 0.5);
      for (let i = 0; i < part.length; i++) {
        const t = high[i] * 3.2 + 32, level = Math.floor(t), into = t - level, soft = Math.min(1, into / 0.1), tone = tones[(level - 1) & 63] * (1 - soft) + tones[level & 63] * soft;
        put(i, 0.08 + 0.62 * tone + 0.16 * into + 0.3 * grit[i] + 0.3 * Math.max(0, 1 - into / 0.05)); // the edge of a layer shows as a thin line
      }
      return;
    }
    case 'streaks': { // marble drawn out in one direction: many fine streaks, dark and pale, in broad soft bands that wander a little
      const f = new Float32Array(px * px), wander = new Float32Array(px * px), line = new Float32Array(px * px);
      addNoise(wander, px, random, count(n * 0.5), count(n * 0.6), 1.1); addNoise(wander, px, random, count(n * 1.2), count(n * 1.4), 0.16);
      addNoise(f, px, random, count(n * 0.3), count(n * 1.4), 0.75); addNoise(f, px, random, count(n * 0.5), count(n * 4), 0.55); addNoise(f, px, random, count(n * 0.9), count(n * 11), 0.3); addNoise(f, px, random, count(n * 2), count(n * 26), 0.14);
      addNoise(line, px, random, count(n * 0.4), count(n * 2.6)); addNoise(line, px, random, count(n * 1.2), count(n * 7), 0.22);
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) { // read a little higher or lower, so that the streaks bend together
        const at = ((j + Math.round(wander[i] * 0.42 * spacing / step)) % px + px) % px * px + k;
        put(i, 0.3 + 0.95 * f[at] + 0.75 * Math.max(0, 1 - Math.abs(line[at]) / 0.045) * Math.max(0, 0.45 + f[at]));
      }
      return;
    }
    case 'broken': { const random2 = randoms(hash(`${m.id}:dashes`)), { clouds } = m.veins, strong = amount >= 95, sheared = clouds >= 30 ? Math.max(0.08, 0.5 - clouds / 100) : strong ? 0.8 : amount < 60 ? 0.3 : 0.6 /* cloudy stone drifts more than it breaks, and calm stone has long blank places */, other = strong ? new Float32Array(px * px) : null;
      // The strongest marbles have beds of another stone in them: gray-brown, sharp on one side, crushed within.
      if (other) { addNoise(other, px, random2, count(n * 0.3), count(n * 0.95)); addNoise(other, px, random2, count(n * 1.4), count(n * 3), 0.24); addNoise(other, px, random2, count(n * 5), count(n * 9), 0.07); }
      // pale marble that was crushed and healed: ragged dark veins that break off, thicken to blots and scatter in flecks, over faint beds, clouds and hairlines
      const push = new Float32Array(px * px), f = new Float32Array(px * px), hair = new Float32Array(px * px), shown = new Float32Array(px * px), grit = new Float32Array(px * px), cloud = new Float32Array(px * px), beds = new Float32Array(px * px), dash = new Float32Array(px * px), some = new Float32Array(px * px);
      addNoise(dash, px, random2, count(n * 0.8), count(n * 6.5)); addNoise(dash, px, random2, count(n * 2.4), count(n * 15), 0.35); addNoise(some, px, random2, count(n * 0.45), count(n * 0.8)); addNoise(some, px, random2, count(n * 2.6), count(n * 7), 0.75);
      addNoise(beds, px, random, count(n * 0.6), count(n * 7), 0.7); addNoise(beds, px, random, count(n * 1.7), count(n * 18), 0.6); addNoise(beds, px, random, count(n * 5), count(n * 45), 0.4);
      addNoise(push, px, random, count(n * 0.6), count(n * 0.6), 1); addNoise(push, px, random, count(n * 2), count(n * 2), 0.35); addNoise(push, px, random, count(n * 7), count(n * 7), 0.13); addNoise(push, px, random, count(n * 20), count(n * 20), 0.05);
      addNoise(f, px, random, count(n * 0.28), count(n * 1.9)); addNoise(hair, px, random, count(n * 0.5), count(n * 3)); addNoise(shown, px, random, count(n * 0.3), count(n * 1.1), 1); addNoise(shown, px, random, count(n * 1.3), count(n * 3.4), 0.5);
      addNoise(grit, px, random, count(n * 9), count(n * 16), 1); addNoise(grit, px, random, count(n * 22), count(n * 40), 0.7); addNoise(cloud, px, random, count(n * 0.8), count(n * 1.5), 1); addNoise(cloud, px, random, count(n * 3), count(n * 6), 0.45);
      const read = (a: Float32Array, i: number, j: number, k: number) => a[((j + Math.round(push[i] * 0.42 * spacing / step)) % px + px) % px * px + k];
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
        const v = Math.abs(read(f, i, j, k)), here = Math.max(0, Math.min(1, 0.15 + 2.2 * read(shown, i, j, k))), rough = 0.62 + 0.75 * grit[i];
        // Where the stone was sheared, short thin streaks lie side by side, and most of them end within a hand's breadth.
        const go = Math.max(0, Math.min(1, 2.6 * read(some, i, j, k) - 0.1)), dashes = Math.max(0, 1 - Math.abs(read(dash, i, j, k)) / (0.02 + 0.06 * go)) * go * (0.45 + 0.9 * Math.max(0, 0.4 + grit[i]));
        const b0 = other ? read(other, i, j, k) - 0.33 : 0, bed = b0 > 0 ? Math.min(1, b0 / (0.014 + 0.3 * Math.max(0, Math.min(1, 0.4 + 2.5 * read(shown, i, j, k))))) * (0.2 + 0.24 * Math.exp(-b0 / 0.09) + 0.3 * Math.max(0, grit[i]) + 0.25 * Math.max(0, read(beds, i, j, k))) : 0;
        const bold = Math.max(0, 1 - v / (0.012 + 0.034 * here * here)) * here * rough * 1.15, near = Math.max(0, 1 - v / 0.3) * here * Math.max(0, 0.14 + 0.62 * grit[i]), thin = Math.max(0, 1 - Math.abs(read(hair, i, j, k)) / 0.016) * 0.4 * Math.max(0, 0.5 + shown[i]);
        put(i, bold + near + thin + sheared * dashes + bed + 0.17 * Math.max(0, 0.25 + cloud[i]) + 0.3 * Math.max(0, read(beds, i, j, k) - 0.08));
      }
      return;
    }
    case 'wood': { // boards sawn along the trunk: the rings show as long flames, over fine streaks, with a knot here and there
      const rings = new Float32Array(px * px), fine = new Float32Array(px * px), rows = Math.max(3, world / 210); // about one flame for each width of a board
      addNoise(rings, px, random, count(world / 900), count(rows), 2.6); addNoise(rings, px, random, count(world / 380), count(rows * 2.2), 0.5); addNoise(rings, px, random, count(world / 160), count(rows * 5), 0.12);
      addNoise(fine, px, random, count(world / 420), count(world / 7), 0.6); addNoise(fine, px, random, count(world / 170), count(world / 2.6), 0.5);
      const knots = Array.from({ length: Math.max(1, Math.round(world * world / 9e5)) }, () => [random() * world, random() * world, 5 + random() * 9]);
      const reach = (d: number) => Math.abs(d) > world / 2 ? d - Math.sign(d) * world : d;
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
        let r = rings[i] * 210 / spacing, dark = 0;
        for (const [x, y, size] of knots) { const u = reach((k + 0.5) * step - x) / (size * 2.6), v = reach((j + 0.5) * step - y) / size, d = u * u + v * v; if (d < 30) { r += 3.5 * Math.exp(-d / 5); dark += Math.exp(-d * 1.3); } }
        const t = r - Math.floor(r); // each ring darkens slowly and ends sharply
        put(i, 0.12 + 0.55 * t * t * (t > 0.93 ? (1 - t) / 0.07 : 1) + 0.6 * fine[i] + 0.9 * dark);
      }
      return;
    }
    case 'cloth': { // threads over and under each other, each with a tone of its own that changes along it
      const c = Math.max(2, 2 * Math.round(world / spacing / 2)), across = Float32Array.from({ length: c }, random), up = Float32Array.from({ length: c }, random), slub = addNoise(addNoise(new Float32Array(px * px), px, random, count(world / 60), count(world / 4)), px, random, count(world / 4), count(world / 60));
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
        const x = (k + 0.5) / px * c, y = (j + 0.5) / px * c, xi = Math.floor(x), yi = Math.floor(y), over = (xi + yi) % 2 === 0, side = over ? y - yi : x - xi;
        put(i, 0.15 + 0.6 * (over ? across[yi] : up[xi]) + 0.35 * slub[i] + 0.55 * (2 * side - 1) ** 4);
      }
      return;
    }
    case 'chips': { // broken stone in a ground: each pixel belongs to the nearest seed, and shows it where it is within its size
      const c = count(n), seeds = Float32Array.from({ length: c * c * 4 }, random);
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
        const x = (k + 0.5) / px * c, y = (j + 0.5) / px * c, xi = Math.floor(x), yi = Math.floor(y); let best = 9, next = 9, at = 0;
        for (let b = -1; b < 2; b++) for (let q = -1; q < 2; q++) {
          const s = 4 * ((yi + b + c) % c * c + (xi + q + c) % c), d = Math.hypot(xi + q + seeds[s] - x, yi + b + seeds[s + 1] - y);
          if (d < best) { next = best; best = d; at = s; } else if (d < next) next = d;
        }
        // Flat sides where two chips meet, and none at all from about a third of the seeds.
        const size = seeds[at + 2] - 0.3; if (size <= 0) continue;
        const inside = Math.min((next - best) - 0.12, 0.25 + 0.5 * size - best) * c / px > 0 ? 1 : 0; if (inside) put(i, 0.25 + 0.75 * seeds[at + 3]);
      }
    }
  }
}

/** Noise drawn out the way veined stone runs, about five times as long as wide: one along for every two up in the noise it is made from, which still joins up over the edges. */
function drawnOut(px: number, random: () => number, nx: number, ny: number, sizes: [number, number][], push: Float32Array | null): Float32Array {
  const level = new Float32Array(px * px), out = new Float32Array(px * px);
  for (const [k, size] of sizes) addNoise(level, px, random, count(nx * k), count(ny * k), size);
  for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) { const row = (k + 2 * j + (push ? Math.round(push[i]) : 0)) % px; out[i] = level[(row < 0 ? row + px : row) * px + (k + j) % px]; }
  return out;
}
/** The sets of veins of a marble: how many for each one asked for, how steep (degrees), how wide as a share of the spacing, and how strong. The first is the bold one, those near its angle split
 *  from it and join it again, and the last two are the hairlines that cross. */
const VEINS: [lines: number, steep: number, wide: number, strong: number][] = [[0.8, 31, 0.025, 1], [1.1, 40, 0.009, 0.65], [1.5, 22, 0.006, 0.5], [2.3, 35, 0.0032, 0.36], [1.7, -48, 0.0032, 0.3]];
/** Veins and drift of a marble. All of it is pushed about by the same slow folds, as the stone was, so that veins run with each other and the cloudy bands run with them. */
function veined(part: Float32Array, m: Faced, px: number, world: number, random: () => number): void {
  const { amount, clouds, spacing } = m.veins, step = world / px, n = world / spacing, fold = new Float32Array(px * px), fine = new Float32Array(px * px);
  for (const [k, a] of [[0.35, 1.15], [0.9, 0.42], [2.5, 0.12]]) addNoise(fold, px, random, count(n * k), count(n * k), a);
  for (const [k, a] of [[7, 0.03], [18, 0.012]]) addNoise(fine, px, random, count(n * k), count(n * k), a);
  if (clouds) {
    const push = fold.map(v => v * spacing / step * Math.sqrt(5)), drift = drawnOut(px, random, n * 0.7, n * 0.55, [[1, 1], [2, 0.6], [4, 0.36], [9, 0.2]], push);
    for (let i = 0; i < part.length; i++) part[i] = clouds / 100 * Math.min(1, Math.max(0, 0.36 + 0.85 * drift[i]));
  }
  for (const [lines, steep, wide, strong] of VEINS) {
    // Straight lines first, `up` of them from bottom to top while they climb `across` steps from side to side: whole numbers, so that they join up. Then the folds bend them.
    const up = count(n * lines * Math.cos(steep * Math.PI / 180)), across = Math.round(n * lines * Math.sin(steep * Math.PI / 180)), many = Math.hypot(up, across), f = new Float32Array(px * px);
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) f[i] = ((j + 0.5) * up + (k + 0.5) * across) / px + fold[i] * many / n;
    addNoise(f, px, random, count(n * 0.8), count(n * 0.8), 0.3 * lines);
    const shown = drawnOut(px, random, n * 0.5, n * 0.5 * lines, [[1, 1], [2.5, 0.4]], null), thick = drawnOut(px, random, n * 1.3, n * 0.6, [[1, 1], [3, 0.5]], null);
    // Where the lines are pushed so far that they turn back, fine jitter would curl them into islands: they fade there, as they do along their way.
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
      const bent = Math.hypot(...slope(f, px, step, k, j, across, up)) * world / many;
      shown[i] = Math.min(1, 0.22 + 1.9 * shown[i]) * Math.min(1, Math.max(0, (bent - 0.3) / 0.5));
    }
    for (let i = 0; i < f.length; i++) f[i] += fine[i] * many / n;
    for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
      if (shown[i] <= 0) continue;
      // Millimetres to the middle of the nearest vein, near enough: the value over how fast it changes.
      const [sx, sy] = slope(f, px, step, k, j, across, up), off = f[i] - Math.round(f[i]), away = Math.abs(off) / (Math.hypot(sx, sy) + 1e-6), w = wide * spacing * Math.min(1.7, Math.max(0.3, 0.75 + 1.5 * thick[i]));
      // Sharp on one side; on the other its color bleeds into the stone.
      const bleed = 0.34 * Math.exp(-away / ((off > 0 ? 7 : 1.6) * w)), line = Math.exp(-((away / w) ** 2)) * Math.min(1, Math.max(0.35, 0.8 + 0.9 * thick[i]));
      part[i] += (1 - part[i]) * amount / 100 * strong * shown[i] * Math.min(1, line * 0.8 + bleed);
    }
  }
}

function colors(m: Faced, px: number, random: () => number): Slab['color'] {
  const { amount, clouds, spacing } = m.veins;
  if (!amount && !clouds) return null;
  // Large enough that one tile never shows the pattern repeating.
  const world = Math.max(500, 5 * spacing, 1.5 * Math.hypot(...m.size)), n = world / (m.marks === 'chips' || m.marks === 'cloth' || m.marks === 'wood' ? 90 : m.marks === 'layers' ? Math.max(40, spacing) : spacing);
  const part = new Float32Array(px * px); // how far each pixel is from `color` to the marking color
  // Glaze pools: broad soft clouds, as much lighter as darker than its color, so that the average stays what it is. Fine grain in them would look like dirt.
  const pools = !!clouds && !amount && !m.marks && m.finish === 'gloss';
  if (pools) ([[0.55, 0.5, 1], [1.2, 1.3, 0.3], [2.9, 2.7, 0.05]]).forEach(([x, y, s]) => addNoise(part, px, random, count(n * x), count(n * y), s));
  if (pools) for (let i = 0; i < part.length; i++) part[i] = clouds / 100 * Math.min(1, Math.max(0, 0.5 + 0.75 * part[i]));
  else if (clouds && (m.marks || !amount)) {
    [1, 2, 4, 8, 16].forEach((k, i) => { const [x, y] = m.marks ? [0.5, 0.8] : [0.64, 0.64] /* drawn out along the tile, they would look like the grain of wood */; addNoise(part, px, random, count(n * x * k), count(n * y * k), 0.6 ** i); });
    const sand = isClay(m) ? addNoise(addNoise(new Float32Array(px * px), px, random, count(world / GRAIN), count(world / GRAIN)), px, random, count(world / GRAIN * 2.3), count(world / GRAIN * 2.3), 0.7) : null;
    for (let i = 0; i < part.length; i++) part[i] = clouds / 100 * Math.min(1, Math.max(0, 0.4 + 0.7 * part[i] + (sand ? 0.45 * sand[i] : 0)));
  }
  if (amount && m.marks) mark(part, m, px, world, random); else if (amount) veined(part, m, px, world, random);
  const base = lightOf(m.color), vein = lightOf(m.veins.color), middle = pools ? part.reduce((t, v) => t + v, 0) / part.length : 0, mix = (p: number) => base.map((v, i) => Math.min(1, Math.max(0, v + (vein[i] - v) * (p - middle)))), data = new Uint8Array(px * px * 4);
  // Turned into sRGB through a table: one step of it is far finer than 8 bits can hold.
  const table = Array.from({ length: 4097 }, (_, i) => mix(i / 4096).map(srgb));
  // Healed marble is seldom of one color: iron has browned its veins in some places, and the stone round them is a trace creamier there.
  const iron = m.marks === 'broken' && amount && base[0] > base[2] /* no rust in blue and green stone */ ? addNoise(addNoise(new Float32Array(px * px), px, randoms(hash(`${m.id}:iron`)), count(n * 0.5), count(n * 0.9)), px, randoms(hash(`${m.id}:iron2`)), count(n * 2), count(n * 5), 0.5) : null, warm = iron && table.map((c, i) => { const p = i / 4096, q = Math.min(1, Math.max(0, 2.4 * (p - 0.12 - m.veins.clouds / 100))); return [c[0] + 15 * q, c[1] + 3 * q, c[2] - 1 - 13 * q].map((v, k) => Math.max(0, Math.min(Math.max(srgb(base[k]), srgb(vein[k])), v))); });
  let least = 1, most = 0;
  for (let i = 0; i < part.length; i++) {
    let [r, g, b] = table[Math.round(part[i] * 4096)];
    if (iron && iron[i] > 0.12) { const k = Math.min(1, (iron[i] - 0.12) * 3), [x, y, z] = warm![Math.round(part[i] * 4096)]; r += (x - r) * k; g += (y - g) * k; b += (z - b) * k; }
    data[4 * i] = r; data[4 * i + 1] = g; data[4 * i + 2] = b; data[4 * i + 3] = 255;
    if (part[i] < least) least = part[i];
    if (part[i] > most) most = part[i];
  }
  const lightest = Math.max(...[least, most].flatMap(mix));
  return { px, world, data, lightest };
}

/** Fired clay without a glaze: dull, clouded, with a face that rolls. */
const isClay = (m: Faced): boolean => m.finish !== 'gloss' && m.finish !== 'textured' && !m.bumps && !m.marks && !m.veins.amount && m.veins.clouds > 0 && m.relief.height >= 0.6;
/** The sand in it stands this far apart (mm): without it brick looks like leather or wood. By eye. */
const GRAIN = 4.5;
/** A face with true depth is built, not shaded. Stacked stone is rough on top of that. */
const isRough = (m: Faced): boolean => !!m.relief.height && (!isShaped(m) || m.bumps === 'ledger');
function relief(m: Faced, px: number, random: () => number): Slab['relief'] {
  const { height, spacing } = m.relief;
  if (!isRough(m)) return null;
  if (m.bumps === 'ledger') return relief({ ...m, bumps: undefined, finish: 'textured', relief: { height: 1.6, spacing: 28 } }, px, random);
  if (m.bumps) {
    // A weave, rounds or grain: worked out in whole numbers of bumps, so that the slab joins up.
    const count2 = Math.max(4, 2 * Math.round(Math.max(500, 1.5 * Math.hypot(...m.size)) / spacing / 2)), world = count2 * spacing, step = world / px, h = new Float32Array(px * px);
    if (m.bumps === 'grain') { addNoise(h, px, random, count(world / 400), count2, 1); addNoise(h, px, random, count(world / 150), count(count2 * 2.5), 0.6); }
    else {
      for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
        const x = (k + 0.5) / px * count2, y = (j + 0.5) / px * count2, xi = Math.floor(x), yi = Math.floor(y), u = 2 * (x - xi) - 1, v = 2 * (y - yi) - 1;
        h[i] = m.bumps === 'dots' ? Math.max(0, 1 - (u * u + v * v) / 0.6) : (xi + yi) % 2 ? 1 - u * u : 1 - v * v;
      }
    }
    return sloped(h, px, world, step, height);
  }
  // A textured face is rough at every scale and breaks off in steps, like split stone. Any other only rolls, like glaze.
  const scales = m.finish === 'textured' ? [1, 2, 4, 8] : [1, 2], fall = m.finish === 'textured' ? 0.5 : m.finish === 'gloss' && m.relief.height >= 0.5 ? 0.1 /* small bumps would break a mirrored window into crumbs */ : 0.25;
  // Six pixels for the smallest bump, at the size used for the live view, so both views show the same face.
  const n = Math.max(2, Math.min(COARSE / 6 / scales.at(-1)!, Math.max(12, 1.5 * Math.hypot(...m.size) / spacing))), cells = count(n);
  const world = cells * spacing, step = world / px, h = new Float32Array(px * px);
  scales.forEach((k, i) => addNoise(h, px, random, cells * k, cells * k, fall ** i));
  if (isClay(m)) addNoise(h, px, random, count(world / GRAIN), count(world / GRAIN), 0.6 * GRAIN / spacing);
  if (m.finish === 'textured') {
    // Ragged breaks between thin layers, high in some places and gone in others.
    const broken = addNoise(new Float32Array(px * px), px, random, count(cells * 0.7), count(cells * 0.7));
    for (let i = 0; i < h.length; i++) {
      const t = h[i] * 2 + 0.5, level = Math.floor(t), part = Math.min(1, Math.max(0, (t - level - 0.4) / 0.2));
      h[i] = 0.4 * h[i] + 0.35 * Math.min(1, Math.max(0, 0.35 + 1.8 * broken[i])) * (level + part * part * (3 - 2 * part));
    }
  }
  return sloped(h, px, world, step, height);
}
/** A height map as slopes, `height` mm from its lowest point to its highest. */
function sloped(h: Float32Array, px: number, world: number, step: number, height: number): Slab['relief'] {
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

const grains = new Map<string, Skin & { lightest: number }>();
/** Boards with a grain along them, for the floor of the room round a job: `lines` streaks side by side that hardly change along the board. The last few are kept. */
export function grain(color: string, dark: string, px: number): Skin & { lightest: number } {
  const key = `${color}/${dark}/${px}`, made = grains.get(key) ?? grainOf(color, dark, px);
  grains.delete(key); grains.set(key, made); if (grains.size > 8) grains.delete(grains.keys().next().value!);
  return made;
}
function grainOf(color: string, dark: string, px: number): Skin & { lightest: number } {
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

const timbers = new Map<string, Skin>();
/** Wood at its true size for cabinets, shelves and the like: year rings as long quiet lines and arches along it, fine streaks, and open pores as short dark dashes. On average it has the color of `wood`. The last few are kept. */
export function timber(wood: Wood, px: number): Skin {
  const key = `${Object.values(wood).join('/')}/${px}`, made = timbers.get(key) ?? timberOf(wood, px);
  timbers.delete(key); timbers.set(key, made); if (timbers.size > 6) timbers.delete(timbers.keys().next().value!);
  return made;
}
function timberOf({ color, lines, flame, pores }: Wood, px: number): Skin {
  const world = 1400, random = randoms(hash(`timber:${lines}/${flame}/${pores}`)), field = () => new Float32Array(px * px), rings = field(), tone = field(), fine = field(), pore = field(), show = field(), p = field();
  // Rings drift slowly along the board; where the drift is as steep as the rings are close, they close to arches.
  addNoise(rings, px, random, 1, 7, 3 + 7 * flame); addNoise(rings, px, random, 1, 23, 2.2); addNoise(rings, px, random, 3, 16, 0.4 + 1.3 * flame); addNoise(rings, px, random, 9, 60, 0.18);
  addNoise(tone, px, random, 2, 11, 0.8); addNoise(tone, px, random, 3, 34, 0.5); addNoise(show, px, random, 4, 26);
  addNoise(fine, px, random, 5, count(world / 6), 0.6); addNoise(fine, px, random, 12, count(world / 2.8), 0.6);
  addNoise(pore, px, random, count(world / 28), count(world / 2.8));
  const across = count(world / 15); let mean = 0;
  for (let j = 0, i = 0; j < px; j++) for (let k = 0; k < px; k++, i++) {
    const r = (j + 0.5) / px * across + rings[i], t = r - Math.floor(r), line = t < 0.8 ? (t / 0.8) ** 2.5 : 1 - ease((t - 0.8) / 0.2); // a ring darkens slowly and ends sooner; not every one shows
    p[i] = lines * (0.42 * line * Math.min(1, Math.max(0.12, 0.45 + 1.5 * show[i])) + 0.4 * tone[i]) + 0.25 * fine[i] + pores * 0.55 * Math.max(0, pore[i] - 0.2) * (0.35 + 0.9 * line); mean += p[i];
  }
  mean /= p.length;
  const a = lightOf(color), data = new Uint8Array(px * px * 4);
  for (let i = 0; i < p.length; i++) { const d = p[i] - mean; for (let c = 0; c < 3; c++) data[4 * i + c] = srgb(Math.min(1, a[c] * Math.exp(-d * [0.95, 1.15, 1.4][c]))); data[4 * i + 3] = 255; }
  return { px, world, data };
}
const ease = (t: number) => t * t * (3 - 2 * t);

/** Fine texture that every tile of a finish has, however plain: the slight waves of a fired glaze, grit pressed into a face, and the grains of grout. */
export type Fine = 'peel' | 'grit' | 'sand' | 'cement';
const FINES: Record<Fine, { world: number; /** Bumps this far apart (mm), and how much each size counts. */ sizes: [number, number][]; height: number }> = {
  peel: { world: 420, sizes: [[38, 1], [15, 0.3], [6, 0.07]], height: 0.09 }, grit: { world: 200, sizes: [[2.2, 1], [1.1, 0.6]], height: 1.2 },
  sand: { world: 110, sizes: [[0.9, 1], [0.45, 0.6], [8, 0.8]], height: 0.22 }, cement: { world: 160, sizes: [[9, 1], [0.7, 0.18]], height: 0.1 },
};
const fines = new Map<string, NonNullable<Slab['relief']>>();
export function fineOf(kind: Fine): NonNullable<Slab['relief']> {
  let made = fines.get(kind);
  if (!made) { const { world, sizes, height } = FINES[kind], px = COARSE, h = new Float32Array(px * px), random = randoms(hash(`fine:${kind}`)); for (const [d, s] of sizes) addNoise(h, px, random, count(world / d), count(world / d), s); fines.set(kind, made = sloped(h, px, world, world / px, height)!); }
  return made;
}
const breaths = new Map<number, Skin>();
/** How the shine changes across a face, as a share of the roughest spot: soft patches and fine streaks, `vary` between the least and the most. In green, where a renderer looks for it. */
export function breathOf(vary: number): Skin {
  let made = breaths.get(vary);
  if (!made) {
    const px = 512, world = 640, f = new Float32Array(px * px), random = randoms(hash('breath')), data = new Uint8Array(px * px * 4);
    addNoise(f, px, random, 4, 5, 1); addNoise(f, px, random, 11, 13, 0.6); addNoise(f, px, random, 70, 50, 0.35); addNoise(f, px, random, 230, 230, 0.35);
    for (let i = 0; i < f.length; i++) { data[4 * i] = data[4 * i + 2] = data[4 * i + 3] = 255; data[4 * i + 1] = Math.round(255 * (1 - vary * Math.min(1, Math.max(0, 0.5 + 0.75 * f[i])))); }
    breaths.set(vary, made = { px, world, data });
  }
  return made;
}

/** Pixels along a slab: enough for moving round in 3D, and for a 4K picture. */
export const COARSE = 1024, FINE = 2048;
// Counted in bytes and not in slabs: a picture has a dozen stones and more, and if one is dropped before all are drawn, every change in 3D paints them all again.
const kept = new Map<string, Slab>(), MOST = 256 * 2 ** 20;
const bytes = (s: Slab): number => (s.color?.data.byteLength ?? 0) + (s.relief?.data.byteLength ?? 0);
/** What a slab is known by: everything its look is made from. */
export const slabKey = (m: Faced, px: number): string => JSON.stringify([px, m.id, m.color, m.size, m.finish, m.veins, m.relief, m.marks, m.bumps]);
/** Paints a slab without keeping it, for a worker that gives it away. It is the same to the last byte wherever it is painted. */
export const paintSlab = (m: Faced, px: number): Slab => ({ color: colors(m, px, randoms(hash(`${m.id}:color`))), relief: relief(m, px, randoms(hash(`${m.id}:relief`))) });
/** Only its colors, for a picture that has no relief. */
export const paintColor = (m: Faced, px: number): Slab['color'] => colors(m, px, randoms(hash(`${m.id}:color`)));
/** The slab for a material if it was painted before, or has nothing on it that takes time to paint. */
export function keptSlab(m: Faced, px: number): Slab | null {
  if (!m.veins.amount && !m.veins.clouds && !isRough(m)) return { color: null, relief: null };
  const key = slabKey(m, px), slab = kept.get(key);
  if (slab) { kept.delete(key); kept.set(key, slab); } // the last used go last
  return slab ?? null;
}
export function keepSlab(m: Faced, px: number, slab: Slab): void {
  const key = slabKey(m, px); kept.delete(key);
  let all = bytes(slab); for (const s of kept.values()) all += bytes(s);
  for (const [k, s] of kept) { if (all <= MOST) break; kept.delete(k); all -= bytes(s); }
  kept.set(key, slab);
}
/** The slab for a material, kept while its look stays the same: a fine one takes about a second to work out. */
export function slabOf(m: Faced, px: number): Slab {
  let slab = keptSlab(m, px);
  if (!slab) keepSlab(m, px, slab = paintSlab(m, px));
  return slab;
}
/** Stands in for a slab that is still being painted: the same veins, blurred, on an even face, in a few milliseconds. `lightest` is not known yet and is 0. */
export function roughSlab(m: Faced): Slab {
  const color = colors(m, 128, randoms(hash(`${m.id}:color`)));
  return { color: color && { ...color, lightest: 0 }, relief: isRough(m) ? { px: 1, world: 1000, data: new Uint8Array([128, 128, 255, 255]), steepest: 1 } : null };
}
