// Turns the layers of a job into real pieces on a surface.
import { laidOnce } from './laid.ts';
import type { BorderLayer, FieldLayer, InlayLayer, Job, Layer, Material, MosaicLayer } from './job.ts';
import { cutFrom, isDrawing } from './job.ts';
import { plainBlock } from './borderDesign.ts';
import { borderScale, planBorder, type BorderPlan } from './border.ts';
import { area, bounds, intersect, offset, poly, rect, ringArea, signedArea, rotate, smallestRect, subtract, union, type Box, type Point, type Poly, type Ring } from './geometry.ts';
import { hasSpur, inlayArea, narrowParts, placeInlay, placePanel, type Inlay } from './inlay.ts';
import { designSize } from './inlayDesign.ts';
import type { Fixes } from './inlay-engine.js';
import { chooser, othersOf } from './mix.ts';
import { chipKey, layMosaic, lostStones, narrowest, partsLaid } from './mosaic.ts';
import { shadesOf } from './shades.ts';
import { patternTiles } from './patterns.ts';
import { laidSheets, whyLoose, type LaidSheet } from './sheets.ts';
import { baysOf } from './movement.ts';
import { lineOf, meetings, reachOf } from './sides.ts';
import { findSurface, movementArea, tileable } from './surface.ts';
import { openStrips } from './through.ts';
import { faceArea } from './tileShape.ts';
import { tileOutline } from './outline.ts';
import { formatLength, MM_PER_IN } from './units.ts';

export type Piece = {
  /** The tile it is cut from. Two pieces share a tile when an opening splits it. For inlay, the number of the piece. */
  tile: string;
  material: Material;
  /** The tile's full outline before cutting. For inlay, the smallest rectangle the piece can be cut from. */
  whole: Ring;
  shape: Poly;
  area: number;
  /** Field tile only: how far it is turned from the way the pattern lays it (degrees, counterclockwise), for a tile with a pattern on its face. Left out for 0. */
  turn?: number;
  /** Changed to fit the area. For inlay, changed after the shop rules, so it has to be checked for narrow parts again. */
  cut: boolean;
  /** Inlay only: the shop rules could not make it as wide as the shop's limit. */
  thin?: boolean;
  /** Inlay only: a part of it is narrower than the shop's limit. */
  weak?: boolean;
};
export type LayerPieces = { layer: Layer; pieces: Piece[]; /** How far the highest tile face stands off the surface (mm). */ depth: number; /** Inlay only: what the shop rules changed. */ fixes?: Fixes; /** Border only. */ plan?: BorderPlan; /** Field tile that comes on sheets, and is laid that way. */ sheets?: LaidSheet[]; /** What is wrong with it, in words. */ note: string | null; /** Field tile only: what to know when buying and cutting it. */ about?: string; /** The area the pieces are cut to; what they leave bare is joint. */ room: Poly[];
  /** `room` and the joint between it and the layers above, which belongs to the lower layer: all that grout fills. */ grouted: Poly[] };
export type SurfaceLayout = {
  layers: LayerPieces[];
  /** Area to be tiled, outline minus openings (mm²). */ net: number;
  /** Area of all pieces (mm²). */ tiled: number;
};

const NOTHING = 0.01; // mm²: smaller than this is rounding, not a piece
/** mm²: a chip smaller than this is left to the grout, and a tile that would lose less than this is laid whole. Our own choice. */
const CHIP = 1;
/** mm: a strip of field tile thinner than this is no cut: nobody can saw it, and the joint beside it takes it up. Without this a wall whose tile comes out even, such as ten tiles of 150 mm on
 *  60 in, got a row of strips a tenth of a millimetre wide at both ends, each counted as a whole tile to buy. Our own choice. */
const STRIP = 1;
/** Whether nothing of a cut piece is as wide as `STRIP`. */
function onlyStrip(shape: Poly, a: number): boolean {
  const b = bounds([shape.outer]);
  return a < STRIP * Math.hypot(b.x1 - b.x0, b.y1 - b.y0) && !offset([shape], -STRIP / 2).length;
}
export const MAX_TILES = 60000;

/** Whether an outline is clear of the edges of an area; false when unsure, which only costs time. */
function clearOfEdges(b: Box, edges: [Point, Point][]): boolean {
  for (const [p, q] of edges) {
    if (Math.max(p[0], q[0]) < b.x0 || Math.min(p[0], q[0]) > b.x1 || Math.max(p[1], q[1]) < b.y0 || Math.min(p[1], q[1]) > b.y1) continue;
    // Also clear when the whole box is on one side of a sloping edge.
    const side = (x: number, y: number) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const s = [side(b.x0, b.y0), side(b.x1, b.y0), side(b.x1, b.y1), side(b.x0, b.y1)];
    if (s.every(v => v > 0) || s.every(v => v < 0)) continue;
    return false;
  }
  return true;
}
/** Whether a point is inside an area given by its outlines and holes. */
export function contains(rings: Ring[], [x, y]: Point): boolean {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** mm: a tongue of a tile no thicker than this is cut off straight by any setter, and the joint takes up the rest. It comes from a joint that falls just past the corner of a curb or a hole. Our own choice, about 1/16 in. */
const TONGUE = 1.6;
/** The tile as it is really cut, without tongues beside a notch. The same piece when it has none, or is nothing but thin. The point of a slanted cut is no tongue and stays. */
export function withoutTongues(p: Piece): Piece {
  if (!p.cut || p.shape.outer.length < 5 && !p.shape.holes.length) return p;
  const corners = [p.shape.outer, ...p.shape.holes].flatMap((r, n) => { const way = Math.sign(signedArea(r)) * (n ? -1 : 1); return r.flatMap((b, i) => { const a = r.at(i - 1)!, c = r[(i + 1) % r.length]; return ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) * way < 0 ? [{ b, a, c }] : []; }); }); if (!corners.length) return p;
  let shape = p.shape;
  for (const thin of narrowParts([p.shape], TONGUE)) {
    const x = bounds([thin.outer]), at = corners.filter(({ b }) => b[0] > x.x0 - 0.1 && b[0] < x.x1 + 0.1 && b[1] > x.y0 - 0.1 && b[1] < x.y1 + 0.1); if (area([thin]) < 0.1 || !at.length) continue;
    // One straight cut: the edge of the notch, drawn on through the tongue. Of the edges there, the one that leaves the plainest piece.
    const box = poly(rect(x.x0 - 0.2, x.y0 - 0.2, x.x1 - x.x0 + 0.4, x.y1 - x.y0 + 0.4)), size = Math.hypot(x.x1 - x.x0, x.y1 - x.y0) + 10, tries: Poly[][] = [subtract([shape], [thin])];
    for (const { b, a, c } of at) for (const o of [a, c]) {
      const l = Math.hypot(b[0] - o[0], b[1] - o[1]); if (l < 0.1) continue; const [ux, uy] = [(b[0] - o[0]) / l * size, (b[1] - o[1]) / l * size], side = Math.sign(thin.outer.reduce((t, q) => t + ux * (q[1] - b[1]) - uy * (q[0] - b[0]), 0));
      const beyond = poly([[b[0] - ux, b[1] - uy], [b[0] + ux, b[1] + uy], [b[0] + ux - side * uy, b[1] + uy + side * ux], [b[0] - ux - side * uy, b[1] - uy + side * ux]]); tries.push(subtract([shape], intersect([box], [beyond])));
    }
    const left = tries.map(t => t.filter(q => area([q]) > CHIP)).filter(t => t.length === 1 && area(t) > area([shape]) - area([thin]) * 1.5 - 1 && !narrowParts(t, TONGUE).some(n => intersect([n], [box]).length && area([n]) > area([thin]) / 2)).sort((a, b) => count(a[0]) - count(b[0]))[0]; if (left) shape = left[0];
  }
  return shape === p.shape ? p : { ...p, shape, area: area([shape]) };
}
const count = (p: Poly) => p.outer.length + p.holes.reduce((n, h) => n + h.length, 0);

/** Lays a pattern over an area and cuts it to fit. `cells` instead cuts the tile-plus-joint cells, for checking areas. With `job` it takes the other
 *  tiles of the layer in as well; without, all of it is `material`. */
export function cutToArea(layer: FieldLayer, material: Material, room: Poly[], cells = false, job?: Job): { pieces: Piece[]; note: string | null; about?: string } {
  if (!room.length) return { pieces: [], note: null };
  const rings = room.flatMap(p => [p.outer, ...p.holes]);
  // Look at the area from the pattern's side: undo its rotation and origin.
  const local = bounds(rings.map(r => r.map(p => {
    const [x, y] = rotate(p, -layer.rotationDeg, layer.origin);
    return [x - layer.origin[0], y - layer.origin[1]] as Point;
  })));
  const find = (id: string) => job!.materials.find(m => m.id === id)!, others = job ? othersOf(layer.pattern).map(id => find(id).size) : [];
  const cell = ([w, h]: [number, number]) => (w + layer.joint) * (h + layer.joint), shaped = material.shape !== 'rectangle', rows = layer.pattern.type === 'courses';
  // Rows of small tile between large ones are counted as if all were small; in the other patterns there is about one of each kind for each main tile.
  const estimate = (local.x1 - local.x0) * (local.y1 - local.y0) / (rows ? Math.min(...[material.size, ...others].map(cell)) : shaped ? faceArea(material, layer.joint) : cell(material.size)) * (rows || shaped ? 1 : 1 + others.length);
  if (estimate > MAX_TILES) throw new Error(`This layout needs about ${Math.round(estimate)} tiles, more than the ${MAX_TILES} the app can draw. Check the tile size.`);
  const { tiles, note, about } = patternTiles(layer.pattern, material.size, layer.joint, local, others, job && (n => formatLength(n, job.units)), material.point), materialOf = job ? chooser(layer, find) : () => material, turned = new Map(layer.turns?.map(t => [t.tile, t.turn])), omit = layer.kept && new Set(layer.kept.omit);
  const edges = rings.flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as [Point, Point]));
  const pieces: Piece[] = [];
  for (const t of tiles) {
    if (omit?.has(t.key)) continue;
    const whole = (cells ? t.cell : t.ring).map(([x, y]) => rotate([x + layer.origin[0], y + layer.origin[1]], layer.rotationDeg, layer.origin));
    const full = ringArea(whole), turn = turned.get(t.key), more = turn ? { turn } : {};
    if (clearOfEdges(bounds([whole]), edges)) {
      if (contains(rings, whole[0])) pieces.push({ tile: t.key, material: materialOf(t), whole, shape: poly(whole), area: full, cut: false, ...more });
      continue;
    }
    for (const shape of intersect([poly(whole)], room)) {
      const a = area([shape]);
      if (cells ? a > NOTHING : a > CHIP && !onlyStrip(shape, a)) pieces.push({ tile: t.key, material: materialOf(t), whole, shape, area: a, cut: full - a > CHIP, ...more });
    }
  }
  return { pieces, note, ...about ? { about } : {} };
}

/** Shapes with points of their own beside a hollow side, which are no tongues. */
const HOLLOW = new Set<Material['shape']>(['fish-scale', 'lantern', 'pebble']);

/** Field tile, with the sheets it comes on if it can be laid in them. */
function layField(job: Job, layer: FieldLayer, room: Poly[]): Pick<LayerPieces, 'pieces' | 'note' | 'about' | 'sheets'> {
  const all = cutFrom(layer).map(id => job.materials.find(x => x.id === id)!), m = all[0], bays = baysOf(job, layer);
  // Tile beyond a movement joint wider than the grout moves over by the difference, as a setter would lay it, instead of being cut. Each part is laid from the same start, moved.
  const parts = !bays || !room.length ? [{ layer, room }] : bays[0].flatMap(x => bays[1].flatMap(y => { const part = intersect(room, [poly(rect(x.from, y.from, x.to - x.from, y.to - y.from))]); return part.length ? [{ layer: { ...layer, origin: [layer.origin[0] + x.by, layer.origin[1] + y.by] as Point }, room: part }] : []; }));
  const laid = parts.map(p => ({ ...cutToArea(p.layer, m, p.room, false, job), of: p.layer })), pieces = laid.flatMap(l => l.pieces.map(p => HOLLOW.has(p.material.shape) ? p : withoutTongues(p))), { note = null, about } = laid[0] ?? {}, own = laid.map(l => laidSheets(l.of, m, l.pieces)), sheets = own.some(x => x === null) || !own.length ? null : own.flatMap(x => x!);
  const uneven = sheets && Math.abs(layer.joint - m.sheet!.joint) > 0.05 ? `Its joint is not the one inside the sheets of ${m.name}, so every sheet would show. Use the joint of the sheet.` : null;
  return { pieces, note: [note, ...layer.soldAs ? [] : all.map(x => whyLoose(layer, x)), uneven].filter(n => n !== null).join(' ') || null, ...about && !m.laidAs?.other /* a sheet brings its octagons ready made */ ? { about } : {}, ...sheets ? { sheets } : {} };
}

/** Smaller than this (mm², about 0.15 sq in) and too thin to cut, a trimmed bit of ground is no piece. */
const CRUMB = 100;
/** An inlay's pieces, trimmed where the area is smaller than the drawing. */
function trimInlay(job: Job, layer: InlayLayer, room: Poly[]): { pieces: Piece[]; note: string | null; fixes: Fixes } {
  const { pieces, fixes } = placeInlay(layer), stone = new Map(layer.stones.map(s => [s.code, job.materials.find(m => m.id === s.material)!]));
  const trimmed = area(inlayArea(layer)) - area(room) > NOTHING * 100;
  const near = trimmed ? offset(room, 0.1) : []; // the engine rounds to 1/1000 in, so its rim is never exactly ours
  const list = !room.length ? [] : pieces.flatMap(({ id, code, shape, thin, weak }): Piece[] => {
    const cut = trimmed && area(subtract([shape], near)) > 0.5; // mm²
    // Ground that lies off the surface can reach in at the blunted tip of a piece. Such a crumb cannot be held or set, and goes to the grout. Not in designs judged before this.
    if (cut && layer.design.sure && code === layer.design.ground) return intersect([shape], room).filter(p => area([p]) > CRUMB || !hasSpur(p, layer.minWidth) && area([p]) > NOTHING).map(p => ({ tile: id, material: stone.get(code)!, whole: smallestRect(p.outer), shape: p, area: area([p]), cut, thin, weak: hasSpur(p, layer.minWidth) }));
    return (cut ? intersect([shape], room) : [shape]).filter(p => area([p]) > NOTHING).map(p => ({ tile: id, material: stone.get(code)!, whole: smallestRect(p.outer), shape: p, area: area([p]), cut, thin, weak: cut ? hasSpur(p, layer.minWidth) : weak }));
  });
  return { pieces: list, fixes, note: null };
}

/** Of the area of a mosaic, what its chips are laid in, in the drawing's own position: null for all of the drawing. */
function chipRoom(layer: MosaicLayer, room: Poly[]): Poly[] | null {
  const { center: [cx, cy], rotationDeg: deg } = layer, home = (r: Ring): Ring => r.map(([x, y]) => rotate([x - cx, y - cy], -deg));
  return area(inlayArea(layer)) - area(room) > NOTHING * 100 ? room.map(p => ({ outer: home(p.outer), holes: p.holes.map(home) })) : null;
}
/** What the chips of a mosaic are kept by (`chipKey`), or null where it has no area. To lay them beside the screen: `lay` does it. */
export function chipsOf(job: Job, layer: MosaicLayer): { key: string; lay: () => void } | null {
  const own = layerAreas(job, layer.surface).get(layer)?.room; if (!own?.length) return null;
  const room = chipRoom(layer, own); return { key: chipKey(layer, room), lay: () => { layMosaic(layer, room); lostStones(layer); } };
}
/** The chips of a mosaic. Where the area is smaller than the drawing, the rows run round what is in the way. */
function layChips(job: Job, layer: MosaicLayer, room: Poly[]): { pieces: Piece[]; note: string | null } {
  if (!room.length) return { pieces: [], note: null };
  const { center: [cx, cy], rotationDeg: deg, chip } = layer, find = (id: string) => job.materials.find(m => m.id === id)!, stone = new Map(layer.stones.map(s => [s.code, job.materials.find(m => m.id === s.material)!]));
  const out = (r: Ring): Ring => r.map(p => { const [x, y] = rotate(p, deg); return [x + cx, y + cy]; });
  const chips = layMosaic(layer, chipRoom(layer, room));
  const own = shadesOf(layer, chips, partsLaid.get(chips) ?? []), used = new Map([...new Set(own)].map(id => [id, find(id)]));
  const rings = room.flatMap(p => [p.outer, ...p.holes]), edges = rings.flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as [Point, Point])), pieces: Piece[] = [];
  chips.forEach(({ ring, whole, nipped }, i) => {
    const shape = out(ring), add = (p: Poly, cut: boolean) => pieces.push({ tile: String(i + 1), material: used.get(own[i])!, whole: out(whole), shape: p, area: area([p]), cut });
    if (clearOfEdges(bounds([shape]), edges)) { if (contains(rings, shape[0])) add(poly(shape), nipped); return; }
    // A chip may stand a little over a curve of the drawing, but never over the edge of its area.
    for (const p of intersect([poly(shape)], room)) if (area([p]) > 0.2 * chip * chip && narrowest(p.outer) > layer.minChip * 0.8) add(p, nipped || ringArea(shape) - area([p]) > 0.02 * chip * chip);
  });
  const small = [...new Set(pieces.map(p => p.material))].filter(m => Math.min(...m.size) < chip - 0.01).map(m => m.name);
  const lost = [...new Set(lostStones(layer).map(c => stone.get(c)!.name))];
  const notes = [...small.length ? [`${small.join(', ')} ${small.length === 1 ? 'is' : 'are'} smaller than the chips. Choose larger tile, or smaller chips.`] : [],
    ...lost.length ? [`Much of what is drawn in ${lost.join(', ')} is too thin for chips this big, so it is left out. Use smaller chips, or make the drawing larger.`] : []];
  return { pieces, note: notes.length ? notes.join(' ') : null };
}

/** A drawing stretched or shortened by more than this share is worth telling the user about. A choice of ours, not a trade rule. */
const MOST_STRETCH = 0.15;

/** The pieces of a border: its sides one after the other, then its corner blocks. */
function cutBorder(job: Job, layer: BorderLayer, room: Poly[], plan: BorderPlan): { pieces: Piece[]; note: string | null; fixes?: Fixes; plan: BorderPlan } {
  const { fill, joint, width } = layer, find = (id: string) => job.materials.find(m => m.id === id)!;
  const notes = plan.skewed ? [`${plan.skewed === 1 ? '1 corner is' : `${plan.skewed} corners are`} not square, so a square block does not fit and the border is cut on the diagonal there. To keep the blocks, let the border follow a square outline of its own.`] : [];
  const pulled = plan.sides.flatMap((s, i) => Math.abs(s.stretch - 1) > MOST_STRETCH ? [`${layer.strip ? '' : `side ${i + 1} `}by ${Math.round(Math.abs(s.stretch - 1) * 100)}%`] : []);
  if (pulled.length) notes.push(`Whole repeats only fit when the drawing is ${plan.sides.every(s => s.stretch < 1 + MOST_STRETCH) ? 'shortened' : 'stretched or shortened'} a lot: ${pulled.join(', ')}. Try another band width${layer.strip ? ' or length' : ' or distance from the edge'}.`);
  const note = notes.length ? notes.join(' ') : null;
  if (!room.length) return { pieces: [], note, plan };
  /** From the start of a side (or a block) and its direction to the surface. */
  const from = ([x, y]: Point, deg: number) => (u: number, v: number): Point => { const [a, b] = rotate([u, v], deg); return [x + a, y + b]; };
  const pieces: Piece[] = [];
  if (fill.type === 'tile') {
    const lay = (name: string, id: string, origin: Point, deg: number, offset: number, across: boolean, region: Ring) => {
      const m = find(id), size: [number, number] = across ? [m.size[1], m.size[0]] : m.size;
      const tile = { rotationDeg: deg, origin, joint, pattern: { type: 'running-bond', offset } } as FieldLayer; // all that the cutting reads
      for (const p of cutToArea(tile, { ...m, size }, intersect(room, [poly(region)])).pieces) pieces.push({ ...p, tile: `${name}:${p.tile}`, material: m });
    };
    plan.sides.forEach((s, i) => {
      const m = find(fill.material), [w, h] = fill.across ? [m.size[1], m.size[0]] : m.size, along = s.area.map(([x, y]) => rotate([x - s.from[0], y - s.from[1]], -s.deg)[0]), step = w + joint;
      const low = Math.min(...along), half = (Math.max(...along) - low) / 2;
      // Centred on a tile or on a joint, whichever leaves the longer piece at both ends.
      const end = (first: number) => { const e = ((half - first) % step + step) % step; return e < NOTHING || e > w ? w : e; };
      const start = end(joint / 2) >= end(w / 2 + joint) ? joint / 2 : -w / 2;
      lay(`side ${i + 1}`, fill.material, from(s.from, s.deg)(low + half + start, width - h), s.deg, fill.offset, fill.across, s.area);
    });
    plan.blocks.forEach((b, i) => {
      const [w, h] = find(fill.corner!).size; // whole tile at the corner of the block nearest the room
      lay(`corner ${i + 1}`, fill.corner!, from(b.at, b.deg)(b.inward ? width - w : 0, width - h), b.deg, 0, false, b.area);
    });
    return { pieces, note, plan };
  }
  const { design, stones } = fill, stone = new Map(stones.map(s => [s.code, find(s.material)])), scale = borderScale(layer);
  const shop = { joint, minWidth: fill.minWidth, maxPiece: fill.maxPiece }, fixes: Fixes = { thick: 0, tips: 0, dropped: 0, merged: 0, seams: 0, spots: 0 };
  const covered = area(room) < area(offset([plan.band], -joint / 2)) - NOTHING * 100;
  const put = (name: string, panel: Inlay, region: Ring, trim: boolean) => {
    for (const k of Object.keys(fixes) as (keyof Fixes)[]) fixes[k] += panel.fixes[k];
    const into = trim || covered ? intersect(room, [poly(region)]) : [], rings = into.flatMap(p => [p.outer, ...p.holes]);
    const edges = rings.flatMap(r => r.map((p, i) => [p, r[(i + 1) % r.length]] as [Point, Point]));
    for (const { id, code, shape, thin, weak, trimmed } of panel.pieces) {
      const add = (p: Poly, cut: boolean) => pieces.push({ tile: `${name} ${id}`, material: stone.get(code)!, whole: smallestRect(p.outer), shape: p, area: area([p]), cut, thin, weak: cut ? hasSpur(p, fill.minWidth) : weak });
      if (!(trim || covered)) add(shape, trimmed);
      else if (clearOfEdges(bounds([shape.outer]), edges)) { if (contains(rings, shape.outer[0])) add(shape, trimmed); }
      else for (const p of intersect([shape], into)) if (area([p]) > NOTHING) add(p, trimmed || area([shape]) - area([p]) > 0.5);
    }
  };
  const long = designSize(design.repeat)[0] * scale * MM_PER_IN;
  plan.sides.forEach((s, i) => {
    const at = from(s.from, s.deg), step = long * s.stretch;
    for (let r = 0; r < s.repeats; r++) put(`side ${i + 1} repeat ${r + 1}`, placePanel(design.repeat, scale, s.stretch, shop, at(s.start + (r + 0.5) * step, width / 2), s.deg), s.area, s.diagonal);
    if (pieces.length > MAX_TILES) throw new Error(`This border has more than the ${MAX_TILES} pieces the app can draw. Make its repeat longer or simpler.`);
  });
  plan.blocks.forEach((b, i) => put(`corner ${i + 1}`, placePanel((b.inward ? design.turn : design.corner) ?? plainBlock(design.repeat), scale, 1, shop, from(b.at, b.deg)(width / 2, width / 2), b.deg), b.area, false));
  return { pieces, fixes, note, plan };
}

/** Where a layer of which only some tiles are laid really is: inside the outer edges of its tiles. Kept by all that it depends on, as it is asked for often. */
const keptIn = new Map<string, Poly[]>();
export function keptArea(job: Job, layer: FieldLayer, room: Poly[]): Poly[] {
  const m = job.materials.find(x => x.id === layer.material)!, key = JSON.stringify([layer.kept!.omit, layer.origin, layer.rotationDeg, layer.pattern, layer.joint, cutFrom(layer).map(id => { const { size, shape, point } = job.materials.find(x => x.id === id)!; return [size, shape, point]; }), room]);
  let own = keptIn.get(key); if (own) return own;
  own = tileOutline([...new Map(cutToArea(layer, m, room, true, job).pieces.map(p => [p.tile, p.whole])).values()], layer.joint);
  if (keptIn.size > 40) keptIn.delete(keptIn.keys().next().value!); keptIn.set(key, own); return own;
}

/** The area each layer's pieces may cover, from the first layer to the last. Later layers win; earlier ones stop a joint away. `lay`: where the pattern is cut, for a layer that ends along its tiles. */
export function layerAreas(job: Job, surfaceId: string, plans = plansOf(job, surfaceId)): Map<Layer, { room: Poly[]; grouted: Poly[]; lay?: Poly[] }> {
  const surface = findSurface(job, surfaceId), met = meetings(job), gaps = movementArea(surface), above: Poly[][] = [];
  const result = new Map<Layer, { room: Poly[]; grouted: Poly[]; lay?: Poly[] }>();
  for (const layer of job.layers.filter(l => l.surface === surfaceId).reverse()) {
    const base = reachOf(job, layer, met);
    let room = isDrawing(layer) ? inlayRoom(base, layer) : layer.type === 'border' ? borderRoom(base, layer, plans.get(layer)!) : offset(base, -layer.edgeJoint);
    if (layer.type === 'field') { const on = openStrips(job, surface, layer); if (on.length) room = union([...room, ...on]); } // in a doorway the same tile goes on through, it has no edge
    room = subtract(room, gaps); // a movement joint goes through everything, and is not grout
    let grouted = room;
    for (const other of above) { room = subtract(room, offset(other, layer.joint)); grouted = subtract(grouted, other); }
    if (layer.type === 'field' && layer.kept) { const lay = room, own = keptArea(job, layer, room); room = intersect(room, own); grouted = intersect(grouted, own); above.push(room); result.set(layer, { room, grouted, lay }); continue; }
    above.push(room);
    result.set(layer, { room, grouted });
  }
  return new Map([...result].reverse());
}

/** All of the drawing, unless it runs over the edge of the surface or an opening. The edge gap applies only there. */
const inlayRoom = (base: Poly[], layer: InlayLayer | MosaicLayer): Poly[] => intersect(offset(base, -layer.edgeJoint), inlayArea(layer));
/** Like an inlay, a drawn border keeps half a joint at its rim. */
const borderRoom = (base: Poly[], layer: BorderLayer, plan: BorderPlan): Poly[] =>
  intersect(offset(base, -layer.edgeJoint), layer.fill.type === 'inlay' ? offset([plan.band], -layer.joint / 2) : [plan.band]);
const plansOf = (job: Job, surfaceId: string): Map<Layer, BorderPlan> =>
  new Map(job.layers.flatMap(l => l.surface === surfaceId && l.type === 'border' ? [[l, planBorder(l, lineOf(job, l), l.strip && !l.strip.span ? offset(reachOf(job, l), -l.edgeJoint) : undefined)]] : []));

/** The pieces of every layer of a surface. What was laid before is remembered (`laid.ts`): do not change it. */
export const layoutSurface = (job: Job, surfaceId: string): SurfaceLayout => laidOnce(job, surfaceId, () => layAnew(job, surfaceId));
/** What a layer is cut from as it lies: where every tile was given another color one by one, as a composition does, its own tile may lie nowhere any more. */
export function laidFrom(job: Job, l: Layer): string[] {
  const all = cutFrom(l); if (l.type !== 'field' || !l.swaps.length) return all;
  try { const on = new Set(layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces.map(p => p.material.id)); return on.size ? all.filter(id => on.has(id)) : all; } catch { return all; } // it cannot be laid, which is said elsewhere
}
export function layAnew(job: Job, surfaceId: string): SurfaceLayout {
  const plans = plansOf(job, surfaceId);
  const layers = [...layerAreas(job, surfaceId, plans)].map(([layer, { room, grouted, lay }]): LayerPieces => {
    const find = (id: string) => job.materials.find(m => m.id === id)!;
    const depth = Math.max(...cutFrom(layer).map(id => find(id).thickness));
    return { layer, depth, room, grouted, ...layer.type === 'inlay' ? trimInlay(job, layer, room) : layer.type === 'mosaic' ? layChips(job, layer, room) : layer.type === 'border' ? cutBorder(job, layer, room, plans.get(layer)!) : layField(job, layer, lay ?? room) };
  });
  return {
    layers, net: area(tileable(findSurface(job, surfaceId))),
    tiled: layers.reduce((s, l) => s + l.pieces.reduce((t, p) => t + p.area, 0), 0),
  };
}
