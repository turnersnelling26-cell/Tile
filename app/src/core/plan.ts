// Takes rooms off an architect's or builder's floor plan: reads its scale and labels, and turns outlines traced on the sheet into ordinary surfaces of the job.
//
// A sheet is measured in its own units, x to the right and y DOWN, as it lies on the screen: points (1/72 in) of a PDF, pixels of a picture. `mm` is how much of
// the real house one such unit is. The job has y up; `planSurfaces` turns it over.
import { newDoorway, putDoor } from './doorways.ts';
import { bounds, crossesItself, ringArea, signedArea, simplify, type Point, type Ring } from './geometry.ts';
import { newId, type Job, type Surface } from './job.ts';
import { sidesOf } from './sides.ts';
import { wallsRound } from './spaces.ts';
import { newOpening, newSurface } from './starter.ts';
import { toRoom } from './surface.ts';
import { inches, parseLength, tidy, type Units } from './units.ts';

/** `x`, `y` is the lower left of the word, `h` its height. */
export type PlanWord = { x: number; y: number; w: number; h: number; s: string };
export type Line = readonly [x0: number, y0: number, x1: number, y1: number];
/** One sheet as it was read (server/readers/plan.ts). `dots` is how many pixels of its picture one unit is. `paper`: a unit is a point of real paper, so a printed scale means something. */
export type Sheet = { page: number; pages: number; width: number; height: number; dots: number; paper: boolean; words: PlanWord[]; lines: Line[] };

// ---- Scale ----
/** A scale as the sheet prints it. `mm`: millimetres of the house in a point of paper. */
export type PrintedScale = { words: string; mm: number; times: number };
const POINT = 25.4 / 72, plainMarks = (s: string) => s.replace(/[′’‘]/g, "'").replace(/[″”“]/g, '"').replace(/''/g, '"').replace(/\s+/g, ' ');
const FRACTION = String.raw`(?:\d+[ -])?\d+\s*/\s*\d+|\d*\.\d+|\d+`, ofFraction = (t: string) => { const m = /^(?:(\d+)[ -])?(\d+)\s*\/\s*(\d+)$/.exec(t.trim()); return m ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : Number(t); };
/** The scales a contractor meets, for a sheet that does not say its own. */
export const USUAL_SCALES: readonly (readonly [words: string, mm: number])[] = [...([['1/8" = 1\'', 96], ['3/16" = 1\'', 64], ['1/4" = 1\'', 48], ['3/8" = 1\'', 32], ['1/2" = 1\'', 24], ['3/4" = 1\'', 16], ['1" = 1\'', 12], ['1:20', 20], ['1:50', 50], ['1:100', 100]] as const)].map(([w, n]) => [w, n * POINT]);

/** Words that stand on one line and nearly touch, as one text: drawing programs often write a line in pieces. */
export function planTexts(words: PlanWord[]): PlanWord[] {
  const out: PlanWord[] = [];
  for (const w of [...words].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const to = out.findLast(o => Math.abs(o.y - w.y) < o.h * 0.35 && w.x - (o.x + o.w) < o.h * 0.9 && w.x - (o.x + o.w) > -o.h * 0.4);
    if (to) { to.s += `${w.x - (to.x + to.w) > to.h * 0.12 ? ' ' : ''}${w.s}`; to.w = Math.max(to.w, w.x + w.w - to.x); } else out.push({ ...w });
  }
  return out;
}
export function printedScales(sheet: Pick<Sheet, 'paper' | 'words'>): PrintedScale[] {
  if (!sheet.paper) return [];
  const found: (PrintedScale & { n: number })[] = [], add = (words: string, times: number) => {
    if (!(times >= 1 && times <= 1000)) return;
    const had = found.find(f => Math.abs(f.times / times - 1) < 1e-6);
    if (had) had.n++; else found.push({ words, times, mm: times * POINT, n: 1 });
  };
  for (const { s } of planTexts(sheet.words)) {
    const t = plainMarks(s);
    for (const m of t.matchAll(new RegExp(String.raw`(${FRACTION})\s*(?:"|in(?:ch(?:es)?)?\.?)\s*=\s*(\d+)\s*(?:'|ft\.?|foot|feet)(?:\s*-?\s*(\d+)\s*")?`, 'gi'))) add(m[0].trim(), (Number(m[2]) * 12 + Number(m[3] ?? 0)) / ofFraction(m[1]));
    // “1:50” by itself or after the word scale; a slope or a time of day is neither.
    const ratio = /^(?:scale:?\s*)?1\s*:\s*(\d{1,4})$/i.exec(t.trim()) ?? /scale:?\s*1\s*:\s*(\d{1,4})\b/i.exec(t);
    if (ratio && Number(ratio[1]) >= 5) add(`1:${ratio[1]}`, Number(ratio[1]));
  }
  return found.sort((a, b) => b.n - a.n).map(({ n: _, ...f }) => f);
}
export const scaleBetween = (a: Point, b: Point, mm: number): number => mm / Math.hypot(b[0] - a[0], b[1] - a[1]);

// ---- Labels ----
/** A room as the sheet names it. `size` is the one printed under the name, as it stands there: across and up the sheet (mm). */
export type RoomLabel = { name: string; at: Point; size: [number, number] | null; sizeWords: string };
const SIZE = /^\s*(.+?)\s*[x×]\s*(.+?)\s*$/i;
/** Reads “5'-0" x 8'-0"” or “3.20 x 4.10 m”; null when it is not a size of a room. */
export function printedSize(text: string, units: Units): [number, number] | null {
  const m = SIZE.exec(plainMarks(text)); if (!m) return null;
  const last = /(mm|cm|m)\s*$/i.exec(m[2])?.[1], one = (t: string) => {
    if (!/\d/.test(t) || !/^[\d\s.\-/'"mc]+$/i.test(t)) return null;
    const own = /['"m]/i.test(t) ? t : last ? `${t} ${last}` : /\./.test(t) && units === 'mm' ? `${t} m` : t;
    return parseLength(own.replace(/'\s*-\s*/g, "' "), /['"m]/i.test(own) ? units : units === 'in' ? 'in' : 'mm');
  };
  const a = one(m[1]), b = one(m[2]);
  // Bare numbers in inches would be tile, not a room.
  return a !== null && b !== null && a >= 500 && b >= 500 && a < 60000 && b < 60000 ? [a, b] : null;
}
const ROOM = /\b(bath|ba|powder|pwdr|w\.?c|toilet|shower|kitchen|kit|pantry|laundry|utility|mud|entry|foyer|hall|vestibule|porch|patio|lanai|sun|living|dining|family|great|breakfast|nook|bed|bedroom|bdrm|closet|clo|w\.?i\.?c|office|den|study|garage|storage|stair|lobby|kitchenette|sauna|spa|game|media|master|primary|guest|\w*room|rm)\b/i;
export function roomLabels(sheet: Pick<Sheet, 'words'>, units: Units): RoomLabel[] {
  const texts = planTexts(sheet.words), sized = texts.flatMap(t => { const size = printedSize(t.s, units); return size ? [{ t, size }] : []; }), used = new Set<PlanWord>(), out: RoomLabel[] = [];
  const mid = (t: PlanWord) => t.x + t.w / 2, title = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s/.])([a-z])/g, (_, a, b) => a + b.toUpperCase());
  for (const t of texts) {
    if (used.has(t) || !/[a-z]{2}/i.test(t.s) || t.s.length > 28 || /[:="]|scale|plan|sheet|note/i.test(t.s)) continue;
    const under = sized.filter(z => !used.has(z.t) && z.t.y > t.y && z.t.y - t.y < Math.max(t.h, z.t.h) * 3.2 && Math.abs(mid(z.t) - mid(t)) < Math.max(t.w, z.t.w) * 0.6).sort((a, b) => a.t.y - b.t.y)[0];
    // A name in two lines: MASTER / BATH.
    const more = texts.find(o => o !== t && !used.has(o) && o !== under?.t && /^[a-z0-9 .#]+$/i.test(o.s) && ROOM.test(o.s) && o.y > t.y && o.y - t.y < t.h * 1.8 && Math.abs(o.h - t.h) < t.h * 0.2 && Math.abs(mid(o) - mid(t)) < Math.max(o.w, t.w) * 0.4);
    if (!under && !ROOM.test(t.s)) continue;
    used.add(t); if (under) used.add(under.t); if (more) used.add(more);
    out.push({ name: title(more ? `${t.s} ${more.s}` : t.s), at: [mid(t), (more ?? t).y - t.h / 2], size: under?.size ?? null, sizeWords: under ? plainMarks(under.t.s).trim() : '' });
  }
  return out;
}

// ---- Rooms ----
/** A room or area taken off the sheet, in the units of the sheet. */
export type PlanRoom = { name: string; page: number; outline: Ring; /** Parts of its floor that get no tile, such as an island. */ leave: Ring[]; /** Ways through its walls, each from one side to the other. */ doors: [Point, Point][];
  /** Whether tile goes on the wall along each side of the outline, and how high (mm). */ walls: boolean[]; height: number; /** Off the sheet: the size printed for it. */ size: [number, number] | null; sizeWords: string };
export const newPlanRoom = (name: string, page: number, outline: Ring, units: Units, more: Partial<PlanRoom> = {}): PlanRoom =>
  ({ name, page, outline, leave: [], doors: [], walls: outline.map(() => false), height: units === 'in' ? inches(48) : 1200, size: null, sizeWords: '', ...more });
export const roomArea = (r: PlanRoom, mm: number): number => Math.max(0, ringArea(r.outline) - r.leave.reduce((n, l) => n + ringArea(l), 0)) * mm * mm;
export const roomSize = (r: PlanRoom, mm: number): [number, number] => { const b = bounds([r.outline]); return [(b.x1 - b.x0) * mm, (b.y1 - b.y0) * mm]; };
/** How far (0.02 is 2%) the outline is from the size the sheet prints, whichever way round it is written; null when none is printed. The larger side that is off counts. */
export function offPrinted(r: PlanRoom, mm: number): number | null {
  if (!r.size) return null;
  const [w, h] = roomSize(r, mm), far = (a: number, b: number) => Math.max(Math.abs(w / a - 1), Math.abs(h / b - 1));
  return Math.min(far(r.size[0], r.size[1]), far(r.size[1], r.size[0]));
}
/** Off by more than this (0.02) is said. Plans print sizes to the inch, and some between the studs. */
export const PRINTED_WITHIN = 0.02;
const near = (p: Point, a: Point, b: Point): { off: number; t: number } => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return { t, off: Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) }; };
/** The side of an outline that a point is nearest to. */
export function sideAt(ring: Ring, p: Point): { side: number; off: number; t: number } { return ring.map((a, side) => ({ side, ...near(p, a, ring[(side + 1) % ring.length]) })).reduce((x, y) => y.off < x.off ? y : x); }

/** Height of a way through a wall, a common one to start from: a plan does not print it. */
export const DOOR_HEIGHT = (units: Units) => units === 'in' ? inches(80) : 2030;
export type PlanMade = { surfaces: Surface[]; problems: string[]; notes: string[] };
/** The rooms as surfaces, where they are to each other on their sheet. Sheets go side by side. `scales`: millimetres in a unit, by page. */
export function planSurfaces(rooms: PlanRoom[], scales: Record<number, number>, job: Job, start = { x: 0, y: 0 }): PlanMade {
  const surfaces: Surface[] = [], problems: string[] = [], notes = new Set<string>(), taken = job.surfaces.map(s => s.id);
  let left = start.x;
  for (const page of [...new Set(rooms.map(r => r.page))].sort((a, b) => a - b)) {
    const mm = scales[page], mine = rooms.filter(r => r.page === page); if (!mm) { problems.push(`Page ${page} has no scale yet.`); continue; }
    const all = bounds(mine.map(r => r.outline));
    for (const r of mine) {
      if (r.outline.length < 3 || crossesItself(r.outline)) { problems.push(`${r.name}: its outline crosses itself.`); continue; }
      const b = bounds([r.outline]), flip = signedArea(r.outline) > 0; // y points down on a sheet, so what looks anticlockwise there has a negative area
      const at = ([x, y]: Point): Point => [tidy(Math.round((x - b.x0) * mm * 100) / 100), tidy(Math.round((b.y1 - y) * mm * 100) / 100)], turned = <T,>(list: T[]) => flip ? [...list].reverse() : list;
      const id = newId(r.name, taken); taken.push(id);
      const floor: Surface = { ...newSurface(id, r.name, 'floor', 1, 1), outline: turned(r.outline).map(at), place: { x: tidy(left + (b.x0 - all.x0) * mm), y: tidy(start.y + (all.y1 - b.y1) * mm), z: 0, turnDeg: 0, tiltDeg: 0 } };
      r.leave.forEach((l, i) => { const name = r.leave.length > 1 ? `Left out ${i + 1}` : 'Left out'; floor.openings.push({ ...newOpening(newId(name, floor.openings.map(o => o.id)), name, 'obstacle', 0, 0, 1, 1), outline: (signedArea(l) > 0 ? [...l].reverse() : l).map(at) }); });
      // The ways through its walls are doorways of the floor; what lies past them the plan does not say.
      let ways = floor;
      r.doors.forEach(([a, z], i) => {
        const [p, q] = [at(a), at(z)], width = tidy(Math.hypot(q[0] - p[0], q[1] - p[1])), mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], { side, off, t } = sideAt(floor.outline, mid), x = sidesOf(ways).find(y => !y.opening && y.side === side);
        if (x && width > 1 && width < x.length && off < 300) ways = putDoor(ways, null, { side, door: newDoorway(ways, x, job.units, { name: r.doors.length > 1 ? `Door ${i + 1}` : 'Door', from: tidy(Math.min(x.length - width, Math.max(0, t * x.length - width / 2))), width }) });
      });
      floor.edges = ways.edges;
      surfaces.push(floor);
      if (!r.walls.some(Boolean)) continue;
      const n = r.outline.length, blank = { ...job, surfaces: [floor], layers: [] }, sideOf = (i: number) => flip ? (2 * n - 2 - i) % n : i;
      // Walls come one for each side of the floor, in its order.
      const walls = wallsRound(blank, floor, r.height);
      floor.outline.forEach((p, i) => {
        if (!r.walls[sideOf(i)]) return;
        const q = floor.outline[(i + 1) % n], [px, py] = toRoom(floor, p), [qx, qy] = toRoom(floor, q), wall = walls.find(w => { const [x, y] = [w.place.x, w.place.y], b = toRoom(w, [Math.hypot(qx - px, qy - py), 0]); return Math.hypot(x - qx, y - qy) < 0.1 && Math.hypot(b[0] - px, b[1] - py) < 0.1; });
        if (!wall) return;
        const id = newId(wall.name, taken), long = Math.hypot(qx - px, qy - py); taken.push(id);
        const made: Surface = { ...wall, id }, high = Math.min(DOOR_HEIGHT(job.units), r.height);
        r.doors.forEach(([a, z]) => {
          const s = sideAt(r.outline, [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]); if (s.side !== sideOf(i)) return;
          // Seen from inside the room, the wall runs from the end of the side to its start.
          const along = (v: Point) => { const [x, y] = toRoom(floor, at(v)); return ((x - qx) * (px - qx) + (y - qy) * (py - qy)) / long; }, [from, to] = [along(a), along(z)].sort((x, y) => x - y).map(v => Math.min(long, Math.max(0, v)));
          if (to - from < 50) return;
          const name = made.openings.length ? `Door ${made.openings.length + 1}` : 'Door';
          made.openings = [...made.openings, newOpening(newId(name, made.openings.map(o => o.id)), name, 'door', tidy(from), 0, tidy(to - from), high)];
          if (r.height > high) notes.add('A plan does not print how high doors are: 80 in (2030 mm) was taken.');
        });
        surfaces.push(made);
      });
      notes.add('Windows are not taken off the plan. Add them to the tiled walls afterwards.');
    }
    left += (all.x1 - all.x0) * mm + 2000;
  }
  if (surfaces.length) notes.add('These sizes come from a drawing, not from the site. Measure the rooms before you cut or order.');
  return { surfaces, problems, notes: [...notes] };
}

// ---- Snapping ----
/** Where a corner goes that is set at `p`: a corner of the drawing within `reach`, or else onto its lines, or else level or upright from the point before. */
export function snapPlan(p: Point, lines: readonly Line[], reach: number, last?: Point): { at: Point; to: 'corner' | 'line' | 'straight' | null } {
  let best: Point | null = null, off = reach;
  const try_ = (q: Point, by = 1) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) * by; if (d < off) { off = d; best = q; } }, level: Line[] = [], upright: Line[] = [], close: Line[] = [];
  for (const l of lines) {
    if (p[0] < Math.min(l[0], l[2]) - reach || p[0] > Math.max(l[0], l[2]) + reach || p[1] < Math.min(l[1], l[3]) - reach || p[1] > Math.max(l[1], l[3]) + reach) continue;
    if (near(p, [l[0], l[1]], [l[2], l[3]]).off > reach) continue;
    close.push(l); try_([l[0], l[1]]); try_([l[2], l[3]]);
    if (Math.abs(l[1] - l[3]) < 0.02) level.push(l); else if (Math.abs(l[0] - l[2]) < 0.02) upright.push(l);
  }
  for (const h of level) for (const v of upright) try_([v[0], h[1]]);
  if (best) return { at: best, to: 'corner' };
  const pull = (d: number) => last && Math.abs(p[d] - last[d]) < reach ? last[d] : null, x = pull(0), y = pull(1);
  const h = level.sort((a, b) => Math.abs(a[1] - p[1]) - Math.abs(b[1] - p[1]))[0], v = upright.sort((a, b) => Math.abs(a[0] - p[0]) - Math.abs(b[0] - p[0]))[0];
  if (h || v) return { at: [v ? v[0] : x ?? p[0], h ? h[1] : y ?? p[1]], to: 'line' };
  const slant = close[0];
  if (slant) { const { t } = near(p, [slant[0], slant[1]], [slant[2], slant[3]]); return { at: [slant[0] + t * (slant[2] - slant[0]), slant[1] + t * (slant[3] - slant[1])], to: 'line' }; }
  return x !== null || y !== null ? { at: [x ?? p[0], y ?? p[1]], to: 'straight' } : { at: p, to: null };
}

// ---- Finding a room ----
/** `gray`: 0 black to 255 white, row by row. */
export type Raster = { width: number; height: number; gray: Uint8Array | Uint8ClampedArray };
export type FoundRoom = { outline: Ring; /** Closed shapes in the middle of it, such as an island. */ inside: Ring[]; doors: [Point, Point][] };
/** Real sizes (mm) it goes by, all our own judgment of how plans are drawn. */
const LOOK = { reach: [5500, 13000], wall: [60, 360], stub: 40, leaf: [540, 1130], slit: 70, jog: 55, least: 0.4e6, most: 300e6, island: 0.25e6 } as const;

/** Finds the room round a point of the picture, by its walls. Long level and upright lines count as walls; a door is closed where its swing is drawn or where a wall goes on behind a gap. Text, fittings
 *  and door leaves are looked past. Null when the point is not closed in. Everything is in pixels; `mm` is the size of one. Walls at a slant are not found.
 *  With the size the sheet prints for it (mm), the outline that comes closest to that is taken. */
export function findRoom(r: Raster, at: Point, mm: number, size: readonly [number, number] | null = null): FoundRoom | null {
  // First only what is surely a wall, and openings as wide as a door; then shorter walls, and wider openings.
  let best: FoundRoom | null = null, off = Infinity;
  // Most rooms lie within a few steps of the point, and a small part of the sheet is quick to look through.
  for (const reach of LOOK.reach) { if (best) break; for (const [run, open] of [[600, 1250], [300, 1250], [600, 2000], [300, 2000], [300, 3000]]) {
    const found = tryRoom(r, at, mm, run / mm, open / mm, reach / mm); if (!found) continue;
    if (!size) return found;
    const b = bounds([found.outline]), sides = [(b.x1 - b.x0) * mm, (b.y1 - b.y0) * mm], by = Math.min(...[size, [size[1], size[0]]].map(z => Math.max(Math.abs(sides[0] / z[0] - 1), Math.abs(sides[1] / z[1] - 1))));
    if (by < off - 0.03) { best = found; off = by; } if (by < PRINTED_WITHIN) return best;
  } }
  return best;
}
function tryRoom(r: Raster, at: Point, mm: number, minRun: number, open: number, far: number): FoundRoom | null {
  const X0 = Math.max(0, Math.floor(at[0] - far)), Y0 = Math.max(0, Math.floor(at[1] - far)), w = Math.min(r.width, Math.ceil(at[0] + far)) - X0, h = Math.min(r.height, Math.ceil(at[1] + far)) - Y0, px = (v: number) => v / mm;
  if (w < 8 || h < 8 || at[0] < X0 || at[1] < Y0 || at[0] >= X0 + w || at[1] >= Y0 + h) return null;
  const tone = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = 0, i = (y + Y0) * r.width + X0; x < w; x++, i++) tone[r.gray[i]]++;
  let paper = 255; for (let n = 0; paper > 0; paper--) { n += tone[paper]; if (n > w * h * 0.1) break; }
  const ink = paper * 0.62, dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0, i = (y + Y0) * r.width + X0, o = y * w; x < w; x++, i++, o++) dark[o] = r.gray[i] < ink ? 1 : 0;

  // The same work is done along rows and along columns: `is(k, a)` is the pixel `a` along line `k`.
  type Way = { n: number; long: number; i: (k: number, a: number) => number };
  const ways: Way[] = [{ n: h, long: w, i: (k, a) => k * w + a }, { n: w, long: h, i: (k, a) => a * w + k }];
  const runs = ways.map(({ n, long, i }) => Array.from({ length: n }, (_, k) => { const out: [number, number][] = []; for (let a = 0; a < long; a++) if (dark[i(k, a)]) { const from = a; while (a < long && (dark[i(k, a)] || a + 1 < long && dark[i(k, a + 1)])) a++; out.push([from, a]); } return out; }));
  const block = Math.max(3, Math.floor(px(LOOK.wall[0]))), thick = grown(shrunk(dark, w, h, block), w, h, block), extra = new Uint8Array(w * h), doors: [Point, Point][] = [];
  // A thin line counts by its own length, without the filled wall it runs into: the tank of a toilet is not a wall.
  const solid = [new Uint8Array(w * h), new Uint8Array(w * h)];
  ways.forEach(({ i }, d) => runs[d].forEach((list, k) => list.forEach(([a, b]) => {
    if (b - a >= minRun) for (let x = a; x < b;) { const from = x, full = thick[i(k, x)]; while (x < b && thick[i(k, x)] === full) x++; if (full || x - from >= minRun) for (let y = from; y < x; y++) solid[d][i(k, y)] = 1; }
  })));
  const isDark = (x: number, y: number) => { const cx = Math.round(x), cy = Math.round(y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = cx + dx, v = cy + dy; if (u >= 0 && v >= 0 && u < w && v < h && dark[v * w + u]) return true; } return false; };

  // Doors: a long line whose end begins a quarter circle round its other end.
  const leaves: { d: number; k: number; hinge: number; free: number; to: number }[] = [];
  ways.forEach((_, d) => runs[d].forEach((list, k) => list.forEach(([a, b]) => {
    if (b - a < px(LOOK.leaf[0]) || b - a > px(LOOK.leaf[1]) * 1.6) return;
    for (const [free, dir] of [[a, 1], [b - 1, -1]] as const) {
      if (leaves.some(l => l.d === d && Math.abs(l.k - k) < px(60) && Math.abs(l.free - free) < px(60))) continue;
      // Behind the end of a door that stands open there is nothing. A threshold has the wall there.
      let beyond = false; for (let s = Math.max(2, px(20)); s < px(70); s++) { const p = Math.round(free - dir * s); for (const q of [-px(30), 0, px(30)]) { const o = Math.round(k + q); if (p < 0 || p >= ways[d].long || o < 0 || o >= ways[d].n || dark[ways[d].i(o, p)]) beyond = true; } } if (beyond) continue;
      let best: (typeof leaves)[number] | null = null, most = 0.88;
      for (let len = px(LOOK.leaf[0]); len <= Math.min(px(LOOK.leaf[1]), b - a + 2); len++) for (const side of [1, -1]) {
        const hinge = free + dir * len; let on = 0, inner = 0;
        for (let s = 1; s <= 12; s++) { const t = s / 13 * Math.PI / 2, along = hinge - dir * Math.cos(t) * len, across = k + side * Math.sin(t) * len, dim = (f: number): [number, number] => { const p = hinge + (along - hinge) * f, q = k + (across - k) * f; return d ? [q, p] : [p, q]; }; if (isDark(...dim(1))) on++; if (isDark(...dim(0.86))) inner++; }
        if (on / 12 > most && inner < 6) { most = on / 12; best = { d, k, hinge, free, to: k + side * len }; }
      }
      if (best) leaves.push(best);
    }
  })));
  const mark = (into: Uint8Array, value: number, d: number, k0: number, k1: number, a0: number, a1: number) => { const { n, long, i } = ways[d]; for (let k = Math.max(0, Math.round(Math.min(k0, k1))); k <= Math.min(n - 1, Math.round(Math.max(k0, k1))); k++) for (let a = Math.max(0, Math.round(Math.min(a0, a1))); a <= Math.min(long - 1, Math.round(Math.max(a0, a1))); a++) into[i(k, a)] = value; };
  for (const l of leaves) {
    const dir = Math.sign(l.free - l.hinge); mark(solid[l.d], 0, l.d, l.k - px(50), l.k + px(50), l.hinge + dir * px(12), l.free + dir * px(15));
    // The way it closes, from its hinge along the wall.
    const over = px(60) * Math.sign(l.to - l.k); mark(extra, 1, 1 - l.d, l.hinge, l.hinge + 1, l.k - over, l.to + over);
    const point = (k: number, a: number): Point => l.d ? [k, a] : [a, k]; doors.push([point(l.k, l.hinge), point(l.to, l.hinge)]);
  }

  // Gaps: a wall that ends, and goes on behind an opening.
  const { stub, wall } = LOOK, swings = doors.length;
  ways.forEach(({ i, n }, d) => {
    const across = solid[1 - d], own = (k: number, a: number) => solid[d][i(k, a)] === 1;
    const walled = (k: number, end: number, dir: number): boolean => { // `end` is its last pixel
      const inside = Math.round(end - dir * px(35)); if (inside < 0 || inside >= ways[d].long) return false;
      if (thick[i(k, inside)]) return true;
      for (let off = Math.floor(px(wall[0])); off <= px(wall[1]); off++) for (const s of [1, -1]) { const o = runs[d][k + s * off]?.find(([a, b]) => a <= inside && b > inside); if (o && Math.abs((dir > 0 ? o[1] - 1 : o[0]) - end) < px(90)) return true; }
      return false;
    };
    for (let k = 0; k < n; k++) for (const [a, b] of runs[d][k]) {
      if (b - a < Math.min(minRun, px(250))) continue;
      for (const dir of [1, -1]) {
        const end = dir > 0 ? b - 1 : a, inside = Math.min(b - 1, Math.max(a, Math.round(end - dir * px(35))));
        if (!own(k, inside) && !thick[i(k, inside)] || leaves.some(l => l.d === d && Math.abs(l.k - k) < px(60) && Math.abs(l.free - end) < px(60))) continue; // the end of a door that stands open
        const next = runs[d][k].filter(([c, e]) => dir > 0 ? c >= b && c - b <= open : e <= a && a - e <= open).sort((p, q) => dir * (p[0] - q[0]));
        if (!next.length || !walled(k, end, dir)) continue;
        const to = next.find(([c, e]) => { if (own(k, Math.floor((c + e) / 2)) || thick[i(k, dir > 0 ? Math.min(e - 1, c + 2) : Math.max(c, e - 3))]) return true; if (e - c < px(stub)) return false; for (let x = Math.max(0, c - 3); x < Math.min(ways[d].long, e + 3); x++) if (across[i(k, x)]) return true; return false; });
        if (!to) continue;
        const [from, until] = dir > 0 ? [b, to[0]] : [to[1], a]; if (until <= from) continue;
        mark(extra, 1, d, k, k, from, until); mark(extra, 1, d, k, k, to[0], to[1] - 1); // the short end of the wall on the other side too
        // A line that touches a wall has gaps too, but the wall goes on beside them.
        const beside = [0.3, 0.5, 0.7].some(f => { const a = Math.round(from + (until - from) * f); for (let q = Math.max(0, Math.round(k - px(50))); q <= Math.min(n - 1, k + px(50)); q++) if (thick[i(q, a)] || solid[d][i(q, a)]) return true; return false; });
        if (until - from >= px(500) && !beside) { const p: Point = d ? [k, from] : [from, k], q: Point = d ? [k, until] : [until, k]; if (!doors.some(([u, v]) => Math.hypot((u[0] + v[0] - p[0] - q[0]) / 2, (u[1] + v[1] - p[1] - q[1]) / 2) < px(80))) doors.push([p, q]); }
      }
    }
  });

  const wallAt = new Uint8Array(w * h); for (let i = 0; i < wallAt.length; i++) wallAt[i] = solid[0][i] | solid[1][i] | thick[i] | extra[i];
  let start = -1; for (let ring = 0; ring < px(200) && start < 0; ring++) for (const [dx, dy] of [[0, 0], [ring, 0], [-ring, 0], [0, ring], [0, -ring]]) { const x = Math.round(at[0] - X0 + dx), y = Math.round(at[1] - Y0 + dy); if (x >= 0 && y >= 0 && x < w && y < h && !wallAt[y * w + x]) { start = y * w + x; break; } }
  if (start < 0) return null;
  let room: Uint8Array = new Uint8Array(w * h); const todo = [start]; room[start] = 1; let count = 0;
  while (todo.length) {
    const i = todo.pop()!, x = i % w, y = (i - x) / w; count++;
    if (!x || !y || x === w - 1 || y === h - 1 || count * mm * mm > LOOK.most) return null;
    for (const j of [i - 1, i + 1, i - w, i + w]) if (!room[j] && !wallAt[j]) { room[j] = 1; todo.push(j); }
  }
  if (count * mm * mm < LOOK.least) return null;
  const slit = Math.max(3, Math.round(px(LOOK.slit)) | 1); room = shrunk(grown(room, w, h, slit), w, h, slit);

  // Each side goes to the middle of a thin line, or to the face of a filled wall.
  const face = (d: number, k: number, a0: number, a1: number, out: number): number => {
    const { i, n } = ways[d], seen: number[] = [];
    for (let s = 1; s < 12; s++) { const a = Math.round(a0 + (a1 - a0) * s / 12); let q = Math.round(out > 0 ? k : k - 1), gone = 0; while (q >= 0 && q < n && !dark[i(q, a)] && gone++ < px(45)) q += out; if (q < 0 || q >= n || !dark[i(q, a)]) continue;
      let e = q; while (e >= 0 && e < n && dark[i(e, a)]) e += out; const deep = Math.abs(e - q); seen.push(deep < Math.max(px(45), 5) ? (q + e - out) / 2 + 0.5 : out > 0 ? q : q + 1); }
    return seen.length > 2 ? seen.sort((x, y) => x - y)[seen.length >> 1] : k;
  };
  const rings = outlines(room, w, h).map(ring => {
    const sides = straight(ring, px(LOOK.jog)); if (!sides) return null;
    // Which way is out: away from the room.
    const moved = sides.map(([up, k], n) => { const prev = sides[(n + sides.length - 1) % sides.length][1], next = sides[(n + 1) % sides.length][1], mid = Math.round((prev + next) / 2), q = Math.round(k), i = ways[up ? 1 : 0].i, out = q > 0 && room[i(q - 1, mid)] ? 1 : -1; return [up, face(up ? 1 : 0, k, prev, next, out)] as Side; });
    return cornersOf(moved).map(([x, y]): Point => [x + X0, y + Y0]);
  }).filter(o => o !== null).sort((a, b) => ringArea(b) - ringArea(a));
  if (!rings.length || rings[0].length < 4) return null;
  const outline = rings[0], real = (p: Point): Point => [p[0] + X0, p[1] + Y0], seen: [Point, Point][] = [];
  doors.forEach(([a, b], n) => {
    const p = real(a), q = real(b), m: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], s = sideAt(outline, m); if (s.off > px(wall[1] * 0.75)) return;
    const u = outline[s.side], v = outline[(s.side + 1) % outline.length], level = Math.abs(u[1] - v[1]) < Math.abs(u[0] - v[0]); if (level !== Math.abs(p[1] - q[1]) < Math.abs(p[0] - q[0])) return;
    const on = (z: Point): Point => level ? [z[0], u[1]] : [u[0], z[1]], pair: [Point, Point] = [on(p), on(q)], same = seen.findIndex(([c, d]) => Math.hypot((c[0] + d[0] - pair[0][0] - pair[1][0]) / 2, (c[1] + d[1] - pair[0][1] - pair[1][1]) / 2) < px(450)); if (same < 0) seen.push(pair); else if (n >= swings) seen[same] = pair; // the gap itself is truer than the swing
  });
  return { outline, doors: seen, inside: rings.slice(1).filter(i => ringArea(i) * mm * mm >= LOOK.island) };
}

/** Every pixel with something within half of `size`, by squares; and the other way round. The edge of the picture counts as empty. */
function grown(m: Uint8Array, w: number, h: number, size: number): Uint8Array { return boxed(m, w, h, size, n => n > 0); }
function shrunk(m: Uint8Array, w: number, h: number, size: number): Uint8Array { const s = size | 1; return boxed(m, w, h, size, n => n >= s); }
function boxed(m: Uint8Array, w: number, h: number, size: number, keep: (n: number) => boolean): Uint8Array {
  const half = (size | 1) >> 1, a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) { let n = 0; for (let x = -half; x < w; x++) { if (x + half < w) n += m[y * w + x + half]; if (x - half - 1 >= 0) n -= m[y * w + x - half - 1]; if (x >= 0 && keep(n)) a[y * w + x] = 1; } }
  for (let x = 0; x < w; x++) { let n = 0; for (let y = -half; y < h; y++) { if (y + half < h) n += a[(y + half) * w + x]; if (y - half - 1 >= 0) n -= a[(y - half - 1) * w + x]; if (y >= 0 && keep(n)) b[y * w + x] = 1; } }
  return b;
}
/** The edges of a mask as closed rings along its pixels: the outside one way round, holes the other. */
function outlines(m: Uint8Array, w: number, h: number): Ring[] {
  const W = w + 1, next = new Map<number, number[]>(), put = (a: number, b: number) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }, is = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) {
    const p = y * W + x; if (!is(x, y - 1)) put(p, p + 1); if (!is(x + 1, y)) put(p + 1, p + 1 + W); if (!is(x, y + 1)) put(p + 1 + W, p + W); if (!is(x - 1, y)) put(p + W, p);
  }
  const out: Ring[] = [];
  for (const [first] of next) {
    while (next.get(first)?.length) {
      const ring: Ring = []; let p = first, dir = 0;
      do { const l = next.get(p)!, i = l.length > 1 ? Math.max(0, l.findIndex(q => q - p !== dir)) : 0, q = l.splice(i, 1)[0]; if (q - p !== dir) ring.push([p % W, Math.floor(p / W)]); dir = q - p; p = q; } while (p !== first);
      if (ring.length >= 4) out.push(ring);
    }
  }
  return out;
}
/** A side of an outline that only runs level or upright: whether it is upright, and where it stands. */
type Side = [upright: boolean, at: number];
/** Takes out the small jogs that the thickness of lines makes, shortest first. */
function straight(ring: Ring, least: number): Side[] | null {
  let s: Side[] = [];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], up = p[0] === q[0]; if (s.at(-1)?.[0] !== up) s.push([up, up ? p[0] : p[1]]); });
  if (s.length > 1 && s[0][0] === s.at(-1)![0]) s.pop();
  const long = (i: number) => Math.abs(s[(i + 1) % s.length][1] - s[(i + s.length - 1) % s.length][1]);
  for (;;) {
    if (s.length < 4) return null;
    let i = 0; for (let k = 1; k < s.length; k++) if (long(k) < long(i)) i = k;
    if (long(i) >= least) return s;
    // Its two neighbours become one, where the longer of them is.
    const a = (i + s.length - 1) % s.length, b = (i + 1) % s.length, one: Side = [s[a][0], long(a) >= long(b) ? s[a][1] : s[b][1]];
    s[a] = one; s = s.filter((_, k) => k !== i && k !== b);
  }
}
const cornersOf = (s: Side[]): Ring => s.map(([up, at], i) => { const [, was] = s[(i + s.length - 1) % s.length]; return up ? [at, was] : [was, at]; });

/** Puts the sides of an outline exactly on the lines of the drawing, where one runs along it within `reach`. Only level and upright sides move. */
export function ontoLines(ring: Ring, lines: readonly Line[], reach: number): Ring {
  const n = ring.length, to = ring.map((p, i) => {
    const q = ring[(i + 1) % n], up = Math.abs(p[0] - q[0]) < 1e-6; if (!up && Math.abs(p[1] - q[1]) > 1e-6) return null;
    const c = up ? 0 : 1, a = 1 - c, k = p[c], lo = Math.min(p[a], q[a]), hi = Math.max(p[a], q[a]), at = new Map<number, number>();
    for (const l of lines) if (Math.abs(l[c] - l[c + 2]) < 0.02 && Math.abs(l[c] - k) < reach) { const along = Math.min(hi, Math.max(l[a], l[a + 2])) - Math.max(lo, Math.min(l[a], l[a + 2])); if (along > 0) { const key = Math.round(l[c] * 100) / 100; at.set(key, (at.get(key) ?? 0) + along); } }
    const good = [...at].filter(([, along]) => along > (hi - lo) * 0.3).sort((x, y) => Math.abs(x[0] - k) - Math.abs(y[0] - k))[0]; return good ? { c, k: good[0] } : null;
  });
  return ring.map((p, i): Point => { const q: Point = [...p]; for (const m of [to[i], to[(i + n - 1) % n]]) if (m) q[m.c] = m.k; return q; });
}
/** The room round a point of a sheet, in its units, on its lines. */
export function roomOnSheet(sheet: Sheet, raster: Raster, at: Point, mm: number, size: readonly [number, number] | null = null): FoundRoom | null {
  const d = sheet.dots, found = findRoom(raster, [at[0] * d, at[1] * d], mm / d, size); if (!found) return null;
  const back = (r: Ring) => ontoLines(r.map(([x, y]): Point => [x / d, y / d]), sheet.lines, 30 / mm), outline = back(found.outline);
  return { outline, inside: found.inside.map(back), doors: found.doors.map(([a, b]) => [a, b].map(([x, y]): Point => { const s = snapPlan([x / d, y / d], sheet.lines, 40 / mm); return s.to === 'corner' ? s.at : [x / d, y / d]; }) as [Point, Point]) };
}
/** Fewer corners where they make no difference, for an outline drawn by hand. */
export const tidyOutline = (r: Ring, mm: number): Ring => { const once = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) * mm > 1; }); return once.length > 4 ? simplify(once, 1 / mm) : once; };
