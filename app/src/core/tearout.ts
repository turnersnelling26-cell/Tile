// What comes out before the new work begins: old tile and what it is fixed to, by area and weight, fixtures, bags, and how much larger the room gets.
// Thicknesses are starting values of ours until somebody has opened the wall. Weights are from a printed table; where it has none, that is said.
import { workGroups } from './amounts.ts';
import { area, bounds, intersect, poly, subtract, union } from './geometry.ts';
import { newId, type Job, type Surface, type Tearout } from './job.ts';
import { faceOf, PRESETS } from './things.ts';
import { crossed, toRoom, type Vec3 } from './surface.ts';
import { formatArea, formatLength, inches, SQFT_MM2 } from './units.ts';
import { WEIGHT_SOURCE } from './words.ts';

export type OldFace = Tearout['faces'][number];
export type OldThing = Tearout['things'][number];
export type Cover = OldFace['cover'];
export type Behind = OldFace['behind'];

/** `psf`: pounds in a square foot for each inch of thickness, worked out from that table; null where it has none. `thick`: a usual thickness, our own starting value (mm). */
export const COVER_WORDS: Record<Cover, { name: string; psf: number | null; thick: number }> = {
  tile: { name: 'Ceramic or porcelain tile', psf: 4.7 / 0.375, thick: inches(0.375) }, stone: { name: 'Stone tile', psf: 6 / 0.375, thick: inches(0.5) },
  panel: { name: 'Acrylic or fiberglass panels', psf: null, thick: inches(0.25) }, vinyl: { name: 'Vinyl, linoleum or asphalt tile', psf: 4, thick: inches(0.125) }, none: { name: 'Nothing on it', psf: 0, thick: 0 },
};
export const BEHIND_WORDS: Record<Behind, { name: string; psf: number | null; thick: number }> = {
  drywall: { name: 'Drywall', psf: 4.4, thick: inches(0.5) }, 'cement-board': { name: 'Cement board', psf: 6, thick: inches(0.5) }, mortar: { name: 'Mortar bed', psf: 12, thick: inches(1) },
  plaster: { name: 'Plaster on lath', psf: 8, thick: inches(0.875) }, plywood: { name: 'Plywood', psf: 3.4, thick: inches(0.5) }, stays: { name: 'It stays: only the covering comes off', psf: 0, thick: 0 },
};
export const HAUL_WORDS: Record<Tearout['haul'], string> = { bags: 'In bags', dumpster: 'Into a dumpster', others: 'Somebody else hauls it' };
const LB = 0.45359237;
/** 40 lb and 1/2 in, our own starting values. */
export const BAG = 40 * LB, BOARD = inches(0.5);

/** Things in the room that may be in the way of the work, and are there already in a renovation. */
const OLD: Partial<Record<Job['things'][number]['kind'], string>> = { tub: 'Tub', toilet: 'Toilet', sink: 'Sink', basin: 'Washbasin', glass: 'Glass screen', 'glass-door': 'Glass door', 'glass-slider': 'Sliding glass door', 'shower-valve': 'Shower valve and trim' };
/** What is added with one click. */
export const ADD_THINGS: [string, boolean][] = [['Tub', false], ['Toilet', true], ['Vanity', true], ['Glass door', false], ['Shower pan', false], ['Valve and trim', false], ['Baseboard', true]];

/** How high the rim of an old tub is taken to be until it is said: that of the tub the app draws. */
const tubRim = () => inches(PRESETS.tub.size[2]);
const isFlat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
const isHole = (o: Surface['openings'][number]): boolean => o.type === 'window' || o.type === 'door' || o.type === 'obstacle';
/** Old tile runs past pipes and outlets and over what will be a niche; only real holes in the wall are left out. */
const oldArea = (s: Surface): number => area(subtract(union([poly(s.outline)]), union(s.openings.filter(isHole).map(o => poly(o.outline)))));

/** The walls and floors that will be tiled, as they probably are now. Curb, bench and niches are new work, so they are not in it, and neither is the pan of a shower: what stood there has to be
 *  said (`withStood`). Only a space from a video shows what is there; in a drawing glass, valves and whatever was chosen as a product belong to the new design. */
export function startTearout(job: Job): Tearout {
  const { groups } = workGroups(job), at = (s: Surface) => [...groups].find(([, list]) => list.includes(s))?.[0], things: OldThing[] = [], seen = scannedOnes(job);
  const faces = job.surfaces.filter(s => !crossed(job, s) && s.type !== 'other' && !['curb', 'niches', 'ready-niches', 'seats', 'ready-seats'].includes(at(s) ?? '') && (at(s) !== 'pan' || seen.has(s.id)) && (groups.size === 0 || at(s))).map((s): OldFace => at(s) === 'pan' ? faceFrom(s, 'mortar') : faceFrom(s, s.wet || isFlat(s) ? 'cement-board' : 'drywall'));
  for (const t of job.things) { const name = OLD[t.kind]; if (!name || t.part || !seen.size && !STANDS.has(t.kind)) continue; const had = things.find(x => x.name === name); if (had) had.count++; else things.push({ id: newId(name, things.map(x => x.id)), name, count: 1, keep: STANDS.has(t.kind), weight: null }); }
  return { faces, things, before1978: 'unknown', haul: 'bags', bag: BAG, board: BOARD };
}
/** What stands in a room and is most often put back: a tub, glass or a valve that is only drawn may as well be the new one, so those are asked for. */
const STANDS = new Set<Job['things'][number]['kind']>(['toilet', 'sink', 'basin']);
/** Surfaces that were drawn from a video of the room as it is. */
const scannedOnes = (job: Job): Set<string> => new Set((job.scans ?? []).flatMap(s => s.surfaces));

// ---- What stood there, as the contractor says it ----
export const STOOD = ['tub', 'tiled-shower', 'shower-pan', 'nothing'] as const;
export type Stood = { /** What stood where the shower or tub goes now. */ what?: typeof STOOD[number]; /** How high the old tile went, and where it began, over the floor (mm). */ tileTo?: number; tileFrom?: number; /** Whether the old floor of the room comes out. */ floorOut?: boolean };
const isTub = (name: string) => /\btub\b|bathtub/i.test(name) && !/spout|drain|faucet|door|screen|glass/i.test(name), isPan = (name: string) => /shower (pan|base|tray|stall|unit)|\bpan\b/i.test(name), EMPTY = 'Floor where the new shower goes', ABOVE = 'Wall above the old tile';
const wetWalls = (job: Job) => (workGroups(job).groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10), panOf = (job: Job) => (workGroups(job).groups.get('pan') ?? []).filter(s => s.type !== 'other'), roomFloors = (job: Job) => { const pan = new Set(panOf(job)); return job.surfaces.filter(s => s.type === 'floor' && isFlat(s) && !s.outdoors && !pan.has(s) && !crossed(job, s)); };
/** The part of a wall between two heights over the floor, less its real holes. */
const between = (s: Surface, low: number, high: number): number => { const z = s.place.z, b = bounds([s.outline]), from = Math.max(low, z + b.y0 - 1), to = Math.min(high, z + b.y1 + 1); return to <= from ? 0 : area(subtract(intersect([poly(s.outline)], [poly([[b.x0 - 1, from - z], [b.x1 + 1, from - z], [b.x1 + 1, to - z], [b.x0 - 1, to - z]])]), union(s.openings.filter(isHole).map(o => poly(o.outline))))); };
/** Puts what the contractor says into the list. The notes say what was taken for it, in words for the user. */
export function withStood(job: Job, was: Tearout, said: Stood): { tearout: Tearout; notes: string[] } {
  const notes: string[] = [], pan = panOf(job), ids = new Set(pan.map(s => s.id)), u = job.units, len = (n: number) => formatLength(n, u); let t = was;
  if (said.what) {
    t = { ...t, faces: said.what === 'tiled-shower' ? [...t.faces.filter(f => f.name !== EMPTY), ...pan.filter(s => !t.faces.some(f => f.surface === s.id || f.id === s.id)).map(s => faceFrom(s, 'mortar'))] : t.faces.filter(f => f.name !== EMPTY && !ids.has(f.surface ?? f.id)) };
    t = { ...t, things: t.things.filter(x => !(x.weight === null && (x.name === 'Tub' && said.what !== 'tub' || x.name === 'Shower pan' && said.what !== 'shower-pan'))) }; // what an earlier answer put in
    const add = (name: string) => { t = { ...t, things: [...t.things, { id: newId(name, t.things.map(x => x.id)), name, count: 1, keep: false, weight: null }] }; };
    if (said.what === 'tub' && !t.things.some(x => isTub(x.name))) add('Tub');
    if (said.what === 'shower-pan' && !t.things.some(x => isPan(x.name))) add('Shower pan');
    if (said.what === 'nothing') t = { ...t, faces: [...t.faces, { ...typedFace(t, 'floor'), id: newId(EMPTY, t.faces.map(f => f.id)), name: EMPTY, ...STAYS }] };
  }
  if (said.tileTo !== undefined || said.tileFrom !== undefined) {
    const seen = scannedOnes(job), walls = wetWalls(job), tub = said.what === 'tub' || t.things.some(x => !x.keep && isTub(x.name)), from = said.tileFrom ?? (tub ? tubRim() : 0), bare: number[] = []; let above = 0, below = 0, known = false;
    if (said.tileTo === undefined) notes.push('Say how high the old tile went as well: without it the walls keep the area of the new drawing.');
    else for (const s of walls) {
      if (seen.has(s.id)) { notes.push(`${s.name} was drawn from a video, so it keeps the area of the drawing.`); continue; }
      const old = t.faces.find(f => f.surface === s.id || f.id === s.id) ?? faceFrom(s, 'cement-board'), now = between(s, from, said.tileTo); bare.push(oldArea(s) - now); above += between(s, said.tileTo, Infinity); below += between(s, -Infinity, from);
      t = now > 1 ? { ...t, faces: [...t.faces.some(f => f.id === old.id) ? t.faces.map(f => f.id === old.id ? { ...f, area: now, surface: null } : f) : [...t.faces, { ...old, area: now, surface: null }]] } : { ...t, faces: t.faces.filter(f => f.id !== old.id) };
    }
    if (said.tileTo !== undefined && said.tileFrom === undefined && tub) notes.push(`The old tile is counted from the rim of the tub, taken as ${len(tubRim())} above the floor, our own starting value. Give its real height when it is known.`);
    const rest = bare.reduce((n, a) => n + Math.max(0, a), 0), few = 0.1 * SQFT_MM2;
    // The new board and tile go higher than the old tile did, so the wall over it comes out as well. What was said about it before stays.
    if (said.tileTo !== undefined) {
      const old = t.faces.find(f => f.name === ABOVE), others = t.faces.filter(f => f !== old); known = !!old;
      t = { ...t, faces: above > few ? [...others, { ...old ?? { ...typedFace(t, 'wall'), id: newId(ABOVE, others.map(f => f.id)), name: ABOVE, cover: 'none' as const, coverThick: 0 }, area: Math.round(above) }] : others };
    }
    if (rest > few) notes.push(`The new walls cover about ${formatArea(rest, u)} that had no old tile. ${[above > few && !known ? `The ${formatArea(above, u)} above it are counted as drywall that comes out, ${len(BEHIND_WORDS.drywall.thick)} thick: say so when it is plaster, or when it stays.` : '', below > few ? `The ${formatArea(below, u)} below it are in no weight: if a wall comes out there too, list it as one of its own, with its area.` : ''].filter(Boolean).join(' ')}`);
  }
  if (said.floorOut !== undefined) for (const s of roomFloors(job)) {
    const old = t.faces.find(f => f.surface === s.id || f.id === s.id);
    if (!said.floorOut) t = { ...t, faces: old ? t.faces.map(f => f === old ? { ...f, ...STAYS } : f) : [...t.faces, { ...faceFrom(s, 'cement-board'), ...STAYS }] };
    else if (!old || old.cover === 'none' && old.behind === 'stays') { const one = faceFrom(s, 'cement-board'); t = { ...t, faces: old ? t.faces.map(f => f === old ? { ...one, id: old.id } : f) : [...t.faces, one] }; }
  }
  return { tearout: t, notes };
}
/** The plain “Tub” or “Shower pan” that an answer put in, when it is now named closer: “Steel tub”. */
export const namedCloser = (t: Tearout, name: string): OldThing | undefined => t.things.find(x => x.weight === null && (x.name === 'Tub' && isTub(name) || x.name === 'Shower pan' && isPan(name)));
/** A wall or floor stays as it is. The floor of a room with a new shower is kept in the list as staying, so that nobody asks for it again; taken off once more it is gone. */
export function leaveFace(job: Job, t: Tearout, id: string): Tearout {
  const old = t.faces.find(f => f.id === id), floor = old && (panOf(job).length || wetWalls(job).length) && roomFloors(job).some(s => s.id === (old.surface ?? old.id)) && !(old.cover === 'none' && old.behind === 'stays');
  return { ...t, faces: floor ? t.faces.map(f => f === old ? { ...f, ...STAYS } : f) : t.faces.filter(f => f !== old) };
}
/** Nothing comes off and nothing comes out: said, and not forgotten. */
const STAYS = { cover: 'none', coverThick: 0, behind: 'stays', behindThick: 0 } as const;
/** What nobody has said yet about the room as it was. The new drawing cannot tell it, and weight, bags and price hang on it. */
export function tearoutAsks(job: Job, t: Tearout | undefined = job.tearout): string[] {
  if (!t) return [];
  const out: string[] = [], pan = panOf(job), walls = wetWalls(job), seen = scannedOnes(job), listed = (s: Surface) => t.faces.find(f => f.surface === s.id || f.id === s.id);
  if (pan.length && !pan.some(s => seen.has(s.id) || listed(s)) && !t.faces.some(f => f.name === EMPTY) && !t.things.some(x => isTub(x.name) || isPan(x.name))) out.push('What stood where the new shower goes: a tub, a tiled shower, a ready shower pan, or nothing? Nothing is counted for it yet.');
  const high = walls.filter(s => { const f = listed(s); return f && f.surface === s.id && f.cover !== 'none' && !seen.has(s.id); });
  if (high.length) out.push(`How high did the old tile go? Until it is said, ${high.map(s => s.name).join(', ')} ${high.length === 1 ? 'is' : 'are'} counted as high as the new tile.`);
  if (walls.length || pan.length) { const open = roomFloors(job).filter(s => !listed(s)); if (open.length) out.push(`Does the old floor come out, and what is it? ${open.map(s => s.name).join(', ')} ${open.length === 1 ? 'is' : 'are'} not in the list yet.`); }
  return out;
}
export const faceFrom = (s: Surface, behind: Behind): OldFace => ({ id: s.id, name: s.name, kind: isFlat(s) ? 'floor' : 'wall', surface: s.id, area: Math.round(oldArea(s)), cover: 'tile', coverThick: COVER_WORDS.tile.thick, behind, behindThick: BEHIND_WORDS[behind].thick });
/** One that is not in the drawing, such as a wall that will only be painted. */
export const typedFace = (t: Tearout, kind: OldFace['kind']): OldFace => { const name = kind === 'wall' ? 'Other wall' : 'Other floor'; return { id: newId(name, t.faces.map(f => f.id)), name, kind, surface: null, area: 0, cover: 'tile', coverThick: COVER_WORDS.tile.thick, behind: 'drywall', behindThick: BEHIND_WORDS.drywall.thick }; };

export type OldRow = OldFace & { /** As it is now (mm²). */ now: number; /** kg; null when part of it cannot be weighed. */ kg: number | null; /** From what is seen to what stays (mm). */ deep: number };
export type Gain = { /** "Left wall to right wall", or one wall. */ name: string; /** Now, between the faces of the old tile; null for a single wall. */ now: number | null; /** When the old is out. */ open: number; /** With the new board, mortar and tile on; null while no tile is laid. */ done: number | null };
export type TearoutSum = {
  rows: OldRow[]; /** mm² */ walls: number; floors: number; /** What comes out for good, and what is set aside. */ out: OldThing[]; kept: OldThing[];
  /** kg of all that can be weighed, and the names of what cannot. */ kg: number; unweighed: string[]; /** Solid, before it is broken up (mm³). */ solid: number; bags: number;
  gains: Gain[]; warnings: { text: string; source: string }[];
};
/** kg of an area this thick. */
const weigh = (mm2: number, thick: number, psf: number | null): number | null => psf === null ? (thick > 0 && mm2 > 0 ? null : 0) : mm2 / SQFT_MM2 * thick / 25.4 * psf * LB;

export function tearoutOf(job: Job, t: Tearout | undefined = job.tearout): TearoutSum | null {
  if (!t) return null;
  const rows = t.faces.map((f): OldRow => {
    const s = job.surfaces.find(x => x.id === f.surface), now = s && !crossed(job, s) ? oldArea(s) : f.area, a = weigh(now, f.coverThick, COVER_WORDS[f.cover].psf), b = weigh(now, f.behindThick, BEHIND_WORDS[f.behind].psf);
    return { ...f, now, kg: a === null || b === null ? null : a + b, deep: (f.cover === 'none' ? 0 : f.coverThick) + (f.behind === 'stays' ? 0 : f.behindThick) };
  });
  const some = (kind: OldFace['kind']) => rows.filter(r => r.kind === kind && r.deep > 0).reduce((n, r) => n + r.now, 0), out = t.things.filter(x => !x.keep && x.count > 0), kept = t.things.filter(x => x.keep && x.count > 0);
  // What can be weighed of a wall counts, also when its covering cannot.
  const part = (r: OldRow) => (weigh(r.now, r.coverThick, COVER_WORDS[r.cover].psf) ?? 0) + (weigh(r.now, r.behindThick, BEHIND_WORDS[r.behind].psf) ?? 0), faces = rows.reduce((n, r) => n + part(r), 0);
  return {
    rows, walls: some('wall'), floors: some('floor'), out, kept, kg: faces + out.reduce((n, x) => n + (x.weight ?? 0) * x.count, 0),
    unweighed: [...rows.filter(r => r.kg === null).map(r => `${COVER_WORDS[r.cover].name.toLowerCase()} of ${r.name}`), ...out.filter(x => x.weight === null).map(x => x.name)],
    solid: rows.reduce((n, r) => n + r.now * r.deep, 0), bags: t.haul === 'bags' ? Math.ceil(faces / t.bag - 1e-9) : 0, gains: gainsOf(job, t, rows), warnings: warningsOf(t, rows),
  };
}

/** Which way the face of a surface looks, in the room. */
export const facesOut = (s: Surface): Vec3 => { const [p, q] = [toRoom(s, [0, 0]), toRoom(s, [0, 0], 1)]; return [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; };
/** How the room grows, only for spaces that were measured to the face of the old tile: those from a video. */
function gainsOf(job: Job, t: Tearout, rows: OldRow[]): Gain[] {
  const measured = new Set((job.scans ?? []).flatMap(s => s.surfaces)), walls = rows.flatMap(r => { const s = job.surfaces.find(x => x.id === r.surface); return s && r.kind === 'wall' && measured.has(s.id) ? [{ r, s }] : []; }), used = new Set<string>(), out: Gain[] = [];
  const front = facesOut, scanOf = (s: Surface) => job.scans!.find(x => x.surfaces.includes(s.id))!;
  const mid = (s: Surface): Vec3 => { const b = bounds([s.outline]); return toRoom(s, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]); };
  /** What comes on in front of the studs again. */
  const fresh = (x: typeof walls[number]) => { const face = faceOf(job, x.s); return face > 0 ? (x.r.behind === 'stays' ? 0 : t.board) + face : null; };
  walls.forEach((a, i) => {
    if (used.has(a.r.id)) return;
    const n = front(a.s), from = mid(a.s), other = walls.slice(i + 1).find(b => { const m = front(b.s), to = mid(b.s); return !used.has(b.r.id) && n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < -0.999 && (to[0] - from[0]) * n[0] + (to[1] - from[1]) * n[1] + (to[2] - from[2]) * n[2] > 100; });
    if (other) {
      // Once the drawing is at the new board, the size between the old tile is only kept with the scan; and a size taped on the new board counts for more than one worked out.
      used.add(other.r.id); const to = mid(other.s), drawn = (to[0] - from[0]) * n[0] + (to[1] - from[1]) * n[1] + (to[2] - from[2]) * n[2], scan = scanOf(a.s), size = Math.abs(n[0]) > 0.5 ? 'width' as const : 'depth' as const, now = scan.board?.[size] ?? drawn, taped = scan.board && scan.taped.includes(size);
      const open = now + a.r.deep + other.r.deep, x = fresh(a), y = fresh(other), [p, q] = [faceOf(job, a.s), faceOf(job, other.s)];
      out.push({ name: `${a.r.name} to ${other.r.name}`, now, open, done: x === null || y === null ? null : taped ? drawn - p - q : open - x - y });
    } else { const x = fresh(a); out.push({ name: `${a.r.name}, further back`, now: null, open: a.r.deep, done: x === null ? null : a.r.deep - x }); }
  });
  return out;
}

const EPA_LEAD = 'https://www.epa.gov/lead/lead-renovation-repair-and-painting-program', EPA_ASBESTOS = 'https://www.epa.gov/asbestos/protect-your-family-exposures-asbestos', SILICA = 'https://www.law.cornell.edu/cfr/text/29/1926.1153', MINOR = 'https://www.law.cornell.edu/cfr/text/40/745.83';
/** What the law or its agencies ask before anything is broken out, in the United States. Read on 2026-12-24. */
function warningsOf(t: Tearout, rows: OldRow[]): { text: string; source: string }[] {
  const out: { text: string; source: string }[] = [], old = t.before1978, hard = rows.some(r => r.now > 0 && (r.cover === 'tile' || r.cover === 'stone' || r.behind === 'mortar' || r.behind === 'plaster' || r.behind === 'cement-board'));
  if (old !== 'no') out.push({ text: `${old === 'yes' ? 'The house is from before 1978' : 'Find out whether the house is from before 1978. If it is'}: whoever is paid to disturb painted surfaces there has to be certified for lead-safe work (EPA). Small repairs of up to 6 sq ft of paint in a room are excepted, but not when painted surfaces are demolished.`, source: `${EPA_LEAD} and ${MINOR}` });
  if (old !== 'no' || rows.some(r => r.cover === 'vinyl')) out.push({ text: `Old flooring, its backing and other building materials can hold asbestos. If in doubt, treat them as if they did and leave them alone until a trained and accredited professional has taken samples: do not sand, scrape, drill, sweep or vacuum them (EPA).`, source: EPA_ASBESTOS });
  if (hard) out.push({ text: 'Tile, mortar and cement board give off silica dust. For chipping hammers with a motor, OSHA’s Table 1 asks for water at the point of impact, or a shroud with a dust collector, and indoors a respirator of at least APF 10 as well.', source: SILICA });
  return out;
}

/** The order of work, for whoever does it. */
export function tearoutSteps(t: Tearout, sum: TearoutSum): string[] {
  const names = (list: OldThing[]) => list.map(x => `${x.name.toLowerCase()}${x.count > 1 ? ` (${x.count})` : ''}`).join(', '), floors = sum.rows.some(r => r.kind === 'floor' && r.deep > 0), walls = sum.rows.some(r => r.kind === 'wall' && r.deep > 0);
  return [
    'Take photos of everything as it is, also of damage that is there already.',
    'Open one small spot in every wall and floor first, and see what is behind the tile and how thick it is. Correct this list by it.',
    'Shut the water off and test the taps. Have the power to the room switched off at the panel, and test that it is.',
    'Close the door openings and air vents with plastic, and protect the way out and the floors that stay. Plug the drain.',
    ...sum.kept.length ? [`Take out and set aside, to be put back: ${names(sum.kept)}.`] : [], ...sum.out.length ? [`Take out for good: ${names(sum.out)}.`] : [],
    ...walls ? ['Take the walls down from the top. Cut along the line where the old wall stays. Look for pipes and wires before every deep cut.'] : [], ...floors ? ['Then the floor, down to what stays.'] : [],
    t.haul === 'bags' ? `Carry it out in bags of no more than ${Math.round(t.bag / LB)} lb (${Math.round(t.bag)} kg).` : t.haul === 'dumpster' ? 'Carry it into the dumpster. Ask the company how much weight it may hold: tile and mortar are heavy long before it is full.' : 'Leave it where the others pick it up, as agreed.',
    'Pull or drive in every nail and screw, and sweep up with a vacuum made for fine dust.',
    'Look at the open walls and floor: rot, mold, leaks, cut or weak studs and joists, loose subfloor. Write down and photograph what has to be repaired, and agree on its price before going on.',
    'Now is the time for blocking behind grab bars, glass hinges, a bench or a niche, and for the plumber to move the valve or drain.',
    'Measure the open space again, and once more when the new board is up. Enter those sizes before any tile is cut or glass is ordered.',
  ];
}
export const TEAROUT_NOTES = ['Thicknesses are our own starting values until a wall was opened.', `Weights are worked out from ${WEIGHT_SOURCE}. Wet or odd material weighs more.`, 'What the law asks depends on the place. The rules named here are for the United States, and the local building department decides about permits.'];

/** With one face changed. Another material brings its usual thickness, and a typed area lets go of the drawing. */
export function changeFace(t: Tearout, id: string, patch: Partial<OldFace>): Tearout {
  return { ...t, faces: t.faces.map(f => f.id !== id ? f : { ...f, ...patch, ...patch.cover && patch.coverThick === undefined ? { coverThick: COVER_WORDS[patch.cover].thick } : {}, ...patch.behind && patch.behindThick === undefined ? { behindThick: BEHIND_WORDS[patch.behind].thick } : {}, ...patch.area !== undefined ? { surface: null } : {} }) };
}
/** The usual lines "tear out" of the estimate say the same work as the counted ones. */
export const doubled = (job: Job): string | null => job.tearout ? job.offer.labor.find(l => l.of === 'typed' && !l.optional && l.count > 0 && /tear.?out|demo(lition)?\b/i.test(l.text) && job.offer.labor.some(x => x !== l && (x.of === 'old-walls' || x.of === 'old-floors')))?.text ?? null : null;
export const pounds = (kg: number): number => kg / LB;
/** "1,240 lb", or "560 kg" in a metric job: to the nearest ten, because the thicknesses are no better. */
export const weightWords = (kg: number, units: Job['units']): string => units === 'mm' ? `${(Math.round(kg / 5) * 5).toLocaleString('en-US')} kg` : `${(Math.round(pounds(kg) / 10) * 10).toLocaleString('en-US')} lb`;
