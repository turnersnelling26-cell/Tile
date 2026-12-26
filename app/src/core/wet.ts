// Waterproofing as it is installed: strips of a sheet membrane with their laps and how they come off the roll, the coats of a liquid one with what goes on
// each surface, and every corner, edge, pipe and drain that has to be sealed. Worked out from the drawing each time, like the tile and the boards.
// The rules are the makers' own, each with its page; what a maker does not say is marked as our starting value.
import { atDrain, cornerSpots, keptDry, workGroups, type Work } from './amounts.ts';
import { boardPlans, lengthOf, screwRows } from './boards.ts';
import { curbJoints } from './curbs.ts';
import { membraneOpen } from './curbless.ts';
import { area, bounds, intersect, offset, poly, rect, subtract, type Box, type Point, type Poly } from './geometry.ts';
import type { Group, Job, Material, Surface } from './job.ts';
import { contains } from './layout.ts';
import { readyIn, type InWall } from './niches.ts';
import { roundOf } from './round.ts';
import { toRoom, type Vec3 } from './surface.ts';
import { hasSteam, steamFound } from './steam.ts';
import { edgeAt, sidesOf, type Meeting } from './sides.ts';
import { onSurface } from './things.ts';
import { inches } from './units.ts';

/** What a maker asks for, read on 2026-12-24. Lengths in inches, films in mils (thousandths of an inch). */
export type WetRule = {
  maker: string; kind: 'sheet' | 'liquid';
  /** How far strips lie over each other. */ lap: number;
  /** How far the band, the fabric or the first coat goes from a corner: on each side, or on a floor and up the wall from it. */ corner: number; cove?: [floor: number, wall: number];
  /** What goes into the corners. */ band: string; must: boolean;
  /** Coats, the wet film of each where its sheet names one, and the dry film of all. */ coats: number; wet?: [number, number]; most?: number; dry?: string;
  corners: string; film: string; pipes: string; drain: string; height: string; flood: string; tile: string; source: string;
};
const HANDBOOK = 'Schluter Shower System Installation Handbook, 04/2026';
const KERDI: WetRule = {
  maker: 'Schluter', kind: 'sheet', lap: 2, corner: 2.5, band: 'KERDI-BAND', must: true, coats: 1,
  corners: 'Seams are lapped 2 in, or butted with KERDI-BAND centered over the joint (page 22). Band and corners lap at least 2 in, and go on every seam and fastener (page 7). KERDI-KERECK goes in all inside and outside corners (page 29).',
  film: 'Dampen a dry, porous wall. Burn thin-set in with the flat side, comb it with the KERDI-TROWEL or a 1/4 x 3/16 in V-notch, bed the sheet and work it down until it is fully covered behind, without air pockets (page 22).',
  pipes: 'Shower head, mixing valve and anything else that goes through takes KERDI-SEAL-PS or -MV, KERDI-FIX or another suitable sealant (page 22).',
  drain: 'The KERDI collar of the drain is bedded in thin-set on the bonding flange and the floor (pages 28 to 30). On a stainless steel flange it is glued with KERDI-FIX, at least 1 in wide (page 30).',
  height: 'At least up to the shower head (page 22).', flood: 'At least 24 hours after the membrane is finished (page 7).', tile: 'After the water test, which is strongly recommended before any tile (page 7).', source: HANDBOOK,
};
/** HYDRO BAN Sealing Tape is 5 in wide, so it covers 2 1/2 in on both sides of a corner; the sheet asks for 2 in. Read on 2026-12-25. */
const HYDRO_TAPE: WetRule = {
  maker: 'LATICRETE', kind: 'sheet', lap: 2, corner: 2.5, band: 'HYDRO BAN Sealing Tape', must: true, coats: 1,
  corners: 'Set the ready corners first, in fortified thin-set combed with a 1/4 x 3/16 in V-notch. Then the tape along the floor, and the upright corners last. It laps 2 in onto each corner piece and 2 in where two lengths meet, but not onto the tape beside it (pages 3 and 4).',
  film: 'Comb fortified thin-set with a 1/4 x 3/16 in V-notch, in one direction. Bed the sheet and smooth it from the middle out, without air pockets, at least 1/4 in clear of the floor. The floor goes in last (pages 3 and 4).',
  pipes: 'Comb thin-set round it, slide the HYDRO BAN collar over the pipe or valve and press it in without air pockets (pages 3 and 4).',
  drain: 'Bring the sheet over the bonding flange in fortified thin-set, up to the first bend of the drain (page 4). A ready shower pan has its own instructions.',
  height: 'The sheet names no height. Up to the shower head at least is our starting value.', flood: 'At least 24 hours after the final cure at 70 °F and 50% humidity; longer when it is cold or wet (page 4).', tile: 'At once where no flood test is asked for, otherwise after it (page 4).', source: 'HYDRO BAN Sheet Membrane data sheet DS-41-1026',
};
export const WET_RULES: Record<string, WetRule> = {
  'laticrete-hydro-ban-sheet': HYDRO_TAPE,
  // The board has no flood time of its own on its sheet; that of the tape is the same 24 hours.
  'laticrete-hydro-ban-board': { ...HYDRO_TAPE, height: 'Steam reaches the whole wall and the ceiling, so all of it is sealed.', flood: 'At least 24 hours after the tape is set (HYDRO BAN Sealing Tape data sheet DS-65494-0326, page 2).', tile: 'After the water test.', source: 'HYDRO BAN Board data sheet DS-40-0926' },
  'custom-redgard-fabric': {
    maker: 'Custom Building Products', kind: 'sheet', lap: 2, corner: 2, band: 'RedGard Seam Tape', must: true, coats: 1,
    corners: 'Seams are lapped at least 2 in, or butted with the seam tape over the joint. Ready RedGard corners go in at changes of plane, joined with the seam tape, lapped and in mortar (page 1).',
    film: 'Comb thin-set with at least a 1/4 x 3/16 in V-notch, only as much as is covered in about 5 minutes. Bed the fabric with a flat trowel or taping knife and work the air out from the middle (page 1).',
    pipes: 'Slide the RedGard mixing valve or pipe seal over it, lapped in mortar, and fill gaps with CUSTOM Commercial 100% Silicone Sealant (page 1).',
    drain: 'Bed the fabric in thin-set up to the edge of the flange, and in a bead of CUSTOM Commercial 100% Silicone Sealant on the flange. A clamping ring is tightened at once (page 1).',
    height: 'The sheet names no height. Up to the shower head at least is our starting value.', flood: 'Not sooner than 24 hours after the membrane is set, at moderate temperature (page 2).', tile: 'As soon as it is set, or after the water test (page 2).', source: 'RedGard Fabric Membrane data sheet TDS-550, January 7, 2026',
  },
  'schluter-kerdi': KERDI, 'schluter-kerdi-ds': KERDI,
  'custom-redgard': {
    maker: 'Custom Building Products', kind: 'liquid', lap: 0, corner: 2, band: 'Waterproofing Reinforcing Tape', must: false, coats: 2, most: 40, dry: 'at least 15 mils on a solid wall above the floor cove or tub',
    corners: 'Coat corners and where floor meets wall first, more than 2 in on either side. Tape set in the liquid is for extra protection at changes of plane, and over gaps wider than 1/8 in (page 5).',
    film: 'With a roller or brush at least two coats, the second at right angles to the first. It is pink when wet and solid red when dry, in 1 to 1-1/2 hours; in cold or damp conditions it can take 12. Fill pinholes before the second coat. No coat thicker than 40 mils wet (pages 5 and 7).',
    pipes: 'The sheet does not say how a pipe is sealed: coat up to it and seal round it.', drain: 'Coat from the bed onto the drain flange, set pieces of reinforcing fabric about 3 in long round it in the liquid, and coat everything again when it is dry (page 6).',
    height: 'The sheet names no height. Up to the shower head at least is our starting value.', flood: 'When both coats are fully dry, with no pink left (page 7).', tile: 'When dry; where the sun reaches it, cover it within 72 hours (page 7).', source: 'RedGard data sheet TDS-104, February 14, 2025',
  },
  'laticrete-hydro-ban': {
    maker: 'LATICRETE', kind: 'liquid', lap: 0, corner: 4, band: 'Waterproofing/Anti-Fracture Fabric, 6 in', must: false, coats: 2, wet: [15, 22], dry: '20 to 30 mils in all',
    corners: 'Fill corners and where floor meets wall smooth with fortified thin-set, then coat them first, about 8 in wide. Fabric is not needed in corners; 6 in fabric can be set there in the wet coat (pages 1 and 4).',
    film: 'Two coats, each 15 to 22 mils wet: check with a wet film gauge. It goes on light sage green and is ready for the second coat when it is evenly olive green (pages 2 and 4).',
    pipes: 'Pack the gap round a pipe with fortified thin-set, coat round it twice and bring the membrane up to the level of the tile. When dry, seal with LATASIL (page 4).', drain: 'A drain with a bonding flange, or a clamping ring with weep holes. Coat round and over the flange twice; when dry, run LATASIL where the membrane meets the throat of the drain (page 4).',
    height: 'The sheet names no height. Up to the shower head at least is our starting value.', flood: '2 hours after the final cure at 70 °F and 50% humidity, 24 hours after it at 50 to 69 °F; mortar beds have to be 72 hours old before they are coated (pages 2 and 5).', tile: 'When dry to the touch, after the flood test (pages 2 and 5).', source: 'HYDRO BAN data sheet DS-663-1026',
  },
  'mapei-aquadefense': {
    maker: 'MAPEI', kind: 'liquid', lap: 0, corner: 6, cove: [2, 4], band: 'Reinforcing Fabric', must: false, coats: 2, dry: 'at least about 20 mils in all',
    corners: 'Fill gaps over 1/32 in, then coat corners and where floor meets wall first, 6 in on both sides, twice. The fabric is optional: 2 in on the floor and 4 in up the wall, 3 in on each side of an upright corner (pages 4 and 7).',
    film: 'Two coats with a 3/8 in nap roller, each dried to an even color. Look for pinholes and coat them again (page 5).',
    pipes: 'Fill round the pipe, then brush the membrane round it and up onto it, twice. End it with a bead of silicone or urethane (page 5).', drain: 'Abrade and clean the flange, coat it twice, and run a bead of silicone or urethane at the throat of the drain (pages 4 and 5).',
    height: 'The sheet names no height. Up to the shower head at least is our starting value.', flood: 'At least 12 hours at 73 °F and 50% humidity; longer when it is colder (page 5).', tile: '30 to 50 minutes after the second coat; 8 hours for large and heavy tile mortar (page 5).', source: 'Mapelastic AquaDefense data sheet, 2025-06-13',
  },
};
/** For a membrane whose instructions were not read. */
const plain = (kind: WetRule['kind']): WetRule => ({ maker: '', kind, lap: 2, corner: 3, band: 'Band or fabric', must: false, coats: 0, corners: 'The instructions of this membrane were not read. 3 in on both sides of every corner is our starting value.', film: 'Coats and thickness are on its data sheet.', pipes: 'Seal every pipe by its data sheet.', drain: 'Run it onto the flange of the drain by its data sheet.', height: 'Up to the shower head at least is our starting value.', flood: 'As long after the last coat as its data sheet says.', tile: 'By its data sheet.', source: '' });
/** Boards that are waterproof themselves, and what is put on their joints. */
const READY: Record<string, { rule: string; seams: 'band' | 'sealant' }> = { 'schluter-kerdi-board': { rule: 'schluter-kerdi', seams: 'band' }, 'laticrete-hydro-ban-board': { rule: 'laticrete-hydro-ban', seams: 'sealant' }, 'jm-goboard': { rule: '', seams: 'sealant' } };
/** In a steam shower LATICRETE allows its board only with the tape (its data sheet, page 3): the sealant is not for steam. */
const readyRule = (product: string, steam: boolean) => steam && product === 'laticrete-hydro-ban-board' ? { rule: product, seams: 'band' as const } : READY[product];

export type Way = 'across' | 'up';
/** A surface, or the parts of a sloped shower floor together, which one membrane runs over. */
export type Face = { /** Id of its first surface. */ id: string; name: string; group: Group; surfaces: Surface[]; /** What the membrane covers: niches and windows are out of it, pipes and drains are not. */ shape: Poly[]; box: Box; at: (room: Vec3) => Point };
export type Strip = { /** M1, M2 ... in the order they are set. */ label: string; face: Face; shape: Poly; box: Box; /** Across the roll and along it, as cut: width and height as it hangs. */ size: Point; /** Something is cut out of it, or a side is not straight. */ cut: boolean };
export type Roll = { /** How much of its length is taken (mm). */ used: number; pieces: { strip: Strip; /** x along the roll, y across it. */ at: Box; turned: boolean }[] };
export type Sheeting = { material: Material; rule: WetRule; /** Length and width of a roll (mm). */ roll: Point; faces: { face: Face; way: Way; strips: Strip[]; /** Where strips lie over each other. */ laps: Poly[] }[]; strips: Strip[]; rolls: Roll[]; /** Area covered, and area cut off the rolls (mm²). */ area: number; cut: number };
export type Coating = { material: Material; rule: WetRule; faces: { face: Face; area: number; /** Of all coats together; null when its pail is not known. */ litres: number | null }[]; area: number; litres: number | null; /** Wet film of one coat that its own coverage comes to, in mils. */ mils: number | null };
/** A corner, edge or seam to be sealed. `on` holds its line on every face it lies on. */
export type Run = { /** T1, T2 ... Corners of one niche, bench or curb, and rows on one wall, share theirs. */ label: string; /** Where it is, in words. */ where: string; kind: 'inside' | 'outside' | 'seam' | 'screws'; /** What seals it: a band or fabric, or a bead of sealant. */ by: 'band' | 'sealant'; length: number; /** Between floor and wall. */ cove: boolean; on: { face: Face; a: Point; b: Point; /** How far it covers this face (mm). */ wide: number; inward: Point | null }[]; /** How many there are, for the seams of boards. */ count: number; /** The joint of a shower floor without a curb with the floor outside. */ entrance?: true };
export type Spot = { kind: 'inside' | 'outside' | 'pipe' | 'valve' | 'drain'; name: string; on: { face: Face; at: Point; /** Width and height of a drain or valve (mm). */ size: Point }[] };
export type WetFace = { face: Face; /** Ready: a board, tray or curb that is waterproof itself. Open: nothing is chosen. */ how: 'sheet' | 'liquid' | 'ready' | 'open'; by: string };
export type WetPlan = { faces: WetFace[]; sheets: Sheeting[]; coats: Coating[]; runs: Run[]; spots: Spot[]; /** Ready-made niches in wet walls, and whether a membrane goes over that wall. */ niches: (InWall & { membrane: boolean })[]; /** The rules for corners, pipes, drain and test: of the membrane, or of the maker of the boards. */ rule: WetRule | null; /** A steam shower. */ steam: boolean; problems: string[] };

/** The groups in the order they are waterproofed: walls first, the shower floor laps onto them (Schluter handbook, page 22; for the others our own order). */
const ORDER: Group[] = ['wet-walls', 'niches', 'ready-niches', 'seats', 'ready-seats', 'pan', 'curb', 'floors', 'outdoors', 'dry-walls'], WET: Group[] = ['wet-walls', 'niches', 'seats', 'ready-seats', 'pan', 'curb'];
/** mm: strips narrower than this are avoided where there is another way. Our starting value. */
const NARROW = inches(6);
const w = (b: Box) => b.x1 - b.x0, h = (b: Box) => b.y1 - b.y0, box = (p: Poly[]) => bounds(p.map(x => x.outer));

/** The faces that these surfaces make. A shower floor that falls from several sides is one: the membrane folds where they meet. */
export function facesOf(work: Work, list: Surface[]): Face[] {
  const out: Face[] = [], done = new Set<Surface>(), groupOf = new Map([...work.groups].flatMap(([g, all]) => all.map(s => [s, g] as const)));
  for (const s of list) {
    if (done.has(s)) continue;
    const group = groupOf.get(s) ?? 'floors', together = [s];
    if (group === 'pan') for (const x of together) for (const m of work.all) if (m.corner === 'flat') { const o = m.one.surface === x ? m.other.surface : m.other.surface === x ? m.one.surface : null; if (o && list.includes(o) && groupOf.get(o) === 'pan' && !together.includes(o)) together.push(o); }
    together.forEach(x => done.add(x));
    const single = together.length === 1, at = (p: Vec3): Point => { if (!single) return [p[0], p[1]]; const [u, v] = onSurface(s, p); return [u, v]; };
    const outer = single ? [poly(s.outline)] : offset(offset(together.map(x => poly(x.outline.map(p => at(toRoom(x, p))))), 1), -1);
    const holes = together.flatMap(x => x.openings.filter(o => o.type !== 'pipe' && o.type !== 'drain').map(o => poly(o.outline.map(p => at(toRoom(x, p)))))), shape = holes.length ? subtract(outer, holes) : outer;
    if (shape.length) out.push({ id: s.id, name: single ? s.name : s.name.split(',')[0], group, surfaces: together, shape, box: box(outer), at });
  }
  return out;
}

/** Where a shower floor without a curb lies open to the room: every stretch of its edge that has no wall or bench, and the floor drawn outside it. */
export type Entrance = { on: Surface; a: Point; b: Point; inward: Point; length: number; floor: Surface | null };
/** mm: a gap shorter than this is a matter of drawing. */
const GAP = 100;
/** None for a floor that has a curb on any side: what is open there is a fault, and findings.ts says so. */
export function entrances(work: Work, face: Pick<Face, 'group' | 'surfaces'>): Entrance[] {
  const mine = new Set(face.surfaces), curbs = new Set(work.groups.get('curb')), pan = new Set(work.groups.get('pan')); if (face.group !== 'pan') return [];
  const met = work.all.filter(m => mine.has(m.one.surface) || mine.has(m.other.surface)); if (met.some(m => curbs.has(m.one.surface) || curbs.has(m.other.surface)) || curbs.size && facesOf(work, [...pan]).length === 1) return [];
  const floors = work.job.surfaces.filter(s => s.type === 'floor' && !pan.has(s));
  return face.surfaces.flatMap(s => sidesOf(s).filter(x => !x.opening).flatMap((x): Entrance[] => {
    const at = (d: number): Point => [x.a[0] + (x.b[0] - x.a[0]) * d / x.length, x.a[1] + (x.b[1] - x.a[1]) * d / x.length], [p, q] = [toRoom(s, x.a), toRoom(s, x.b)], along = (r: Vec3) => r.reduce((t, v, i) => t + (v - p[i]) * (q[i] - p[i]), 0) / x.length;
    // What stands along this side, or carries on the same shower floor, leaves the rest open.
    let free: Point[] = [[0, x.length]];
    for (const m of met) {
      const here = m.one.surface === s ? m.one : m.other.surface === s ? m.other : null, there = here === m.one ? m.other : m.one; if (!here || here.opening || here.side !== x.side || there.opening || floors.includes(there.surface)) continue;
      const o = m.one, on = (d: number) => along(toRoom(o.surface, [o.a[0] + (o.b[0] - o.a[0]) * d / o.length, o.a[1] + (o.b[1] - o.a[1]) * d / o.length])), [lo, hi] = [on(m.from), on(m.from + m.length)].sort((a, b) => a - b);
      free = free.flatMap(([u, v]): Point[] => [[u, Math.min(v, lo)], [Math.max(u, hi), v]]).filter(([u, v]) => v - u > 1);
    }
    return free.filter(([u, v]) => v - u > GAP).map(([u, v]) => {
      const [mx, my] = at((u + v) / 2), out = toRoom(s, [mx - x.inward[0] * 30, my - x.inward[1] * 30]), floor = floors.find(f => { const [fx, fy, off] = onSurface(f, out); return Math.abs(off) < 300 && contains([f.outline], [fx, fy]); }) ?? null;
      return { on: s, a: at(u), b: at(v), inward: x.inward, length: v - u, floor };
    });
  }));
}

type Raw = { shape: Poly; box: Box };
/** The strips over one face, hung next to each other or laid on top of each other, each a lap over the one before. */
function stripsOver(f: Face, way: Way, [long, wide]: Point, lap: number): { raw: Raw[]; laps: Poly[] } {
  const flat = way === 'across', { x0, x1, y0, y1 } = f.box, [u0, u1, v0, v1] = flat ? [x0, x1, y0, y1] : [y0, y1, x0, x1], cell = (a: number, b: number, c: number, d: number) => poly(flat ? rect(a, c, b - a, d - c) : rect(c, a, d - c, b - a));
  const starts = (lo: number, hi: number, most: number) => { const out = [lo]; while (hi - out.at(-1)! > most + 0.5) out.push(out.at(-1)! + most - lap); return out; };
  const raw: Raw[] = [], laps: Poly[] = [], rows = starts(v0, v1, wide), runs = starts(u0, u1, long);
  rows.forEach((v, r) => {
    const top = Math.min(v1, v + wide);
    if (r) laps.push(...intersect(f.shape, [cell(u0, u1, v, v + lap)]));
    runs.forEach((u, k) => { if (k) laps.push(...intersect(f.shape, [cell(u, u + lap, v, top)])); for (const shape of intersect(f.shape, [cell(u, Math.min(u1, u + long), v, top)])) { const b = bounds([shape.outer]); if (w(b) > 3 && h(b) > 3) raw.push({ shape, box: b }); } });
  });
  return { raw, laps };
}
type Place = { n: number; at: Box; turned: boolean };
/** Cuts pieces off rolls: the longest first, and shorter or narrower ones beside them, so that every cut goes straight across or along. Sizes are width and height as they hang. */
export function offRolls(sizes: Point[], [long, wide]: Point): { used: number; pieces: Place[] }[] {
  type Column = { y: number; wide: number; used: number; pieces: { n: number; turned: boolean; along: number; across: number }[] };
  const shelves: { long: number; taken: number; columns: Column[] }[] = [], ways = ([a, b]: Point) => [{ along: a, across: b, turned: false }, { along: b, across: a, turned: true }].filter(x => x.across <= wide + 0.5 && x.along <= long + 0.5);
  const shortest = (n: number) => Math.min(...ways(sizes[n]).map(x => x.along), Infinity);
  for (const n of sizes.map((_, i) => i).sort((a, b) => shortest(b) - shortest(a) || Math.max(...sizes[b]) - Math.max(...sizes[a]) || a - b)) {
    let best: { waste: number; put: () => void } | null = null;
    for (const v of ways(sizes[n])) {
      const piece = { n, ...v }, better = (waste: number, put: () => void) => { if (!best || waste < best.waste) best = { waste, put }; };
      for (const s of shelves) {
        for (const c of s.columns) if (v.across <= c.wide + 0.5 && c.used + v.along <= s.long + 0.5) better(c.wide - v.across, () => { c.pieces.push(piece); c.used += v.along; });
        if (s.taken + v.across <= wide + 0.5 && v.along <= s.long + 0.5) better(wide + s.long - v.along, () => { s.columns.push({ y: s.taken, wide: v.across, used: v.along, pieces: [piece] }); s.taken += v.across; });
      }
    }
    const go = best as { waste: number; put: () => void } | null, v = ways(sizes[n]).sort((a, b) => a.along - b.along)[0];
    if (go) go.put(); else if (v) shelves.push({ long: v.along, taken: v.across, columns: [{ y: 0, wide: v.across, used: v.along, pieces: [{ n, ...v }] }] });
  }
  const rolls: { used: number; pieces: Place[] }[] = [];
  for (const s of shelves.sort((a, b) => b.long - a.long)) {
    let roll = rolls.find(r => r.used + s.long <= long + 0.5);
    if (!roll) rolls.push(roll = { used: 0, pieces: [] });
    for (const c of s.columns) { let x = roll.used; for (const p of c.pieces) { roll.pieces.push({ n: p.n, turned: p.turned, at: { x0: x, x1: x + p.along, y0: c.y, y1: c.y + p.across } }); x += p.along; } }
    roll.used += s.long;
  }
  return rolls;
}
const sizeOf = (r: Raw): Point => [w(r.box), h(r.box)];
type Wish = { surface: string; way: Way };
/** Every face in strips, across or upright, whichever way takes the least off the rolls all together. */
export function laySheets(faces: Face[], roll: Point, lap: number, wishes: Wish[] = []): { ways: Way[]; laid: ReturnType<typeof stripsOver>[]; rolls: ReturnType<typeof offRolls> } {
  const options = faces.map(f => { const wish = wishes.find(x => f.surfaces.some(s => s.id === x.surface))?.way; return (wish ? [wish] : ['up', 'across'] as const).map(way => ({ way: way as Way, ...stripsOver(f, way as Way, roll, lap) })); });
  const against = options.map((all, i) => all.map(o => 150 * o.raw.length + 400 * o.raw.filter(r => Math.min(w(r.box), h(r.box)) < NARROW && Math.min(w(faces[i].box), h(faces[i].box)) > NARROW).length));
  const now = options.map(() => 0), cost = () => offRolls(options.flatMap((o, i) => o[now[i]].raw.map(sizeOf)), roll).reduce((t, r, k) => t + r.used + (k ? 500 : 0), 0) + now.reduce((t, k, i) => t + against[i][k], 0);
  let best = cost();
  for (let round = 0, better = true; better && round < 3; round++) { better = false; options.forEach((all, i) => { for (let k = 0; k < all.length; k++) { const was = now[i]; if (k === was) continue; now[i] = k; const c = cost(); if (c < best - 1e-6) { best = c; better = true; } else now[i] = was; } }); }
  const laid = options.map((o, i) => o[now[i]]);
  return { ways: laid.map(x => x.way), laid, rolls: offRolls(laid.flatMap(x => x.raw.map(sizeOf)), roll) };
}

/** Sheets that are 1 m wide by their data sheets, though their names give it otherwise. */
const METER = ['laticrete-hydro-ban-sheet', 'custom-redgard-fabric'];
/** Length and width of a roll (mm), from its name and the area it holds: "KERDI, 1 m wide roll, 54 sq ft". */
export function rollOf(m: Pick<Material, 'name' | 'pack'> & { product?: string }): Point | null {
  const wide = METER.includes(m.product ?? '') ? 1 : +(/(\d+(?:\.\d+)?) m wide/.exec(m.name)?.[1] ?? 0);
  return m.pack.kind !== 'roll' || !m.pack.area || !wide ? null : [Math.round(m.pack.area / (wide * 1000) / 100) * 100, wide * 1000];
}
/** Litres in a pail, from what its coverage counts for: "1 gal pail, shower pan liner (IAPMO), all coats". */
const GALLON = 3.785411784, pailOf = (m: Material): number | null => { const g = /(\d+(?:\.\d+)?) gal/.exec(`${m.packFor ?? ''} ${m.name}`); return m.pack.litres ?? (g ? +g[1] * GALLON : null); };
export const gallons = (litres: number) => litres / GALLON;

const plans = new WeakMap<Job, WetPlan>();
/** All of the waterproofing of a job. */
export function wetPlan(job: Job): WetPlan {
  const had = plans.get(job); if (had) return had;
  const made = plan(job); plans.set(job, made); return made;
}
/** What is left of the line between a floor and a wall, as shares of it, where no channel of the floor stands within 1 in of that wall. The body of a KERDI-LINE is 1 in longer than its grate at both ends. */
function besideChannel(a: Surface, b: Surface, p: Vec3, q: Vec3, length: number): Point[] {
  const d = q.map((v, i) => (v - p[i]) / length), out: Point[] = [[0, 1]];
  for (const s of [a, b]) for (const o of s.openings) if (o.type === 'drain') {
    const at = o.outline.map(r => { const x = toRoom(s, r).map((v, i) => v - p[i]), t = x[0] * d[0] + x[1] * d[1] + x[2] * d[2]; return { t, off: Math.hypot(...x.map((v, i) => v - d[i] * t)) }; }), ts = at.map(x => x.t), [lo, hi] = [Math.min(...ts) - inches(1), Math.max(...ts) + inches(1)];
    if (Math.min(...at.map(x => x.off)) < inches(1) && at.filter(x => x.off < inches(1)).length > 1 && hi - lo > inches(12)) out.splice(0, out.length, ...out.flatMap(([u, v]): Point[] => [[u, Math.min(v, lo / length)], [Math.max(u, hi / length), v]]));
  }
  return out.filter(([u, v]) => (v - u) * length > 10);
}
/** The collar of a channel seals this corner, so the band runs only beside the channel. */
export function collarSeals(m: Meeting): boolean {
  if (m.corner !== 'inside' || m.length < 10) return false;
  const s = m.one, along = (d: number): Point => [s.a[0] + (s.b[0] - s.a[0]) * d / s.length, s.a[1] + (s.b[1] - s.a[1]) * d / s.length], left = besideChannel(s.surface, m.other.surface, toRoom(s.surface, along(m.from)), toRoom(s.surface, along(m.from + m.length)), m.length);
  return left.length !== 1 || left[0][1] - left[0][0] < 0.99;
}
function plan(job: Job): WetPlan {
  const work = workGroups(job), steam = hasSteam(job), ready = keptDry(job), stuff = new Map(job.materials.map(m => [m.id, m])), membraneOf = (s: Surface) => s.waterproofing ? stuff.get(s.waterproofing) ?? null : null, problems: string[] = [];
  const rule = (m: Material): WetRule => WET_RULES[m.product ?? ''] ?? plain(rollOf(m) ? 'sheet' : 'liquid');
  // A mat under a dry floor is not waterproofing; a membrane that is known is drawn wherever it is.
  const list = ORDER.flatMap(g => (work.groups.get(g) ?? []).filter(s => WET.includes(g) || g === 'ready-niches' && s.wet || WET_RULES[membraneOf(s)?.product ?? ''] || s.wet && membraneOf(s) && membraneOf(s)!.pack.kind !== 'roll'));
  const faces = [...Map.groupBy(list, s => `${s.waterproofing ?? ''}/${ready.get(s)?.id ?? ''}`).values()].flatMap(same => facesOf(work, same)).sort((a, b) => list.indexOf(a.surfaces[0]) - list.indexOf(b.surfaces[0]));
  const about = faces.map((face): WetFace => { const [s] = face.surfaces, m = membraneOf(s), dry = ready.get(s); return m ? { face, how: rule(m).kind, by: m.name } : dry ? { face, how: 'ready', by: dry.name } : { face, how: 'open', by: '' }; });
  const open = about.filter(x => x.how === 'open'); if (open.length) problems.push(`Gets wet, and nothing keeps it dry yet: ${open.map(x => x.face.name).join(', ')}.`);

  // ---- Strips and coats ----
  let count = 0;
  const sheets: Sheeting[] = [], coats: Coating[] = [];
  for (const [id, mine] of Map.groupBy(about.filter(x => x.how === 'sheet' || x.how === 'liquid'), x => x.face.surfaces[0].waterproofing!)) {
    const material = stuff.get(id)!, r = rule(material), own = mine.map(x => x.face), covered = own.map(f => area(f.shape)), all = covered.reduce((a, b) => a + b, 0);
    if (r.kind === 'liquid') {
      const pail = pailOf(material), per = pail && material.pack.area ? pail / material.pack.area : null;
      coats.push({ material, rule: r, area: all, litres: per && all * per, mils: per && r.coats ? per * 1e6 / r.coats / 0.0254 : null, faces: own.map((face, i) => ({ face, area: covered[i], litres: per && covered[i] * per })) });
      continue;
    }
    const roll = rollOf(material); if (!roll) { problems.push(`${material.name}: how wide and long its roll is, is not known, so its strips are not laid out.`); continue; }
    const { ways, laid, rolls } = laySheets(own, roll, inches(r.lap), job.build?.membrane), strips: Strip[] = [];
    const parts = own.map((face, i) => { const mineToo = laid[i].raw.map((x): Strip => ({ label: `M${++count}`, face, shape: x.shape, box: x.box, size: sizeOf(x), cut: area([x.shape]) < w(x.box) * h(x.box) - 200 })); strips.push(...mineToo); return { face, way: ways[i], strips: mineToo, laps: laid[i].laps }; });
    const placed = rolls.flatMap(x => x.pieces).length; if (placed < strips.length) problems.push(`${material.name}: ${strips.length - placed} of its strips do not fit on a roll.`);
    sheets.push({ material, rule: r, roll, faces: parts, strips, rolls: rolls.map(x => ({ used: x.used, pieces: x.pieces.map(p => ({ strip: strips[p.n], at: p.at, turned: p.turned })) })), area: all, cut: rolls.reduce((t, x) => t + x.used * roll[1], 0) });
  }
  const boards = boardPlans(job, work).filter(p => READY[p.product] && p.surfaces.some(x => ready.get(x.surface) === undefined || ready.get(x.surface)!.id === p.part.id));
  const first = [...sheets, ...coats].map(x => x.rule).find(r => r.source) ?? WET_RULES[boards.map(p => readyRule(p.product, steam).rule).find(Boolean) ?? ''] ?? [...sheets, ...coats][0]?.rule ?? null, main = first;

  // ---- Corners, edges and the seams of boards ----
  const at = new Map(faces.flatMap(f => f.surfaces.map(s => [s, f] as const))), runs: (Omit<Run, 'label' | 'where'> & { names: string[] })[] = [];
  const sealantOnly = (s: Surface) => ready.get(s)?.product === 'jm-goboard', lined = (f: Face, p: Vec3, q: Vec3, wide: number, inward: Vec3 | null) => { const a = f.at(p), b = f.at(q), i = inward && f.at(inward); return { face: f, a, b, wide, inward: i && [i[0] - a[0], i[1] - a[1]] as Point }; };
  const collar = job.parts.some(x => x.role === 'drain' && x.count > 0 && x.product === 'schluter-kerdi-line-center');
  const corner = main ? inches(main.corner) : 0, sheet = main?.kind === 'sheet';
  for (const m of work.all) {
    const [f, g] = [at.get(m.one.surface), at.get(m.other.surface)]; if (!main || !f || !g || f === g || atDrain(m) || m.length < 10) continue;
    if (m.corner !== 'inside' && (!sheet || ready.get(m.one.surface) && ready.get(m.one.surface) === ready.get(m.other.surface) && f.group === 'curb' && g.group === 'curb')) continue; // a ready curb has no seam at its own edges, and a liquid runs over an edge
    if (m.corner !== 'inside' && f.group === 'ready-seats' && g.group === 'ready-seats') continue; // one block of foam
    if (f.group === 'ready-niches' || g.group === 'ready-niches') continue; // sealed the way its maker says, see niches.ts
    const s = m.one, along = (d: number): Point => [s.a[0] + (s.b[0] - s.a[0]) * d / s.length, s.a[1] + (s.b[1] - s.a[1]) * d / s.length], [p, q] = [toRoom(s.surface, along(m.from)), toRoom(s.surface, along(m.from + m.length))], step = (x: typeof s, p: Vec3): Vec3 => { const n = toRoom(x.surface, [x.a[0] + x.inward[0], x.a[1] + x.inward[1]]), o = toRoom(x.surface, x.a); return [p[0] + n[0] - o[0], p[1] + n[1] - o[1], p[2] + n[2] - o[2]]; };
    const flat = (x: Surface) => Math.abs(x.place.tiltDeg) < 45, cove = m.corner === 'inside' && flat(m.one.surface) !== flat(m.other.surface), band = Math.max(0, ...[m.one, m.other].flatMap(x => edgeAt(x).strips.map(id => stuff.get(id)!)).filter(x => x.product === 'schluter-kerdi-band').map(x => x.size[1])), half = Math.max(corner, band > 2 * corner + 5 ? band / 2 : 0), wide = (x: Surface) => cove && main.cove ? inches(flat(x) ? main.cove[0] : main.cove[1]) : half;
    // Along a channel at a wall its own collar goes up the wall, so the band only runs beside it.
    const free = collar && cove ? besideChannel(m.one.surface, m.other.surface, p, q, m.length) : [[0, 1] as Point], on3 = (t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    for (const [from, to] of free) runs.push({ kind: m.corner === 'inside' ? 'inside' : m.corner === 'outside' ? 'outside' : 'seam', by: sealantOnly(m.one.surface) && sealantOnly(m.other.surface) ? 'sealant' : 'band', names: [f.name, g.name], length: m.length * (to - from), cove, count: 1, on: [m.one, m.other].map((x, i) => lined(i ? g : f, on3(from), on3(to), wide(x.surface), step(x, on3(from)))) });
  }
  // Without a curb the waterproofing would end where the shower meets the floor of the room: that joint is sealed too.
  if (main) for (const f of faces) for (const x of entrances(work, f)) {
    const g = x.floor && at.get(x.floor), p = toRoom(x.on, x.a), q = toRoom(x.on, x.b); if (g && runs.some(r => r.kind === 'seam' && r.on.some(o => o.face === f) && r.on.some(o => o.face === g))) { for (const r of runs) if (r.kind === 'seam' && r.on.some(o => o.face === f) && r.on.some(o => o.face === g)) r.entrance = true; continue; }
    const into = toRoom(x.on, [x.a[0] + x.inward[0], x.a[1] + x.inward[1]]);
    runs.push({ kind: 'seam', by: 'band', names: [f.name, x.floor?.name ?? 'Floor of the room'], length: x.length, cove: false, count: 1, entrance: true, on: [lined(f, p, q, corner, into), ...g ? [lined(g, p, q, corner, [2 * p[0] - into[0], 2 * p[1] - into[1], 2 * p[2] - into[2]])] : []] });
  }
  const rank = (r: typeof runs[number]) => (r.kind === 'inside' ? 0 : r.kind === 'outside' ? 1 : 2) * 100 + Math.min(...r.on.map(x => faces.indexOf(x.face)));
  runs.sort((a, b) => rank(a) - rank(b));
  for (const p of boards) for (const x of p.surfaces) {
    const f = at.get(x.surface), { seams } = readyRule(p.product, steam); if (!f) continue;
    const over = (kind: Run['kind'], all: typeof x.seams) => { if (all.length) runs.push({ kind, by: seams, names: [f.name], length: lengthOf(all), cove: false, count: all.length, on: all.map(s => lined(f, toRoom(x.surface, s.a), toRoom(x.surface, s.b), seams === 'band' ? corner : inches(1), null)) }); };
    over('seam', x.seams); if (seams === 'band') over('screws', screwRows(work, x));
  }
  if (main) for (const { surface: s, a, b } of curbJoints(work)) { const f = at.get(s), band = ready.get(s)?.product?.startsWith('schluter') || steam && main.maker === 'LATICRETE'; if (f && ready.get(s)) runs.push({ kind: 'seam', by: band ? 'band' : 'sealant', names: [f.name], length: Math.hypot(...a.map((v, i) => v - b[i])), cove: false, count: 1, on: [lined(f, a, b, band ? corner : inches(1), null)] }); }

  // ---- Corners by the piece, and what goes through ----
  const wetList = faces.filter(f => WET.includes(f.group)).flatMap(f => f.surfaces), spots: Spot[] = cornerSpots(work, wetList).map(c => ({ kind: c.kind, name: c.kind === 'inside' ? 'Inside corner' : 'Outside corner', on: [...new Set(c.surfaces.flatMap(s => at.get(s) ?? []))].map(face => ({ face, at: face.at(c.at), size: [0, 0] as Point })) }));
  for (const f of faces) for (const s of f.surfaces) for (const o of s.openings) {
    const r = roundOf(o), b = bounds([o.outline]); if (o.type !== 'drain' && !(o.type === 'pipe' && r)) continue;
    const mid = f.at(toRoom(s, r?.at ?? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])), had = o.type === 'drain' && spots.find(x => x.kind === 'drain' && x.on.some(y => y.face === f && Math.hypot(y.at[0] - mid[0], y.at[1] - mid[1]) < inches(6)));
    if (!had) spots.push({ kind: o.type === 'drain' ? 'drain' : r!.d > 65 ? 'valve' : 'pipe', name: o.name, on: [{ face: f, at: mid, size: [w(b), h(b)] }] });
  }
  const high = Math.max(-Infinity, ...spots.filter(x => x.kind === 'pipe' || x.kind === 'valve').flatMap(x => x.on.map(y => toRoom(y.face.surfaces[0], y.at)[2]))), walls = faces.filter(f => f.group === 'wet-walls').map(f => ({ f, top: Math.max(...f.surfaces[0].outline.map(p => toRoom(f.surfaces[0], p)[2])) })), short = walls.filter(x => x.top < high - 1);
  if (faces.some(f => entrances(work, f).length)) problems.push(...membraneOpen(job, main?.maker ?? ''));
  if (short.length) problems.push(`${short.map(x => x.f.name).join(', ')}: ends below the highest pipe of the shower. ${main?.height ?? ''}`);
  for (const c of coats) if (c.mils && c.rule.wet && (c.mils < c.rule.wet[0] - 0.5 || c.mils > c.rule.wet[1] + 0.5)) problems.push(`${c.material.name}: the coverage entered comes to ${Math.round(c.mils)} mils wet for each coat, and its sheet asks for ${c.rule.wet.join(' to ')}.`);
  if (sheets.some(x => !x.rule.source) || coats.some(x => !x.rule.source)) problems.push(`The instructions of ${[...sheets, ...coats].filter(x => !x.rule.source).map(x => x.material.name).join(', ')} were not read: laps, coats and waiting times here are for you to fill in from its data sheet.`);
  // What is ruled out for steam, what nobody has read, and the ceiling. What has to be done is among the steps.
  const found = steam ? steamFound(job) : null; if (found) problems.unshift(...found.out, ...found.open.filter(t => !found.buts.includes(t)));
  const base = (n: string) => n.split(',')[0], named = runs.map((r): Omit<Run, 'label'> => { const { names, ...rest } = r, [p, q] = names, inside = groupOf(r.on) !== 'pan' && q !== undefined && base(p) === base(q); return { ...rest, where: q === undefined ? r.on[0].face.group === 'niches' ? base(p) : p : inside ? base(p) : [r.on[0], r.on[1]].map((o, i) => o?.face.group === 'niches' ? base(names[i]) : names[i]).join(' to ') }; }), keys = [...new Set(named.map(r => `${r.kind} ${r.where}`))];
  return { faces: about, sheets, coats, runs: named.map(r => ({ ...r, label: `T${keys.indexOf(`${r.kind} ${r.where}`) + 1}` })), spots, niches: readyIn(job).filter(x => x.wall.wet).map(x => ({ ...x, membrane: !!x.wall.waterproofing })), rule: main, steam, problems };
}
const groupOf = (on: Run['on']): Group => on[0].face.group;
/** The runs that share a label, as one line of a list. */
export type RunRow = { label: string; kind: Run['kind']; by: Run['by']; where: string; cove: boolean; count: number; length: number; /** Width of a band that is wider than the usual one (mm). */ wide: number | null; /** See Run. */ entrance?: true };
export function runRows(p: WetPlan): RunRow[] {
  return [...Map.groupBy(p.runs, r => r.label)].map(([label, all]) => ({ label, kind: all[0].kind, by: all[0].by, where: all[0].where, cove: all.every(r => r.cove), count: all.reduce((t, r) => t + r.count, 0), length: all.reduce((t, r) => t + r.length, 0), ...all[0].entrance ? { entrance: true as const } : {}, wide: all[0].kind === 'inside' && p.rule?.kind === 'sheet' && all.every(r => r.on.every(o => o.wide > inches(p.rule!.corner) + 3)) ? 2 * all[0].on[0].wide : null }));
}
/** Whether there is anything to show: a job without wet surfaces or membrane has no such sheet. */
export const hasWet = (p: WetPlan): boolean => p.faces.length > 0;
