// Looks for pieces that are too narrow to cut or that would look poor, and for a better place to start the pattern.
import { TRIM_UNDER } from './trimFits.ts';
import { inlayOf, isTile, settingOf, type FieldLayer, type Job, type Layer, type Material, type Surface } from './job.ts';
import { movementProblems } from './edges.ts';
import { courseProblems } from './courses.ts';
import { acrossDoors } from './across.ts';
import { inDoorways, overlapProblems, throughProblems } from './through.ts';
import { levelProblems } from './level.ts';
import { patternLevelProblems } from './repeats.ts';
import { whyLoose } from './sheets.ts';
import { cornerProblems } from './sides.ts';
import { othersOf, stepSize } from './mix.ts';
import { area, bounds, hullOf, intersect, offset, poly, rect, rotate, sides, signedArea, smallestRect, subtract, union, type Point, type Poly, type Ring } from './geometry.ts';
import { heatsOf } from './heat.ts';
import { panelProblems, withoutRows } from './panels.ts';
import { lowOf, raisedProblems, setTight } from './raised.ts';
import type { Product } from './catalog.ts';
import { narrowParts } from './inlay.ts';
import { laidFrom, layAnew, layerAreas, layoutSurface, withoutTongues, type Piece, type SurfaceLayout } from './layout.ts';
import { tooLevel } from './shower.ts';
import { findSurface, surfaceProblems } from './surface.ts';
import { fittingProblems } from './things.ts';
import { doorProblems } from './doorways.ts';
import { fixtureProblems } from './fixtures.ts';
import { thinProblems } from './stand.ts';
import { baseGaps } from './wallBase.ts';
import { shapeFor } from './tileShape.ts';
import { formatLength, inches } from './units.ts';

/** Our own choice. */
const POINT = 3;
/** mm: a cut of just the limit is not under it, whatever the rounding. */
const EVEN = 0.05;
/** mm²: thin spots no larger than this, at the corners where a round hole meets the edge of a tile, come from the way thin parts are found. Measured: up to 7 mm² at holes of 1 1/4 to 4 in, against 19 and more for a strip that is 10 mm wide and 2 mm long. A neck that is 1/16 in under the limit passes with them. */
const SPECK = 8;
/** Whether a thin part is only the heel of a slanted cut: a three-cornered bit whose longest side is grown together with the tile, so it neither sticks out nor snaps. It comes where a mitered end
 *  begins a little in from the edge, as on the top of a curb that turns the corner with a trim along it. The way thin parts are found takes the blunt corner there for one. */
function heel(p: Poly, tile: Poly): boolean {
  const r = p.outer.filter((b, i) => { const a = p.outer.at(i - 1)!, c = p.outer[(i + 1) % p.outer.length], long = Math.hypot(c[0] - a[0], c[1] - a[1]); return Math.hypot(b[0] - a[0], b[1] - a[1]) > EVEN && (long < EVEN || Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / long > EVEN); });
  if (r.length !== 3 || p.holes.length) return false;
  const way = Math.sign(signedArea(r)), sides = r.map((a, i) => { const b = r[(i + 1) % 3], long = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2 + way * (b[1] - a[1]) / long * 0.5, y = (a[1] + b[1]) / 2 - way * (b[0] - a[0]) / long * 0.5; return { long, grown: area(intersect([poly(rect(x - 0.1, y - 0.1, 0.2, 0.2))], [tile])) > 0 }; }).sort((a, b) => b.long - a.long);
  return sides[0].grown && !sides[1].grown && !sides[2].grown;
}
/** Whether nothing but straight cuts along walls, ceiling or floor made this piece of its tile: then it is all of the tile that lies inside its own hull. Round a niche or an outlet it is not. */
const cutStraight = (p: Poly, whole: Poly): boolean => !p.holes.length && area(intersect([poly(hullOf(p.outer))], [whole])) < area([p]) * 1.01 + 2;
/** How wide a piece is that is nothing but a rectangle, lying any way. Null for every other shape. */
export function plainWidth(p: Poly): number | null {
  const r = p.outer; if (r.length !== 4 || p.holes.length) return null;
  const sides = r.map((a, i): Point => { const b = r[(i + 1) % 4]; return [b[0] - a[0], b[1] - a[1]]; }), long = sides.map(([x, y]) => Math.hypot(x, y));
  return sides.every(([x, y], i) => { const n = (i + 1) % 4; return long[i] > 1 && Math.abs(x * sides[n][0] + y * sides[n][1]) / long[i] < 0.02; }) ? Math.min(...long) : null;
}
/** True when any part of the piece, such as the leg left beside an outlet, is narrower than `width`. */
export function isNarrow(drawn: Piece, width: number): boolean {
  if (!drawn.cut || width <= 0 || drawn.material.shape === 'pebble') return false; // along an edge a setter takes another pebble instead of cutting one
  // Most cuts are plain rectangles, and a look for the best start judges thousands: those are measured. Near the limit the slow way decides, as for every other shape.
  const plain = plainWidth(drawn.shape);
  if (plain !== null) {
    if (plain > width + 0.2) return false;
    if (plain < width - 0.2 && (plainWidth(poly(drawn.whole)) ?? 0) > width + 0.2) return true;
  }
  return narrowOnce(drawn, width);
}
/** What was found for a cut, by its outline and that of its tile from the tile's own corner, to a thousandth of a millimetre. Along an edge the same cut comes again in every tile or every second row, and a look
 *  for the best start judges the same wall dozens of times: scales and lanterns with their many corners took most of a minute. The judging itself uses the moved outlines, so that it never depends on which came first. */
const judged = new Map<string, boolean>(), JUDGED = 20000;
function narrowOnce(drawn: Piece, width: number): boolean {
  const [ox, oy] = drawn.whole[0], home = (r: Ring): Ring => r.map(([x, y]) => [Math.round((x - ox) * 1000) / 1000, Math.round((y - oy) * 1000) / 1000]), shape: Poly = { outer: home(drawn.shape.outer), holes: drawn.shape.holes.map(home) }, whole = home(drawn.whole);
  const key = [width, whole, shape.outer, ...shape.holes].join('|'), had = judged.get(key); if (had !== undefined) return had;
  const narrow = narrowAnew({ ...drawn, shape, whole }, width); if (judged.size >= JUDGED) judged.clear(); judged.set(key, narrow); return narrow;
}
function narrowAnew(drawn: Piece, width: number): boolean {
  const piece = withoutTongues(drawn);
  // Beside a round hole the corners of the notch count as thin by a speck, although the tile is wide there.
  const round = piece.shape.outer.length > piece.whole.length + 8, thin = narrowParts([piece.shape], width - EVEN).filter(p => (!round || area([p]) > SPECK) && !heel(p, piece.shape));
  if (area(thin) <= 1) return false;
  // A tile that comes with sharp points, such as a fish scale, is not flagged for having them. Cut down its middle, half a point stays, which is
  // thin a little further up: up to POINT times the thin part of the whole tile there is let through.
  const own = narrowParts([poly(piece.whole)], width);
  if (!own.length || !offset([piece.shape], -width / 2).length) return true;
  // Cut straight across, a scale has a tip at both ends of the cut wherever its rows start. It is thick enough in the middle, and has no leg as beside an outlet.
  return !cutStraight(piece.shape, poly(piece.whole)) && thin.some(p => area([p]) > Math.max(1, POINT * area(own.filter(o => intersect([o], [p]).length))));
}

/** The narrowest cut to aim for (mm) when a start is looked for: the user's limit, but for small tile on sheets no more than half a tile, or every cut would count.
 *  A penny round is so small that less than a quarter of one is what a setter leaves out: our own choice. */
export const leastCut = (job: Job, m: Material): number => m.sheet || m.pack.kind === 'sheet' ? Math.min(job.rules.minPiece, Math.min(...m.size) / (m.shape === 'round' ? 4 : 2)) : job.rules.minPiece;
/** mm²: tile with a face under 9 sq in is mosaic, by the usual meaning of the word in the trade. */
const MOSAIC = 9 * 645.16;
const small = (m: Material): boolean => !!m.sheet || m.pack.kind === 'sheet' || m.size[0] * m.size[1] < MOSAIC && Math.min(...m.size) > 0;
/** The narrowest cut that is not reported as a problem (mm). For mosaic that is the least which a good start can always reach, whatever the width of the room, because nobody can
 *  put right what no start avoids. Cuts at both ends of a straight row can be brought to half a tile less half a joint. Where every other row starts half a tile on, as hexagons and scales do, moving
 *  one row moves the other the wrong way, and what is left is half of that again less a joint: a quarter of a tile less three quarters of a joint. */
export const flagCut = (job: Job, m: Material, layer?: Layer): number => {
  const least = leastCut(job, m), t = Math.min(...m.size), j = m.sheet?.joint ?? (layer?.type === 'field' ? layer.joint : 0), p = layer?.type === 'field' ? layer.pattern : null;
  return !small(m) ? least : Math.min(least, m.shape === 'round' || m.shape === 'hexagon' || m.shape === 'fish-scale' || m.sheet?.offset || p?.type === 'running-bond' && p.offset ? t / 4 - 0.75 * j : (t - j) / 2);
};

/** The same for a piece of field tile. The dots on a sheet of octagons are cut along with them wherever the wall falls, so they are not judged. */
export const tooNarrow = (job: Job, layer: Layer, p: Piece, width = flagCut(job, p.material, layer)): boolean => !(layer.type === 'field' && layer.soldAs && othersOf(layer.pattern).includes(p.material.id) && layer.material !== p.material.id && Math.max(...p.material.size) < DOT) && isNarrow(p, width);
/** mm: no more than this is a dot. Our own choice. */
const DOT = 30;
/** mm²: a chip of mosaic no larger than this, 3/16 in square, is left out and the grout fills its place. Our own choice. */
const CHIP = 23;
/** Whether a small tile is cut on the slant: where the slopes of a shower floor meet, or at a wall that runs askew. Every size of cut comes along there wherever the mosaic starts, so none is reported. */
function slanted(p: Piece, layer: Layer): boolean {
  if (!p.cut || layer.type !== 'field') return false;
  const way = ([a, b]: Point, [c, d]: Point) => ((Math.atan2(d - b, c - a) * 180 / Math.PI - layer.rotationDeg) % 180 + 180) % 180, off = (u: number, v: number) => Math.min(Math.abs(u - v), 180 - Math.abs(u - v)), r = p.shape.outer, own = [0, 90, ...p.whole.map((q, i) => way(q, p.whole[(i + 1) % p.whole.length]))];
  return r.length <= p.whole.length + 4 /* not round a hole */ && r.some((q, i) => { const to = r[(i + 1) % r.length]; return Math.hypot(to[0] - q[0], to[1] - q[1]) > 3 && own.every(o => off(way(q, to), o) > 3); });
}
/** The tile as it was before the holes for pipes and the valve were drilled: a hole is no narrow cut, and its plate covers what is left beside it (the drawing still shows it, and pipes.ts moves the pipe). The same piece where none touches it. */
function undrilled(s: Surface, layer: Layer, p: Piece): Piece {
  const by = 'edgeJoint' in layer ? layer.edgeJoint : 0, b = bounds([p.whole]), holes = s.openings.filter(o => o.type === 'pipe').flatMap(o => { const c = bounds([o.outline]); return c.x0 < b.x1 + by && c.x1 > b.x0 - by && c.y0 < b.y1 + by && c.y1 > b.y0 - by ? offset([poly(o.outline)], by + 0.1) : []; });
  const gone = holes.length ? intersect(holes, [poly(p.whole)]) : []; if (area(gone) < 0.5) return p;
  const shape = union([p.shape, ...gone]).sort((x, y) => area([y]) - area([x]))[0]; return { ...p, shape, area: area([shape]) };
}
/** The pieces of a surface that have a part too narrow to cut. Inlay goes by the shop limit of its own layer. */
export const narrowPieces = (job: Job, layout: SurfaceLayout, least: typeof flagCut = flagCut, joined = acrossDoors(job)): Piece[] => layout.layers.flatMap(({ layer, pieces }) => {
  const on = job.surfaces.find(s => s.id === layer.surface), across = on ? inDoorways(on) : () => false; // what goes on in the next room is the rest of a tile, not a cut. What is known to be one tile is judged as one, on the floor that has most of it
  const shop = inlayOf(layer);
  if (layer.type === 'mosaic') return []; // no chip is nipped narrower than its own limit
  return pieces.filter(p => { const x = joined.get(p); if (x) return x.own === p && x.whole.cut && !small(p.material) && tooNarrow(job, layer, x.whole, least(job, p.material, layer)); return !p.shape.outer.some((a, i, r) => across(a, r[(i + 1) % r.length])) && (shop ? p.thin || p.weak : !(small(p.material) && (p.area < CHIP || slanted(p, layer))) && tooNarrow(job, layer, p, least(job, p.material, layer))); });
});

/** A drawing whose largest pieces miss their stone by no more than this part can give way without anybody seeing it. Our own choice. */
const HAIR = 0.02;
/** The pieces that are larger than one tile of their stone, by stone, and how much smaller all of them would have to be to fit. */
export function tooLarge(pieces: Piece[]): { material: Material; pieces: Piece[]; /** 0.99: one hundredth smaller. */ fits: number }[] {
  return [...new Set(pieces.map(p => p.material))].filter(m => !m.clay /* it is formed at any size */).flatMap(m => {
    const [long, short] = sides([[0, 0], [m.size[0], 0], m.size]), size = (p: Piece) => { const box = bounds([p.shape.outer]), wide = [box.x1 - box.x0, box.y1 - box.y0]; return m.grain === 'any' || m.grain === 'drawn' ? sides(p.whole) : m.grain === 'level' ? wide : wide.reverse(); };
    const big = pieces.filter(p => { if (p.material !== m) return false; const [a, b] = size(p); return a > long + 0.01 || b > short + 0.01; });
    return big.length ? [{ material: m, pieces: big, fits: Math.min(...big.map(p => { const [a, b] = size(p); return Math.min(long / a, short / b); })) }] : [];
  });
}
/** Whether pieces are too large by so little that a wider joint or a smaller drawing takes it up. */
export const hairTooLarge = (big: ReturnType<typeof tooLarge>): boolean => big.length > 0 && big.every(x => x.fits >= 1 - HAIR);

/** Things about an inlay to settle before it is cut, in words for the user. */
export function inlayProblems(layout: SurfaceLayout): string[] {
  return layout.layers.flatMap(({ layer, pieces }) => {
    if (!inlayOf(layer)) return [];
    const problems: string[] = [], stones = [...new Set(pieces.map(p => p.material))], large = tooLarge(pieces), hair = layer.type === 'inlay' && hairTooLarge(large);
    for (const { material: m, pieces: big } of large) problems.push(`${layer.name}: ${big.length === 1 ? '1 piece does' : `${big.length} pieces do`} not fit in one tile of ${m.name}${m.grain === 'any' ? '' : ' with its veins running that way'}. ${hair ? 'It is a matter of a hair: with a slightly wider joint between the pieces they fit.' : 'Use a larger stone, or a smaller largest piece.'}`);
    if (stones.some(m => Math.abs(m.thickness - stones[0].thickness) > 0.01)) problems.push(`${layer.name}: its stones are not all the same thickness, so the faces will not be level unless each is bedded to suit.`);
    return problems;
  });
}

/** Joints wider or narrower than the data sheet of what fills them allows. Says nothing where that is not entered. */
export function fillProblems(job: Job, surface: Surface): string[] {
  const len = (n: number) => formatLength(n, job.units), wrong = (what: string, width: number, id: string | null) => {
    const m = job.materials.find(x => x.id === id);
    return !m?.joints || width >= m.joints[0] - 0.05 && width <= m.joints[1] + 0.05 ? [] : [`${what} is ${len(width)} wide, and ${m.name} is made for ${len(m.joints[0])} to ${len(m.joints[1])}. Choose another ${m.type}, or change the joint.`];
  };
  return [...job.layers.filter(l => l.surface === surface.id).flatMap(l => l.joint > 0 ? wrong(`${l.name}: the joint`, l.joint, l.grout) : [] /* set tight: nothing is grouted */), ...surface.movementJoints.flatMap(j => wrong('A movement joint', j.width, j.sealant))];
}

/** The joint (mm) the maker names for a tile, as the catalog has it: its narrowest. Null where the source names none, or only one for outdoors and this is indoors. */
export function makersJoint(p: Product, outdoors: boolean): number | null {
  const said = p.facts.find(f => /^(joint its maker recommends|grout joint)$/i.test(f.label))?.value, all = said && (outdoors || !/^exterior/i.test(said)) ? [...said.matchAll(/(\d+)(?:\/(\d+))?\s*(?:in\b|")/g)].map(n => inches(Number(n[1]) / Number(n[2] ?? 1))) : [];
  return all.length ? Math.min(...all) : null;
}
/** Tile laid with a narrower joint than its maker names. Something to know and to decide, not a fault: the job does not carry the catalog, so its products are handed in. */
export function jointNotes(job: Job, surface: Surface, products: Product[], layers?: string[]): string[] {
  const len = (n: number) => formatLength(n, job.units);
  return [...tightParts(job, surface, layers), ...new Set(job.layers.flatMap(l => l.type !== 'field' || l.surface !== surface.id || layers && !layers.includes(l.id) ? [] : laidFrom(job, l).flatMap(id => {
    const m = job.materials.find(m => m.id === id), p = m?.product ? products.find(p => p.id === m.product) : undefined, least = p ? makersJoint(p, surface.outdoors) : null;
    return !p || !least || l.joint >= least - 0.1 ? [] : [`${p.maker} names a joint of ${len(least)} for ${p.name}, and it is laid with ${l.joint > 0 ? len(l.joint) : 'none'}. Tile differs a little in size, and a narrower joint shows it: lay it with ${len(least)}, or ask the maker and the setter first.`];
  })))];
}
/** Two parts laid with an area each, one against the other. Each keeps its own gap along its side, so together they leave twice that; and where no tile lies under both, nobody grouts it. */
function tightParts(job: Job, surface: Surface, layers?: string[]): string[] {
  const own = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === surface.id), parts = own.filter(l => l.region && job.materials.find(m => m.id === l.material)?.bumps !== 'ledger' /* stacked stone is set tight */); if (parts.length < 2) return [];
  const rooms = layerAreas(job, surface.id), len = (n: number) => formatLength(n, job.units), name = (l: FieldLayer) => `${job.materials.find(m => m.id === l.material)?.name ?? l.name} (${l.id})`;
  return parts.flatMap((a, i) => parts.slice(i + 1).flatMap(b => {
    if (layers && !layers.includes(a.id) && !layers.includes(b.id)) return [];
    const [p, q] = [a, b].map(l => rooms.get(l)!.room), wide = a.edgeJoint + b.edgeJoint, near = (d: number) => area(intersect(offset(p, d), q)) > 25; if (!near(wide + 1)) return [];
    if (near(0.5)) return [`NO JOINT between ${name(a)} and ${name(b)}: they touch. Leave a joint between their areas.`];
    let strip = intersect(offset(p, wide + 0.1), offset(q, wide + 0.1)); for (const { room, grouted } of rooms.values()) strip = subtract(subtract(strip, room), grouted);
    // Only where one lies along the other, not where two corners meet.
    const bare = area(strip) > 25 * wide, joint = Math.max(a.joint, b.joint), twice = !near(joint + 1), how = `Lay the second again with an area that begins ${len(wide)} inside the first: then one joint is left, and it is grouted`;
    return bare ? [`NO GROUT between ${name(a)} and ${name(b)}: no tile lies under the two, so the ${twice ? `${len(wide)} ` : ''}between them is grouted by neither. ${how}; or lay field tile under both first.`] : twice && joint > 0 ? [`WIDE JOINT between ${name(a)} and ${name(b)}: each keeps its own joint along its side, together ${len(wide)}. ${how}.`] : [];
  }));
}

/** A real profile whose height does not go with the tile it ends. Its maker sells it by that height; a little more is taken up by the mortar, less leaves the edge
 *  of the tile standing out. A stand-in has no height worth checking. */
export function trimProblems(job: Job, surface: Surface): string[] {
  const len = (n: number) => formatLength(n, job.units), find = (id: string) => job.materials.find(m => m.id === id), fields = job.layers.filter((l): l is FieldLayer => l.type === 'field' && l.surface === surface.id);
  const shown = [...fields.flatMap(l => l.trim ? [{ id: l.trim.strip, tiles: [l.material] }] : []), ...surface.edges.filter(e => e.free || typeof e.laps === 'number' && e.laps > 0).flatMap(e => e.strips.map(id => ({ id, tiles: fields.map(l => l.material) })))];
  return [...new Set(shown.flatMap(({ id, tiles }) => {
    const trim = find(id), all = tiles.flatMap(t => find(t) ?? []);
    if (!trim?.product || !trim.thickness || trim.thickness < 1 /* a sealing band, not a profile */ || !all.length || all.some(t => trim.thickness >= lowOf(t) - TRIM_UNDER /* a raised face: raisedNotes gives both heights */ && trim.thickness <= t.thickness + 3.2)) return [];
    const t = all[0], low = trim.thickness < t.thickness;
    return [`${trim.name} is ${len(trim.thickness)} high and ${t.name} is ${len(t.thickness)} thick, so the ${low ? 'edge of the tile would stand out above it' : 'trim would stand out above the tile'}. Choose the ${low ? 'next height up' : 'height that goes with the tile'}.`];
  }))];
}

/** Mats whose maker names a smallest tile, side by side (mm): the fact “Smallest tile” of the catalog, which a test compares. The sources speak of the tile and make no
 *  exception for tile that comes on sheets, so each chip of a sheet is judged by its own size. */
export const MAT_LEAST: Record<string, number> = {
  'schluter-ditra': inches(2), 'schluter-ditra-xl': inches(2), 'schluter-ditra-heat': inches(2), 'schluter-ditra-heat-duo': inches(2), 'custom-redgard-uncoupling-mat': inches(2), 'laticrete-strata-heat-mat': inches(3.5),
};
/** mm: tile is sold by its nominal size, and a 2 in one is a little smaller. As in heat.ts. */
const NOMINAL = 3;
/** Layers with pieces too small for the mat under them. Field and border tile goes by its size before it is cut; the stones of a drawing by the smallest rectangle round each. */
export function smallOnMat(job: Job, surface: Surface, layout: SurfaceLayout | null): { layer: Layer; mat: Material; text: string }[] {
  const mat = job.materials.find(m => m.id === surface.waterproofing), least = MAT_LEAST[mat?.product ?? '']; if (!mat || !least) return [];
  const short = mat.name.split(', ')[0], limit = formatLength(least, job.units), find = (id: string) => job.materials.find(m => m.id === id), warmed = heatsOf(job).some(h => h.surface.id === surface.id);
  const small = (size: readonly number[]) => Math.min(...size) < least - NOMINAL;
  return job.layers.filter(l => l.surface === surface.id).flatMap(layer => {
    const tiles = laidFrom(job, layer).flatMap(id => find(id) ?? []).filter(m => isTile(m) && small(m.size));
    if (warmed && tiles.length) return []; // heat.ts says it
    const drawn = layer.type === 'mosaic' || inlayOf(layer) !== null;
    const count = drawn ? layout?.layers.find(x => x.layer.id === layer.id)?.pieces.filter(p => { const r = smallestRect(p.shape.outer); return small([0, 1].map(i => Math.hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1]))); }).length ?? 0 : 0;
    if (drawn ? !count : !tiles.length) return [];
    return [{ layer, mat, text: `${layer.name}: ${drawn ? `${count} of its pieces are` : `${tiles.map(m => m.name).join(', ')} is`} too small for the mat under ${drawn ? 'them' : 'it'}. The maker of ${short} asks for tile of at least ${limit} each way.` }];
  });
}
const matProblems = (job: Job, surface: Surface, layout: SurfaceLayout | null): string[] => smallOnMat(job, surface, layout).map(x => `${x.text} Leave the mat out there, or keep the small pieces off it.${x.mat.product === 'laticrete-strata-heat-mat' ? ' Under smaller tile its manual wants a leveling compound over the mat first.' : ''}`);

/** Everything to settle on a surface before it is cut or laid, in words for the user. The layout is null when it could not be made. */
export function openProblems(job: Job, surface: Surface, layout: SurfaceLayout | null, narrow: Piece[]): string[] {
  const red = new Set(narrow), thin = { field: 0, inlay: 0 }, level = tooLevel(job, surface);
  for (const l of layout?.layers ?? []) thin[inlayOf(l.layer) ? 'inlay' : 'field'] += l.pieces.filter(p => { if (!red.has(p)) return false; const q = undrilled(surface, l.layer, p); return q === p || tooNarrow(job, l.layer, q); }).length;
  return [...surfaceProblems(surface), ...thinProblems(job, surface), ...(level ? [level] : []), ...cornerProblems(job, surface), ...withoutRows(layout) ? [] : courseProblems(job, surface), ...throughProblems(job, surface), ...overlapProblems(job, surface), ...patternLevelProblems(job, surface), ...movementProblems(job, surface, layout), ...fillProblems(job, surface), ...matProblems(job, surface, layout), ...trimProblems(job, surface), ...raisedProblems(job, surface, layout), ...panelProblems(job, surface, layout), ...doorProblems(job, surface), ...baseGaps(job, surface).map(x => x.text), ...fittingProblems(job, surface), ...fixtureProblems(job).filter(x => x.surface === surface.id).map(x => x.text),
    ...(thin.field ? [`${thin.field} cut ${thin.field === 1 ? 'piece has' : 'pieces have'} a part narrower than ${formatLength(job.rules.minPiece, job.units)}${layout!.layers.some(l => l.pieces.some(p => red.has(p) && flagCut(job, p.material, l.layer) < job.rules.minPiece)) ? ', or half a tile for mosaic (a quarter where every other row is offset)' : ''} (red).`] : []), ...(thin.inlay ? [`${thin.inlay} inlay ${thin.inlay === 1 ? 'piece has' : 'pieces have'} a part narrower than the shop's limit (red).`] : []),
    ...(layout ? [...levelProblems(job, layout), ...inlayProblems(layout)] : []), ...(layout?.layers.flatMap(l => l.pieces.length ? l.note ? [`${l.layer.name}: ${l.note}`] : [] : [`${l.layer.name} has nowhere to go: its area is off the surface or covered by other tile.`]) ?? [])];
}

export type Start = { name: string; origin: Point; narrow: number; cuts: number; /** Of the narrow ones, those under a fifth of a tile. */ slivers: number; /** Area of the smallest piece (mm²). */ smallest: number; /** For tile laid in sheets: how many it takes. */ sheets: number | null };

/** Tries the pattern centred on a tile and on a joint, each way, and where it is now.
 *  Tile on sheets is also tried with whole sheets from the lower left. The one with the fewest narrow pieces comes first, then the fewest sheets, so a good start the user already has is not talked down. */
export function suggestStarts(job: Job, layer: FieldLayer): Start[] {
  if (layer.pattern.type === 'pebble') return [tryAt(job, layer)({ name: 'where it is now', origin: layer.origin })]; // it has no middle, and no start is better than another
  return [{ name: 'where it is now', origin: layer.origin }, ...centredStarts(job, layer)].map(tryAt(job, layer)).sort(better);
}
/** The starts from the middle, and with whole sheets from the lower left, not tried yet. */
export function centredStarts(job: Job, layer: FieldLayer): { name: string; origin: Point }[] {
  const tile = job.materials.find(m => m.id === layer.material)!, half = layer.joint / 2, size = stepSize(layer.pattern, tile, layer.joint);
  const b = bounds([layer.region ?? findSurface(job, layer.surface).outline]), centre: Point = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  const hex = !['rectangle', 'triangle'].includes(shapeFor(layer.pattern.type)); // the starting point of a hexagon, or any other shape but these, is its middle, not its corner
  // A triangle is placed by its base, and is further from the next one along it than the joint is wide.
  const flat = shapeFor(layer.pattern.type) === 'triangle', own = flat ? tile.size : size, apart = [flat ? (size[0] + layer.joint - tile.size[0]) / 2 : half, half];
  const ways = (size: number, half: number): [string, number][] => hex ? [['tile', 0], ['joint', (size + layer.joint) / 2]] : [['tile', -size / 2], ['joint', half]];
  const centred = ways(own[0], apart[0]).flatMap(([across, dx]) => (hex ? ways(own[1], half).slice(0, 1) : ways(own[1], half)).map(([up, dy]) => {
    const [x, y] = rotate([dx, dy], layer.rotationDeg);
    return { name: `${across} centred across, ${up} centred up`, origin: [centre[0] + x, centre[1] + y] as Point };
  }));
  // From the corner of the area, a gap inside it. A hexagon is placed by its middle.
  const [dx, dy] = hex ? [tile.size[0] / 2, tile.size[0] / Math.sqrt(3)] : [0, 0], corner = tile.sheet && !whyLoose(layer, tile) && layer.rotationDeg === 0 ? [{ name: 'whole sheets from the lower left', origin: [b.x0 + layer.edgeJoint + dx, b.y0 + layer.edgeJoint + dy] as Point }] : [];
  return [...corner, ...centred];
}
const better = (p: Start, q: Start) => p.narrow - q.narrow || (p.sheets ?? 0) - (q.sheets ?? 0) || q.smallest - p.smallest;
/** What one start leaves. */
export const tryAt = (job: Job, layer: FieldLayer) => ({ name, origin }: { name: string; origin: Point }): Start => {
  const here = origin[0] === layer.origin[0] && origin[1] === layer.origin[1], tried = here ? job : { ...job, layers: job.layers.map(l => l === layer ? { ...l, origin } : l) };
  // What is only tried is not remembered: hundreds of tries would push out what the rest of the app asks for again.
  const { pieces, sheets } = (here ? layoutSurface : layAnew)(tried, layer.surface).layers.find(l => l.layer.id === layer.id)!;
  return {
    name, origin, sheets: sheets?.length ?? null, cuts: pieces.filter(p => p.cut).length,
    narrow: pieces.filter(p => tooNarrow(job, layer, p, leastCut(job, p.material))).length, slivers: pieces.filter(p => tooNarrow(job, layer, p, Math.min(leastCut(job, p.material), Math.min(...p.material.size) / 5))).length,
    smallest: pieces.reduce((least, p) => Math.min(least, p.area), Infinity),
  };
};

/** mm: tile up to this size is also tried off the centre, in this many steps each way, on surfaces of fewer tiles than this. Cuts of a quarter tile or more can always be had from side to side. */
const SMALL = 110, STEPS = 8, MANY = 4000;
/** The same starts, and for small hexagons and the like one off the centre when that leaves fewer slivers. Every other row starts half a tile on, so centred rows
 *  often end in slivers on both sides. Nobody sees that a small tile is a little off the middle, and everybody sees the slivers. */
export function allStarts(job: Job, layer: FieldLayer): Start[] {
  const starts = suggestStarts(job, layer), tile = job.materials.find(m => m.id === layer.material)!, size = stepSize(layer.pattern, tile, layer.joint), b = bounds([layer.region ?? findSurface(job, layer.surface).outline]);
  if (!starts[0].slivers || ['rectangle', 'triangle'].includes(shapeFor(layer.pattern.type)) || Math.max(...size) > SMALL || (b.x1 - b.x0) * (b.y1 - b.y0) / (size[0] * size[1]) > MANY) return starts;
  const at = tryAt(job, layer), worth = (p: Start) => p.narrow + 2 * p.slivers, first = (p: Start, q: Start) => worth(p) - worth(q) || better(p, q); // a sliver counts three times
  let best = starts[0];
  for (const axis of [0, 1]) for (let i = 1, from = best.origin; i < STEPS && best.narrow; i++) {
    const way: Point = [0, 0]; way[axis] = (size[axis] + layer.joint) * i / STEPS;
    const [x, y] = rotate(way, layer.rotationDeg), next = at({ name: 'off the centre, against slivers', origin: [from[0] + x, from[1] + y] });
    if (first(next, best) < 0) best = next;
  }
  return best === starts[0] ? starts : [best, ...starts];
}

export type Suitability = { material: Material; /** False when it is only not known. */ unsuitable: boolean; text: string };
const NEEDS = [['floors', 'floors'], ['wetAreas', 'wet areas'], ['exterior', 'outdoor use']] as const;

/** What one steps or sits on though it is no floor: the top of a curb, a bench or seat, a step. Not the sill of a niche or a shelf. The faces that stand upright carry nobody. */
export const steppedOn = (s: Surface): boolean => s.type === 'other' && Math.abs(s.place.tiltDeg) < 45 && [s.id, s.name].some(t => /\b(curb|bench|seat|footrest|step|tread|threshold)\b/i.test(t) && !/niche|shelf|sill/i.test(t));
/** Compares where each material is used with what the user entered from its data sheet. It holds no rules of its own. */
export function suitability(job: Job, surfaceId: string): Suitability[] {
  const s = findSurface(job, surfaceId), needed = { floors: s.type === 'floor', wetAreas: s.wet, exterior: s.outdoors }, trodden = steppedOn(s), found: Suitability[] = [];
  for (const id of [...job.layers.filter(l => l.surface === surfaceId).flatMap(l => [...laidFrom(job, l), ...setTight(job, l) ? [] : [l.grout]]), ...settingOf(job, s)]) {
    const m = job.materials.find(x => x.id === id)!;
    if (found.some(f => f.material === m)) continue;
    for (const [key, words] of NEEDS) {
      // On a curb or bench only tile that its maker keeps off floors is named: not knowing is said where it is a floor.
      if (!needed[key] && !(key === 'floors' && trodden && m.floors === 'no') || m[key] === 'yes' || (key === 'floors' && !isTile(m))) continue;
      const unsuitable = m[key] === 'no';
      found.push({ material: m, unsuitable, text: unsuitable ? key === 'floors' && !needed.floors ? `${m.name} is marked as not suitable for floors, and one steps or sits here. Lay a tile that its maker allows on floors.` : `${m.name} is marked as not suitable for ${words}.` : `Not known if ${m.name} suits ${words}. Check its data sheet.` });
    }
    // Tile that is good for floors and for wet walls may still not be meant for a shower floor.
    if (needed.floors && needed.wetAreas && isTile(m) && m.floors === 'yes' && m.wetAreas === 'yes' && m.product && m.showerFloor !== 'yes') found.push(m.showerFloor === 'no' ? { material: m, unsuitable: true, text: `${m.name} is not listed by its maker for shower floors.` } : { material: m, unsuitable: false, text: `The source of ${m.name} does not name shower floors. Ask its maker.` });
  }
  return found;
}

/** Where tile that its maker keeps off floors lies under foot, by tile: floors, curb, bench, steps. */
export const wallTileUnderfoot = (job: Job): { tile: Material; on: Surface[] }[] => {
  const by = new Map<Material, Surface[]>(); for (const s of job.surfaces) if (s.type === 'floor' || steppedOn(s)) for (const f of suitability(job, s.id)) if (f.unsuitable && isTile(f.material) && f.material.floors === 'no') by.set(f.material, [...by.get(f.material) ?? [], s]);
  return [...by].map(([tile, on]) => ({ tile, on }));
};

/** Indoor floors that are dry in the drawing and yet walked on wet at times, by what they are called. Trade sources quote ANSI A137.1 and A326.3 for “level indoor floors walked on when wet” (see
 *  `SETTING_RULES`) and name no rooms: that these are such floors is our own reading, so it is only said as something to look at. */
const WET_AT_TIMES: [RegExp, string][] = [[/\bbath|\bpowder|\btoilet|\bwc\b/i, 'bathroom'], [/\bkitchen/i, 'kitchen'], [/\blaundry|\butility/i, 'laundry'], [/\bmud ?room|\bentry|\bentrance|\bfoyer|\bvestibule/i, 'entry']];
export const wetAtTimes = (s: Surface): string | null => s.type !== 'floor' || s.wet || s.outdoors ? null : WET_AT_TIMES.find(([is]) => is.test(s.name.replace('Room or entryway', '') /* what the app calls any room */))?.[1] ?? null;
/** Compares the wet slip resistance entered for each tile of a wet floor with the user's limit, and that of a floor which gets wet at times. Slope, wear and cleaning are not
 *  looked at. */
export function slipping(job: Job, surfaceId: string): Suitability[] {
  const s = findSurface(job, surfaceId), limit = job.rules.minDcof;
  const room = wetAtTimes(s); if (s.type !== 'floor' || !s.wet && !room) return [];
  const ids = new Set(job.layers.filter(l => l.surface === surfaceId).flatMap(l => laidFrom(job, l)));
  return job.materials.filter(m => ids.has(m.id) && (m.dcof === null || m.dcof < limit - 1e-9)).map(m => ({
    material: m, unsuitable: m.dcof !== null && s.wet, text: room ? `${m.dcof === null ? `No wet slip resistance (DCOF) entered for ${m.name}` : `Wet slip resistance (DCOF) of ${m.name} is ${m.dcof}, under your limit of ${limit} for wet floors`}. This floor is not marked as wet, but the floor of ${room === 'entry' ? 'an entry' : `a ${room}`} is walked on wet at times: ${m.dcof === null ? 'check its data sheet' : 'choose with care'}.` : m.dcof === null ? `No wet slip resistance (DCOF) entered for ${m.name}. Check its data sheet.` : `Wet slip resistance (DCOF) of ${m.name} is ${m.dcof}. Your limit is ${limit}.`,
  }));
}

/** The warnings about the materials of a surface, with those that say the same put together. */
export const materialWarnings = (job: Job, surfaceId: string): { unsuitable: boolean; text: string }[] =>
  [...Map.groupBy([...suitability(job, surfaceId), ...slipping(job, surfaceId)], s => s.text.replace(s.material.name, '{}'))].map(([text, same]) => ({
    unsuitable: same[0].unsuitable, text: same.length === 1 ? same[0].text
      : (same[0].unsuitable ? text.replace('{} is', '{} are') : text.replace('{} suits', '{} suit').replace('its data sheet', 'their data sheets')).replace('{}', () => same.map(s => s.material.name).join(', ')),
  }));
