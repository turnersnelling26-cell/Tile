// Colors taken from a picture the client likes: a spot for the walls, one for the floor, and, where there is one, something that is white in truth, by which the light of the picture is taken out.
// Only colors come out of here. The picture itself is not kept, laid or sent anywhere.
import type { Like } from './suggest.ts';
import { colorGap, lab } from './wear.ts';

/** Red, green, blue and opacity for each point, row by row from the top, as a canvas gives them. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray };
/** Where something is seen, from 0 to 1, right and down from the upper left corner. */
export type Spot = { x: number; y: number };
export type Role = keyof Like;

const hex = (c: number[]): string => `#${c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/** Points within a disc, at most a few hundred of them. */
function disc({ width, height, data }: Pixels, { x, y }: Spot, part: number): number[][] {
  const r = Math.max(2, part * Math.min(width, height)), cx = x * (width - 1), cy = y * (height - 1), step = Math.max(1, Math.floor(r / 9)), out: number[][] = [];
  for (let j = Math.max(0, Math.ceil(cy - r)); j <= Math.min(height - 1, cy + r); j += step) for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(width - 1, cx + r); i += step) if (Math.hypot(i - cx, j - cy) <= r) { const k = (j * width + i) * 4; out.push([data[k], data[k + 1], data[k + 2]]); }
  return out;
}
const middle = (n: number[]) => n.toSorted((a, b) => a - b)[n.length >> 1] ?? 0;
/** The color round a spot: the middle of what is there, so that a joint, a vein or a glint does not count. `part`: how wide the spot is, as a part of the shorter side. */
export const colorAt = (p: Pixels, at: Spot, part = 0.03): string => { const d = disc(p, at, part); return hex([0, 1, 2].map(k => middle(d.map(c => c[k])))); };

const line = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, back = (v: number) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const parts = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** What white paint, a tub or a towel sends back of the light, about. Our own. */
const WHITE = 0.84;
/** A color as it would be in neutral light, given how something white looks in the same picture. Light is never put right by more than about three times, because a gray thing may have been taken for white. */
export const inNeutral = (color: string, white: string | null): string => { if (!white) return color; const w = parts(white).map(line); return hex(parts(color).map((v, i) => back(Math.min(1, line(v) * Math.min(3, Math.max(0.6, WHITE / Math.max(0.01, w[i]))))))); };

/** Where walls and floor probably are, to start from: a calm spot whose color there is much of, in the upper part and at the foot of the picture. A guess that the user corrects by tapping. */
export function firstSpots(p: Pixels, roles: Role[]): Partial<Record<Role | 'white', Spot>> {
  const N = 14, spots = Array.from({ length: N * N }, (_, i): Spot => ({ x: 0.06 + 0.88 * (i % N) / (N - 1), y: 0.05 + 0.9 * Math.floor(i / N) / (N - 1) })).map(at => { const d = disc(p, at, 0.025).map(c => lab(hex(c))), mid = [0, 1, 2].map(k => middle(d.map(c => c[k]))); return { at, color: colorAt(p, at, 0.025), rough: middle(d.map(c => Math.hypot(...c.map((v, k) => v - mid[k])))) }; });
  const best = (from: number, to: number, not: string | null): Spot => {
    const here = spots.filter(s => s.at.y >= from && s.at.y <= to);
    const most = here.map(s => ({ s, n: here.filter(o => colorGap(o.color, s.color) < 9).length - s.rough * 1.5 - Math.abs(s.at.x - 0.5) * here.length * 0.7 /* what the picture is of stands in the middle; painted walls are beside it */ - (not && colorGap(not, s.color) < 6 ? here.length : 0) })).reduce((a, b) => b.n > a.n ? b : a).s;
    // Of the spots of that color, the one in the middle: a corner of the ceiling is darker than the wall.
    const far = (s: { at: Spot; color: string }) => Math.hypot(s.at.x - 0.5, s.at.y - (from + to) / 2) - lab(s.color)[0] / 60 /* rather lit than in shade */; return here.filter(s => colorGap(s.color, most.color) < 9 && s.rough <= most.rough + 1.5).reduce((a, b) => far(b) < far(a) ? b : a).at;
  };
  const out: Partial<Record<Role | 'white', Spot>> = {}, wall = best(0.1, 0.62, null), floor = best(0.8, 1, null);
  if (roles.includes('wall')) out.wall = wall;
  if (roles.includes('floor')) out.floor = roles.includes('wall') ? floor : best(0.4, 1, null);
  else if (roles.includes('pan')) out.pan = floor; // a shower floor is often not in the picture, so beside another floor it is left for the user to show
  // A towel or basin in a dim picture: calm, without color, lighter than the tile. In a bright picture nothing needs to be put right; where the lightest thing has a color, only the user can tell.
  const tile = out.wall ?? out.floor ?? out.pan, white = spots.filter(s => { const [l, a, b] = lab(s.color); return l > 58 && Math.hypot(a, b) < 9 && s.rough < 3; }).reduce<typeof spots[number] | null>((a, b) => !a || lab(b.color)[0] > lab(a.color)[0] ? b : a, null);
  if (white && lab(white.color)[0] < 88 && (!tile || lab(white.color)[0] > lab(colorAt(p, tile))[0] + 6)) out.white = white.at;
  return out;
}
