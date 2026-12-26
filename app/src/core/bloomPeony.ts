// A wall of peonies: the flower of peonyOne.ts again and again, some seen from the side and some still in bud, piled one before the other as in a full bed.
// No ground shows between them: what they leave open is a leaf, cut along its rib. A gap too small for one goes to the petals about it.
import type { P, Piece } from './geoArt.ts';
import { leaf, RAD, type Petal, type Role } from './bloomForms.ts';
import { flowerOf, ruffled, type Shape } from './peonyOne.ts';
import { hash, lerp, Sheet } from './pictureArtSheet.ts';

type Luck = (n: number, most: number) => number;
const grown = (way: number, off: Luck) => { let n = 0; return (r: Role, from: P, deg: number, long: number, wide: number, more: Shape = {}): Petal => { n++; return { r, p: ruffled(from, deg + off(n, 5), long * (1 + off(n + 40, 0.06)), wide * (1 + off(n + 80, 0.06)), way * 100 + n, more) }; }; };
/** From the side: the bowl is still closed, small petals look out at its top, and two guards stand off to the sides. The green under it holds it. */
function aside(way: number, off: Luck): Petal[] {
  const F: P = [0, -0.78], one = grown(way, off);
  return [
    ...leaf([0.03, -0.7], -72, 0.62, 0.24, 0.1), ...leaf([-0.03, -0.7], -120, 0.6, 0.24, -0.1),
    one('back', F, 74, 1.72, 0.84, { bend: 0.04, deep: 0.07 }), one('back', F, 112, 1.66, 0.86, { bend: -0.06, lobes: 5, deep: 0.075 }), one('back', F, 150, 1.36, 0.8, { bend: -0.16, deep: 0.07 }), one('back', F, 29, 1.32, 0.78, { bend: 0.16, deep: 0.07 }),
    one('inner', [0, -0.2], 126, 0.96, 0.44, { lobes: 3 }), one('inner', [0, -0.2], 56, 0.94, 0.46, { lobes: 3 }), one('front', [0, -0.2], 92, 0.96, 0.48, { lobes: 4 }),
    one('front', [0, -0.2], 122, 0.68, 0.36, { bend: -0.3, lobes: 2 }), one('inner', [0, -0.2], 68, 0.66, 0.42, { bend: 0.2, lobes: 3 }),
    one('front', F, 133, 1.3, 0.62, { bend: -0.28, deep: 0.075 }), one('front', F, 45, 1.24, 0.6, { bend: 0.28, deep: 0.075 }),
    one('inner', F, 66, 0.96, 0.6, { bend: 0.16, lobes: 3, deep: 0.06 }), one('front', F, 106, 0.86, 0.7, { bend: -0.1, lobes: 5, deep: 0.07, slim: 0.9 }),
  ];
}
/** A bud: a ball of petals just opening in its green cup. */
function bud(way: number, off: Luck): Petal[] {
  const F: P = [0, -0.5], one = grown(way, off);
  return [
    ...leaf([0, -0.4], -96, 0.8, 0.3, 0.12),
    one('inner', F, 90, 1.04, 0.9, { lobes: 5, deep: 0.06 }), one('back', F, 126, 1, 0.56, { bend: -0.34, lobes: 3 }), one('back', F, 54, 0.98, 0.56, { bend: 0.34, lobes: 3 }), one('front', F, 78, 0.9, 0.52, { bend: 0.16, lobes: 3 }), one('front', F, 108, 0.8, 0.5, { bend: -0.2, lobes: 4 }),
    ...leaf([0.05, -0.5], 48, 0.92, 0.34, -0.22), ...leaf([-0.05, -0.5], 136, 0.96, 0.34, 0.24),
  ];
}
/** Each flower keeps to one of these: white with blush and rose in its depth, blush with white about it, or white and cream with gray. So a flower is told from the next without a dark line between them. */
const MOODS: Partial<Record<Role, string>>[] = [
  { front: 'alba', skirt: 'alba', inner: 'blushveined', back: 'blush', bud: 'blush', deep: 'dustyrose' }, { front: 'blushveined', skirt: 'blushveined', inner: 'blush', back: 'alba', bud: 'alba', deep: 'dustyrose' }, { front: 'alba', inner: 'ivory', back: 'dove', bud: 'dove', deep: 'blush', skirt: 'alba' },
], GREEN: Partial<Record<Role, string>> = { leaf: 'taupe', shade: 'mist' };
const FINE = 1.4;
/** Makes a leaf of every gap between the flowers, or two of a long one, end to end. */
function gaps(sheet: Sheet, R: number): void {
  const { lab, nx } = sheet, cell = sheet.cx * sheet.cy, seen = new Uint8Array(lab.length);
  const grow = (cells: number[], again: boolean) => {
    if (cells.length * cell < 0.05 * R * R) { for (const p of cells) lab[p] = -1; return; }
    const at = (p: number): P => [sheet.x(p % nx), sheet.y(Math.floor(p / nx))]; let x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (const p of cells) { const [a, b] = at(p); x += a / cells.length; y += b / cells.length; } for (const p of cells) { const [a, b] = at(p); xx += (a - x) ** 2; yy += (b - y) ** 2; xy += (a - x) * (b - y); }
    const turn = Math.atan2(2 * xy, xx - yy) / 2, c = Math.cos(turn), s = Math.sin(turn), all = cells.map(p => { const [a, b] = at(p); return { p, u: (a - x) * c + (b - y) * s, v: (b - y) * c - (a - x) * s }; }), long = all.reduce((m, o) => Math.max(m, o.u), 0) - all.reduce((m, o) => Math.min(m, o.u), 0);
    if (again && long > 1.25 * R) { const mid = all.reduce((m, o) => Math.max(m, o.u), 0) - long / 2, ends: number[][] = [[], []]; for (const { p, u, v } of all) ends[u - mid + 0.35 * v > 0 ? 1 : 0].push(p); for (const e of ends) grow(e, long > 2.5 * R); return; }
    const light = sheet.add('taupe'), dark = sheet.add('mist'), rib = cells.length * cell > 0.11 * R * R; for (const { p, u, v } of all) lab[p] = rib && v + 0.35 * u * u / R - 0.02 * R > 0 ? light : dark;
  };
  for (let p0 = 0; p0 < lab.length; p0++) if (!lab[p0] && !seen[p0]) { const cells = [p0]; seen[p0] = 1; for (let k = 0; k < cells.length; k++) { const p = cells[k], i = p % nx; for (const q of [i ? p - 1 : -1, i < nx - 1 ? p + 1 : -1, p - nx, p + nx]) if (q >= 0 && q < lab.length && !seen[q] && !lab[q]) { seen[q] = 1; cells.push(q); } } grow(cells, true); }
}
export function peonyWall(wide: number, high: number, way = 1, least = 0.5): Piece[] {
  const w = wide * FINE, h = high * FINE, sheet = new Sheet(w, h), R = FINE * lerp(10.4, 15.5, Math.min(1, Math.max(0, (Math.sqrt(wide * high) - 30) / 50))), dx = 2.1 * R, dy = 1.72 * R, o = (n: number, q: number) => 2 * hash(way, n, q) - 1;
  const spots: { x: number; y: number; R: number; turn: number; flip: boolean; kind: number; mood: number; way: number }[] = [], startX = o(0, 90) * dx / 2, startY = o(0, 91) * dy / 2, rows = Math.ceil(h / dy / 2) + 1, cols = Math.ceil(w / dx / 2) + 1;
  // From the top row to the lowest: each lies before the foot of the one above it, so no heart is covered.
  for (let j = -rows; j <= rows; j++) for (let i = -cols; i <= cols; i++) { const n = (j + 40) * 100 + i + 40; spots.push({ x: startX + (i + (j & 1) / 2) * dx + o(n, 1) * 0.16 * R, y: startY + j * dy + o(n, 2) * 0.16 * R, R: R * (1 + 0.13 * o(n, 3)), turn: 24 * o(n, 4), flip: hash(way, n, 5) < 0.5, kind: (i * 2 + j * 3 + way * 4 + 1000) % 7, mood: (i * 2 + j * 3 + way * 4 + 1000) % 7 === 3 ? 1 : (i + j + way + 300) % 3, way: way * 50 + n }); }
  const lay = (s: typeof spots[number], list: Petal[], size = 1) => { const c = Math.cos(s.turn * RAD), d = Math.sin(s.turn * RAD), k = s.R * size; list.forEach(({ r, p }) => { sheet.piece(GREEN[r] ?? MOODS[s.mood][r]!, p.map(([x, y]): P => { const X = (s.flip ? -x : x) * k, Y = -y * k; return [s.x + X * c - Y * d, s.y + X * d + Y * c]; })); }); };
  sheet.lab.fill(sheet.add('mist'));
  for (const s of spots) { const off: Luck = (n, most) => o(s.way + n, 9) * most; lay(s, s.kind === 3 ? bud(s.way, off) : s.kind === 5 ? aside(s.way, off) : flowerOf(s.way, 7, 0.07), s.kind === 3 ? 1.22 : 1); }
  gaps(sheet, R);
  return sheet.cut(least * FINE, Math.max(1.3 * FINE ** 2, 0.014 * R * R)).map(({ s, p }) => ({ s, p: p.map(([x, y]): P => [x / FINE, y / FINE]) }));
}
