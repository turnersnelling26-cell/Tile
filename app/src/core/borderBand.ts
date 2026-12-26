// What every vine border (borderScroll.ts) is laid with: pieces one over another, curls with a round bulb, and the run of a vine. Inches, y down.
import type { P } from './geoArt.ts';
import { fewerPoints, subtract, type Poly } from './geometry.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { lerp, ribbon } from './pictureArtSheet.ts';
import { even, grow, type Flower } from './vineArtBoard.ts';

export const RAD = Math.PI / 180, H = 8, LINE = 0.46, /** Half the height that is left for the vine between the two lines along each edge. */ FIELD = H / 2 - 0.92, VINE = 0.46;
/** Its stones. */
export type Look = { ground: string; flower: string; stem: string; /** The lines along the edges, where they are not of the vine's stone. */ line?: string; /** The second line, inside it, where it is not of the flowers' stone. */ strip?: string };
type Shape = InlayDesign['parts'][number];

export const mm = (p: P[]): Poly => ({ outer: p.map(([x, y]): P => [x * 25.4, y * 25.4]), holes: [] });
/** Lays pieces one over another, each with a letter of its own, so that none grows together with its neighbor. */
export class Band {
  readonly parts: Shape[] = []; readonly stones: Record<string, string> = {}; private readonly boxes: { code: string; b: number[] }[] = []; private readonly all: string[];
  constructor(k: Look, more: string[] = []) { this.all = [...new Set([k.ground, k.flower, k.stem, k.line ?? k.stem, ...more])]; }
  put(stone: string, line: P[]): void {
    // The letter tells the stone, alike in the repeat and its corners; the number is the first that nothing beside it has.
    const p = fewerPoints([...line, line[0]], 0.008).slice(0, -1), xs = p.map(q => q[0]), ys = p.map(q => q[1]), b = [Math.min(...xs) - 0.05, Math.min(...ys) - 0.05, Math.max(...xs) + 0.05, Math.max(...ys) + 0.05], letter = String.fromCharCode(65 + this.all.indexOf(stone)), beside = new Set(this.boxes.filter(o => o.b[0] < b[2] && o.b[2] > b[0] && o.b[1] < b[3] && o.b[3] > b[1]).map(o => o.code));
    let n = 1; while (beside.has(letter + n)) n++; const code = letter + n;
    this.boxes.push({ code, b }); this.stones[code] = stone; this.parts.push({ t: 'shape', s: code, p: p.map(([x, y]): P => [Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3]) });
  }
  box(stone: string, x0: number, y0: number, x1: number, y1: number): void { this.put(stone, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
  /** Ground stone, left out under the flowers: what little of it would look out between two petals then goes to the petals beside it. */
  ground(k: Look, p: P[], flowers: Flower[]): void {
    const under = flowers.map(f => mm(Array.from({ length: 32 }, (_, i): P => [f.x + 0.68 * f.r * Math.cos(i * 11.25 * RAD), f.y + 0.68 * f.r * Math.sin(i * 11.25 * RAD)])));
    for (const q of subtract([mm(p)], under)) this.put(k.ground, q.outer.map(([x, y]): P => [x / 25.4, y / 25.4]));
  }
  /** A branch that leaves its vine and winds up to a bulb. `turn` in degrees, clockwise on the page when more than 0. */
  curl(k: Look, from: P, heading: number, turn: number, first: number, last: number): void {
    const s = Math.sign(turn), mean = 1 / first + (1 / last - 1 / first) / 2.8, long = Math.abs(turn) * RAD / mean, line = grow(from, heading * RAD, long, 0.12, t => s * (1 / first + (1 / last - 1 / first) * t ** 1.8)), [x, y] = line.at(-1)!, r = VINE * 0.74, n = line.length, cut = long > 6 ? Math.round(n * 0.45) : 0, band = (a: P[], w0: number, w1: number) => ribbon(a, t => VINE * lerp(w0, w1, t));
    // The bulb and the end of the band are one piece: their outline goes round both.
    const end = line.slice(cut), tail = band(end, 1, 0.9), m = end.length, a = Math.atan2(y - line[n - 3][1], x - line[n - 3][0]), bulb = Array.from({ length: 15 }, (_, i): P => { const b = a - 2.3 + i * 4.6 / 14; return [x + r * Math.cos(b), y + r * Math.sin(b)]; }), left = tail.slice(0, m - 2), right = tail.slice(m + 2), side = (left.at(-1)![0] - x) * -Math.sin(a) + (left.at(-1)![1] - y) * Math.cos(a) < 0;
    this.put(k.stem, [...left, ...side ? bulb : bulb.reverse(), ...right]); if (cut) this.put(k.stem, band(line.slice(0, cut + 1), 1, 1));
  }
  design(id: string, w: number, ground: string): InlayDesign { return { id, canvas: { rect: [w, H] }, ground: 'Z', stones: { Z: ground, ...this.stones }, parts: this.parts } as InlayDesign; }
}
export const mirror = (d: InlayDesign, id: string): InlayDesign => ({ ...d, id, parts: d.parts.map(p => ({ ...p, p: (p as { p: P[] }).p.map(([x, y]): P => [x, -y]) })) as InlayDesign['parts'] });

/** The vine from place to place: at each it runs in the direction given, `pull` inches of it straight on. */
export function path(at: { p: P; to: P; pull: number }[]): P[] {
  const out: P[] = []; for (let i = 0; i + 1 < at.length; i++) { const a = at[i], b = at[i + 1], la = Math.hypot(...a.to), lb = Math.hypot(...b.to), p1: P = [a.p[0] + a.to[0] / la * a.pull, a.p[1] + a.to[1] / la * a.pull], p2: P = [b.p[0] - b.to[0] / lb * b.pull, b.p[1] - b.to[1] / lb * b.pull]; for (let n = i ? 1 : 0; n <= 60; n++) { const t = n / 60, u = 1 - t, f = (j: 0 | 1) => u ** 3 * a.p[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t ** 3 * b.p[j]; out.push([f(0), f(1)]); } }
  return even(out, 0.2);
}
