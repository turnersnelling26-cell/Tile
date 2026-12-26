// Lines as a loaded brush leaves them: they swell and taper and are never of one even width. Used by the library of tile patterns and by the tile drawn by hand.
// Nothing here is left to chance: the same numbers give the same text, on every computer.

export type Spot = [number, number];
export const n = (v: number) => String(Math.round(v * 100) / 100 + 0);
export const p = (x: number, y: number) => `${n(x)} ${n(y)}`;
/** A number from 0 to 1 that looks random and is always the same for the same two whole numbers. */
export function chance(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
/** The same, as far up as down. */
export const jog = (a: number, b: number, by: number) => (chance(a, b) * 2 - 1) * by;
/** Points along a cubic curve, as x0 y0 x1 y1 x2 y2 x3 y3. */
export const curve = ([x0, y0, x1, y1, x2, y2, x3, y3]: number[], N = 12): Spot[] => Array.from({ length: N + 1 }, (_, i) => { const t = i / N, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]; });
/** Points along an arc, angles in degrees clockwise from the right as SVG has them. */
export const arc = (cx: number, cy: number, r: number, from: number, to: number, N = 14): Spot[] => Array.from({ length: N + 1 }, (_, i) => { const a = (from + (to - from) * i / N) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
/** A closed line through the middles between these points, with the points as handles: soft, and short to write. */
export function soft(all: Spot[]): string {
  const mid = (i: number): Spot => { const q = all[i % all.length], r = all[(i + 1) % all.length]; return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; };
  let d = `M${p(...mid(0))}`; for (let i = 1; i <= all.length; i++) d += `Q${p(...all[i % all.length])} ${p(...mid(i))}`; return d + 'Z';
}
/** The outline of a stroke through these points, `half` as wide to each side, by how far along it is from 0 to 1. */
export function stroke(at: Spot[], half: (t: number) => number): string {
  const left: Spot[] = [], right: Spot[] = [], far = [0]; for (let i = 1; i < at.length; i++) far.push(far[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]));
  at.forEach(([x, y], i) => { const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, h = half(far.at(-1)! ? far[i] / far.at(-1)! : 0); left.push([x - dy / l * h, y + dx / l * h]); right.push([x + dy / l * h, y - dx / l * h]); });
  return soft([...left, ...right.reverse()]);
}
/** How wide a stroke is along its way: `start` and `end` as a share of the full width, thin where the brush lands and lifts, full between. */
export const press = (w: number, start: number, end: number) => (t: number) => { const base = start + (end - start) * t; return w / 2 * (base + (1 - base) * Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.02))) ** 0.8); };
/** A ring that swells and thins, alike in each quarter, so that it still meets when it is turned. */
export function ring(cx: number, cy: number, r: number, w: number, seed: number): string {
  const side = (s: number) => Array.from({ length: 48 }, (_, i): Spot => { const a = i / 48 * 2 * Math.PI, h = w / 2 * (1 + 0.24 * Math.cos(4 * a + seed) + 0.14 * Math.cos(8 * a + seed * 2.3)), R = r + s * h; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  return soft(side(1)) + soft(side(-1).reverse());
}
