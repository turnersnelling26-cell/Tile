// Tiles the user forms from wet clay: printed cutters that are pressed into a rolled slab, or outlines for a machine that cuts one.
// The shapes are those of the inlay, made larger by what the clay shrinks. Follows the cutter and slab design of fabrication/ (cutters.py, cnc.py),
// but needs no other program. Everything here is unproven until a tile has been formed, fired and measured.
import { area, bounds, halo, intersect, offset, penned, poly, rect, rotate, ringArea, sealed, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job, Material, Tooling } from '../core/job.ts';
import { contains } from '../core/layout.ts';
import { formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { alikeShapes, onTile, toLine } from './cutlist.ts';
import { dxf, fixed, outlines, pageSvg, type Line, type Page, type Text } from './cutfile.ts';
import { flat, moved, stl, upright, without, type Mesh } from './mesh.ts';
import { labelPoint, type ClayPieces, type Numbered } from './nest.ts';
import { pack, type Size, type Spot } from './pack.ts';
import { arrow, strokes } from './strokes.ts';

/** Tiles this close in shape (mm) are made with one cutter: well under what clay moves in the kiln. */
const ALIKE = 0.1;
/** From the design of fabrication/: the number on a cutter, how far it stands out, its lines, and what stays clear round marks and holes (mm). */
const TEXT = 5, LEAST_TEXT = 2.5, RELIEF = 0.6, PEN = 0.8, CLEAR = 1, VENT_EDGE = 2, VENT_TEXT = 1.5, VENT_APART = 3, VENT_AREA = 2500, MOST_VENTS = 4;
/** Free of cutters at the edge of the printer's plate, and between two of them. */
const BED_EDGE = 5, BED_GAP = 4;
export const UNPROVEN_CLAY = 'UNPROVEN until a tile has been formed, fired and measured.';

export type ClayTile = {
  /** The number of the first place it goes, which is the one on its cutter. */ label: string;
  /** Every place it goes. */ pieces: Numbered[];
  /** To make, with spares. */ count: number;
  /** The finished tile seen from the front, long side across, and the same in wet clay with its middle at (0, 0). */ fired: Poly; wet: Poly;
};
/** A printer's plate or a slab of clay, with where each thing on it goes. */
export type ClaySheet = { size: Size; placed: { tile: ClayTile; spot: Spot }[] };
export type ClayPlan = {
  material: Material;
  /** How much larger the wet tile is, along the rolling direction and across it. */ scale: [number, number];
  /** The rolled slab (mm). */ thick: number;
  tiles: ClayTile[]; sheets: ClaySheet[]; /** Do not fit on one plate or slab. */ tooBig: ClayTile[];
  made: number; /** Faces to glaze, of all that are made (mm²), and their wet clay (litres), without offcuts. */ glazed: number; litres: number;
  /** What to look at before making them, in words. */ problems: string[];
};

/** How much larger than the finished tile the wet one has to be. Null while the test is not measured. */
export function growth(m: Material): [number, number] | null {
  const c = m.clay;
  return c && c.along && c.across ? [c.mark / c.along, c.mark / c.across] : null;
}

/** No cutter could have a slit as narrow as this (mm). */
const SLIT = 0.2;

/** Tiles of one shape together, in the order of their numbers. */
export function clayTiles(pieces: Numbered[], spares: number, [kx, ky]: [number, number]): ClayTile[] {
  const tiles: (ClayTile & { turned: Poly[] })[] = [];
  for (const p of pieces) {
    const { shape, tile } = onTile({ whole: p.piece.whole, shape: sealed(p.piece.shape, SLIT) }), b = bounds([tile]), w = b.x1, h = b.y1, size = area([shape]);
    const same = tiles.find(t => Math.abs(area([t.fired]) - size) < 1 + size * 0.02 && t.turned.some(s => alikeShapes(shape, s, ALIKE)));
    if (same) { same.pieces.push(p); continue; }
    const all = (f: (r: Ring) => Ring): Poly => ({ outer: f(shape.outer), holes: shape.holes.map(f) });
    const turned = (Math.abs(w - h) < ALIKE ? [0, 90, 180, 270] : [0, 180]).map(deg => all(r => r.map(q => rotate(q, deg, [w / 2, h / 2]))));
    tiles.push({ label: p.label, pieces: [p], count: 0, fired: shape, wet: all(r => r.map(([x, y]): Point => [(x - w / 2) * kx, (y - h / 2) * ky])), turned });
  }
  return tiles.map(({ turned: _, ...t }) => ({ ...t, count: t.pieces.length + Math.ceil(+(t.pieces.length * spares / 100).toFixed(6)) }));
}

const flip = (r: Ring): Ring => r.map(([x, y]) => [-x, y]);
const inBox = (inner: Poly[], x0: number, y0: number, w: number, h: number) => inner.some(p => rect(x0, y0, w, h).every(q => contains([p.outer, ...p.holes], q)) && area(intersect([p], [poly(rect(x0, y0, w, h))])) > w * h * 0.9999);
type Marks = { /** The number, and an arrow that stays along the clay's rolling direction. */ text: Ring[]; arrow: Ring[]; height: number };
/** The largest number that fits, flat or upright, with or without an arrow under it. Its lines run through the middle of the pen. */
function placeMarks(shape: Poly, label: string, pen: number, withArrow: boolean): Marks | null {
  const inner = offset([shape], -CLEAR);
  if (!inner.length) return null;
  const r = shape.outer, c = r.reduce<[number, number, number]>((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length], k = x * v - y * u; return [s[0] + (x + u) * k, s[1] + (y + v) * k, s[2] + k]; }, [0, 0, 0]);
  const middles: Point[] = [[c[0] / 3 / c[2], c[1] / 3 / c[2]], labelPoint(shape).at];
  for (let h = TEXT; h >= LEAST_TEXT; h -= 0.5) for (const deg of [0, 90]) {
    const text = strokes(label, h).map(l => l.map(q => rotate(q, deg))), b = bounds(text), head = 0.6 * h, w = Math.max(b.x1 - b.x0, withArrow ? 3 * h : 0) + pen, tall = b.y1 - b.y0 + pen + (withArrow ? 0.4 * h + head + pen : 0);
    for (const [x, y] of middles) {
      if (!inBox(inner, x - w / 2, y - tall / 2, w, tall)) continue;
      const up = y + tall / 2 - pen / 2 - b.y1, down = y - tall / 2 + pen / 2 + head / 2;
      return { height: h, text: text.map(l => l.map(([p, q]): Point => [p + x, q + up])), arrow: withArrow ? arrow(w - pen, head).map(l => l.map(([p, q]): Point => [p + x, q + down])) : [] };
    }
  }
  return null;
}

/** Holes that let air in: the first where there is most room, each next one as far as it can be from the others. */
function placeVents(shape: Poly, marks: Poly[], wide: number): Point[] {
  if (!wide) return [];
  const most = Math.max(1, Math.min(MOST_VENTS, Math.ceil(+(area([shape]) / VENT_AREA).toFixed(4)))), rings = [shape.outer, ...shape.holes], b = bounds([shape.outer]), box = marks.length ? bounds(marks.map(m => m.outer)) : null, free = VENT_TEXT + wide / 2;
  const step = Math.max(0.5, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 60), spots: { at: Point; room: number }[] = [];
  for (let x = b.x0 + step / 2; x < b.x1; x += step) for (let y = b.y0 + step / 2; y < b.y1; y += step) {
    if (box && Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1)) < free) continue;
    const at: Point = [x, y];
    if (!contains(rings, at)) continue;
    const room = Math.min(...rings.map(r => r.reduce((d, p, i) => Math.min(d, toLine(at, p, r[(i + 1) % r.length])), Infinity)));
    if (room >= VENT_EDGE + wide / 2) spots.push({ at, room });
  }
  if (!spots.length) return [];
  const out = [spots.reduce((a, s) => s.room > a.room ? s : a).at], far = (p: Point) => Math.min(...out.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])));
  while (out.length < most) {
    const next = spots.reduce((a, s) => far(s.at) > far(a.at) ? s : a).at;
    if (far(next) < wide + VENT_APART) break;
    out.push(next);
  }
  return out;
}
const circle = ([x, y]: Point, wide: number): Poly => poly(Array.from({ length: 32 }, (_, i) => [x + wide / 2 * Math.cos(i * Math.PI / 16), y + wide / 2 * Math.sin(i * Math.PI / 16)]));

export type Cutter = { mesh: Mesh; /** Height of the number on it; null when none fits. */ text: number | null; vents: number };
/** The outside of the cutter of a tile, on the printer's plate. */
export const footOf = (t: ClayTile, tools: Tooling): Ring => halo(t.wet.outer, tools.wall);
/** A cutter as it is printed: a plate, with walls on it as high as the rolled slab is thick. Pressed down until the plate meets the clay, it cuts through.
 *  The number stands out inside, to print itself in the back of the tile, and is sunk into the other side of the plate with the arrow. Both read
 *  the right way round there, so they are mirrored as seen from above. From above, the walls are the tile seen from the front. */
export function cutter(t: ClayTile, tools: Tooling, thick: number): Cutter {
  const { plate } = tools, sunk = Math.min(RELIEF, plate / 2), top = plate + thick, foot = poly(footOf(t, tools)), wet = poly(t.wet.outer), out: Mesh = [];
  const marks = placeMarks(poly(flip(wet.outer)), t.label, PEN, true), text = marks ? penned(marks.text.map(flip), PEN) : [], under = marks ? [...text, ...penned(marks.arrow.map(flip), PEN)] : [];
  const vents = placeVents(wet, under, tools.vent).map(p => circle(p, tools.vent));
  flat(out, without(foot, [...vents, ...under]), 0, false); // the underside, with what is sunk into it
  flat(out, under, sunk, false); upright(out, under, 0, sunk, true);
  upright(out, vents, 0, plate, true);
  upright(out, [foot], 0, top);
  flat(out, without(wet, [...vents, ...text]), plate, true); // inside the walls
  upright(out, text, plate, plate + RELIEF); flat(out, text, plate + RELIEF, true);
  upright(out, [wet], plate, top, true);
  flat(out, without(foot, [wet]), top, true);
  return { mesh: out, text: marks?.height ?? null, vents: vents.length };
}

/** Whether a round bit that goes round the outside leaves clay in an inner corner, further out than `slack`. */
export function bitMisses(shape: Poly, bit: number, slack: number): boolean {
  const round = halo(halo(shape.outer, bit / 2), -bit / 2);
  return shape.outer.some(p => contains([round], p) && round.every((a, i) => toLine(p, a, round[(i + 1) % round.length]) > slack));
}

/** Everything to form in one glaze. Null while the shrinkage is not measured. */
export function clayPlan(job: Job, { material, pieces }: ClayPieces): ClayPlan | null {
  const scale = growth(material), tools = job.clay;
  if (!scale) return null;
  const all = clayTiles(pieces, tools.spares, scale), whole = all.filter(t => !t.fired.holes.length), thick = material.thickness * (scale[0] + scale[1]) / 2, cutters = tools.way === 'cutters', len = (n: number) => formatLength(n, job.units), problems: string[] = [];
  const name = (list: ClayTile[]) => `${list.slice(0, 6).map(t => t.label).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`, say = (list: ClayTile[], words: string) => { if (list.length) problems.push(`${words}: ${name(list)}.`); };
  // Seen from above a slab shows the backs, because it lies face down. A cutter is seen from its inside, which shows the front.
  const items = cutters ? whole.map(tile => ({ tile, ring: footOf(tile, tools) })) : whole.flatMap(tile => Array.from({ length: tile.count }, () => ({ tile, ring: flip(tile.wet.outer) })));
  const [bed, edge, gap] = cutters ? [tools.bed, BED_EDGE, BED_GAP] : [tools.slab, tools.gap, tools.gap], even = Math.abs(scale[0] - scale[1]) < 1e-9;
  // A cutter can lie any way on the plate. On a slab, a tile has to stay along the rolling direction, unless clay shrinks alike both ways.
  const { sheets, spots } = pack(items.map(i => ({ ring: i.ring, along: [1, 0], half: !cutters && !even })), [], [bed[0] - 2 * edge, bed[1] - 2 * edge], gap);
  const out: ClaySheet[] = sheets.map(() => ({ size: bed, placed: [] })), tooBig = new Set<ClayTile>();
  items.forEach(({ tile }, i) => { const s = spots[i]; if (s) out[s.sheet].placed.push({ tile, spot: { ...s, dx: s.dx + edge, dy: s.dy + edge } }); else tooBig.add(tile); });
  say(all.filter(t => t.fired.holes.length), 'Have another tile inside them, so they cannot be formed in one piece. Split them in the drawing');
  say([...tooBig], `Do not fit on one ${cutters ? 'plate of the printer' : 'slab'}, so they are in no file. Set a shorter longest piece for the drawing, or divide them there`);
  const widths = new Map(whole.map(t => [t, 2 * labelPoint(t.fired).room])), wide = (t: ClayTile) => widths.get(t)!, long = (t: ClayTile) => { const b = bounds([t.fired.outer]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); };
  say(whole.filter(t => wide(t) < tools.least), `Narrower than ${len(tools.least)}, so they can break or warp`);
  say(whole.filter(t => long(t) > tools.longest), `Longer than ${len(tools.longest)}, so they can warp`);
  say(whole.filter(t => long(t) <= tools.longest && area([t.fired]) / wide(t) ** 2 > tools.slender), `Over ${tools.slender} times as long as they are wide, so they can warp`);
  if (!cutters) say(whole.filter(t => bitMisses(t.wet, tools.bit, 0.25)), `Have inner corners too tight for a ${len(tools.bit)} bit, so clay is left there to trim by hand`);
  if (!cutters && tools.gap < tools.bit + 1) problems.push(`The space between tiles on the slab, ${len(tools.gap)}, is too small for a ${len(tools.bit)} bit: leave at least 1 mm more than the bit.`);
  const made = whole.reduce((n, t) => n + t.count, 0), sum = (f: (t: ClayTile) => number) => whole.reduce((n, t) => n + t.count * f(t), 0);
  return { material, scale, thick, tiles: whole, sheets: out, tooBig: [...tooBig], made, problems, glazed: sum(t => area([t.fired])), litres: sum(t => ringArea(t.wet.outer)) * thick / 1e6 };
}

const at = ({ cos, sin, dx, dy }: Spot) => (r: Ring): Ring => r.map(([x, y]) => [x * cos - y * sin + dx, x * sin + y * cos + dy]);

/** The wet tile where it lies on its plate or slab, seen from above. */
export const placedOutline = (tile: ClayTile, spot: Spot, cutters: boolean): Ring => at(spot)(cutters ? tile.wet.outer : flip(tile.wet.outer));

/** Cutters without a readable number and without an air hole. */
export type CutterNotes = { unmarked: string[]; airless: string[] };
/** One STL for each plate, lying as it is printed. */
export function plates(job: Job, plan: ClayPlan): { files: { name: string; data: Uint8Array }[]; notes: CutterNotes } {
  const notes: CutterNotes = { unmarked: [], airless: [] };
  const files = plan.sheets.map(({ placed }, i) => {
    const all: Mesh[] = placed.map(({ tile, spot }) => {
      const c = cutter(tile, job.clay, plan.thick);
      if (c.text === null) notes.unmarked.push(tile.label);
      if (!c.vents && job.clay.vent) notes.airless.push(tile.label);
      return moved(c.mesh, spot.cos, spot.sin, spot.dx, spot.dy);
    });
    return { name: `plate-${String(i + 1).padStart(2, '0')}.stl`, data: stl(all.flat(), `Tile cutters, ${plan.material.name}, plate ${i + 1}`) };
  });
  return { files, notes };
}

const mm = (n: number) => +n.toFixed(2);
/** What has to be written on everything made from the plan. */
const facts = (job: Job, p: ClayPlan): string[] => [`${job.name}: ${p.material.name}`, UNPROVEN_CLAY, `Wet clay size, in millimetres: ${p.scale[0].toFixed(4)} times the finished tile along the rolling direction, ${p.scale[1].toFixed(4)} across.`,
  `From the test entered: ${mm(p.material.clay!.mark)} mm wet was ${mm(p.material.clay!.along!)} mm along and ${mm(p.material.clay!.across!)} mm across after firing.`, `Roll the clay ${mm(p.thick)} mm thick for tile of ${mm(p.material.thickness)} mm, if it shrinks as much in thickness as in length.`];

/** The numbers seen from above, on the printer's plate or on the slab. */
export function sheetPage(job: Job, plan: ClayPlan): Page {
  const lines: Line[] = [], texts: Text[] = [], cutters = job.clay.way === 'cutters';
  let x = 0;
  plan.sheets.forEach(({ size: [w, h], placed }, i) => {
    lines.push({ layer: 'SHEET', closed: true, ring: rect(x, 0, w, h) });
    texts.push({ layer: 'NOTE', at: [x, h + 6], height: 8, middle: false, text: `${cutters ? 'Plate' : 'Slab'} ${i + 1} of ${plan.sheets.length}, ${fixed(w)} x ${fixed(h)}` });
    for (const { tile, spot } of placed) {
      const shape = poly(placedOutline(tile, { ...spot, dx: spot.dx + x }, cutters));
      lines.push(...outlines('CUT', shape));
      if (cutters) { const p = labelPoint(shape); texts.push({ layer: 'LABEL', at: p.at, middle: true, text: tile.label, height: Math.max(1, Math.min(6, p.room)) }); continue; }
      const marks = placeMarks(shape, tile.label, 1, false);
      for (const ring of marks?.text ?? []) lines.push({ layer: 'ID', closed: false, ring });
    }
    x += w + 60;
  });
  const notes = [...facts(job, plan), ...(cutters ? ['Seen from above, as printed.'] : ['Seen from above: the slab lies face down, so the tiles are mirrored. The rolling direction of the clay runs from left to right.', 'Cut outside the lines, through the slab: the width of the bit is not added. ID: engrave on the line, in the back.']), 'Check the scale: this line is 100 mm long.'];
  notes.forEach((text, i) => texts.push({ layer: 'NOTE', at: [0, -16 - i * 12], height: 7, middle: false, text }));
  const y = -16 - notes.length * 12;
  lines.push({ layer: 'NOTE', closed: false, ring: [[0, y], [100, y]] });
  return { lines, texts };
}
export const slabDxf = (job: Job, plan: ClayPlan): string => dxf(sheetPage(job, plan));
export const slabSvg = (job: Job, plan: ClayPlan): string => pageSvg(sheetPage(job, plan));

/** Which cutter or outline makes which tiles, for a spreadsheet. */
export function clayCsv(job: Job, plan: ClayPlan): string {
  const cell = (v: string | number) => /[",\r\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v), size = (p: Poly) => { const b = bounds([p.outer]); return [mm(b.x1 - b.x0), mm(b.y1 - b.y0)]; };
  const where = new Map<ClayTile, Set<number>>();
  plan.sheets.forEach((s, i) => { for (const { tile } of s.placed) where.set(tile, (where.get(tile) ?? new Set()).add(i + 1)); });
  const rows = plan.tiles.map(t => [t.label, t.count, t.pieces.length, t.pieces.map(p => p.label).join(' '), ...size(t.fired), ...size(t.wet), [...where.get(t) ?? []].join(' ')]);
  return '\ufeff' + [['Number', 'Make', 'Needed', 'Goes at', 'Finished, long side (mm)', 'Finished, short side (mm)', 'Wet, along (mm)', 'Wet, across (mm)', job.clay.way === 'cutters' ? 'Plate' : 'Slab'], ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Everything needed to form the tiles of one glaze: the files for a zip. */
export function clayFiles(job: Job, plan: ClayPlan): { name: string; data: Uint8Array | string }[] {
  const cutters = job.clay.way === 'cutters', made = cutters ? plates(job, plan) : { files: [], notes: { unmarked: [], airless: [] } }, { unmarked, airless } = made.notes;
  const read = [...facts(job, plan), '', `${plural(plan.made, 'tile')} to make, spares included, from ${plural(plan.tiles.length, 'shape')}. The clay in them is ${plan.litres.toFixed(2)} litres, without offcuts.`,
    ...(cutters ? ['', `The STL files are in millimetres and lie as they are printed, plate down. Walls ${mm(job.clay.wall)} mm, plate ${mm(job.clay.plate)} mm.`, 'Lay the arrow on the outside of a cutter along the rolling direction of the clay. Press until the plate meets the clay.',
      'The clay you see while pressing is the back of the tile: its number is printed in it. Glaze the other side.',
      ...(unmarked.length ? [`Too small for a number, so mark these tiles by hand, and lay their long side along the rolling direction: ${unmarked.join(', ')}.`] : []), ...(airless.length ? [`Too small for an air hole, so the clay may stick: ${airless.join(', ')}.`] : [])] : []),
    '', 'list.csv says which number goes where. The numbers of the places are those on the numbered map.', ...(plan.problems.length ? ['', 'Look at these first:', ...plan.problems.map(p => `- ${p}`)] : [])];
  return [{ name: 'READ ME.txt', data: read.join('\r\n') + '\r\n' }, { name: 'list.csv', data: clayCsv(job, plan) }, { name: cutters ? 'plates.svg' : 'slabs.svg', data: slabSvg(job, plan) }, ...(cutters ? made.files : [{ name: 'slabs.dxf', data: slabDxf(job, plan) }])];
}
