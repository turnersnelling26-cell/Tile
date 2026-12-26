// Borders in the manner of the scrolling vines (vineArt.ts): a band of 8 in with pinwheel flowers on a vine that runs in one long wave from repeat to repeat and
// round the corners, curls with a round bulb, free leaves, and a thin line along both edges. Inches, y down, the edge of the room below. The drawings are ours.
import type { BorderDesign } from './borderDesign.ts';
import type { P } from './geoArt.ts';
import { fewerPoints, subtract, type Poly } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { lerp, ribbon } from './pictureArtSheet.ts';
import { flowerPieces, type Bloom } from './vineArt.ts';
import { even, grow, leafLine, leafWide, type Flower } from './vineArtBoard.ts';

const RAD = Math.PI / 180, H = 8, LINE = 0.5, WAVE = 0.95, VINE = 0.46, /** How far flowers stand before the crest of the wave. */ EARLY = 1.5;
type Look = { ground: string; flower: string; stem: string; /** The lines along the edges, where they are not of the vine's stone. */ line?: string; petals: number; shape: Bloom['shape']; inner: number; heart: number; middle: number; lean: number; broad: number; /** Radius of the flowers and length of one repeat. */ r: number; long: number };
type Shape = InlayDesign['parts'][number];

const mm = (p: P[]): Poly => ({ outer: p.map(([x, y]): P => [x * 25.4, y * 25.4]), holes: [] });
/** Lays pieces one over another, each with a letter of its own, so that none grows together with its neighbor. */
class Band {
  readonly parts: Shape[] = []; readonly stones: Record<string, string> = {}; private readonly boxes: { code: string; b: number[] }[] = []; private readonly all: string[];
  constructor(k: Look) { this.all = [...new Set([k.ground, k.flower, k.stem, k.line ?? k.stem])]; }
  put(stone: string, line: P[]): void {
    // The letter tells the stone, alike in the repeat and its corners; the number is the first that nothing beside it has.
    const p = fewerPoints([...line, line[0]], 0.008).slice(0, -1), xs = p.map(q => q[0]), ys = p.map(q => q[1]), b = [Math.min(...xs) - 0.05, Math.min(...ys) - 0.05, Math.max(...xs) + 0.05, Math.max(...ys) + 0.05], letter = String.fromCharCode(65 + this.all.indexOf(stone)), beside = new Set(this.boxes.filter(o => o.b[0] < b[2] && o.b[2] > b[0] && o.b[1] < b[3] && o.b[3] > b[1]).map(o => o.code));
    let n = 1; while (beside.has(letter + n)) n++; const code = letter + n;
    this.boxes.push({ code, b }); this.stones[code] = stone; this.parts.push({ t: 'shape', s: code, p: p.map(([x, y]): P => [Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3]) });
  }
  box(stone: string, x0: number, y0: number, x1: number, y1: number): void { this.put(stone, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
  /** Ground stone, left out under the flowers: what little of it would look out between two petals then goes to the petals beside it. */
  ground(k: Look, p: P[], flowers: Flower[]): void {
    const under = flowers.map(f => mm(Array.from({ length: 32 }, (_, i): P => [f.x + (k.shape === 'slender' ? 0.55 : 0.68) * f.r * Math.cos(i * 11.25 * RAD), f.y + (k.shape === 'slender' ? 0.55 : 0.68) * f.r * Math.sin(i * 11.25 * RAD)])));
    for (const q of subtract([mm(p)], under)) this.put(k.ground, q.outer.map(([x, y]): P => [x / 25.4, y / 25.4]));
  }
  flower(k: Look, f: Flower): void { for (const { s, p } of flowerPieces(f, { petals: k.petals, shape: k.shape, inner: k.inner, heart: k.heart, middle: k.middle, lean: k.lean }, k.flower)) this.put(s, p); }
  leaf(k: Look, from: P, to: P, bend: number): void { const l = Math.hypot(to[0] - from[0], to[1] - from[1]); this.put(k.flower, ribbon(leafLine({ from, to, bend }, 16), t => Math.max(0.03, 2 * leafWide(t, l, k.broad)))); }
  /** A branch that leaves its vine and winds up to a bulb. `turn` in degrees, clockwise on the page when more than 0. */
  curl(k: Look, from: P, heading: number, turn: number, first: number, last: number): void {
    const s = Math.sign(turn), mean = 1 / first + (1 / last - 1 / first) / 2.8, long = Math.abs(turn) * RAD / mean, line = grow(from, heading * RAD, long, 0.12, t => s * (1 / first + (1 / last - 1 / first) * t ** 1.8)), [x, y] = line.at(-1)!, r = VINE * 0.74, n = line.length, cut = long > 6 ? Math.round(n * 0.45) : 0, band = (a: P[], w0: number, w1: number) => ribbon(a, t => VINE * lerp(w0, w1, t));
    // The bulb and the end of the band are one piece: their outline goes round both.
    const end = line.slice(cut), tail = band(end, 1, 0.9), m = end.length, a = Math.atan2(y - line[n - 3][1], x - line[n - 3][0]), bulb = Array.from({ length: 15 }, (_, i): P => { const b = a - 2.3 + i * 4.6 / 14; return [x + r * Math.cos(b), y + r * Math.sin(b)]; }), left = tail.slice(0, m - 2), right = tail.slice(m + 2), side = (left.at(-1)![0] - x) * -Math.sin(a) + (left.at(-1)![1] - y) * Math.cos(a) < 0;
    this.put(k.stem, [...left, ...side ? bulb : bulb.reverse(), ...right]); if (cut) this.put(k.stem, band(line.slice(0, cut + 1), 1, 1));
  }
  design(id: string, w: number, ground: string): InlayDesign { return { id, canvas: { rect: [w, H] }, ground: 'Z', stones: { Z: ground, ...this.stones }, parts: this.parts } as InlayDesign; }
}
const mirror = (d: InlayDesign, id: string): InlayDesign => ({ ...d, id, parts: d.parts.map(p => ({ ...p, p: (p as { p: P[] }).p.map(([x, y]): P => [x, -y]) })) as InlayDesign['parts'] });

function repeat(k: Look, id: string): InlayDesign {
  const b = new Band(k), w = k.long, q = w / 4, wave = (x: number): P => [x, WAVE * Math.sin(2 * Math.PI * x / w)], along = (x: number) => Math.atan(WAVE * 2 * Math.PI / w * Math.cos(2 * Math.PI * x / w)) / RAD, over = 1.2, in0 = H / 2 - LINE;
  // One flower stands over the wave and one under it. Both stand a little to the left, so that the curl that runs on from the second has room before the repeat ends.
  const at = [-q - EARLY, q - EARLY], flowers = at.map((x, i): Flower => ({ x, y: 0.72 * wave(x)[1], r: k.r, turn: i ? 51 : 14 }));
  // Ground in lengths that end under a flower or a curl, so that few of their joints show.
  const cuts = [-w / 2 - over, at[0], at[0] + 1.15 * q, at[1], w / 2 + over], seam = (x: number, bow: number): P[] => Math.abs(x) > w / 2 ? [[x, -H], [x, H]] : Array.from({ length: 13 }, (_, i): P => { const y = -H / 2 - 0.2 + (H + 0.4) * i / 12; return [x + bow * Math.sin(y / H * Math.PI), y]; }), bows = [0, 0.5, 0.9, -0.5, 0];
  for (let i = 0; i < 4; i++) b.ground(k, [...seam(cuts[i], bows[i]), ...seam(cuts[i + 1], bows[i + 1]).reverse()], flowers);
  // Beside each flower one long curl runs on with the vine and winds away from the edge it comes near, and a leaf lies on its other side.
  at.forEach((x, i) => {
    const s = i ? -1 : 1, from = x + k.r + 0.4;
    b.leaf(k, [x + k.r + 0.55, s * -1.6], [x + k.r + 2.85, s * -2.45], -0.12 * s);
    b.curl(k, wave(from), along(from), s * 345, 2.1, 0.68);
  });
  const line = even(Array.from({ length: 161 }, (_, i) => wave(-w / 2 - over + (w + 2 * over) * i / 160)), 0.2), parts = [-w / 2 - over, at[0], at[1], w / 2 + over];
  for (let i = 0; i < 3; i++) b.put(k.stem, ribbon(line.filter(([x]) => x > parts[i] - 0.11 && x < parts[i + 1] + 0.11), () => VINE));
  for (const f of flowers) b.flower(k, f);
  for (const y of [-in0, in0]) for (const x of [-w / 2 - over, -q, q]) b.box(k.line ?? k.stem, x, Math.min(y, Math.sign(y) * (H / 2 + 0.3)), x === q ? w / 2 + over : x + (x < -q ? q + over : 2 * q), Math.max(y, Math.sign(y) * (H / 2 + 0.3)));
  return b.design(`${id}-repeat`, w, k.ground);
}
/** In at the left, out at the top. The other corner is this one upside down. */
function corner(k: Look, id: string): InlayDesign {
  const b = new Band(k), e = H / 2, over = 1.2, in0 = e - LINE, slope = 2 * Math.PI * WAVE / k.long, l = Math.hypot(1, slope), st = k.line ?? k.stem;
  const f: Flower = { x: -0.1, y: -0.1, r: k.r * 1.08, turn: 65 - k.lean };
  b.ground(k, [[-e - over, -e - over], [e + over, -e - over], [0, 0], [-e - over, e + over]], [f]);  b.ground(k, [[e + over, -e - over], [e + over, e + over], [-e - over, e + over], [0, 0]], [f]);
  const a: P = [-e, 0], z: P = [0, -e], m = 3.4, p1: P = [a[0] + m / l, a[1] - m * slope / l + 0.9], p2: P = [z[0] + m * slope / l + 0.9, z[1] + m / l], bez = Array.from({ length: 61 }, (_, i): P => { const t = i / 60, u = 1 - t, f = (j: 0 | 1) => u ** 3 * a[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t ** 3 * z[j]; return [f(0), f(1)]; });
  const line = even([[a[0] - over / l, a[1] + over * slope / l], ...bez, [z[0] - over * slope / l, z[1] - over / l]], 0.2), h = line.length >> 1;
  b.leaf(k, [1.72, 1.72], [2.86, 2.86], 0); b.leaf(k, [-1.75, 2.05], [-3.05, 3.05], 0.16); b.leaf(k, [2.05, -1.75], [3.05, -3.05], -0.16);
  b.put(k.stem, ribbon(line.slice(0, h + 1), () => VINE)); b.put(k.stem, ribbon(line.slice(h), () => VINE)); b.flower(k, f);
  b.box(st, -e - over, in0, 0, e + over); b.box(st, 0, in0, e + over, e + over); b.box(st, in0, -e - over, e + over, 0); b.box(st, in0, 0, e + over, in0); b.box(st, -e - over, -e - over, -in0, -in0);
  return b.design(`${id}-corner`, H, k.ground);
}

const STAR = { petals: 5, shape: 'pointed', inner: 0.58, heart: 3, middle: 0.3, lean: 9, broad: 0.46, r: 2.45, long: 19 } as const;
const vine = (id: string, words: string, look: Partial<Look> & Pick<Look, 'ground' | 'flower' | 'stem'>): BorderDesign => { const k: Look = { ...STAR, ...look }, c = corner(k, id); return { id, request: words, repeat: repeat(k, id), corner: c, turn: mirror(c, `${id}-turn`) }; };
/** Borders in veined stone, drawn once when they are first asked for. */
let made: BorderDesign[] | null = null;
export const borderArt = (): BorderDesign[] => made ??= [
  vine('vine-blue-court', 'White pinwheel flowers on a tan vine over blue-gray marble, between two thin tan lines, for a bathroom or hall floor.', { ground: 'bluestone', flower: 'shell', stem: 'almond' }),
  vine('vine-rose-mist', 'Blush flowers of five broad petals on a rose vine over gray-green marble, for a bedroom, bath or powder room.', { ground: 'mist', flower: 'rosato', stem: 'dustyrose', petals: 5, shape: 'cupped', lean: 6, broad: 0.5 }),
  vine('vine-night', 'Pearl flowers on a tan vine over dark gray marble, for an entry or a bar.', { ground: 'graphite', flower: 'shell', stem: 'almond', petals: 6, shape: 'slender', lean: 7, broad: 0.4, r: 2.55 }),
  vine('vine-ivory', 'Broad rose flowers and a soft taupe vine on cream marble, quiet enough for a whole house.', { ground: 'ivory', flower: 'dustyrose', stem: 'taupe', shape: 'round', lean: 12, broad: 0.5 }),
];
