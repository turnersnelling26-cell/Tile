// Borders in the manner of the scrolling vines (vineArt.ts): a band of 8 in with pinwheel flowers on a vine that runs in long S curves from repeat to repeat and
// round the corners, curls with a round bulb, and two thin lines along both edges. The straight joint at each end is the midrib of a pair of leaves. Inches, y down, the edge of the room below. The drawings are ours.
import type { BorderDesign } from './borderDesign.ts';
import type { P } from './geoArt.ts';
import { fewerPoints, subtract, type Poly } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { lerp, ribbon } from './pictureArtSheet.ts';
import { flowerPieces, type Bloom } from './vineArt.ts';
import { even, grow, type Flower } from './vineArtBoard.ts';

const RAD = Math.PI / 180, H = 8, LINE = 0.46, /** Half the height that is left for the vine between the two lines along each edge. */ FIELD = H / 2 - 0.92, /** How steeply the vine crosses from one drawing to the next. */ RISE = 0.6, VINE = 0.46;
type Look = { ground: string; flower: string; stem: string; /** The lines along the edges, where they are not of the vine's stone. */ line?: string; /** The second line, inside it, where it is not of the flowers' stone. */ strip?: string; petals: number; shape: Bloom['shape']; inner: number; heart: number; middle: number; lean: number; broad: number; /** Radius of the flowers and length of one repeat. */ r: number; long: number; /** How far the two flowers stand from the middle, and how each is turned. */ stand: number; turns: [number, number] };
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

/** The vine from place to place: at each it runs in the direction given, `pull` inches of it straight on. */
function path(at: { p: P; to: P; pull: number }[]): P[] {
  const out: P[] = []; for (let i = 0; i + 1 < at.length; i++) { const a = at[i], b = at[i + 1], la = Math.hypot(...a.to), lb = Math.hypot(...b.to), p1: P = [a.p[0] + a.to[0] / la * a.pull, a.p[1] + a.to[1] / la * a.pull], p2: P = [b.p[0] - b.to[0] / lb * b.pull, b.p[1] - b.to[1] / lb * b.pull]; for (let n = i ? 1 : 0; n <= 60; n++) { const t = n / 60, u = 1 - t, f = (j: 0 | 1) => u ** 3 * a.p[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t ** 3 * b.p[j]; out.push([f(0), f(1)]); } }
  return even(out, 0.2);
}
/** Heading along a line at the point nearest to a distance `d` from a flower, on the side where x grows (or shrinks). */
function peel(line: P[], f: Flower, d: number, side: 1 | -1): { p: P; a: number } {
  let i = line.findIndex((p, n) => n && n + 1 < line.length && (p[0] - f.x) * side > 0 && Math.hypot(p[0] - f.x, p[1] - f.y) >= d); if (side < 0) for (i = line.length - 1; i > 1; i--) if (line[i][0] < f.x && Math.hypot(line[i][0] - f.x, line[i][1] - f.y) >= d) break;
  const p = line[i], q = line[i + side]; return { p, a: Math.atan2(q[1] - p[1], q[0] - p[0]) / RAD };
}

function repeat(k: Look, id: string): InlayDesign {
  const b = new Band(k), e = k.long / 2, over = 1.2, x = k.stand, A: Flower = { x: -x, y: 0.2, r: k.r, turn: k.turns[0] }, B: Flower = { x: x - 0.25, y: -0.2, r: k.r * 0.84, turn: k.turns[1] }, flowers = [A, B];
  // The ground is parted only over and under the flowers, in short bows from a petal to the frame. Everything else that parts it is drawn: vine, petals and the leaves at both ends.
  const seam = (f: Flower, bow: number): P[] => Array.from({ length: 25 }, (_, i): P => { const y = -FIELD - 0.2 + (2 * FIELD + 0.4) * i / 24; return [f.x + bow * Math.sin(y / FIELD * Math.PI * 0.8), y]; }), end = (at: number): P[] => [[at, -FIELD - 0.2], [at, FIELD + 0.2]], cuts = [end(-e - over), seam(A, 0.7), seam(B, -0.7), end(e + over)];
  for (let i = 0; i < 3; i++) b.ground(k, [...cuts[i], ...cuts[i + 1].slice().reverse()], flowers);
  const line = path([{ p: [-e, 0], to: [1, -RISE], pull: 2.5 }, { p: [A.x, A.y], to: [1, 0.95], pull: 3 }, { p: [B.x, B.y], to: [1, 0.95], pull: 2.6 }, { p: [e, 0], to: [1, -RISE], pull: 2.5 }]), l = Math.hypot(1, RISE), all: P[] = [[-e - over / l, over * RISE / l], ...line, [e + over / l, -over * RISE / l]];
  // From each flower a curl peels off into the bend of the vine. The ground outside the bend stays quiet.
  const c1 = peel(line, B, B.r + 0.8, 1), c2 = peel(line, A, A.r + 1.25, -1);
  b.curl(k, c1.p, c1.a, -345, 1.8, 0.66); b.curl(k, c2.p, c2.a, -270, 1.15, 0.6);
  for (const at of [-e, e]) nodes(b, k, [at, 0], [1, 0]);
  const parts = [-e - over, A.x, B.x, e + over]; for (let i = 0; i < 3; i++) b.put(k.stem, ribbon(all.filter(([x]) => x > parts[i] - 0.11 && x < parts[i + 1] + 0.11), () => VINE));
  for (const f of flowers) b.flower(k, f);
  for (const s of [-1, 1]) for (const [x0, x1] of [[-e - over, 0], [0, e + over]]) { b.box(k.line ?? k.stem, x0, Math.min(s * (H / 2 + 0.3), s * (H / 2 - LINE)), x1, Math.max(s * (H / 2 + 0.3), s * (H / 2 - LINE))); b.box(k.strip ?? k.flower, x0, Math.min(s * FIELD, s * (H / 2 - LINE)), x1, Math.max(s * FIELD, s * (H / 2 - LINE))); }
  return b.design(`${id}-repeat`, k.long, k.ground);
}
/** Where one drawing ends and the next begins there has to be a straight joint. It is the midrib of two leaves that stand on the vine there, one to each side, so nobody sees it as a joint. */
function nodes(b: Band, k: Look, [x, y]: P, [dx, dy]: P): void {
  // Each is drawn whole, past the end, and is cut there like everything else: two halves would each lose a corner to the other.
  const long = FIELD - 0.45, n = 20;
  for (const s of [-1, 1]) {
    const side = (half: number) => Array.from({ length: n + 1 }, (_, i): P => { const t = i / n, w = 0.72 * Math.sin(Math.PI * t ** (half * s > 0 ? 0.8 : 0.95)) ** 0.8; return [t * long, half * Math.min(t < 0.5 ? Math.max(0.32, w) : w, 1.05 * (1 - t) * long)]; });
    b.put(k.flower, [...side(1), ...side(-1).reverse().slice(1)].map(([a, c]): P => [x + dx * c - dy * a * s, y + dy * c + dx * a * s]));
  }
}
/** In at the left, out at the top. The other corner is this one upside down. */
function corner(k: Look, id: string): InlayDesign {
  const b = new Band(k), e = H / 2, over = 1.2, l = Math.hypot(1, RISE), st = k.line ?? k.stem, strip = k.strip ?? k.flower, F = FIELD, L = e - LINE, o = e + over;
  const f: Flower = { x: 0, y: 0, r: k.r * 0.97, turn: 45 - k.lean };
  // Its ground is parted where it is narrowest, in two bows from the flower to the corners of the frame.
  const bow = Array.from({ length: 41 }, (_, i): P => { const t = i / 20 - 1, off = 0.9 * Math.sin(Math.PI * Math.min(1, Math.abs(t) * o / F)) * (t < 0 ? 1 : -1); return [t * o + off, -t * o + off]; });
  b.ground(k, [[-o, -o], ...bow], [f]); b.ground(k, [[o, o], ...bow], [f]);
  // The vine runs in under the flower and out again; where it turns is hidden there.
  const into: P[] = [[-e - over / l, over * RISE / l], ...path([{ p: [-e, 0], to: [1, -RISE], pull: 1.5 }, { p: [f.x, f.y], to: [1, 0.75], pull: 1.7 }])], out: P[] = [...path([{ p: [f.x, f.y], to: [0.75, -1], pull: 1.7 }, { p: [0, -e], to: [-RISE, -1], pull: 1.5 }]), [-over * RISE / l, -e - over / l]];
  nodes(b, k, [-e, 0], [1, 0]); nodes(b, k, [0, -e], [0, 1]);
  for (const line of [into, out]) b.put(k.stem, ribbon(line, () => VINE)); b.flower(k, f);
  // The frame: round the outer corner, and a small square at the inner one.
  for (const [s, a, z] of [[strip, F, L], [st, L, o]] as [string, number, number][]) { b.box(s, -o, a, a, z); b.box(s, a, -o, z, z); }
  b.box(strip, -o, -L, -F, -F); b.box(strip, -L, -o, -F, -L); b.box(st, -o, -o, -L, -L);
  return b.design(`${id}-corner`, H, k.ground);
}

const STAR = { petals: 5, shape: 'pointed', inner: 0.58, heart: 3, middle: 0.3, lean: 9, broad: 0.46, r: 2.5, long: 19, stand: 3.35, turns: [-99, 81] as [number, number] } as const;
const vine = (id: string, words: string, look: Partial<Look> & Pick<Look, 'ground' | 'flower' | 'stem'>): BorderDesign => { const k: Look = { ...STAR, ...look }, c = corner(k, id); return { id, request: words, repeat: repeat(k, id), corner: c, turn: mirror(c, `${id}-turn`) }; };
/** Borders in veined stone, drawn once when they are first asked for. */
let made: BorderDesign[] | null = null;
export const borderArt = (): BorderDesign[] => made ??= [
  vine('vine-blue-court', 'White pinwheel flowers on a tan vine over blue-gray marble, between two thin tan lines, for a bathroom or hall floor.', { ground: 'bluestone', flower: 'shell', stem: 'almond' }),
  vine('vine-rose-mist', 'Blush flowers of five broad petals on a rose vine over gray-green marble, for a bedroom, bath or powder room.', { ground: 'mist', flower: 'rosato', stem: 'dustyrose', petals: 5, shape: 'cupped', lean: 6, broad: 0.5 }),
  vine('vine-night', 'Pearl flowers on a tan vine over dark gray marble, for an entry or a bar.', { ground: 'graphite', flower: 'shell', stem: 'almond', petals: 6, shape: 'slender', lean: 7, broad: 0.4, r: 2.55, turns: [-12, 8] }),
  vine('vine-ivory', 'Broad rose flowers and a soft taupe vine on cream marble, quiet enough for a whole house.', { ground: 'ivory', flower: 'dustyrose', stem: 'taupe', strip: 'taupe', shape: 'round', lean: 12, broad: 0.5 }),
];
