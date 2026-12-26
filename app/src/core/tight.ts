// The quick way to cut a drawing whose pieces fit together already: they fill the whole rectangle, share every line and none lies on another, as in all that is
// painted on the board of pictureArtSheet.ts and in the sheets that lock together. Then nothing has to be worked out between pieces, which is what takes the
// inlay engine its time: each is opened by half a joint and its points are blunted by itself, by the engine's own rules. A wall of 1,100 pieces took 20 s.
import ClipperLib from 'clipper-lib';
import type { InlayDesign } from './inlayDesign.ts';
import type { EnginePiece, Fixes } from './inlay-engine.js';

type Path = { X: number; Y: number }[];
// clipper-lib has no types of its own; this file only hands its paths on.
const C = ClipperLib as any;
/** Whether the shapes of a drawing cover its rectangle once: together they are as large as it, and every line of one is a line of its neighbor or lies at the rim. */
export function tight(d: InlayDesign): boolean {
  if (!('rect' in d.canvas)) return false;
  const [w, h] = d.canvas.rect, open = new Map<string, number>(), k = (n: number) => Math.round(n * 1000), bare: number[][] = []; let sum = 0;
  for (const p of d.parts) {
    if (p.t !== 'shape' || p.holes?.length || p.smooth || p.merge || p.polar) return false;
    let a = 0; p.p.forEach(([x, y], i) => { const [u, v] = p.p[(i + 1) % p.p.length]; a += x * v - u * y; });
    sum += Math.abs(a) / 2;
    p.p.forEach(([x, y], i) => { const [u, v] = p.p[(i + 1) % p.p.length], A = `${k(x)},${k(y)}`, B = `${k(u)},${k(v)}`; if (A === B) return; const key = A < B ? `${A} ${B}` : `${B} ${A}`; open.set(key, (open.get(key) ?? 0) + 1); });
  }
  if (Math.abs(sum - w * h) > 0.0005 * w * h) return false;
  for (const [key, n] of open) { if (n === 2) continue; if (n > 2) return false; const [a, b, c, e] = key.split(/[ ,]/).map(Number), rim = (p: number, q: number, most: number) => Math.abs(Math.abs(p) - k(most / 2)) < 3 && Math.abs(p - q) < 3; if (!rim(a, c, w) && !rim(b, e, h)) bare.push([a, b, c, e]); }
  // Where a point in a straight line is left out on one side of a joint, the lines differ but still lie on each other.
  if (bare.length > 1500) return false;
  const on = (x: number, y: number, [a, b, c, e]: number[]) => { const l = (c - a) ** 2 + (e - b) ** 2 || 1, t = Math.min(1, Math.max(0, ((x - a) * (c - a) + (y - b) * (e - b)) / l)); return Math.hypot(a + (c - a) * t - x, b + (e - b) * t - y) < 6; };
  return bare.every((q, i) => bare.some((o, j) => j !== i && on((q[0] + q[2]) / 2, (q[1] + q[3]) / 2, o)));
}

/** The pieces, in units of the engine, or null where only the engine can do it: a piece longer than `maxP`, or a hole between pieces that a neighbor should take. */
export function cutEach(d: InlayDesign, SC: number, joint: number, minW: number, maxP: number): { pieces: EnginePiece[]; fixes: Fixes } | null {
  if (!tight(d)) return null;
  const MIT = C.JoinType.jtMiter, areaOf = (ps: Path[]) => ps.reduce((n, p) => n + C.Clipper.Area(p), 0) / SC / SC, r = (minW + joint) / 2 * 0.99 * 0.93;
  const off = (ps: Path[], by: number, tree = false): any => { const co = new C.ClipperOffset(2, 6), out = tree ? new C.PolyTree() : new C.Paths(); co.AddPaths(ps, MIT, C.EndType.etClosedPolygon); co.Execute(out, by * SC); return tree ? C.JS.PolyTreeToExPolygons(out) : out; };
  // Shrinking leaves tiny edges in some corners, which would grow back in a wrong direction.
  const tidy = (p: Path): Path => { const c = C.Clipper.CleanPolygon(p, 3); return C.Clipper.Area(c) / C.Clipper.Area(p) > 0.9 ? c : p; };
  const minus = (a: Path[], b: Path[]): Path[] => { const c = new C.Clipper(), out = new C.Paths(), N = C.PolyFillType.pftNonZero; c.AddPaths(a, C.PolyType.ptSubject, true); c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(C.ClipType.ctDifference, out, N, N); return out; };
  type Shape = { s: string; ps: Path[]; b: number[] };
  const box = (ps: Path[]) => { let [a, b, c, e] = [1e12, 1e12, -1e12, -1e12]; for (const p of ps) for (const q of p) { a = Math.min(a, q.X); b = Math.min(b, q.Y); c = Math.max(c, q.X); e = Math.max(e, q.Y); } return [a, b, c, e]; }, whole = (ps: Path[]): Path[][] => (off(ps, 0.0001, true) as { outer: Path; holes: Path[] }[]).map(e => [e.outer, ...e.holes]);
  const opened = (ps: Path[]): Path[] => off((off(ps, -r) as Path[]).map(tidy), r), shapes: Shape[] = [];
  for (const part of d.parts) { if (part.t !== 'shape') return null; const p: Path = part.p.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) })), b = box([p]); if (!C.Clipper.Orientation(p)) p.reverse(); if (Math.max(b[2] - b[0], b[3] - b[1]) > maxP * SC) return null; shapes.push({ s: part.s, ps: [p], b }); }
  /** Parts too narrow to cut whose loss would show as more than a joint: over 1/8 in across. */
  const tongues = (ps: Path[]): Path[][] => { const lost = minus(ps, opened(ps)); return areaOf(lost) < 0.03 ? [] : whole(lost).filter(q => areaOf(off(off(q, -0.0625), 0.0625)) > 0.03); };
  let merged = 0, spots = 0;
  // Each goes to the pieces beside it, as far as they stay sound with it: first to the one that can take most. What is left open is filled with grout and
  // counted, as with the engine, and where that would be a large spot the engine itself has to find a way.
  for (const one of shapes) for (let bit of tongues(one.ps)) {
    one.ps = minus(one.ps, off(bit, 0.0005)); merged++;
    for (let turn = 0; turn < 4 && areaOf(bit) > 0.03; turn++) {
      const b = box(bit), m = 0.02 * SC, wide: Path[] = off(bit, 0.02), near = shapes.filter(o => o !== one && !(o.b[0] > b[2] + m || o.b[2] < b[0] - m || o.b[1] > b[3] + m || o.b[3] < b[1] - m)).filter(o => areaOf(wide) - areaOf(minus(wide, o.ps)) > 0.002);
      const offers = near.map(o => { const both = opened(off(off([...o.ps, ...bit], 0.008), -0.008)), rest = minus(bit, both); return { o, rest, gain: areaOf(bit) - areaOf(rest) }; }).sort((x, y) => y.gain - x.gain), best = offers[0];
      if (!best || best.gain < 0.01) break;
      best.o.ps = off(off([...best.o.ps, ...minus(bit, best.rest)], 0.008), -0.008); best.o.b = box(best.o.ps); bit = best.rest;
    }
    const open = areaOf(off(off(bit, -0.0625), 0.0625)); if (open > 0.3) return null; if (open > 0.03) spots++;
  }
  const made: (EnginePiece & { r: number; t: number })[] = []; let tips = 0, dropped = 0;
  for (const { s, ps: all } of shapes) {
    const core = (off(all, -r) as Path[]).map(tidy); if (areaOf(minus(all, off(core, r))) > 0.004) tips++;
    const room: Path[] = off(all, 0.002 - joint / 2);
    for (const e of off(core, r - joint / 2, true) as { outer: Path; holes: Path[] }[]) {
      let ps: Path[] = C.JS.Lighten([e.outer, ...e.holes], 4); const h = minW * 0.46, points = whole(minus(ps, off((off(ps, -h) as Path[]).map(tidy), h))).filter(q => { const a = areaOf(q); return a > 0.002 && a < 0.01; });
      // Growing back can shoot out past a corner of the piece, over the joint and onto its neighbor.
      const past = minus(ps, room); if (areaOf(past) > 0.0008) { const kept = minus(ps, off(past, 0.0005)); if (kept.length === ps.length) ps = kept; }
      // A last sharp point the size of a joint is blunted; anything bigger stays and is reported.
      if (points.length) { const blunt = minus(ps, points.flat()); if (blunt.length === ps.length) ps = blunt; }
      const area = areaOf(ps); if (area < 0.03) { dropped++; continue; }
      const [a, b, c, f] = box(ps).map(n => n / SC), x = (a + c) / 2, y = (b + f) / 2;
      made.push({ id: '', ps, s, area, fragile: !(off(ps, -minW * 0.45) as Path[]).length, r: Math.round(Math.hypot(x, y) * 2), t: (Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI) });
    }
  }
  // Numbered from the middle outward, as the engine does.
  made.sort((a, b) => a.r - b.r || a.t - b.t);
  return { pieces: made.map(({ r: _r, t: _t, ...p }, i) => ({ ...p, id: 'P' + String(i + 1).padStart(3, '0') })), fixes: { thick: 0, tips, dropped, merged, seams: 0, spots } };
}
