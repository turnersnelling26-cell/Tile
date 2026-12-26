// Vine borders in long sweeps: the joint between two panels runs through the middle of a flower, between its petals, so that it is one of the lines of the drawing.
// The flower has two rings: the joint parts the outer one between two petals and is the midrib of two petals of the inner one. From flower to flower the vine makes one wide S. One hollow of it holds a flower seen from the side, the other a full curl. The drawings are ours. Inches, y down.
import { Band, FIELD, H, LINE, mirror, path, RAD, VINE, type Look } from './borderBand.ts';
import type { BorderDesign } from './borderDesign.ts';
import type { P } from './geoArt.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { ribbon } from './pictureArtSheet.ts';
import { leafLine, leafWide, type Flower } from './vineArtBoard.ts';
import { wildFlower, type Wild } from './vineFlowers.ts';

/** `deep` is the stone of the petals that lie under the others, and of the leaves. */
export type Scroll = Look & { deep: string; bloom: Wild; /** Radius of the flower on the joint. */ r: number };
const LONG = 19;
const heading = (line: P[], i: number) => Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0]);

/** A pointed petal of the inner ring, its foot in the middle of the flower. */
const inner = (long: number, a: number, half: number, bend: number): P[] => {
  const N = 22, edge = (m: 1 | -1) => Array.from({ length: N + 1 }, (_, i): P => { const t = i / N, w = Math.max(t < 0.45 ? 2 * half * t : 0, half * Math.sin(Math.PI * t ** 0.85) ** 0.8), x = t * long, y = (m * w + bend * t * t) * long; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; });
  return [...edge(-1), ...edge(1).slice(1, -1).reverse()];
};

class Vine extends Band {
  readonly s: Scroll;
  constructor(s: Scroll) { super(s, [s.deep]); this.s = s; }
  /** A leaf from its foot to its tip, bent to one side. */
  leaf(from: P, to: P, bend: number, broad = 0.4): void { const long = Math.hypot(to[0] - from[0], to[1] - from[1]); this.put(this.s.deep, ribbon(leafLine({ from, to, bend }, 24), t => 2 * leafWide(t, long, broad, 0.13))); }
  bloom(f: Flower): void { let i = 0; for (const { of, p, tip } of wildFlower(f, this.s.bloom, 0.34, true)) { this.put(of === 'stem' ? this.s.stem : tip && i % 5 < 2 ? this.s.deep : this.s.flower, p); i++; } }
  /** Half of the flower on the joint: the petals that point along the run (1) or back (-1). `lay` sets it in its place. */
  half(side: 1 | -1, lay: (p: P) => P): void {
    const { r, flower, deep, stem, bloom } = this.s, petals = wildFlower({ x: 0, y: 0, r, turn: 0, petals: 6 }, bloom, 0.34, true);
    for (const { p, tip } of petals) if (tip && Math.cos(tip.a) * side > 0) this.put(deep, p.map(lay));
    // A second ring stands between them. The joint is the midrib of two of its petals, and those lie over their neighbors; being alike on both sides they meet in every corner.
    for (const deg of side > 0 ? [-28, 28, -90, 90] : [152, 208, -90, 90]) this.put(flower, inner(r * 0.62, deg * RAD, Math.abs(deg) === 90 ? 0.43 : 0.34, Math.abs(deg) === 90 ? 0 : 0.08).map(lay));
    this.put(stem, Array.from({ length: 48 }, (_, i): P => { const a = i * 7.5 * RAD, d = Math.max(0.47, r * 0.19); return lay([d * Math.cos(a), d * Math.sin(a)]); }));
  }
}

function repeat(s: Scroll, id: string): InlayDesign {
  const b = new Vine(s), e = LONG / 2, over = 1.2, F = FIELD, L = H / 2 - LINE;
  const line = path([{ p: [-e, 0], to: [1, 0.9], pull: 2.6 }, { p: [-3.6, 2.05], to: [1, 0], pull: 2.0 }, { p: [0.1, 0.1], to: [1, -1.15], pull: 1.2 }, { p: [3.9, -2.05], to: [1, 0], pull: 2.0 }, { p: [e, 0], to: [1, 0.9], pull: 2.6 }]), near = (x: number) => line.findIndex(p => p[0] >= x);
  // The stem of the flower seen from the side leaves the trough and stands up in the hollow above it. The ground is parted along it, where nobody sees that.
  const side: Flower = { x: -3.95, y: -0.95, r: 1.6, turn: -100, kind: 'side' }, t0 = near(-5.2), h0 = heading(line, t0) - 55 * RAD, up: P = [Math.cos(side.turn * RAD), Math.sin(side.turn * RAD)], foot: P = [side.x - 0.9 * side.r * up[0], side.y - 0.9 * side.r * up[1]];
  const stem = path([{ p: line[t0], to: [Math.cos(h0), Math.sin(h0)], pull: 1.0 }, { p: foot, to: up, pull: 0.8 }]);
  const ends = [-e, e].map((x): Flower => ({ x, y: 0, r: s.r, turn: 0 })), y = (t: number) => -F - 0.2 + (2 * F + 0.4) * t, cut = (x: number, bow: number): P[] => Array.from({ length: 25 }, (_, i): P => [x + bow * Math.sin(i / 24 * 2 * Math.PI), y(i / 24)]);
  const cuts = [cut(-e - over, 0), [[side.x + 0.3, y(0)], [side.x, side.y], ...stem.toReversed(), [line[t0][0] + 0.9, 2.4], [line[t0][0] + 1.1, y(1)]] as P[], cut(3.4, 0.35), cut(e + over, 0)]; for (let i = 0; i < 3; i++) b.ground(s, [...cuts[i], ...cuts[i + 1].slice().reverse()], ends);
  // The curl springs from the vine where it swings over, and winds up under its crest.
  const c = near(0.94); b.curl(s, line[c], heading(line, c) / RAD + 22, 385, 4, 0.7);
  b.put(s.stem, ribbon(stem, () => VINE * 0.9));
  const parts = [-e - 0.5, 0.05, e + 0.5]; for (let i = 0; i < 2; i++) b.put(s.stem, ribbon(line.filter(([x]) => x > parts[i] - 0.08 && x < parts[i + 1] + 0.08), () => VINE));
  b.bloom(side);
  b.leaf([-1.15, 1.2], [0.75, 2.5], -0.2); b.leaf([6.3, -1.5], [5.8, 1.15], -0.08, 0.36); b.leaf([0.0, 0.1], [-1.15, -2.45], -0.16, 0.42);
  b.half(1, ([x, y]) => [x - e, y]); b.half(-1, ([x, y]) => [x + e, y]);
  frame(b, s, over, e, L);
  return b.design(`${id}-repeat`, LONG, s.ground);
}
const frame = (b: Vine, s: Scroll, over: number, e: number, L: number) => { for (const d of [-1, 1]) for (const [x0, x1] of [[-e - over, 0], [0, e + over]]) { b.box(s.line ?? s.stem, x0, Math.min(d * (H / 2 + 0.3), d * L), x1, Math.max(d * (H / 2 + 0.3), d * L)); b.box(s.strip ?? s.flower, x0, Math.min(d * FIELD, d * L), x1, Math.max(d * FIELD, d * L)); } };

/** In at the left, out at the top. The other corner is this one upside down. */
function corner(s: Scroll, id: string): InlayDesign {
  const b = new Vine(s), e = H / 2, L = e - LINE, o = e + 1.2, F = FIELD, st = s.line ?? s.stem, strip = s.strip ?? s.flower;
  const ends: Flower[] = [{ x: -e, y: 0, r: s.r, turn: 0 }, { x: 0, y: -e, r: s.r, turn: 0 }], mid: P = [0.45, 0.45], bud: Flower = { x: 1.53, y: 1.53, r: 1.35, turn: 45, kind: 'side' };
  const line = path([{ p: [-e, 0], to: [1, 0.75], pull: 2.2 }, { p: mid, to: [1, -1], pull: 1.9 }, { p: [0, -e], to: [-0.75, -1], pull: 2.2 }]);
  // Two short seams part its ground where it is narrow: between the two flowers, and from the bud to the corner of the frame.
  b.ground(s, [[-o, -o], [o, -o], [o, o]], ends); b.ground(s, [[-o, -o], [-o, o], [o, o]], ends); b.ground(s, line, ends); b.ground(s, [[-o, -o], [o - e, -o], [-o, o - e]], ends);
  b.put(s.stem, ribbon(line, () => VINE)); b.bloom(bud);
  b.half(1, ([x, y]) => [x - e, y]); b.half(-1, ([x, y]) => [y, -x - e]);
  for (const [t, a, z] of [[strip, F, L], [st, L, o]] as [string, number, number][]) { b.box(t, -o, a, a, z); b.box(t, a, -o, z, z); }
  b.box(strip, -o, -L, -F, -F); b.box(strip, -L, -o, -F, -L); b.box(st, -o, -o, -L, -L);
  return b.design(`${id}-corner`, H, s.ground);
}
export const scroll = (id: string, request: string, s: Scroll): BorderDesign => { const c = corner(s, id); return { id, request, repeat: repeat(s, id), corner: c, turn: mirror(c, `${id}-turn`) }; };
