// Corrects a surface to the sizes measured on site: its outline from the sides and diagonals, its openings from where they were found. What
// touches it in the room moves along where that keeps the corners together. A size that was not measured is never made up.
import { crossesItself, signedArea, type Point, type Ring } from '../core/geometry.ts';
import type { Job, Layer, Surface } from '../core/job.ts';
import { meetings, type Meeting, type Side } from '../core/sides.ts';
import { roundOf } from '../core/round.ts';
import { toRoom, type Vec3 } from '../core/surface.ts';
import { formatLength, tidy } from '../core/units.ts';
import { placed, siteSizes } from './setout.ts';

const dist = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
type Length = { i: number; j: number; size: number };

/** The most (mm) the second diagonal of a four-sided surface may differ from what the other five sizes give. 1/4 in, a value of our own: a
 *  tape read to 1/16 in stays well under it, and a misread number goes over. */
export const DISAGREE = 6.35;

/** The outline with these lengths between its corners that lies nearest the one drawn. Corner 1 stays, and so does the direction of side 1 to 2.
 *  Null when no outline has them. */
function fit(drawn: Ring, lengths: Length[]): Ring | null {
  const n = drawn.length, [ox, oy] = drawn[0], a = Math.atan2(drawn[1][1] - oy, drawn[1][0] - ox), c = Math.cos(a), s = Math.sin(a);
  // Seen from corner 1 along side 1, so that corner 2 has one unknown and the others two.
  const x = drawn.flatMap(([px, py]) => [(px - ox) * c + (py - oy) * s, (py - oy) * c - (px - ox) * s]), free = [2, ...Array.from({ length: 2 * n - 4 }, (_, k) => k + 4)];
  for (let round = 0; round < 100; round++) {
    // One step of Gauss-Newton: the least change of the corners that brings the lengths right, or as near as they agree.
    const m = free.length, A = Array.from({ length: m }, () => new Array<number>(m + 1).fill(0));
    for (const { i, j, size } of lengths) {
      const dx = x[2 * i] - x[2 * j], dy = x[2 * i + 1] - x[2 * j + 1], d = Math.hypot(dx, dy);
      if (d < 1e-6) return null;
      const row = free.map(k => (k === 2 * i ? dx : k === 2 * i + 1 ? dy : k === 2 * j ? -dx : k === 2 * j + 1 ? -dy : 0) / d);
      row.forEach((v, r) => { if (v) { row.forEach((w, q) => { A[r][q] += v * w; }); A[r][m] += v * (size - d); } });
    }
    for (let k = 0; k < m; k++) {
      let p = k;
      for (let r = k + 1; r < m; r++) if (Math.abs(A[r][k]) > Math.abs(A[p][k])) p = r;
      if (Math.abs(A[p][k]) < 1e-12) return null;
      [A[k], A[p]] = [A[p], A[k]];
      for (let r = 0; r < m; r++) if (r !== k) { const f = A[r][k] / A[k][k]; if (f) for (let q = k; q <= m; q++) A[r][q] -= f * A[k][q]; }
    }
    const step = A.map((r, k) => r[m] / r[k]), most = Math.max(...step.map(Math.abs));
    if (!Number.isFinite(most)) return null;
    free.forEach((k, r) => { x[k] += step[r]; });
    if (most < 1e-9) break;
  }
  return drawn.map((_, i): Point => [ox + x[2 * i] * c - x[2 * i + 1] * s, oy + x[2 * i] * s + x[2 * i + 1] * c]);
}
const misses = (r: Ring, lengths: Length[]) => Math.max(...lengths.map(l => Math.abs(dist(r[l.i], r[l.j]) - l.size)));

export type Refit = {
  /** The corrected surface, or the same one when nothing could be corrected. */ surface: Surface;
  /** Sizes still needed before the outline can be corrected. Empty when it was, or when none of its sizes was measured. */ missing: string[];
  /** Why the sizes cannot be used. */ problem: string | null;
};
/** Works out what the measured sizes make of a surface. */
export function refit(job: Job, s: Surface): Refit {
  const all = siteSizes(s), got = (check: string) => job.site.sizes.find(m => m.surface === s.id && m.check === check)?.measured ?? null, len = (n: number) => formatLength(n, job.units);
  const outer = all.filter(c => c.ends).map(c => ({ ...c, i: c.ends![0], j: c.ends![1], size: got(c.check) })), n = s.outline.length, fail = (problem: string): Refit => ({ surface: s, missing: [], problem });
  let outline = s.outline, missing: string[] = [];
  if (outer.some(c => c.size !== null)) {
    const known = outer.filter((c): c is typeof c & { size: number } => c.size !== null), crosswise = outer.slice(n);
    // A four-sided outline has one diagonal more than it needs.
    missing = n === 4 && crosswise.some(c => c.size !== null) ? outer.slice(0, 4).filter(c => c.size === null).map(c => c.what)
      : n === 4 ? [...outer.slice(0, 4).filter(c => c.size === null).map(c => c.what), 'one of the diagonals'] : outer.filter(c => c.size === null).map(c => c.what);
    if (outer.length < 2 * n - 3) return fail('An outline with this many corners cannot be worked out from its sides. Correct its corners by hand, under Drawing.');
    if (!missing.length) {
      const wrong = 'No outline has these sizes. One of them is probably misread or in the wrong row: measure again.';
      if (known.length > 2 * n - 3) {
        const last = known.at(-1)!, first = fit(s.outline, known.slice(0, -1));
        if (!first || misses(first, known.slice(0, -1)) > 0.05) return fail(wrong);
        const should = dist(first[last.i], first[last.j]);
        if (Math.abs(should - last.size) > DISAGREE) return fail(`The sizes do not agree. By the others, ${last.what.toLowerCase()} should be ${len(should)}, and ${len(last.size)} was entered. Measure again.`);
      }
      const next = fit(s.outline, known);
      if (!next || misses(next, known) > DISAGREE || (known.length === 2 * n - 3 && misses(next, known) > 0.05) || crossesItself(next) || Math.sign(signedArea(next)) !== Math.sign(signedArea(s.outline))) return fail(wrong);
      if (misses(s.outline, known) > 0.01) outline = next.map(([x, y]): Point => [tidy(x), tidy(y)]);
    }
  }
  const moved = { ...s, outline };
  for (const o of s.openings) {
    const want = { left: got(`${o.id} left`), bottom: got(`${o.id} bottom`), width: got(`${o.id} width`), height: got(`${o.id} height`) };
    let ring = o.outline;
    // A hole for a pipe grows round its middle, any other opening from its lower left corner.
    const round = roundOf(o), now = placed(moved, { ...o, outline: ring }), [x0, y0] = round ? round.at : [0, 1].map(i => Math.min(...ring.map(p => p[i]))), kx = (want.width ?? now.width) / now.width, ky = round ? kx : (want.height ?? now.height) / now.height;
    if (!(kx > 0 && ky > 0)) return fail(`${o.name}: a size of 0 was entered.`);
    ring = ring.map(([x, y]): Point => [x0 + (x - x0) * kx, y0 + (y - y0) * ky]);
    // Where the edge leans, the distance to it changes a little as the opening moves, so this is done more than once.
    for (let k = 0; k < 20; k++) {
      const at = placed(moved, { ...o, outline: ring }), dx = want.left === null || at.left === null ? 0 : want.left - at.left, dy = want.bottom === null || at.bottom === null ? 0 : want.bottom - at.bottom;
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) break;
      ring = ring.map(([x, y]): Point => [x + dx, y + dy]);
    }
    if (ring.some((p, k) => dist(p, o.outline[k]) > 0.01)) moved.openings = moved.openings.map(x => x.id === o.id ? { ...x, outline: ring.map(([x, y]): Point => [tidy(x), tidy(y)]) } : x);
  }
  return { surface: moved.outline === s.outline && moved.openings === s.openings ? s : moved, missing, problem: null };
}

/** An area that was drawn up to the edge of the surface still reaches it: its corners go with those of the surface, and points on a side stay on it. */
export function follow(region: Ring, was: Ring, now: Ring): Ring {
  return region.map((p): Point => {
    const corner = was.findIndex(q => dist(p, q) < 0.5);
    if (corner >= 0) return now[corner];
    const on = (r: Ring, i: number) => { const a = r[i], b = r[(i + 1) % r.length], l = dist(a, b) || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l / l)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as Point; };
    const side = was.findIndex((_, i) => dist(on(was, i), p) < 0.5);
    return side < 0 ? p : on(now, side).map(tidy) as Point;
  });
}

const place = ({ surface: s, opening, side }: Side) => `${s.id}/${opening?.id ?? ''}/${side}`;
export const pairOf = (m: Meeting) => [place(m.one), place(m.other)].sort().join('|');
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export type Corrected = { patch: Partial<Job>; /** Surfaces that moved along in the room. */ moved: string[]; /** Pairs that touched before and do not now, by name. */ apart: string[] };
/** The job with a corrected surface in it. Other surfaces keep their size: only where they stand can change. */
export function correct(job: Job, next: Surface): Corrected {
  const was = job.surfaces.find(s => s.id === next.id)!, before = meetings(job), pairs = new Map(before.map(m => [pairOf(m), m]));
  let surfaces = job.surfaces.map(s => s === was ? next : s);
  // A corner between two tiled surfaces counts for more than any number of others: cuts depend on it. Two surfaces count once, however many sides
  // they touch with, such as those of a drain at the edge of a floor.
  const tiled = new Set(job.layers.map(l => l.surface)), both = (m: Meeting) => [m.one.surface.id, m.other.surface.id], worth = (m: Meeting) => both(m).every(id => tiled.has(id)) ? 1 : 0.001;
  const couple = (m: Meeting) => both(m).sort().join('|'), times = new Map<string, number>();
  for (const m of pairs.values()) times.set(couple(m), (times.get(couple(m)) ?? 0) + 1);
  const held = (list: Surface[]) => { const now = new Set(meetings({ ...job, surfaces: list }).map(pairOf)); return [...pairs].reduce((n, [k, m]) => n + (now.has(k) ? worth(m) / times.get(couple(m))! : 0), 0); };
  /** Moves a surface so that its side lies along the side it touched, as far from where that one starts as before. */
  const along = (m: Meeting, id: string, list: Surface[]): Surface | null => {
    const [lead, own] = m.one.surface.id === id ? [m.other, m.one] : [m.one, m.other], find = (x: Side) => list.find(s => s.id === x.surface.id)!;
    const ends = (x: Side, s: Surface): [Vec3, Vec3] => { const r = x.opening ? s.openings.find(o => o.id === x.opening!.id)!.outline : s.outline; return [toRoom(s, r[x.side]), toRoom(s, r[(x.side + 1) % r.length])]; };
    const [a, b] = ends(lead, lead.surface), [c, d] = ends(lead, find(lead)), [p] = ends(own, own.surface), mine = find(own);
    const way = minus(b, a), l = Math.hypot(...way) || 1, t = way.reduce((n, v, k) => n + v * (p[k] - a[k]), 0) / l, to = minus(d, c), k = Math.hypot(...to) || 1;
    const goal = c.map((v, i) => v + to[i] / k * t + (p[i] - (a[i] + way[i] / l * t))) as Vec3, level = (v: Vec3) => Math.hypot(v[0], v[1]) > 0.01 * Math.hypot(...v);
    const turn = level(way) && level(to) ? (Math.atan2(to[1], to[0]) - Math.atan2(way[1], way[0])) * 180 / Math.PI : 0, turnDeg = own.surface.place.turnDeg + turn - 360 * Math.round(turn / 360);
    const turned = { ...mine, place: { ...own.surface.place, turnDeg: Math.abs(turnDeg - mine.place.turnDeg) < 1e-7 ? mine.place.turnDeg : turnDeg } }, [q] = ends(own, turned), by = minus(goal, q);
    const put = { ...turned.place, x: tidy(turned.place.x + by[0]), y: tidy(turned.place.y + by[1]), z: tidy(turned.place.z + by[2]) };
    return Object.keys(put).every(key => Math.abs(put[key as 'x'] - mine.place[key as 'x']) < 0.01) ? null : { ...mine, place: put };
  };
  const shift = (list: Surface[], ids: Set<string>, [x, y, z]: Vec3) => list.map(s => ids.has(s.id) ? { ...s, place: { ...s.place, x: tidy(s.place.x + x), y: tidy(s.place.y + y), z: tidy(s.place.z + z) } } : s);
  let best = held(surfaces);
  // First everything that hangs together without the corrected surface, such as the parts of a niche: all of it moves by the same amount, if every place where
  // it touches asks for the same.
  const near = new Map<string, Set<string>>();
  for (const m of before) for (const [p, q] of [[m.one, m.other], [m.other, m.one]]) near.set(p.surface.id, (near.get(p.surface.id) ?? new Set()).add(q.surface.id));
  const seen = new Set([next.id]);
  for (const start of near.get(next.id) ?? []) {
    if (seen.has(start)) continue;
    const group = [start]; seen.add(start);
    for (const id of group) for (const q of near.get(id) ?? []) if (!seen.has(q)) { seen.add(q); group.push(q); }
    const asks = before.flatMap(m => { const id = m.one.surface.id === next.id ? m.other.surface.id : m.other.surface.id === next.id ? m.one.surface.id : null; if (!id || !group.includes(id)) return []; const from = surfaces.find(s => s.id === id)!.place, to = (along(m, id, surfaces) ?? { place: from }).place; return [{ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z, turn: to.turnDeg - from.turnDeg }]; });
    const [first] = asks;
    if (asks.some(a => Math.abs(a.turn) > 1e-6 || Math.hypot(a.x - first.x, a.y - first.y, a.z - first.z) > 0.5)) continue;
    const list = shift(surfaces, new Set(group), [first.x, first.y, first.z]), n = held(list);
    if (n > best - 1e-6) { surfaces = list; best = n; }
  }
  // Then those that ask for the same move, such as a bench with the wall behind it, and with them whatever would else be torn off.
  const moves: { by: Vec3; ids: Set<string> }[] = [];
  for (const m of before) {
    const id = m.one.surface.id === next.id ? m.other.surface.id : m.other.surface.id === next.id ? m.one.surface.id : null, to = id && along(m, id, surfaces)?.place, from = surfaces.find(s => s.id === id)?.place;
    if (!id || !to || !from || Math.abs(to.turnDeg - from.turnDeg) > 1e-6) continue;
    const by: Vec3 = [to.x - from.x, to.y - from.y, to.z - from.z], same = moves.find(g => Math.hypot(...minus(g.by, by)) < 0.5);
    if (same) same.ids.add(id); else moves.push({ by, ids: new Set([id]) });
  }
  for (const { by, ids } of moves) {
    let most = held(shift(surfaces, ids, by));
    for (const id of ids) for (const q of near.get(id) ?? []) if (q !== next.id && !ids.has(q)) { const n = held(shift(surfaces, new Set([...ids, q]), by)); if (n > most + 1e-6) { ids.add(q); most = n; } }
    if (most > best + 1e-6) { surfaces = shift(surfaces, ids, by); best = most; }
  }
  // Then one at a time, as long as more corners meet than before.
  for (let again = true; again;) {
    again = false;
    for (const m of before) for (const id of [m.one.surface.id, m.other.surface.id]) {
      if (id === next.id) continue;
      const to = along(m, id, surfaces), list = to && surfaces.map(s => s.id === id ? to : s), n = list ? held(list) : 0;
      if (list && n > best + 1e-6) { surfaces = list; best = n; again = true; }
    }
  }
  const now = new Set(meetings({ ...job, surfaces }).map(pairOf)), layers = job.layers.map((l): Layer => l.surface === next.id && 'region' in l && l.region && next.outline !== was.outline ? { ...l, region: follow(l.region, was.outline, next.outline) } : l);
  return {
    patch: { surfaces, layers }, moved: surfaces.filter((s, i) => s.id !== next.id && s !== job.surfaces[i] && ['x', 'y', 'z', 'turnDeg'].some(k => Math.abs(s.place[k as 'x'] - job.surfaces[i].place[k as 'x']) > 0.01)).map(s => s.name),
    apart: [...new Set([...pairs].filter(([k]) => !now.has(k)).map(([, m]) => `${m.one.surface.name} and ${m.other.surface.name}`))],
  };
}
