// Drawings that show the installation as a whole: the room from two corners with every surface numbered, the walls unfolded side by side, the order of setting
// step by step, and how the tile is built up and ends in its corners. All from the pieces of the layout, as lines, so that they print sharp.
import { workGroups } from '../core/amounts.ts';
import { bounds, ringArea, type Point } from '../core/geometry.ts';
import { cutFrom, isTile, type Group, type Job, type Material, type Surface } from '../core/job.ts';
import { contains, type Piece, type SurfaceLayout } from '../core/layout.ts';
import { motifFills } from '../core/motifs.ts';
import { insideOf } from '../core/openings.ts';
import { setOrder, type Turn } from '../core/order.ts';
import { corners, edgeAt, endOf, meetings, outsides, type Meeting, type Side } from '../core/sides.ts';
import { isCeiling, toRoom, type Vec3 } from '../core/surface.ts';
import { formatLength } from '../core/units.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { castHex, glazeStep, isGlaze } from '../view/slab.ts';
import { shapePath, spotOn } from './drawn.ts';
import type { LevelLine } from './levelLine.ts';
import type { Sheet } from './package.ts';
import { short } from './sheet.ts';

const DARK = '#1d2224', NOW = '#d9531e', LEVEL = '#7a3db8', SIZES = '#2f5d62';
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], less = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const faceOf = (s: Surface): Vec3 => less(toRoom(s, [0, 0], 1), toRoom(s, [0, 0]));

// ---- The tile of a surface in its colors, to be laid down anywhere ----
/** From this many pieces on, a small picture has only the color of the tile: joints a tenth of a millimetre apart are a gray blot, and heavy. */
const MANY = 700;
/** Everything that lies on a surface, in its own millimetres. `only` picks pieces; `plain` leaves joints and patterns away. */
function tiled(job: Job, { surface: s, layout }: { surface: Surface; layout: SurfaceLayout }, only: (p: Piece) => boolean = () => true, plain = false): string {
  const out: string[] = [];
  for (const { layer, pieces, grouted } of layout.layers) {
    const own = pieces.filter(only); if (!own.length) continue;
    if (own.length === pieces.length) out.push(`<path fill="${job.materials.find(m => m.id === layer.grout)!.color}" fill-rule="evenodd" d="${grouted.map(shapePath).join('')}"/>`);
    for (const [m, all] of Map.groupBy(own, p => p.material)) {
      if (plain) { out.push(`<path fill="${m.color}" fill-rule="evenodd" d="${all.map(p => shapePath(p.shape)).join('')}"/>`); continue; }
      for (const [step, same] of Map.groupBy(all, p => isGlaze(m) ? glazeStep(p.tile) : 0)) out.push(`<path fill="${isGlaze(m) ? castHex(m, step) : m.color}" fill-rule="evenodd" d="${same.map(p => shapePath(p.shape)).join('')}"/>`);
      for (const [color, on] of motifFills(m, all) ?? []) out.push(`<path fill="${color}" fill-rule="evenodd" d="${on.map(shapePath).join('')}"/>`);
      // The joint again as a hair line, which a color close to that of the tile would hide.
      out.push(`<path fill="none" stroke="#1d2224" stroke-opacity="0.4" stroke-width="0.12" vector-effect="non-scaling-stroke" d="${all.map(p => shapePath(p.shape)).join('')}"/>`);
    }
  }
  return out.length ? out.join('') : `<path fill="${s.color}" d="${path(s.outline)}"/>`;
}

// ---- The room from a corner above ----
type Eye = { right: Vec3; up: Vec3; ahead: Vec3 };
/** Looking down by this much, turned from square by that much: every wall that faces the eye, the floor and the top of a bench show. Our own choice. */
const DOWN = 32, ASIDE = 36;
function eyeAt(turn: number): Eye {
  const a = turn * Math.PI / 180, d = DOWN * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { right: [c, s, 0], up: [-s * Math.sin(d), c * Math.sin(d), Math.cos(d)], ahead: [-s * Math.cos(d), c * Math.cos(d), -Math.sin(d)] };
}
const seenBy = (eye: Eye, s: Surface): number => Math.max(0, -dot(faceOf(s), eye.ahead));
/** The place of a surface on the paper, for things drawn in its own millimetres (y down). */
function laid(eye: Eye, s: Surface): { matrix: string; at: (p: Point) => Point } {
  const o = toRoom(s, [0, 0]), x = less(toRoom(s, [1, 0]), o), y = less(toRoom(s, [0, 1]), o), num = (v: number) => (Math.abs(v) < 1e-7 ? 0 : v).toFixed(5);
  return { matrix: `matrix(${num(dot(x, eye.right))} ${num(-dot(x, eye.up))} ${num(-dot(y, eye.right))} ${num(dot(y, eye.up))} ${dot(o, eye.right).toFixed(2)} ${(-dot(o, eye.up)).toFixed(2)})`, at: p => { const q = toRoom(s, p); return [dot(q, eye.right), dot(q, eye.up)]; } };
}
/** From back to front. What lies wholly behind the plane of another face can only be hidden by it. */
function backToFront(eye: Eye, list: Sheet[]): Sheet[] {
  const faces = list.map(sheet => { const s = sheet.surface, pts = s.outline.map(p => toRoom(s, p)), at = laid(eye, s).at; return { sheet, pts, face: faceOf(s), box: bounds([s.outline.map(at)]), far: Math.max(...pts.map(p => dot(p, eye.ahead))) }; });
  type Face = typeof faces[number];
  const NEAR = 2, behind = (a: Face, b: Face) => a.pts.every(p => dot(less(p, b.pts[0]), b.face) < NEAR), apart = (a: Face, b: Face) => a.box.x1 <= b.box.x0 || b.box.x1 <= a.box.x0 || a.box.y1 <= b.box.y0 || b.box.y1 <= a.box.y0;
  const first = (a: Face, b: Face) => !apart(a, b) && behind(a, b) && !behind(b, a), left = [...faces], out: Sheet[] = [];
  while (left.length) {
    const free = left.filter(a => !left.some(b => b !== a && first(b, a))), next = (free.length ? free : left).reduce((a, b) => b.far > a.far ? b : a);
    out.push(next.sheet); left.splice(left.indexOf(next), 1);
  }
  return out;
}
/** Where to stand: first where the most tile faces the eye, then where the most of what was hidden from there does. One place when that shows it all. */
export function standpoints(list: Sheet[]): number[] {
  const walls = list.filter(s => Math.abs(s.surface.place.tiltDeg - 90) < 45), main = walls.toSorted((a, b) => ringArea(b.surface.outline) - ringArea(a.surface.outline))[0]?.surface.place.turnDeg ?? 0;
  const turns = [0, 90, 180, 270].flatMap(q => [main + q + ASIDE, main + q - ASIDE]), size = (turn: number, of: Sheet[]) => { const eye = eyeAt(turn); return of.reduce((sum, s) => sum + ringArea(s.surface.outline) * seenBy(eye, s.surface) * (Math.abs(s.surface.place.tiltDeg) < 45 ? 0.2 : 1), 0); };
  const best = (of: Sheet[]) => turns.reduce((a, b) => size(b, of) > size(a, of) * 1.001 ? b : a), one = best(list), hidden = list.filter(s => seenBy(eyeAt(one), s.surface) < 0.05 && !isCeiling(s.surface));
  return hidden.length ? [one, best(hidden)] : [one];
}
/** The surfaces that show from there. The inside of a niche goes with its wall and the top of a bench or curb with its sides: from behind, they would hang in the air. */
function inSight(job: Job, list: Sheet[], eye: Eye): Sheet[] {
  const { groups } = workGroups(job), of = (g: Group[]) => g.flatMap(x => groups.get(x) ?? []), all = meetings(job), faces = (s: Surface) => seenBy(eye, s) > 0.02, insides = of(['niches', 'ready-niches']), seats = of(['seats', 'ready-seats']), curbs = of(['curb']);
  const joined = (s: Surface, own: Surface[]) => all.flatMap(m => m.one.surface === s ? [m.other.surface] : m.other.surface === s ? [m.one.surface] : []).filter(t => own.includes(t) && upright(t));
  return list.filter(({ surface: s, layout }) => {
    if (!layout || !faces(s)) return false;
    if (insides.includes(s)) { const wall = list.find(w => w.surface.openings.some(o => o.type === 'niche' && insideOf(w.surface, o, all).includes(s.id))); return !wall || faces(wall.surface); }
    const own = [seats, curbs].find(g => g.includes(s)), sides = own && !upright(s) ? joined(s, own) : []; return !sides.length || sides.some(faces);
  });
}
export type Look = { /** mm on paper. */ room: [number, number]; /** What is on already, what goes on now; everything when not given. A part of a surface by its pieces. */ done?: (s: Surface) => boolean | ((p: Piece) => boolean); now?: (s: Surface) => boolean | ((p: Piece) => boolean); /** Numbers of the surfaces. */ tags?: boolean };
export function roomSvg(job: Job, list: Sheet[], turn: number, { room, done, now, tags }: Look): string {
  const eye = eyeAt(turn), own = inSight(job, list, eye), order = backToFront(eye, own); if (!order.length) return '';
  const b = bounds(order.map(({ surface: s }) => s.outline.map(laid(eye, s).at))), k = Math.max((b.x1 - b.x0) / (room[0] - 4), (b.y1 - b.y0) / (room[1] - 4)), out: string[] = [], late: string[] = [];
  for (const sheet of order) {
    const { surface: s } = sheet, { matrix } = laid(eye, s), shape = `<path d="${path(s.outline)}${s.openings.map(o => path(o.outline)).join('')}"`, small = sheet.layout!.layers.reduce((sum, l) => sum + l.pieces.length, 0) > (tags ? 2 * MANY : MANY);
    const on = done ? done(s) : true, fresh = now ? now(s) : false, body = (which: boolean | ((p: Piece) => boolean)) => which === false ? '' : tiled(job, sheet as { surface: Surface; layout: SurfaceLayout }, which === true ? undefined : which, small);
    out.push(`<g transform="${matrix}" data-face="${e(s.id)}">${shape} fill="#f6f7f6" fill-rule="evenodd" stroke="none"/>${body(on)}${fresh ? body(fresh) : ''}${shape} fill="none" stroke="${on || fresh || !done ? DARK : '#9aa5a8'}" stroke-width="${on || fresh || !done ? 0.9 : 0.6}" vector-effect="non-scaling-stroke"/></g>`);
    // Of a wall that gets some of its rows only those are marked.
    const area = typeof fresh === 'function' ? `<path d="${sheet.layout!.layers.flatMap(l => l.pieces).filter(fresh).map(p => shapePath(p.shape)).join('')}"` : shape;
    if (fresh) late.push(`<g transform="${matrix}">${area} fill="${NOW}" fill-opacity="0.16" fill-rule="evenodd" stroke="${NOW}" stroke-width="${typeof fresh === 'function' ? 0.9 : 2}" vector-effect="non-scaling-stroke"/></g>`);
  }
  if (tags) {
    // The numbers of small faces first: a large one has room to move aside.
    const taken: { x: number; y: number; r: number }[] = [], size = (s: Surface) => ringArea(s.outline) * seenBy(eye, s);
    for (const { surface: s, number } of order.toSorted((a, b) => size(a.surface) - size(b.surface))) {
      const { at } = laid(eye, s), q = bounds([s.outline]), holes = s.openings.map(o => o.outline), middle = spotOn({ outer: s.outline, holes }).at, small = size(s) < 160 * k * k, r = (small ? 2.1 : 3) * k, steps = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
      const spots = [middle, ...steps.flatMap(u => steps.map((v): Point => [q.x0 + (q.x1 - q.x0) * u, q.y0 + (q.y1 - q.y0) * v])).filter(p => contains([s.outline, ...holes], p)).sort((a, b) => Math.hypot(a[0] - middle[0], a[1] - middle[1]) - Math.hypot(b[0] - middle[0], b[1] - middle[1]))].map(at);
      const clear = ([x, y]: Point) => Math.min(...taken.map(t => Math.hypot(t.x - x, t.y - y) - t.r - r), 0), [x, y] = spots.find(p => clear(p) === 0) ?? spots.reduce((a, b) => clear(b) > clear(a) ? b : a); taken.push({ x, y, r });
      late.push(`<g data-tag="${number}" transform="translate(${n(x)} ${n(-y)})"><circle r="${n(r)}" fill="#fff" stroke="${DARK}" stroke-width="${n(0.3 * k)}"/><text font-size="${n(r * 1.22)}" font-weight="700" text-anchor="middle" dominant-baseline="central">${number}</text></g>`);
    }
  }
  const W = b.x1 - b.x0 + 4 * k, H = b.y1 - b.y0 + 4 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" data-room="" role="img" aria-label="The surfaces from a corner above" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - 2 * k)} ${n(-b.y1 - 2 * k)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}${late.join('')}</svg>`;
}

// ---- The walls unfolded ----
/** A wall narrower or lower than this (mm) is drawn with what it belongs to. */
const SMALL = 400;
const upright = (s: Surface) => Math.abs(s.place.tiltDeg - 90) < 1;
/** Walls that meet, from left to right as one turns round in the room. */
export function rounds(job: Job, list: Sheet[], all = meetings(job)): Sheet[][] {
  const { groups } = workGroups(job), small = new Set((['curb', 'niches', 'ready-niches', 'seats', 'ready-seats'] as Group[]).flatMap(g => groups.get(g) ?? [])), walls = list.filter(({ surface: s, layout }) => { const b = bounds([s.outline]); return layout?.layers.some(l => l.pieces.length) && upright(s) && !small.has(s) && Math.min(b.x1 - b.x0, b.y1 - b.y0) >= SMALL; });
  const next = new Map<Sheet, Sheet>(), of = (x: Side) => walls.find(w => w.surface === x.surface);
  for (const m of all) if (!m.one.opening && !m.other.opening) for (const [x, y] of [[m.one, m.other], [m.other, m.one]]) { const [a, b] = [of(x), of(y)]; if (a && b && x.inward[0] < -0.9 && y.inward[0] > 0.9 && !next.has(a) && ![...next.values()].includes(b)) next.set(a, b); }
  const out: Sheet[][] = [], seen = new Set<Sheet>(), follow = (from: Sheet) => { const row: Sheet[] = []; for (let w: Sheet | undefined = from; w && !seen.has(w); w = next.get(w)) { seen.add(w); row.push(w); } if (row.length) out.push(row); };
  for (const w of walls) if (![...next.values()].includes(w)) follow(w);
  for (const w of walls) follow(w); // a room all round begins with its first wall
  return out;
}
/** Each wall square on, side by side at one scale and at their true heights, with what stands before them or lies in them: the inside of a niche, the front of a bench. */
export function unfoldedHtml(job: Job, list: Sheet[], levels: Map<string, LevelLine>, all = meetings(job)): string {
  const { groups } = workGroups(job), seats = [...groups.get('seats') ?? [], ...groups.get('ready-seats') ?? []], insides = [...groups.get('niches') ?? [], ...groups.get('ready-niches') ?? []], u = job.units;
  return rounds(job, list, all).map(row => {
    const low = Math.min(...row.flatMap(w => w.surface.outline.map(p => toRoom(w.surface, p)[2]))), high = Math.max(...row.flatMap(w => w.surface.outline.map(p => toRoom(w.surface, p)[2]))), boxes = row.map(w => bounds([w.surface.outline]));
    const GAP = 9, GONE = [8, 4, 13, 11] /* left, right, over, under */, wide = boxes.reduce((sum, b) => sum + b.x1 - b.x0, 0), k = scaleFrom(Math.max(wide / (257 - GONE[0] - GONE[1] - GAP * (row.length - 1)), (high - low) / (177 - GONE[2] - GONE[3])), u), out: string[] = [];
    const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${n(x)}" y="${n(y)}" font-size="${n(size * k)}" ${more}>${e(words)}</text>`;
    let x = 0;
    row.forEach((w, i) => {
      const s = w.surface, b = boxes[i], o = toRoom(s, [0, 0]), ux = less(toRoom(s, [1, 0]), o), face = faceOf(s), lift = o[2] - low, width = b.x1 - b.x0, top = Math.max(...s.outline.map(p => p[1])) + lift;
      // Its own millimetres to those of the row: left edge at x, heights over the lowest point of the row.
      const place = (t: Surface) => { const q = less(toRoom(t, [0, 0]), o); return { dx: dot(q, ux), dy: q[2], out: dot(q, face) }; }, put = (dx: number, dy: number, body: string) => `<g transform="translate(${n(x - b.x0 + dx)} ${n(-(lift + dy))})">${body}</g>`;
      const others = list.filter(t => t.layout && (seats.includes(t.surface) || insides.includes(t.surface)) && dot(faceOf(t.surface), face) > 0.999).map(t => ({ t, ...place(t.surface) })).filter(({ t, dx, out: off }) => { const q = bounds([t.surface.outline]); return q.x0 + dx > b.x0 - 5 && q.x1 + dx < b.x1 + 5 && (off > 0 ? off < 1500 && seats.includes(t.surface) : off > -400 && insides.includes(t.surface)); }).sort((p, q) => p.out - q.out);
      const draw = (t: Sheet) => `${tiled(job, t as { surface: Surface; layout: SurfaceLayout })}<path fill="none" stroke="${DARK}" stroke-width="${n(0.3 * k)}" d="${path(t.surface.outline)}"/>`;
      out.push(...others.filter(p => p.out <= 0).map(p => put(p.dx, p.dy, draw(p.t))), put(0, 0, draw(w)), ...others.filter(p => p.out > 0).map(p => put(p.dx, p.dy, draw(p.t))));
      for (const h of s.openings) out.push(put(0, 0, `<path fill="${others.some(p => p.out <= 0) && h.type === 'niche' ? 'none' : '#fff'}" stroke="${DARK}" stroke-width="${n(0.35 * k)}" d="${path(h.outline)}"/>`));
      const level = levels.get(s.id); if (level) { const at = level.line.a.at[1] + lift; out.push(`<path data-level="" fill="none" stroke="${LEVEL}" stroke-width="${n(0.45 * k)}" stroke-dasharray="${n(5 * k)} ${n(k)} ${n(k)} ${n(k)}" d="M${n(x - (i ? GAP / 2 : 3) * k)} ${n(-at)}H${n(x + width + (i < row.length - 1 ? GAP / 2 : 3) * k)}"/>`); }
      // Name over it, its width under it, its height at its left.
      const y0 = Math.min(...s.outline.map(p => p[1])) + lift, dim = (d: string) => out.push(`<path fill="none" stroke="${SIZES}" stroke-width="${n(0.18 * k)}" d="${d}"/>`), t = 0.9 * k, under = 8 * k, name = Math.min(3.4, (width / k + GAP - 9) / s.name.length / 0.56);
      out.push(`<circle cx="${n(x + 2.8 * k)}" cy="${n(-(high - low) - 8 * k)}" r="${n(2.8 * k)}" fill="#fff" stroke="${DARK}" stroke-width="${n(0.3 * k)}"/>`, text(x + 2.8 * k, -(high - low) - 8 * k, 3.4, String(w.number), 'font-weight="700" text-anchor="middle" dominant-baseline="central"'), text(x + 7 * k, -(high - low) - 8 * k, name, s.name, 'font-weight="700" dominant-baseline="central"'));
      dim(`M${n(x)} ${n(under)}H${n(x + width)}M${n(x - t)} ${n(under + t)}L${n(x + t)} ${n(under - t)}M${n(x + width - t)} ${n(under + t)}L${n(x + width + t)} ${n(under - t)}M${n(x)} ${n(2 * k)}V${n(under + t)}M${n(x + width)} ${n(2 * k)}V${n(under + t)}`);
      out.push(text(x + width / 2, under, 2.6, short(width, u), `text-anchor="middle" dominant-baseline="central" fill="${SIZES}" stroke="#fff" stroke-width="${n(1.2 * k)}" paint-order="stroke"`));
      const side = x - 5 * k; dim(`M${n(side)} ${n(-y0)}V${n(-top)}M${n(side - t)} ${n(-y0 + t)}L${n(side + t)} ${n(-y0 - t)}M${n(side - t)} ${n(-top + t)}L${n(side + t)} ${n(-top - t)}`);
      out.push(text(side, -(y0 + top) / 2, 2.6, short(top - y0, u), `text-anchor="middle" dominant-baseline="central" fill="${SIZES}" stroke="#fff" stroke-width="${n(1.2 * k)}" paint-order="stroke" transform="rotate(-90 ${n(side)} ${n(-(y0 + top) / 2)})"`));
      x += width + GAP * k;
    });
    const W = x - GAP * k + (GONE[0] + GONE[1]) * k, H = high - low + (GONE[2] + GONE[3]) * k;
    return `<div data-unfolded="" class="keep"><svg xmlns="http://www.w3.org/2000/svg" class="surface" style="max-width: none" role="img" aria-label="${e(row.map(w => w.surface.name).join(', '))}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(-GONE[0] * k)} ${n(-(high - low) - GONE[2] * k)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>${scaleNote(k, u)}</div>`;
  }).join('');
}

// ---- The order of setting, step by step ----
type Step = { turns: Turn[]; name: string; note: string };
const GROUP_NAMES: Partial<Record<Group, string>> = { niches: 'Inside of the niche', 'ready-niches': 'Inside of the niche', seats: 'Bench', 'ready-seats': 'Bench', curb: 'Curb' };
/** Turns that follow each other and belong to one niche, bench or curb are one step. */
export function stepsOf(job: Job): Step[] {
  const { groups } = workGroups(job), of = (s: Surface) => (Object.keys(GROUP_NAMES) as Group[]).find(g => groups.get(g)?.includes(s)), out: (Step & { group?: Group })[] = [];
  for (const t of setOrder(job)) {
    const group = of(t.surface), last = out.at(-1);
    if (group && last?.group === group) { last.turns.push(t); continue; }
    // The lowest rows of two walls go on together.
    if (t.part === 'lowest' && last?.turns.every(x => x.part === 'lowest')) { last.turns.push(t); continue; }
    out.push({ turns: [t], group, name: group ? GROUP_NAMES[group]! : t.surface.name, note: t.part === 'upper' ? 'All but the lowest row, on a straight board fixed level.' : t.part === 'lowest' ? 'Cut down to the floor tile.' : '' });
  }
  return out.map(({ turns, name, note, group }) => ({ turns, note, name: turns[0].part === 'lowest' ? 'Lowest row of the walls' : group && turns.length === 1 && out.filter(x => x.group === group).length > 1 ? turns[0].surface.name : name }));
}
/** The pieces of the lowest row of a wall, or all others. */
function rowOf({ layout }: Sheet, lowest: boolean): (p: Piece) => boolean {
  const pieces = layout!.layers.flatMap(l => l.pieces), box = new Map(pieces.map(p => [p, bounds([p.shape.outer])])), low = Math.min(...[...box.values()].map(b => b.y0)), row = Math.min(...[...box.values()].filter(b => b.y0 < low + 25).map(b => b.y1));
  return p => box.get(p)!.y0 < row - 2 === lowest;
}
export function stepsHtml(job: Job, list: Sheet[]): string {
  const steps = stepsOf(job).filter(s => s.turns.some(t => list.some(x => x.surface === t.surface && x.layout))); if (steps.length < 2) return '';
  const views = standpoints(list), sheet = (s: Surface) => list.find(x => x.surface === s)!, across = steps.length > 8 ? 5 : 4, room: [number, number] = across === 5 ? [46, 43] : [58, 50], done = new Map<Surface, Turn['part'][]>();
  // The floor of the room outside would make the shower small in every picture.
  const outside = new Set(workGroups(job).groups.get('floors')?.filter(() => list.some(s => workGroups(job).groups.get('pan')?.includes(s.surface))));
  return `<div class="steps" style="grid-template-columns: repeat(${across}, 1fr)">${steps.map((step, i) => {
    const now = new Map(step.turns.map(t => [t.surface, t.part])), had = new Map([...done].map(([s, p]) => [s, [...p]])), show = [...now.keys()], near = list.filter(s => show.some(x => outside.has(x)) || !outside.has(s.surface));
    const turn = views.reduce((a, b) => { const sum = (v: number) => show.reduce((t, s) => t + seenBy(eyeAt(v), s) * ringArea(s.outline), 0); return sum(b) > sum(a) * 1.05 ? b : a; });
    const part = (s: Surface, p: Turn['part']) => p === 'all' ? true : rowOf(sheet(s), p === 'lowest');
    const svg = roomSvg(job, near, turn, { room, done: s => { const p = had.get(s); return !p ? false : p.includes('all') || p.length > 1 ? true : part(s, p[0]); }, now: s => now.has(s) ? part(s, now.get(s)!) : false });
    for (const [s, p] of now) done.set(s, [...done.get(s) ?? [], p]);
    return `<div class="step"><div class="pic" style="height: ${room[1] + 1}mm">${svg}</div><p><b class="num">${i + 1}</b> <b>${e(step.name)}</b> <span class="soft">${step.turns.map(t => sheet(t.surface)?.number).filter(Boolean).join(', ')}</span>${step.note ? `<br><span>${e(step.note)}</span>` : ''}</p></div>`;
  }).join('')}</div>`;
}

// ---- Build-up and corners, cut through ----
const nameOf = (m: Material | undefined) => m ? m.name.split(', ').slice(0, m.type === 'strip' ? 1 : 2).join(', ') : '';
/** What a surface is made of from the back to the face. `thick` is null where the job does not say it. */
function layersOf(job: Job, s: Surface): { what: string; thick: number | null; fill: string }[] {
  const layer = job.layers.find(l => l.surface === s.id)!, find = (id: string | null) => job.materials.find(m => m.id === id), tile = cutFrom(layer).map(find).filter(m => m !== undefined).toSorted((a, b) => b.thickness - a.thickness)[0], mat = find(s.waterproofing), WOOD = '#e6cfa6', BOARD = '#e8743b';
  const behind = (s.substrate ? s.substrate.split(', then ') : []).filter(t => !mat || !mat.name.startsWith(t)).map((t, i) => { const part = job.parts.find(p => p.name.startsWith(t) && !/^[-\w]/.test(p.name.slice(t.length))), said = part && /(\d+\/\d+) in thick/.exec(part.name)?.[1].split('/').map(Number); return { what: t, thick: said ? said[0] / said[1] * 25.4 : null, fill: i || !/stud|plywood|OSB/i.test(t) ? BOARD : WOOD }; });
  return [...behind, ...mat ? [{ what: mat.name.split(', ')[0], thick: mat.thickness || null, fill: '#f0a63c' }] : [], { what: layer.mortar ? nameOf(find(layer.mortar)) : 'Mortar', thick: layer.bed, fill: '#b9bfc0' }, { what: nameOf(tile), thick: tile?.thickness ?? null, fill: tile?.color ?? '#ddd' }];
}
/** Strips of the layers, at 1:1 where their thickness is known. */
function buildUps(job: Job, list: Sheet[]): string {
  const by = Map.groupBy(list.filter(s => s.layout), s => JSON.stringify(layersOf(job, s.surface).map(l => [l.what, l.thick]))), len = (v: number) => formatLength(v, job.units);
  return [...by.values()].map(on => {
    const layers = layersOf(job, on[0].surface), high = layers.map(l => l.thick ?? 8), H = high.reduce((a, b) => a + b, 0), slot = 4.6, W = 82, tall = Math.max(H, layers.length * slot) + 2; let y = 1 + (tall - 2 - H) / 2; const out: string[] = [];
    // Tile at the top, what it stands on below; the names stand in rows beside it.
    [...layers].reverse().forEach((l, i) => {
      const h = l.thick ?? 8, mid = y + h / 2, row = 1 + (tall - 2) * (i + 0.5) / layers.length;
      out.push(`<rect x="1" y="${n(y)}" width="22" height="${n(h)}" fill="${l.fill}" stroke="${DARK}" stroke-width=".2"/>${l.thick === null ? `<path d="M22 ${n(mid - 1.4)}l2 .9l-2 1l2 .9" fill="none" stroke="${DARK}" stroke-width=".25"/>` : ''}<path d="M23.2 ${n(mid)}H25L27 ${n(row)}H28.4" fill="none" stroke="${DARK}" stroke-width=".18"/><text x="29" y="${n(row)}" font-size="2.7" dominant-baseline="central">${l.thick === null ? '' : `<tspan font-weight="700">${e(len(l.thick))}</tspan> `}<tspan>${e(l.what)}</tspan></text>`); y += h;
    });
    return `<div class="detail" data-build-up=""><svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${n(tall)}mm" viewBox="0 0 ${W} ${n(tall)}" font-family="Arial, sans-serif">${out.join('')}</svg><p>Surfaces <b>${numbersOf(on.map(s => s.number))}</b></p></div>`;
  }).join('');
}
/** 1, 2, 3 and 6 as “1–3, 6”. */
export function numbersOf(all: number[]): string {
  const list = [...new Set(all)].sort((a, b) => a - b), out: string[] = [];
  for (let i = 0; i < list.length;) { let j = i; while (list[j + 1] === list[j] + 1) j++; out.push(j - i > 1 ? `${list[i]}–${list[j]}` : list.slice(i, j + 1).join(', ')); i = j + 1; }
  return out.join(', ');
}
/** mm on paper for one of the real thing in the corners: half size. */
const HALF = 0.5;
type End = { kind: 'inside' | 'over' | 'miter'; first: Side; then: Side; tiles: [Material, Material]; beds: [number, number]; gap: number; shows: number; strips: string; sealant: string };
function endsOf(job: Job, all: Meeting[]): End[] {
  const layer = (x: Side) => job.layers.find(l => l.surface === x.surface.id && l.type === 'field'), find = (id: string | null) => job.materials.find(m => m.id === id), tile = (x: Side) => find(layer(x)!.type === 'field' ? cutFrom(layer(x)!)[0] : null)!, out: End[] = [];
  const add = (kind: End['kind'], first: Side, then: Side) => {
    if (!layer(first) || !layer(then)) return;
    const [a, b] = [edgeAt(first), edgeAt(then)], l = layer(then)!, laps = a.laps, strips = (e: typeof a) => e.strips.map(id => find(id)!).filter(m => !/band/i.test(m.name)).map(m => m.name);
    out.push({ kind, first, then, tiles: [tile(first), tile(then)], beds: [layer(first)!.bed, l.bed], gap: Math.max(l.edgeJoint || l.joint, 1), shows: typeof laps === 'number' ? laps : 0, strips: kind === 'inside' ? '' : [...strips(a), ...strips(b)][0] ?? '', sealant: nameOf(find(a.sealant) ?? find(b.sealant)) });
  };
  for (const c of corners(job, all)) if (edgeAt(c.one).against && !edgeAt(c.other).against) add('inside', c.other, c.one);
  for (const c of outsides(job, all)) if (c.square && endOf(c) === 'over') add('over', c.one, c.other); else if (c.square && endOf(c) === 'miter' && c.one.surface.id < c.other.surface.id) add('miter', c.one, c.other);
  return out;
}
function cornerSvg(x: End): string {
  const L = 56, B = 12.7, out: string[] = [], box = (x0: number, y0: number, x1: number, y1: number, fill: string, more = '') => `<path fill="${fill}" stroke="${DARK}" stroke-width=".35" ${more} d="M${n(x0)} ${n(-y0)}H${n(x1)}V${n(-y1)}H${n(x0)}Z"/>`, [a, b] = x.tiles, [ba, bb] = x.beds, [fa, fb] = [ba + a.thickness, bb + b.thickness], BOARD = '#efe3cf', BED = '#b9bfc0', num = (px: number, py: number, t: string) => `<text x="${n(px)}" y="${n(-py)}" font-size="5.4" font-weight="700" text-anchor="middle" dominant-baseline="central">${t}</text>`;
  if (x.kind === 'inside') { // the first runs up behind, the second stops against it
    out.push(box(-B, -B, 0, L, BOARD), box(0, -B, L, 0, BOARD), box(0, 0, ba, L, BED), box(fa + x.gap, 0, L, bb, BED), box(ba, 0.5, fa, L, a.color), box(fa + x.gap, bb, L, fb, b.color));
    out.push(`<path data-sealant="" fill="#3b7fc4" d="M${n(fa)} ${n(-bb)}h${n(x.gap)}V${n(-fb)}h${n(-x.gap)}Z"/>`, num(fa + 7, L * 0.72, 'A'), num(L * 0.72, fb + 6, 'B'));
    return frame(out, -B, -B, L, L);
  }
  out.push(`<path fill="${BOARD}" stroke="${DARK}" stroke-width=".35" d="M${-L} 0H0V${L}H${-B}V${B}H${-L}Z"/>`);
  if (x.kind === 'miter') {
    const c: Point = [fb, fa]; out.push(box(-L, 0, 0, ba, BED), box(0, -L, bb, 0, BED), `<path fill="${a.color}" stroke="${DARK}" stroke-width=".35" d="${path([[-L, ba], [c[0] - a.thickness - 1, ba], [c[0] - 1, c[1]], [-L, fa]])}"/>`, `<path fill="${b.color}" stroke="${DARK}" stroke-width=".35" d="${path([[bb, -L], [fb, -L], [fb, c[1] - 1], [bb, c[1] - b.thickness - 1]])}"/>`);
  } else { // A laps over and ends flush with the face of B, with a trim where there is one
    const end = fb - x.shows;
    out.push(box(-L, 0, Math.min(end, 0), ba, BED), box(0, -L, bb, Math.min(0, 0), BED), box(-L, ba, end, fa, a.color), box(bb, -L, fb, ba - 1, b.color));
    if (x.strips) out.push(`<path data-strip="" fill="none" stroke="#3f8f4f" stroke-width="1.6" d="M${n(end - 16)} ${n(-(ba - 0.8))}H${n(fb - 0.8)}V${n(-(fa - 0.8))}H${n(end - 0.5)}"/>`);
  }
  out.push(num(-L * 0.7, fa + 6, 'A'), num(fb + 6, -L * 0.7, 'B'));
  return frame(out, -L, -L, 26, 26);
}
const frame = (out: string[], x0: number, y0: number, x1: number, y1: number) => { const p = 3, W = x1 - x0 + 2 * p, H = y1 - y0 + 2 * p; return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W * HALF)}mm" height="${n(H * HALF)}mm" viewBox="${n(x0 - p)} ${n(-y1 - p)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`; };
/** How the tile is built up, and every kind of corner once, with the numbers of the surfaces where it is so. */
export function detailsHtml(job: Job, list: Sheet[], all = meetings(job)): string {
  const number = (x: Side) => list.find(s => s.surface === x.surface)?.number, len = (v: number) => formatLength(v, job.units), own = endsOf(job, all).filter(x => number(x.first) && number(x.then));
  const kinds = [...Map.groupBy(own, x => [x.kind, x.strips, x.sealant, x.kind === 'inside' ? '' : x.shows, x.gap].join('|')).values()];
  const corner = kinds.map(on => {
    const x = on[0], where = [...new Set(on.map(c => `${number(c.first)}–${number(c.then)}`))].join(', ');
    return `<div class="detail" data-corner="${x.kind}">${cornerSvg(x)}<p><b>${x.kind === 'inside' ? 'Inside corner' : x.kind === 'miter' ? 'Mitered corner' : 'Outside corner'}</b><br>${x.kind === 'inside' ? 'A runs behind, B stops against it' : x.kind === 'miter' ? 'Both bevelled at the back' : 'A laps over the end of B'}<br>${x.strips ? `<span class="green">${e(x.strips)}</span>` : x.sealant ? `<span class="blue">${e(x.sealant)}, ${len(x.gap)}, no grout</span>` : x.kind === 'over' ? 'The end of A shows: finished edge' : ''}<br><span class="soft">A–B: ${where}</span></p></div>`;
  }).join('');
  return `<h3>Layers, face up <small>a broken line: no thickness given</small></h3><div class="details">${buildUps(job, list)}</div>${corner ? `<h3>Corners, cut through</h3><div class="details corners">${corner}</div>` : ''}`;
}

/** Whether a material is something the eye sees at the end of the tile. */
export const isTrim = (m: Material): boolean => m.type === 'strip' && !isTile(m) && !/band/i.test(m.name);
