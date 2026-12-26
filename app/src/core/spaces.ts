// Turns a few measurements of a backsplash, room, fireplace, tub, flight of steps or freestanding panel into ordinary surfaces. As with
// showers (`shower.ts`), nothing remembers that they came from here, so each can be corrected afterwards to what was really built.
//
// Directions are those of `build.ts`: x right, y away from someone standing in front, z up. All sizes are to the bare faces behind the tile.
import { builder, type Place, type Recess, type Spot } from './build.ts';
import { bounds, intersect, poly, rect, ringArea, signedArea, type Point, type Ring } from './geometry.ts';
import { flangeTrouble } from './niches.ts';
import { overhead, type Ceiling } from './ceiling.ts';
import { newId, type Doorway, type Job, type Opening, type Surface, type Thing } from './job.ts';
import { newDoorway, putDoor } from './doorways.ts';
import { meetings, metBy, sidesOf } from './sides.ts';
import { newOpening, newSurface } from './starter.ts';
import { surfaceProblems, toRoom, type Vec3 } from './surface.ts';
import { PRESETS } from './things.ts';
import { inches, tidy, type Units } from './units.ts';

export type WallName = 'back' | 'left' | 'right' | 'front';
/** A window, door or outlet in a wall. `across` is from the left end of the wall, seen from in front; `up` from the counter or the floor.
 *  `depth` is how far tile goes on into it, 0 for not at all. */
export type Hole = Recess & { wall: WallName; type: 'window' | 'door' | 'outlet'; /** Of a door of a room: what floor lies past it, and how far below the face of the tile (doorways.ts). */ next?: Doorway['next']; lower?: number; /** An opening without a door in it. */ open?: boolean };
type Walls = Record<WallName, boolean>;

export type Backsplash = { kind: 'backsplash'; width: number; /** Length of the tile on the walls at its ends, 0 for none. */ left: number; right: number;
  counter: number; /** Above the counter. */ height: number;
  /** Behind the range or sink the tile can go higher, and on down below the counter. */ range: { across: number; width: number; top: number; below: number } | null;
  /** Depth of the counter when it is tiled too. */ top: number | null; holes: Hole[] };
export type Room = { kind: 'room'; width: number; depth: number; walls: Walls; /** Of the wall tile. */ height: number;
  /** A corner that is not part of the room, such as a closet. */ notch: { corner: 'back-left' | 'back-right' | 'front-left' | 'front-right'; width: number; depth: number } | null; outdoors: boolean; holes: Hole[];
  /** How much the floor drops from the back to the front, in percent. Only without tiled walls. */ fall?: number;
  /** Its four corners as measured, when it is out of square: front left (0, 0), front right, back right, back left, with y away from the front. Then `width`, `depth` and `notch` are not used. */ corners?: [Point, Point, Point, Point] };
export type Fireplace = { kind: 'fireplace'; width: number; height: number; /** How far the front stands out from the wall. Its sides are tiled too when it does. */ projection: number;
  /** `up` is from the hearth, or from the floor without one. `depth` is how far tile goes on into it. */ opening: Recess;
  hearth: { width: number; depth: number; /** 0 when it is level with the floor. */ height: number } | null; mantel: { width: number; height: number; /** Its underside, from the floor. */ up: number; /** How far it stands out from the face it hangs on, `MANTEL` when left out. */ depth?: number } | null };
export type Tub = { kind: 'tub'; width: number; depth: number; rim: number; /** From the floor. */ height: number; walls: Omit<Walls, 'front'>;
  /** How far the tile on the side walls goes on past the tub, down to the floor. */ past: number; apron: boolean; /** `up` is from the floor. */ niches: (Recess & { wall: Exclude<WallName, 'front'> })[];
  /** Whole lengths of the side walls where they differ, in place of `depth` and `past`. */ ends?: { left: number; right: number }; /** `up` is from the floor. */ holes?: Hole[]; /** Tiled too, as over a shower. */ ceiling?: Ceiling | null };
export type Steps = { kind: 'steps'; width: number; count: number; rise: number; tread: number; /** Depth of the landing on top, 0 when the last step ends at a floor that is there. */ landing: number;
  /** How much each tread drops towards its front, in percent. */ fall: number; outdoors: boolean;
  /** Each rise as measured, from the lowest up, where they differ. Then `count` and `rise` are not used. */ rises?: number[]; /** Ends that are open and tiled, seen from the foot. */ sides?: { left: boolean; right: boolean } };
export type Block = { kind: 'block'; width: number; depth: number; height: number; /** Its underside above the floor. */ up: number; faces: Walls & { top: boolean } };
export type Shape = Backsplash | Room | Fireplace | Tub | Steps | Block;
export type Space = { name: string; place: Place; shape: Shape };
export type BuiltSpace = { surfaces: Surface[]; /** Why it cannot be built as entered. */ problems: string[]; /** Things to know about it. */ notes: string[]; /** What stands there and is entered with it, for the pictures: the mantel of a fireplace. */ things?: Thing[] };
/** in: how far a mantel stands out when nobody says, our own starting value. */
export const MANTEL = 8;

export const SPACES = [['backsplash', 'Backsplash'], ['room', 'Room or entryway'], ['fireplace', 'Fireplace'], ['tub', 'Tub surround'], ['steps', 'Steps'], ['block', 'Panel, column or island']] as const;

/** Round sizes to change, not from any standard. */
export function newShape(kind: Shape['kind'], units: Units): Shape {
  const n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm;
  switch (kind) {
    case 'backsplash': return { kind, width: n(96, 2400), left: 0, right: 0, counter: n(36, 900), height: n(18, 450), range: null, top: null, holes: [] };
    case 'room': return { kind, width: n(120, 3000), depth: n(96, 2400), walls: { back: false, left: false, right: false, front: false }, height: n(48, 1200), notch: null, outdoors: false, holes: [] };
    case 'fireplace': return { kind, width: n(60, 1500), height: n(54, 1350), projection: 0, opening: { across: n(12, 300), up: 0, width: n(36, 900), height: n(30, 750), depth: 0 }, hearth: { width: n(60, 1500), depth: n(20, 500), height: 0 }, mantel: null };
    case 'tub': return { kind, width: n(60, 1500), depth: n(30, 750), rim: n(20, 500), height: n(84, 2100), walls: { back: true, left: true, right: true }, past: 0, apron: false, niches: [] };
    case 'steps': return { kind, width: n(48, 1200), count: 3, rise: n(7, 175), tread: n(11, 280), landing: 0, fall: 0, outdoors: true };
    case 'block': return { kind, width: n(48, 1200), depth: n(2, 50), height: n(72, 1800), up: 0, faces: { front: true, back: false, left: false, right: false, top: false } };
  }
}

/** Clear of what is in the job already: about a metre to the right of it, at a round size. */
export function freePlace(job: Job): Place {
  const right = Math.max(...job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)[0])));
  const [step, gap] = job.units === 'in' ? [inches(12), inches(36)] : [100, 1000];
  return { x: job.surfaces.length ? tidy(Math.ceil(right / step - 1e-6) * step + gap) : 0, y: 0, z: 0, turnDeg: 0 };
}

/** Makes an opening of the part of a rectangle that lies on a surface: tile that stops halfway up a window goes round what is left of it. */
function openIn(s: Surface, name: string, type: Opening['type'], x: number, y: number, w: number, h: number): 'whole' | 'part' | 'none' {
  const box = rect(tidy(x), tidy(y), tidy(w), tidy(h)), parts = intersect([poly(box)], [poly(s.outline)]).map(p => p.outer).sort((p, q) => ringArea(q) - ringArea(p)).filter(r => ringArea(r) > 1);
  if (!parts.length) return 'none';
  // Clipper works in steps of a micron, so corners go back to the exact place they came from.
  const exact = (v: number, i: 0 | 1) => [...box, ...s.outline].find(p => Math.abs(p[i] - v) < 0.002)?.[i] ?? tidy(v), whole = parts.length === 1 && ringArea(parts[0]) > ringArea(box) - 1;
  for (const r of whole ? [box] : parts) s.openings = [...s.openings, { ...newOpening(newId(name, s.openings.map(o => o.id)), name, type, 0, 0, 1, 1), outline: whole ? box : r.map(([u, v]): Point => [exact(u, 0), exact(v, 1)]) }];
  return whole ? 'whole' : 'part';
}
const HOLE = { window: 'Window', door: 'Door', outlet: 'Outlet' };

/** `taken` holds the ids of surfaces already in the job. */
export function buildSpace({ name, place, shape: s }: Space, taken: string[] = []): BuiltSpace {
  const problems: string[] = [], notes: string[] = [], things: Thing[] = [], b = builder(name, place, taken, s.kind === 'tub'), { surfaces, put, upright, sloped, inside, niche } = b;
  const none = (...why: string[]): BuiltSpace => ({ surfaces: [], problems: why, notes });
  const more = (...sizes: number[]) => sizes.every(n => n > 0);

  /** Holes in walls that all start their `up` at the height `from`. A wall is known by where it starts and how it is turned. */
  const holes = (list: Hole[], walls: Map<WallName, { wall: Surface; start: Point; turn: number }>, from: number, fall = 0) => {
    list.forEach(h => {
      const same = list.filter(x => x.type === h.type), title = same.length > 1 ? `${HOLE[h.type]} ${same.indexOf(h) + 1}` : HOLE[h.type], at = walls.get(h.wall);
      if (!more(h.width, h.height)) { problems.push(`${title}: every size must be more than zero.`); return; }
      if (!at) { problems.push(`${title}: there is no tile on the ${h.wall} wall.`); return; }
      const up = h.type === 'door' ? 0 : h.up, room = bounds([at.wall.outline]), v = from + up - (at.wall.place.z - place.z);
      if (h.across < -0.01 || h.across + h.width > room.x1 + 0.01) { problems.push(`${title} runs past the end of the ${h.wall} wall.`); return; }
      const open = openIn(at.wall, title, h.type, h.across, v, h.width, h.height);
      if (open === 'none') { problems.push(`${title} is not on the tiled part of the ${h.wall} wall.`); return; }
      if (h.depth <= 0 || h.type === 'outlet') return;
      if (open === 'part') notes.push(`${title} goes on above the tile, so its inside was left out. Add that by hand if it is tiled.`);
      else inside(title.toLowerCase(), at.start, at.turn, { ...h, up: from + up }, fall, { back: false, sill: h.type === 'window' && v > room.y0 + 0.01 });
    });
  };

  if (s.kind === 'backsplash') {
    const { width: W, range: r } = s;
    if (!more(W, s.height) || s.left < 0 || s.right < 0 || s.counter < 0 || s.top !== null && !more(s.top)) return none('Every size must be more than zero.');
    if (r && (!more(r.width, r.top) || r.below < 0)) return none('The higher part: every size must be more than zero.');
    if (r && (r.across < -0.01 || r.across + r.width > W + 0.01)) return none('The higher part runs past the end of the back wall.');
    if (r && r.below > s.counter + 0.01) return none('The tile behind the range goes below the floor.');
    // Round the outline from the left end of the counter. Where the higher part is level with something, no corner is needed.
    const H = s.height, x0 = r?.across ?? 0, x1 = x0 + (r?.width ?? 0);
    const low: Point[] = r?.below ? [[0, 0], [x0, 0], [x0, -r.below], [x1, -r.below], [x1, 0], [W, 0]] : [[0, 0], [W, 0]], high: Point[] = r && r.top !== H ? [[W, H], [x1, H], [x1, r.top], [x0, r.top], [x0, H], [0, H]] : [[W, H], [0, H]];
    const walls: Parameters<typeof holes>[1] = new Map([['back', { wall: put('back wall', 'wall', [0, 0, s.counter], 0, 90, clean([...low, ...high])), start: [0, 0], turn: 0 }]]);
    if (s.left) walls.set('left', { wall: put('left wall', 'wall', [0, -s.left, s.counter], 90, 90, rect(0, 0, s.left, H)), start: [0, -s.left], turn: 90 });
    if (s.right) walls.set('right', { wall: put('right wall', 'wall', [W, 0, s.counter], -90, 90, rect(0, 0, s.right, H)), start: [W, 0], turn: -90 });
    holes(s.holes, walls, s.counter);
    if (s.top !== null) {
      // A range that stands on the floor parts the counter.
      const parts = r?.below ? [[0, x0], [x1, W]].filter(([a, z]) => z - a > 0.01) : [[0, W]];
      parts.forEach(([a, z], i) => put(parts.length > 1 ? `counter ${i + 1}` : 'counter', 'countertop', [a, -s.top!, s.counter], 0, 0, rect(0, 0, z - a, s.top!)));
      notes.push('Sinks and cooktops are cut out of the counter afterwards, as openings.');
    }
  } else if (s.kind === 'room') {
    const four = s.corners, c = four ? null : s.notch, D = four ? Math.max(...four.map(p => p[1])) : s.depth, W = four ? Math.max(...four.map(p => p[0])) : s.width;
    if (!more(W, D) || Object.values(s.walls).some(Boolean) && !more(s.height)) return none('Every size must be more than zero.');
    if (c && !more(c.width, c.depth)) return none('The corner that is left out: every size must be more than zero.');
    if (c && (c.width >= W - 1 || c.depth >= D - 1)) return none('The corner that is left out takes up the whole width or depth of the room.');
    // Anticlockwise from the front left corner. Each side with the wall it is, or null for the two of the corner left out.
    const w = c?.width ?? 0, d = c?.depth ?? 0;
    const cut = (corner: string, ring: Point[], plain: Point): Point[] => c?.corner === corner ? ring : [plain];
    const ring: Ring = four ? four : [...cut('front-left', [[0, d], [w, d], [w, 0]], [0, 0]), ...cut('front-right', [[W - w, 0], [W - w, d], [W, d]], [W, 0]),
      ...cut('back-right', [[W, D - d], [W - w, D - d], [W - w, D]], [W, D]), ...cut('back-left', [[w, D], [w, D - d], [0, D - d]], [0, D])];
    const walled = Object.values(s.walls).some(Boolean), k = (s.fall ?? 0) / 100;
    if (k < 0 || k && walled) return none(k < 0 ? 'The fall must be zero or more.' : 'A floor that falls can be drawn here only without tiled walls. Leave the fall out, and set the tilt of the floor afterwards.');
    const floor = k ? sloped('floor', 'floor', ring.map(([x, y]): Point => [x, y - D]), [0, -D, 0], 0, k) : put('floor', 'floor', [0, -D, 0], 0, 0, ring), walls: Parameters<typeof holes>[1] = new Map();
    let extra = 0;
    const sideOf = new Map<WallName, number>();
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], of: WallName | null = four ? (['front', 'right', 'back', 'left'] as const)[i] : p[1] === 0 && q[1] === 0 ? 'front' : p[1] === D && q[1] === D ? 'back' : p[0] === 0 && q[0] === 0 ? 'left' : p[0] === W && q[0] === W ? 'right' : null;
      if (of) sideOf.set(of, i);
      // The walls of the corner left out go with the two they join.
      const beside = c && c.corner.split('-') as WallName[];
      if (of ? !s.walls[of] : !beside!.every(x => s.walls[x])) return;
      const turn = Math.atan2(p[1] - q[1], p[0] - q[0]) * 180 / Math.PI, start: Point = [q[0], q[1] - D];
      const wall = put(of ? `${of} wall` : `corner wall ${++extra}`, 'wall', [...start, 0], turn, 90, rect(0, 0, Math.hypot(p[0] - q[0], p[1] - q[1]), s.height));
      if (of) walls.set(of, { wall, start, turn });
    });
    // A door is a way out of the floor too, also in a wall that gets no tile, where it is nothing else.
    const doors = s.holes.filter(h => h.type === 'door'); let laid = floor;
    doors.forEach((h, i) => {
      const name = doors.length > 1 ? `Door ${i + 1}` : 'Door', side = sidesOf(laid).find(x => !x.opening && x.side === sideOf.get(h.wall)), from = side ? side.length - h.across - h.width : 0;
      if (!side || !more(h.width) || h.across < -0.01 || from < -0.01) { if (!walls.has(h.wall) || !side) problems.push(!more(h.width) ? `${name}: every size must be more than zero.` : `${name} runs past the end of the ${h.wall} wall.`); return; }
      laid = putDoor(laid, null, { side: side.side, door: newDoorway(laid, side, 'in', { name, from: Math.max(0, tidy(from)), width: h.width, next: h.next ?? 'unknown', lower: h.lower ?? null, ...h.open === undefined ? {} : { open: h.open } }) });
    });
    floor.edges = laid.edges;
    holes(s.holes.filter(h => h.type !== 'door' || walls.has(h.wall)), walls, 0);
    if (s.outdoors) for (const x of surfaces) x.outdoors = true;
    if (s.outdoors && floor.place.tiltDeg === 0) notes.push('The floor is level. Outdoors, water has to run off it: say how much it falls to the front, or set its tilt afterwards to what was built.');
  } else if (s.kind === 'fireplace') {
    const { width: W, height: H, projection: P, opening: o, hearth: h, mantel: m } = s;
    if (!more(W, H, o.width, o.height, ...(h ? [h.width, h.depth] : []), ...(m ? [m.width, m.height] : [])) || P < 0 || o.depth < 0 || o.up < 0 || h && h.height < 0) return none('Every size must be more than zero.');
    const hx = h ? (W - h.width) / 2 : 0, hz = h?.height ?? 0, on = h !== null && hz > 0, base = hz + o.up;
    if (o.across < -0.01 || o.across + o.width > W + 0.01) problems.push('The firebox opening runs past the side of the fireplace.');
    if (base + o.height > H + 0.01) problems.push('The firebox opening is higher than the tile.');
    // The front stands on the hearth, and beside it on the floor.
    const bottom: Point[] = !on ? [[0, 0], [W, 0]] : hx <= 0.01 ? [[0, hz], [W, hz]] : [[0, 0], [hx, 0], [hx, hz], [W - hx, hz], [W - hx, 0], [W, 0]];
    const front = upright('front', P ? 'panel' : 'wall', [0, 0], 0, bottom, [[0, H], [W, H]]), low = front.place.z - place.z;
    if (P) {
      upright('left side', 'panel', [0, P], -90, [[0, 0], [P, 0]], [[0, H], [P, H]]);
      upright('right side', 'panel', [W, 0], 90, [[0, 0], [P, 0]], [[0, H], [P, H]]);
    }
    if (problems.length) return none(...problems);
    openIn(front, 'Firebox', 'fixture', o.across, base - low, o.width, o.height);
    if (o.depth) inside('firebox', [0, 0], 0, { ...o, up: base }, 0, { back: false, sill: o.up > 0 });
    if (m) {
      if (m.up < base + o.height - 0.01) problems.push('The mantel covers part of the firebox opening.');
      // Fixed to the wall before the tile, which stops round it. On top of the tile it takes nothing away, and reaches back to the wall behind.
      const deep = m.depth ?? tidy(inches(MANTEL)), on = openIn(front, 'Mantel', 'obstacle', (W - m.width) / 2, m.up - low, m.width, m.height) === 'none', back = on ? P : 0, t = place.turnDeg * Math.PI / 180, x = (W - m.width) / 2;
      if (deep <= 0) problems.push('The mantel: every size must be more than zero.');
      if (on) notes.push(m.up > H + 1 ? 'The mantel hangs above the tile, with bare wall between them.' : 'The mantel sits on top of the tile.');
      if (m.width > W + 0.01 && P && !on) notes.push('The mantel is wider than the fireplace. Cut it out of the sides afterwards if it returns to the wall.');
      notes.push('The mantel is drawn for the pictures and is on no list.');
      things.push({ id: 'mantel', name: `${name} mantel`, ...{ kind: PRESETS.mantel.kind, color: PRESETS.mantel.color, finish: PRESETS.mantel.finish }, size: [m.width, tidy(back + deep), m.height], turnDeg: place.turnDeg,
        at: { x: tidy(place.x + x * Math.cos(t) - back * Math.sin(t)), y: tidy(place.y + x * Math.sin(t) + back * Math.cos(t)), z: tidy(place.z + m.up) } });
    }
    if (h) {
      put('hearth', on ? 'other' : 'floor', [hx, -h.depth, hz], 0, 0, rect(0, 0, h.width, h.depth));
      if (on) {
        upright('hearth, front', 'other', [hx, -h.depth], 0, [[0, 0], [h.width, 0]], [[0, hz], [h.width, hz]]);
        upright('hearth, left end', 'other', [hx, 0], -90, [[0, 0], [h.depth, 0]], [[0, hz], [h.depth, hz]]);
        upright('hearth, right end', 'other', [hx + h.width, -h.depth], 90, [[0, 0], [h.depth, 0]], [[0, hz], [h.depth, hz]]);
      }
      if (hx < -0.01 && P) notes.push('The hearth is wider than the fireplace. The part of it that goes back beside the fireplace to the wall is not included.');
    }
    notes.push('The app does not check heat. Which tile, mortar and board may be used here, and how far wood must stay away from the opening, comes from the maker of the fireplace and the local code.');
  } else if (s.kind === 'tub') {
    const { width: W, depth: D, rim: R, height: H, past } = s;
    if (!more(W, D, R, H) || past < 0) return none('Every size must be more than zero.');
    if (H <= R) return none('The tile must go higher than the rim of the tub.');
    const endOf = { left: s.ends?.left ?? D + past, right: s.ends?.right ?? D + past }, walls = new Map<WallName, { wall: Surface; start: Point; turn: number }>();
    // Past the tub the side walls go down to the floor. Seen from in front, the left wall runs towards the back and the right one towards the entrance.
    const foot = (L: number): Point[] => L > D + 0.01 ? [[0, 0], [L - D, 0], [L - D, R], [L, R]] : [[0, R], [L, R]], { left: LL, right: LR } = endOf;
    if (!more(LL, LR)) return none('Every size must be more than zero.');
    // As over a shower, and as far out as the longest tiled side.
    const far = Math.max(D, ...(['left', 'right'] as const).filter(w => s.walls[w]).map(w => endOf[w])), over = s.ceiling ? overhead(s.ceiling, { x0: 0, x1: W, y0: -far, y1: 0 }, H) : null, top = over?.at ?? (() => H);
    if (over?.problems.length) return none(over.problems[0]);
    if (over) { over.add(put); notes.push(...over.notes); }
    if (s.walls.back) walls.set('back', { wall: upright('back wall', 'wall', [0, 0], 0, [[0, R], [W, R]], [[0, top(0, 0)], [W, top(W, 0)]]), start: [0, 0], turn: 0 });
    if (s.walls.left) walls.set('left', { wall: upright('left wall', 'wall', [0, -LL], 90, foot(LL), [[0, top(0, -LL)], [LL, top(0, 0)]]), start: [0, -LL], turn: 90 });
    if (s.walls.right) walls.set('right', { wall: upright('right wall', 'wall', [W, 0], -90, foot(LR).map(([u, z]): Point => [LR - u, z]).reverse(), [[0, top(W, 0)], [LR, top(W, -LR)]]), start: [W, 0], turn: -90 });
    if (s.apron) upright('front of the tub', 'other', [0, -D], 0, [[0, 0], [W, 0]], [[0, R], [W, R]]);
    s.niches.forEach((n, i) => {
      const at = walls.get(n.wall), title = s.niches.length > 1 ? `niche ${i + 1}` : 'niche';
      if (!at) problems.push(`There is no ${n.wall} wall for the ${title}.`);
      else if (!more(n.width, n.height, n.depth)) problems.push(`The ${title}: every size must be more than zero.`);
      else if (NICHE_FALL * n.depth >= n.height) problems.push(`The ${title} is too low for its sill to slope.`);
      else niche(at.wall, at.start, at.turn, n, title, `Niche ${i + 1}`, NICHE_FALL);
    });
    holes(s.holes ?? [], walls, 0, NICHE_FALL); problems.push(...flangeTrouble([...walls.values()].map(w => w.wall)));
    if (s.niches.length || s.holes?.some(h => h.depth > 0)) notes.push(`The sill of a niche${s.holes?.length ? ' or window' : ''} falls ${NICHE_FALL * 100}% towards the tub, our own starting value.`);
  } else if (s.kind === 'steps') {
    const { width: W, tread: T, landing: L } = s, k = s.fall / 100, n = s.rises?.length ?? s.count;
    if (!Number.isInteger(n) || n < 1 || n > 40) return none('Enter 1 to 40 steps.');
    const each = s.rises ?? Array.from({ length: n }, () => s.rise);
    if (!more(W, T, ...each) || L < 0 || k < 0) return none('Every size must be more than zero.');
    if (each.some(r => k * T >= r)) return none('The treads fall more than a step rises.');
    /** Height of each front edge. */ const tops = each.map((_, i) => each.slice(0, i + 1).reduce((a, r) => a + r, 0));
    for (let i = 0; i < n; i++) {
      const y = i * T, top = tops[i], deep = i < n - 1 ? T : L;
      upright(`riser ${i + 1}`, 'other', [0, y], 0, ((z): Point[] => [[0, z], [W, z]])(i ? tops[i - 1] + k * T : 0), [[0, top], [W, top]]);
      if (deep) sloped(i < n - 1 ? `tread ${i + 1}` : 'landing', 'floor', [[0, y], [W, y], [W, y + deep], [0, y + deep]], [0, y, top] as Spot, 0, k);
    }
    // The open ends under the treads, as one stepped face each, from the first riser to the back of the last tread.
    const D = (n - 1) * T + L, up = tops.flatMap((top, i): Point[] => { const deep = i < n - 1 ? T : L; return deep ? [[i * T, top], [i * T + deep, top + k * deep]] : []; });
    if (D > 0) for (const [on, title, from, turn, at] of [[s.sides?.left, 'left side', [0, D], -90, (y: number) => D - y], [s.sides?.right, 'right side', [W, 0], 90, (y: number) => y]] as [boolean | undefined, string, Point, number, (y: number) => number][]) if (on) {
      const ring = clean([[0, 0], [D, 0], ...up.slice().reverse()]).map(([y, z]): Point => [at(y), z]);
      put(title, 'other', [...from, 0], turn, 90, turn < 0 ? ring.reverse() : ring);
    }
    if (s.outdoors) for (const x of surfaces) x.outdoors = true;
    if (s.outdoors && !k) notes.push('The treads are level. Outdoors, water has to run off them.');
    notes.push('Sizes are before tile, which changes the height of the first and last step. Once tile is laid, the app works out each step with it and compares them with the building code. It does not check handrails.');
  } else {
    const { width: W, depth: D, height: H, up, faces: f } = s;
    if (!more(W, D, H) || up < 0) return none('Every size must be more than zero.');
    const face = (title: string, from: Point, turn: number, wide: number) => upright(title, 'panel', from, turn, [[0, up], [wide, up]], [[0, up + H], [wide, up + H]]);
    if (f.front) face('front', [0, 0], 0, W);
    if (f.right) face('right side', [W, 0], 90, D);
    if (f.back) face('back', [W, D], 180, W);
    if (f.left) face('left side', [0, D], -90, D);
    if (f.top) put('top', 'other', [0, 0, up + H], 0, 0, rect(0, 0, W, D));
    if (!surfaces.length) return none('Choose at least one face to tile.');
  }
  for (const x of surfaces) problems.push(...surfaceProblems(x).map(p => `${x.name}: ${p}`));
  return { surfaces, problems, notes, ...things.length ? { things } : {} };
}
const NICHE_FALL = 0.02;
/** Without corners that are given twice, or that lie on a straight side. */
const clean = (r: Ring): Ring => {
  const once = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return p[0] !== q[0] || p[1] !== q[1]; });
  return once.filter((p, i) => { const a = once[(i + once.length - 1) % once.length], c = once[(i + 1) % once.length]; return Math.abs((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) > 1e-6; });
};

/** Plumb walls on the sides of a floor of any shape, level at the top, `height` above the highest place of its edge. Sides that already have
 *  another surface rising from them are left out. */
export function wallsRound(job: Job, floor: Surface, height: number): Surface[] {
  const met = meetings(job), turned = Math.sign(signedArea(floor.outline)) || 1, taken = job.surfaces.map(s => s.id), made: Surface[] = [];
  const top = Math.max(...floor.outline.map(p => toRoom(floor, p)[2])) + height;
  for (const side of sidesOf(floor)) {
    if (side.opening || metBy(side, met).some(m => m.corner === 'inside')) continue;
    // Seen from over the floor, a wall runs from the end of its side to the start.
    const ends: [Vec3, Vec3] = [toRoom(floor, side.b), toRoom(floor, side.a)], [p, q] = turned > 0 ? ends : ends.reverse(), low = Math.min(p[2], q[2]), long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (long < 1) continue;
    const name = `${floor.name}, wall ${side.side + 1}`, id = newId(name, taken);
    taken.push(id);
    made.push({ ...newSurface(id, name, 'wall', 1, 1), outdoors: floor.outdoors, wet: floor.wet,
      outline: ([[0, p[2] - low], [long, q[2] - low], [long, top - low], [0, top - low]] as Ring).map(([u, v]) => [tidy(u), tidy(v)]),
      place: { x: tidy(p[0]), y: tidy(p[1]), z: tidy(low), turnDeg: tidy(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI), tiltDeg: 90 } });
  }
  return made;
}
