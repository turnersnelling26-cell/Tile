// What a scan (scan/, in Python) found in a video, and how it becomes surfaces. The scan proposes; the user, or an LLM for them, corrects the box, sets its size with
// something that is known, and marks what is in the walls. The app's screen (ui/ScanView.tsx) and the MCP tool `scan_space` both use this, so they cannot differ.
import { newThing } from './things.ts';
import { newId, type Job, type Surface, type Thing, type View } from './job.ts';
import { buildShower, newShower, type Niche } from './shower.ts';
import { buildSpace, freePlace, newShape, type Hole, type Room, type Tub } from './spaces.ts';
import { toRoom } from './surface.ts';
import { formatLength, inches, roundCut, tidy, type Units } from './units.ts';

type V3 = [number, number, number];
export type ScanWall = 'back' | 'left' | 'right' | 'front';
/** As scan/src/tilescan/scan.py writes it: x right along the back wall, the room between y = -depth and 0, z up, from the back left corner on the floor. */
export type Scanned = {
  mm: number; sizedBy: 'tile' | 'known size' | 'guess' | 'the file' | 'the file, unit guessed'; /** How far off it may be, as a share. */ about: number; aboutOnceSized?: number; warnings: string[];
  sizes: Record<BoxSize, { mm: number; between: 'walls' | 'seen to here' }>; corners: Record<string, V3>; walls: string[];
  steps?: { wall: string; /** In front of the wall (more than 0) or behind it. */ in: number; low: V3; high: V3 }[];
  tile?: { across: number | null; up: number | null; apart: number };
  sheets?: Record<string, { start: V3; right: V3; up: V3; step: number; width: number; height: number }>;
  frames?: { file: string; picture: number }[];
  camera?: { width: number; height: number; lens: [f: number, x: number, y: number, bend: number] };
  pictures?: { at: number; from: V3; turn: [V3, V3, V3] }[];
};
export type BoxSize = 'width' | 'depth' | 'height';

export const SCAN_KINDS = [['shower', 'Shower'], ['tub', 'Tub surround'], ['room', 'Room']] as const;
export type ScanKind = typeof SCAN_KINDS[number][0];
/** What can be marked on a wall. `size`: what it starts as, in inches: width, height, depth. */
export const MARKS = {
  niche: { words: 'Niche', size: [14, 12, 3.5] }, window: { words: 'Window', size: [24, 36, 0] }, door: { words: 'Door', size: [32, 80, 0] },
  'shower-valve': { words: 'Valve', size: [7, 7, 0] }, 'shower-head': { words: 'Shower head', size: [8, 10, 0] }, 'tub-spout': { words: 'Tub spout', size: [2.5, 3, 0] },
} as const;
export type MarkType = keyof typeof MARKS;
/** In the scan's own measure. `across` is from the left end of the wall as seen from in front of it, `up` from the floor, both to the lower left corner. */
export type Mark = { type: MarkType; wall: ScanWall; across: number; up: number; width: number; height: number; depth: number };
/** The room as a box in the scan's own measure, where its sides can be moved. */
export type Box = { left: number; right: number; /** Less than `back`. */ front: number; back: number; floor: number; top: number };
/** What sets the size: a tile on the wall with its joint, a size of the box that was measured, or nothing yet. */
export type Ruler = { by: 'tile'; width: number; height: number } | { by: BoxSize; mm: number } | { by: 'scan' };
export type ScanPlan = { kind: ScanKind; name: string; box: Box; walls: Record<ScanWall, boolean>; marks: Mark[]; ruler: Ruler;
  /** In mm, as typed: the scan cannot tell these. */ rim: number; curb: { height: number; width: number } | null; bench: { along: 'back' | 'left' | 'right'; depth: number; height: number } | null;
  /** Middle of the drain in the scan's measure, or null while nobody has pointed at it. */ drain: { x: number; y: number } | null };

/** Fails on anything that is not a result of the scan. */
export function readScan(data: unknown): Scanned {
  const d = data as Scanned, ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!d || !ok(d.mm) || !ok(d.about) || !Array.isArray(d.warnings) || !Array.isArray(d.walls) || !(['width', 'depth', 'height'] as const).every(k => ok(d.sizes?.[k]?.mm)) || Object.values(d.corners ?? {}).some(c => !Array.isArray(c) || c.length !== 3 || !c.every(ok)) || Object.keys(d.corners ?? {}).length !== 8) throw new Error('This is not a result of the room scan.');
  return d;
}

export function startScanPlan(r: Scanned, kind: ScanKind, units: Units): ScanPlan {
  const mean = (axis: number, side: string) => { const all = Object.entries(r.corners).filter(([k]) => k.split(' ').includes(side)).map(([, c]) => c[axis]); return all.reduce((a, b) => a + b, 0) / all.length; };
  const has = (w: string) => r.walls.includes(w), n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  return { kind, name: SCAN_KINDS.find(([k]) => k === kind)![1], box: { left: mean(0, 'left'), right: mean(0, 'right'), front: mean(1, 'front'), back: mean(1, 'back'), floor: mean(2, 'floor'), top: mean(2, 'ceiling') },
    walls: { back: has('back'), left: has('left'), right: has('right'), front: kind === 'room' && has('front') }, marks: [], ruler: { by: 'scan' }, rim: n(15, 380), curb: kind === 'shower' ? { height: n(4, 100), width: n(5, 125) } : null, bench: null, drain: null };
}

/** In the scan's measure. */
export const boxSize = (b: Box): Record<BoxSize, number> => ({ width: b.right - b.left, depth: b.back - b.front, height: b.top - b.floor });

/** How the scan's own measure becomes mm, and how far off that may be. A tile that was read as a third, half, two or three is put right by its proportions, as in scan/src/tilescan/scale.py. */
export function scaleOf(r: Scanned, p: ScanPlan): { factor: number; about: number; known: boolean; problem: string } {
  const rest = r.aboutOnceSized ?? r.about, none = { factor: 1, about: r.about, known: r.sizedBy !== 'guess', problem: '' };
  if (p.ruler.by === 'scan') return none;
  if (p.ruler.by !== 'tile') { const s = boxSize(p.box)[p.ruler.by]; return p.ruler.mm > 0 && s > 0 ? { factor: p.ruler.mm / s, about: rest, known: true, problem: '' } : none; }
  const seen = r.tile, { width, height } = p.ruler;
  if (!seen?.across || !seen.up) return { ...none, problem: `${seen?.across || seen?.up ? 'The tile was only seen clearly in one direction' : 'No regular tile was found on the walls'}, so a tile cannot set the size. Use a size you measured.` };
  if (!(width > 0 && height > 0)) return none;
  let best: { cost: number; factor: number; apart: number } | null = null;
  for (const [a, b] of [[1, 1], [0.5, 1], [2, 1], [1, 0.5], [1, 2], [0.5, 0.5], [2, 2], [1 / 3, 1], [1, 1 / 3], [3, 1], [1, 3]]) {
    const each = [width / (seen.across * a), height / (seen.up * b)], apart = Math.max(...each) / Math.min(...each) - 1, factor = each.reduce((x, y) => x + y, 0) / each.length;
    const cost = 5 * apart + Math.abs(Math.log(factor)) + (a === 1 && b === 1 ? 0 : a * b === 3 || a * b < 0.4 && a !== b ? 0.2 : 0.1);
    if (!best || cost < best.cost) best = { cost, factor, apart };
  }
  return { factor: best!.factor, about: Math.max(rest, 0.02 + best!.apart), known: true, problem: best!.apart > 0.04 ? 'The tile in the video does not have these proportions. Check its size, and which way it is laid.' : '' };
}

/** How wide a wall is, in the scan's measure. */
export const wallWidth = (b: Box, w: ScanWall) => w === 'back' || w === 'front' ? b.right - b.left : b.back - b.front;
/** From the left end of a wall and the floor to a place in the scan, and back. */
export const onWall = (b: Box, w: ScanWall, across: number, up: number): V3 => w === 'back' ? [b.left + across, b.back, b.floor + up] : w === 'front' ? [b.right - across, b.front, b.floor + up] : w === 'left' ? [b.left, b.front + across, b.floor + up] : [b.right, b.back - across, b.floor + up];
export const alongWall = (b: Box, w: ScanWall, [x, y, z]: V3): [across: number, up: number] => [w === 'back' ? x - b.left : w === 'front' ? b.right - x : w === 'left' ? y - b.front : b.back - y, z - b.floor];

/** Marks keep their place on the wall when a side of the box is moved. */
export function moveBox(p: ScanPlan, next: Partial<Box>): ScanPlan {
  const box = { ...p.box, ...next }, s = boxSize(box);
  if (s.width < 100 || s.depth < 100 || s.height < 100) return p;
  return { ...p, box, marks: p.marks.map(m => { const [across, up] = alongWall(box, m.wall, onWall(p.box, m.wall, m.across, m.up)); return { ...m, across, up }; }) };
}

export type Hint = { words: string; mark?: Mark; /** In mm. */ rim?: number; /** In mm, and where its inside is in the scan's measure: the shower ends there. */ curb?: { height: number; width: number; front: number } };
/** Faces the scan saw behind or in front of a wall. Hints only: some of them are noise. */
export function scanHints(r: Scanned, p: ScanPlan, units: Units): Hint[] {
  const { factor } = scaleOf(r, p), len = (v: number) => formatLength(roundScan(v * factor, units), units);
  return (r.steps ?? []).flatMap((s): Hint[] => {
    const deep = s.in * factor, wide = [0, 1, 2].map(i => (s.high[i] - s.low[i]) * factor);
    if (s.wall === 'floor') {
      if (p.kind === 'tub' && deep > 250 && deep < 700) return [{ words: `A level edge ${len(s.in)} above the floor: the rim of the tub?`, rim: roundScan(deep, units) }];
      const across = wide[1], long = wide[0], front = s.high[1];
      if (p.kind === 'shower' && deep > 40 && deep < 250 && across > 50 && across < 250 && long > 0.5 * boxSize(p.box).width * factor && front < p.box.front + 0.4 * boxSize(p.box).depth) return [{ words: `A raised edge along the front, about ${len(s.in)} high and ${len(across / factor)} wide: a curb?`, curb: { height: roundScan(deep, units), width: roundScan(across, units), front } }];
      return [];
    }
    if (!(s.wall === 'back' || s.wall === 'left' || s.wall === 'right')) return [];
    const w = s.wall, width = w === 'back' ? wide[0] : wide[1];
    if (deep > -40 || deep < -200 || width < 120 || wide[2] < 120 || width > 1200 || wide[2] > 1500) return [];
    const ends = [alongWall(p.box, w, s.low)[0], alongWall(p.box, w, s.high)[0]], across = Math.min(...ends);
    return [{ words: `A recess in the ${w} wall, about ${len(width / factor)} x ${len(wide[2] / factor)}, ${len(-s.in)} deep: a niche?`, mark: { type: 'niche' as const, wall: w, across, up: s.low[2] - p.box.floor, width: width / factor, height: wide[2] / factor, depth: -s.in } }];
  });
}

/** A video does not give more than 1/4 in or 5 mm. A size that is exact to 1/16 in or 1 mm was typed by somebody, and stays. */
export const roundScan = (mm: number, units: Units): number => Math.abs(mm - roundCut(mm, units)) < 1e-3 ? roundCut(mm, units) : units === 'mm' ? Math.round(mm / 5) * 5 : inches(Math.round(mm / inches(0.25)) * 0.25);

export type BuiltScan = { surfaces: Surface[]; things: Thing[]; /** From where the phone was, to see the new design as the old one was seen. */ views: View[]; /** The picture of the video each of those views was taken in, by its id. */ frames: Record<string, string>; /** Its back left corner on the floor, in the room of the job. */ at: { x: number; y: number; z: number }; sizes: Record<BoxSize, number>; about: number; problems: string[]; notes: string[] };
/** The surfaces, with the fittings that were marked. Everything is drawn plumb and square: a video is not exact enough to say otherwise. */
export function buildScan(r: Scanned, p: ScanPlan, job: Job): BuiltScan {
  const { units } = job, { factor, about, known, problem } = scaleOf(r, p), raw = boxSize(p.box), round = (v: number) => roundScan(v * factor, units), notes: string[] = [];
  const size = (k: BoxSize) => p.ruler.by === k ? (p.ruler as { mm: number }).mm : round(raw[k]), sizes = { width: size('width'), depth: size('depth'), height: size('height') }, { width, depth, height } = sizes;
  const place = freePlace(job), at = { x: place.x, y: place.y, z: place.z };
  const none = (words: string): BuiltScan => ({ surfaces: [], things: [], views: [], frames: {}, at, sizes, about, problems: [words], notes });
  if (!known) return none('The size is only guessed so far. Give the size of a tile on the wall, or one size you measured.');
  const taken = job.surfaces.map(s => s.id), full = (w: ScanWall) => w === 'back' || w === 'front' ? width : depth;
  for (const m of p.marks) if (!p.walls[m.wall]) return none(`The ${MARKS[m.type].words.toLowerCase()} is on the ${m.wall} wall, which is not tiled. Turn that wall on, or take the mark away.`);
  const recess = (m: Mark) => ({ wall: m.wall, across: round(m.across), up: round(m.up), width: round(m.width), height: round(m.height), depth: round(m.depth) }), of = (t: MarkType) => p.marks.filter(m => m.type === t).map(recess);
  for (const m of p.marks) { const x = recess(m); /* a shower head often comes out of the wall above the tile */ if (x.across < 0 || x.up < 0 || x.across + x.width > full(m.wall) + 0.5 || x.up + x.height > height + 0.5 && m.type !== 'shower-head') return none(`The ${MARKS[m.type].words.toLowerCase()} on the ${m.wall} wall reaches past the tile. Move it, or make the wall larger.`); }
  const holes = [...of('window').map(h => ({ ...h, type: 'window' as const })), ...of('door').map(h => ({ ...h, type: 'door' as const, up: 0 }))] as Hole[], walls = { back: p.walls.back, left: p.walls.left, right: p.walls.right };
  let made: { surfaces: Surface[]; problems: string[]; notes: string[] };
  if (p.kind === 'shower') {
    if (of('door').length) return none('A door in a wall of the shower cannot be drawn. Leave that wall out, or choose Room.');
    if (!p.drain) notes.push('No drain was marked, so it is drawn in the middle. Move it to where it is.');
    const at = p.drain ? { fromLeft: round(p.drain.x - p.box.left), fromBack: round(p.box.back - p.drain.y) } : { fromLeft: tidy((width + (p.bench?.along === 'left' ? p.bench.depth : p.bench?.along === 'right' ? -p.bench.depth : 0)) / 2), fromBack: tidy((depth + (p.bench?.along === 'back' ? p.bench.depth : 0)) / 2) };
    made = buildShower({ ...newShower(units, 2), name: p.name, place, width, depth, height, walls, curb: p.curb, bench: p.bench, niches: of('niche') as Niche[], windows: of('window') as Niche[], drain: { type: 'point', ...at, size: units === 'in' ? inches(4.25) : 110 } }, taken);
  } else if (p.kind === 'tub') {
    if (of('door').length) return none('A door in a wall over a tub cannot be drawn. Leave that wall out, or choose Room.');
    made = buildSpace({ name: p.name, place, shape: { ...newShape('tub', units) as Tub, width, depth, rim: p.rim, height, walls, niches: of('niche') as Tub['niches'], holes: holes as Tub['holes'] } }, taken);
  } else {
    if (of('niche').length) return none('A niche can be drawn in a shower or over a tub. For a room, mark it as a window with a depth, or leave it out.');
    made = buildSpace({ name: p.name, place, shape: { ...newShape('room', units) as Room, width, depth, height, walls: p.walls, holes } }, taken);
  }
  if (problem) notes.unshift(problem);
  if (made.problems.length) return { ...none(''), problems: made.problems };
  for (const k of ['depth', 'height'] as const) if (r.sizes[k].between !== 'walls' && p.ruler.by !== k && Math.abs(raw[k] - boxSize(startScanPlan(r, p.kind, units).box)[k]) < 1) notes.push(k === 'depth' ? 'The depth only goes as far as the scan shows. Check where the tile ends at the front.' : 'The height only goes as far as the scan shows. Check where the tile ends at the top.');
  // Fittings hang on the wall they were marked on: a surface of the space whose place lies on that wall.
  const things: Thing[] = [], with_ = () => ({ ...job, surfaces: [...job.surfaces, ...made.surfaces], things: [...job.things, ...things] });
  for (const m of p.marks) if (m.type === 'shower-valve' || m.type === 'shower-head' || m.type === 'tub-spout') {
    const x = recess(m), s = made.surfaces.find(s => s.type === 'wall' && s.name.toLowerCase().endsWith(`${m.wall} wall`));
    if (!s) { notes.push(`The ${MARKS[m.type].words.toLowerCase()} could not be placed.`); continue; }
    // Along the wall by as much as its middle is from the middle of the mark. A side wall may start at the outside of a curb, so this is reckoned in the room.
    const t = newThing(with_(), m.type, s), rad = s.place.turnDeg * Math.PI / 180, way = [Math.cos(rad), Math.sin(rad)], [cx, cy] = toRoom(s, [middle(s), 0]), mid = x.across + x.width / 2;
    const to = { back: [mid, 0], front: [width - mid, -depth], left: [0, mid - depth], right: [width, -mid] }[m.wall], by = (place.x + to[0] - cx) * way[0] + (place.y + to[1] - cy) * way[1];
    things.push({ ...t, at: { x: tidy(t.at.x + by * way[0]), y: tidy(t.at.y + by * way[1]), z: tidy(place.z + x.up + x.height / 2 - t.size[2] / 2) } });
  }
  return { surfaces: made.surfaces, things, ...videoViews(r, p, job, factor, [place.x, place.y, place.z]), at, sizes, about, problems: [], notes: [...notes, ...made.notes] };
}
/** The picture of the video that shows most of the room, from each half of the walk. The roll of the hand is left out. */
function videoViews(r: Scanned, p: ScanPlan, job: Job, factor: number, [x0, y0, z0]: V3): Pick<BuiltScan, 'views' | 'frames'> {
  const { frames = [], camera, pictures = [] } = r;
  if (!camera || !frames.length) return { views: [], frames: {} };
  const shows = (i: number) => boxOver(r, i, p.box).flat().filter(([x, y]) => x > 0 && y > 0 && x < camera.width && y < camera.height).length, half = Math.ceil(frames.length / 2), views: View[] = [], taken: Record<string, string> = {};
  const put = (v: number[]) => ({ x: tidy(x0 + (v[0] - p.box.left) * factor), y: tidy(y0 + (v[1] - p.box.back) * factor), z: tidy(z0 + (v[2] - p.box.floor) * factor) });
  for (const some of [frames.slice(0, half), frames.slice(half)]) {
    const best = some.map(f => ({ file: f.file, i: f.picture, n: shows(f.picture) })).sort((a, b) => b.n - a.n)[0];
    if (!best?.n) continue;
    const { from, turn } = pictures[best.i], name = `As in the video, ${views.length + 1}`;
    views.push({ id: newId(name, [...job.views, ...views].map(v => v.id)), name, from: put(from), to: put(from.map((v, k) => v + turn[2][k] * 2000 / factor)), fovDeg: tidy(Math.min(120, Math.max(5, 2 * Math.atan(camera.height / 2 / camera.lens[0]) * 180 / Math.PI))) });
    taken[views.at(-1)!.id] = best.file;
  }
  return { views, frames: taken };
}
const middle = (s: Surface) => { const xs = s.outline.map(p => p[0]); return (Math.min(...xs) + Math.max(...xs)) / 2; };

/** Written into the notes of the job, which the installer's package prints first. */
export const scanNote = (file: string, day: string, about: number) => `Sizes are from a ${/\.(obj|ply)$/i.test(file) ? 'room scan' : 'video'} (${file}, ${day}) and may be off by about ${Math.round(about * 100)}%, to the face of the tile that was there. Measure with a tape before anything is cut or ordered.`;

// ---- The room over a picture of the video ----
/** Where a place of the scan shows in one of its pictures, in px, or null behind the camera or far outside the lens. */
export function toPicture(r: Scanned, picture: number, p: V3): [number, number] | null {
  const { from, turn } = r.pictures![picture], [f, cx, cy, k] = r.camera!.lens, d = p.map((v, i) => v - from[i]), [x, y, z] = turn.map(t => t[0] * d[0] + t[1] * d[1] + t[2] * d[2]);
  if (z < 1) return null;
  const a = x / z, b = y / z, s = a * a + b * b;
  return s > 2 * (cx * cx + cy * cy) / (f * f) ? null : [f * a * (1 + k * s) + cx, f * b * (1 + k * s) + cy];
}
/** Where the line of sight through a pixel meets the plane `axis` = `at`; null when it does not. */
export function fromPicture(r: Scanned, picture: number, [u, v]: [number, number], axis: 0 | 1 | 2, at: number): V3 | null {
  const { from, turn } = r.pictures![picture], [f, cx, cy, k] = r.camera!.lens, a0 = (u - cx) / f, b0 = (v - cy) / f;
  let a = a0, b = b0;
  for (let i = 0; i < 8; i++) { const d = 1 + k * (a * a + b * b); a = a0 / d; b = b0 / d; }
  const way = [0, 1, 2].map(i => turn[0][i] * a + turn[1][i] * b + turn[2][i]), t = (at - from[axis]) / way[axis];
  return t > 0 && Number.isFinite(t) ? [0, 1, 2].map(i => i === axis ? at : from[i] + t * way[i]) as V3 : null;
}
/** The twelve edges of the box as lines over a picture, cut where they leave the view of the lens. */
export function boxOver(r: Scanned, picture: number, b: Box): [number, number][][] {
  const c = (i: number): V3 => [i & 1 ? b.right : b.left, i & 2 ? b.front : b.back, i & 4 ? b.top : b.floor], out: [number, number][][] = [];
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) {
    const p = c(i), q = c(i | bit);
    let line: [number, number][] = [];
    for (let k = 0; k <= 40; k++) { const at = toPicture(r, picture, p.map((v, j) => v + (q[j] - v) * k / 40) as V3); if (at) line.push(at); else { if (line.length > 1) out.push(line); line = []; } }
    if (line.length > 1) out.push(line);
  }
  return out;
}
