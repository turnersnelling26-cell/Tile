// Drawings for the installer, as SVG text: a surface with its sizes, layout lines and cut numbers, and a small one of each cut.
import { capsOn } from '../core/caps.ts';
import { bounds, intersect, poly, signedArea, type Point, type Ring } from '../core/geometry.ts';
import { isPanel, panelLabels } from '../core/panels.ts';
import { doorsOf, needOf } from '../core/doorways.ts';
import { edgeAt, freeEnds, sidesOf } from '../core/sides.ts';
import { cutFrom, hasMap, type Job, type Material, type Surface } from '../core/job.ts';
import { movementArea } from '../core/surface.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { sheetLines } from '../core/sheets.ts';
import { formatLength, type Units } from '../core/units.ts';
import { escape, fixed, path } from '../make/cutfile.ts';
import { cutSides, onRound, type SurfaceCuts, type TileCut } from '../make/cutlist.ts';
import { scaleFrom, usualScales } from '../make/scale.ts';
import { lightOf, motifFills, motifOn } from '../core/motifs.ts';
import { roundOf } from '../core/round.ts';
import { letterOf } from '../make/nest.ts';
import { shapePath, spotOn } from './drawn.ts';
import type { LevelLine } from './levelLine.ts';
import { setOut, stations } from './setout.ts';

/** A length without its unit or rounding mark: the sheet says once what they are. */
export const short = (mm: number, units: Units) => formatLength(mm, units, false).replace('≈ ', '');
/** Paper on its side, and the room on it for a drawing with the words over it, and for one part of a drawing (mm). */
export type Leaf = { page: Point; part: Point };
/** Letter or A4. A wall 8 ft high fits at 1:24. */
export const USUAL: Leaf = { page: [250, 136], part: [250, 150] };
/** 11 x 17 in or A3, for a PDF: most printers at home have no such paper. */
export const LARGE: Leaf = { page: [390, 205], part: [390, 215] };

/** Moves labels along a line apart until none are closer than `gap`, as little as possible, and keeps them below `high`. */
export function spread(at: number[], gap: number, high: number): number[] {
  const out = [...at];
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap);
  for (let i = out.length - 1, limit = high; i >= 0; i--, limit = out[i + 1] - gap) out[i] = Math.min(out[i], limit);
  return out;
}

export type Hatched = { material: Material; style: number; /** Tiles laid whole, and cut pieces. */ whole: number; cut: number };
/** The tiles of layers that are made of more than one, to tell apart on paper: style 0 is left white, for the main tile of the first such
 *  layer, and the others get a hatching each. Inlay and mosaics have maps of their own. */
export function hatched(layout: SurfaceLayout): Hatched[] {
  const found = new Map<Material, Hatched>();
  for (const { layer, pieces } of layout.layers) {
    const kinds = Map.groupBy(pieces, p => p.material);
    if (hasMap(layer) || kinds.size < 2) continue;
    // In the order of the layer, so that moving the pattern does not change who gets which hatching.
    for (const id of cutFrom(layer)) for (const [m, own] of kinds) if (m.id === id) {
      const k = found.get(m) ?? { material: m, style: found.size, whole: 0, cut: 0 };
      k.whole += own.filter(p => !p.cut).length; k.cut += own.filter(p => p.cut).length; found.set(m, k);
    }
  }
  return [...found.values()];
}
const LINES = ['M0 0L1 1', 'M0 1L1 0', 'M0 .5L1 .5', 'M.5 0L.5 1', 'M0 0L1 1M0 1L1 0', 'M0 .5L1 .5M.5 0L.5 1', 'M.35 .5L.65 .5'];
/** A hatching that is still clear when printed in black and white. After the seventh they start again, wider apart. */
const hatch = (name: string, style: number, step: number): string => { const size = fixed(step * (1 + 0.8 * Math.floor((style - 1) / LINES.length))); return `<pattern id="${name}" patternUnits="userSpaceOnUse" width="${size}" height="${size}" viewBox="0 0 1 1"><path d="${LINES[(style - 1) % LINES.length]}" fill="none" stroke="#333" stroke-width="${style % LINES.length ? 0.13 : 0.3}"/></pattern>`; };
/** A tile with a pattern on its face as it lies unturned, long side level; with `arrow`, one beside it that points up. Null for tile without a pattern. */
export function faceSvg(m: Material, arrow = false): string | null {
  const n = (v: number) => fixed(v), [w, h] = [Math.max(...m.size), Math.min(...m.size)], R = m.size[0] / Math.sqrt(3), whole: Point[] = m.shape === 'hexagon' ? [0, 60, 120, 180, 240, 300].map((a): Point => [R * Math.cos(a * Math.PI / 180), R * Math.sin(a * Math.PI / 180)]) : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  const b = bounds([whole]), fills = motifFills(m, [{ whole, shape: poly(whole), cut: false }]); if (!fills) return null;
  const k = Math.max((b.x1 - b.x0) / 13, (b.y1 - b.y0) / 11), W = b.x1 - b.x0 + (arrow ? 5 : 1) * k, H = b.y1 - b.y0 + k, x = b.x1 + 2.5 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" data-face="" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - 0.5 * k)} ${n(-b.y1 - 0.5 * k)} ${n(W)} ${n(H)}"><path fill="${m.motif!.colors[0]}" d="${path(whole)}"/>${fills.map(([c, all]) => `<path fill="${c}" fill-rule="evenodd" d="${all.flatMap(q => [q.outer, ...q.holes]).map(q => path(q)).join('')}"/>`).join('')}<path fill="none" stroke="#333" stroke-width="${n(0.25 * k)}" d="${path(whole)}"/>${arrow ? `<path fill="none" stroke="#000" stroke-width="${n(0.35 * k)}" d="${path([[x, -2 * k], [x, k]], false)}"/><path d="${path([[x, 2.4 * k], [x - k, 0.6 * k], [x + k, 0.6 * k]])}"/>` : ''}</svg>`;
}
/** The key to them. A tile with a pattern shows it, and its hatching beside it if it has one. */
export const hatchKey = (layout: SurfaceLayout, name: string): string => hatched(layout).map(({ material: m, style, whole, cut }) =>
  `<span class="kind">${(face => face && !style ? face : `${face ? `${face} ` : ''}<svg xmlns="http://www.w3.org/2000/svg" width="9mm" height="5mm" viewBox="0 0 9 5">${style ? `<defs>${hatch(`${name}-key-${style}`, style, 1.6)}</defs>` : ''}<rect x=".2" y=".2" width="8.6" height="4.6" fill="${style ? `url(#${name}-key-${style})` : '#fff'}" stroke="#333" stroke-width=".25"/></svg>`)(faceSvg(m))} ${escape(m.name)}: ${whole} whole${cut ? `, ${cut} cut` : ''}</span>`).join(' ');

/** Room beside the drawing for its sizes (mm on paper). */
const LEFT = 24, BELOW = 25, SPARE = 8;
/** Surface mm for one on paper: always a usual scale, so that a scale rule can be laid on it. */
export const scaleOf = (surface: Surface, units: Units, { page }: Leaf = USUAL): number => { const b = bounds([surface.outline]); return scaleFrom(Math.max((b.x1 - b.x0) / (page[0] - LEFT - SPARE), (b.y1 - b.y0) / (page[1] - BELOW - SPARE)), units); };
/** Numbers of cuts smaller than this (mm on paper), about 5 point type, are hard to read. A choice of our own. */
const LEGIBLE = 1.7;
/** Where the number of every cut piece goes, and its size (mm on paper): as large as the piece has room for, up to a size that reads well. On a slip of tile
 *  it runs past the edges to stay legible, as long as it does not touch the next number. */
function numerals(cuts: TileCut[], k: number): { cut: TileCut; at: Point; size: number; /** Larger than its piece. */ past: boolean }[] {
  const all = cuts.filter(c => !isPanel(c.material)).flatMap(cut => cut.pieces.map(p => ({ cut, ...spotOn(p.shape), long: String(cut.number).length })));
  return all.map(({ cut, at, room, long }) => {
    const fits = Math.min(2.6, 1.6 * room / k, 3.2 * room / k / long);
    if (fits >= LEGIBLE) return { cut, at, size: fits, past: false };
    // Two numbers stay apart when there is room between them either way: a digit is about 0.6 as wide as it is high.
    const free = all.reduce((least, q) => q.at === at ? least : Math.min(least, Math.max(Math.abs(q.at[0] - at[0]) / (0.65 * (long + q.long) / 2), Math.abs(q.at[1] - at[1]) / 1.1) / k), LEGIBLE);
    return { cut, at, size: Math.max(fits, free), past: free > fits };
  });
}

/** A part of a drawing, to print larger on a page of its own. */
export type Part = { /** Rows are A, B, C from the top, columns 1, 2, 3 from the left. */ name: string; /** Lower left and upper right corner. */ from: Point; to: Point; /** Numbers of the cuts in it. */ cuts: number[] };
/** One in FEW numbers may be too small: two slips of tile side by side have no room at any scale. Never more than MOST parts. Choices of our own. */
const FEW = 10, MOST = 12;
/** How far past its edges a part shows (mm on paper). */
const PAST = 4;
/** The parts a drawing is divided in when the numbers of its cuts come out too small to read. Parts without any number are left out. Empty when it can be read as it is. */
export function partsOf(surface: Surface, { cuts }: SurfaceCuts, units: Units, leaf: Leaf = USUAL): Part[] {
  const b = bounds([surface.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = scaleOf(surface, units, leaf);
  const spots = numerals(cuts, k).sort((p, q) => p.size - q.size);
  const least = spots[Math.floor(spots.length / FEW)]?.size;
  if (!least || least >= LEGIBLE - 1e-9) return [];
  const grid = (scale: number): Point => [w, h].map((n, i) => Math.max(1, Math.ceil(n / scale / (leaf.part[i] - 2 * PAST) - 1e-9))) as Point;
  // The smallest drawing that can be read, or if that takes too many pages the next one that does not. Usual scales lie far apart: letters a twentieth smaller are better than four times the pages.
  const usual = usualScales(units), from = Math.max(0, usual.findLastIndex(s => s <= k * least / (0.95 * LEGIBLE) + 1e-9)), scale = usual.slice(from).find(s => grid(s)[0] * grid(s)[1] <= MOST) ?? k;
  const [columns, rows] = grid(scale), wide = w / columns, high = h / rows;
  if (columns * rows === 1) return [];
  return Array.from({ length: rows * columns }, (_, i): Part => {
    const row = Math.floor(i / columns), column = i % columns, from: Point = [b.x0 + column * wide, b.y1 - (row + 1) * high], to: Point = [from[0] + wide, from[1] + high];
    // A number on the line between two parts is in both.
    return { name: `${String.fromCharCode(65 + row)}${column + 1}`, from, to, cuts: [...new Set(spots.filter(({ at: [x, y] }) => x >= from[0] && x <= to[0] && y >= from[1] && y <= to[1]).map(s => s.cut.number))].sort((p, q) => p - q) };
  }).filter(p => p.cuts.length);
}
const drawingId = (job: Job, surface: Surface) => `drawing-${job.surfaces.indexOf(surface) + 1}`;
/** One part, larger. It shows the drawing of the whole surface again, which has to be on the same page of the browser. */
export const partScale = ({ from: [x0, y0], to: [x1, y1] }: Part, units: Units, { part }: Leaf = USUAL): number => scaleFrom(Math.max((x1 - x0) / (part[0] - 2 * PAST), (y1 - y0) / (part[1] - 2 * PAST)), units);
export function partSvg(job: Job, surface: Surface, part: Part, leaf: Leaf = USUAL): string {
  const { name, from: [x0, y0], to: [x1, y1] } = part, k = partScale(part, job.units, leaf), W = x1 - x0 + 2 * PAST * k, H = y1 - y0 + 2 * PAST * k, n = (v: number) => fixed(v);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" role="img" aria-label="${escape(surface.name)}, part ${name}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(x0 - PAST * k)} ${n(-y1 - PAST * k)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif"><use href="#${drawingId(job, surface)}"/><path fill="none" stroke="#2f5d62" stroke-width="${n(0.3 * k)}" stroke-dasharray="${n(k)} ${n(k)}" d="${path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])}"/></svg>`;
}

/** How far out the dimension lines run (mm on paper): past the numbers of the corners, then the whole size past that. */
const NEAR = 9.5, FAR = 15.5, /** Places closer together than this are one place on a line; the table of sides has them all. */ ONE = 1.3;
/** The lines a setter snaps, at right angles to the sides of the paper; the first field that has any. */
const redLines = (surface: Surface, layout: SurfaceLayout, axis: 0 | 1, k: number): number | null => {
  const b = bounds([surface.outline]), s = layout.layers.flatMap(l => l.layer.type === 'field' && l.layer.rotationDeg % 90 === 0 ? [setOut(surface, l)] : []).find(x => x?.at && x.lines[axis ? 0 : 1]); if (!s) return null;
  const v = s.at![axis] - (axis ? b.y0 : b.x0), whole = axis ? b.y1 - b.y0 : b.x1 - b.x0; return v > ONE * k && whole - v > ONE * k ? v : null;
};
/** The room round a drawing with dimension lines (mm on paper), as much as its lines take. */
export function roomRound(surface: Surface, layout: SurfaceLayout, level: boolean, k: number): { left: number; right: number; top: number; below: number } {
  const side = (axis: 0 | 1) => stations(surface, axis).length > 2 ? 18.5 : 12.5, red = (axis: 0 | 1) => redLines(surface, layout, axis, k) === null ? 7.5 : 13;
  return { left: side(1), below: side(0), top: red(0), right: level ? 31 : red(1) };
}
/** Dimension lines, as on a plan: each stretch and the whole at the left and below, and in red, at the right and on top, from the edges to the lines the setter snaps. */
function dimensions(job: Job, surface: Surface, layout: SurfaceLayout, k: number): string {
  const b = bounds([surface.outline]), out: string[] = [], n = (v: number) => fixed(v), SIZE = 2.5, wide = (words: string) => 0.56 * SIZE * words.length + 0.8;
  /** Along x or y, `off` mm on paper from the edge: below or at the left when negative. */
  const chain = (axis: 0 | 1, at: number[], off: number, color: string, what: string) => {
    const base = axis ? (off < 0 ? b.x0 : b.x1) : off < 0 ? b.y0 : b.y1, line = base + off * k, start = axis ? b.y0 : b.x0, pt = (a: number, c: number): Point => axis ? [c, a] : [a, c], t = 0.9 * k, sign = Math.sign(off);
    const strokes = at.map(v => path([pt(start + v, base + sign * 6.6 * k), pt(start + v, line + sign * 1.2 * k)], false) + path([pt(start + v - t, line - t), pt(start + v + t, line + t)], false)).join('') + path([pt(start + at[0], line), pt(start + at.at(-1)!, line)], false);
    out.push(`<path data-dims="${what}" fill="none" stroke="${color}" stroke-width="${n(0.18 * k)}" d="${strokes}"/>`);
    let beside = false;
    at.slice(1).forEach((v, i) => {
      const long = v - at[i], words = short(long, job.units), fits = long / k >= wide(words); beside = !fits && !beside;
      // On its line, broken for it, where there is room; otherwise past the line, one near and the next far.
      const mid = start + at[i] + long / 2, [x, y] = pt(mid, fits ? line : line + (beside ? -1 : 1) * 2.1 * k);
      out.push(`<text x="${n(x)}" y="${n(-y)}" font-size="${n(SIZE * k)}" text-anchor="middle" dominant-baseline="central" fill="${color}" stroke="#fff" stroke-width="${n(1.1 * k)}" stroke-linejoin="round" paint-order="stroke" data-dim="${n(long)}"${axis ? ` transform="rotate(-90 ${n(x)} ${n(-y)})"` : ''}>${escape(words)}</text>`);
    });
  };
  const apart = (all: number[], end: number) => { const kept = all.filter((v, i) => !i || v - all[i - 1] > ONE * k); return kept.at(-1) === end || kept.length < 2 ? kept : end - kept.at(-1)! > ONE * k ? [...kept, end] : [...kept.slice(0, -1), end]; };
  for (const axis of [0, 1] as const) {
    const whole = axis ? b.y1 - b.y0 : b.x1 - b.x0, at = apart(stations(surface, axis), whole);
    if (at.length > 2) chain(axis, at, -NEAR, '#2f5d62', 'sizes');
    chain(axis, [0, whole], at.length > 2 ? -FAR : -NEAR, '#2f5d62', 'whole');
    // One red line a side: a second field has its lines in the list beside the drawing.
    const red = redLines(surface, layout, axis, k); if (red !== null) chain(axis, [0, red, whole], NEAR, '#c0281c', 'lines');
  }
  return out.join('');
}

/** The surface as it will be tiled, seen from the front, with everything needed to set it out. With `parts`, it shows where they are. `plate`: with dimension lines, at this scale. */
export function surfaceSvg(job: Job, surface: Surface, layout: SurfaceLayout, { cuts, rest = [] }: SurfaceCuts, level: LevelLine | null = null, parts: Part[] = [], leaf: Leaf = USUAL, plate: number | null = null): string {
  const b = bounds([surface.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = plate ?? scaleOf(surface, job.units, leaf), { left, below, top: spare, right } = plate ? roomRound(surface, layout, !!level, plate) : { left: LEFT, below: BELOW, top: SPARE, right: SPARE };
  const n = (v: number) => fixed(v), all = shapePath;
  const text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(size * k)}" ${more}>${escape(words)}</text>`;
  const middle = 'text-anchor="middle" dominant-baseline="central"', out: string[] = [], /** Names of doorways, over everything else. */ late: string[] = [], kinds = hatched(layout);

  for (const { layer, pieces, grouted, room, sheets } of layout.layers) {
    out.push(`<path fill="#d3d3d0" fill-rule="evenodd" d="${grouted.map(all).join('')}"/>`);
    if (hasMap(layer)) {
      for (const [m, own] of Map.groupBy(pieces, p => p.material)) out.push(`<path fill="${m.color}" fill-rule="evenodd" stroke="#555" stroke-width="${n(0.05 * k)}" d="${own.map(p => all(p.shape)).join('')}"/>`);
      continue;
    }
    for (const cut of [false, true]) out.push(`<path data-tiles="${cut ? 'cut' : 'whole'}" fill="${cut ? '#fdedc4' : '#fff'}" fill-rule="evenodd" stroke="#777" stroke-width="${n(0.12 * k)}" d="${pieces.filter(p => p.cut === cut).map(p => all(p.shape)).join('')}"/>`);
    for (const [m, own] of kinds.length ? Map.groupBy(pieces, p => p.material) : []) {
      const style = kinds.find(x => x.material === m)?.style, name = `hatch-${job.surfaces.indexOf(surface) + 1}-${layer.id}-${style}`;
      // Close enough together to show on the smallest tile, as far as print allows.
      if (style) out.push(`<defs>${hatch(name, style, Math.max(0.6 * k, Math.min(1.8 * k, Math.min(...m.size) / 2.5)))}</defs><path data-kind="${m.id}" fill="url(#${name})" fill-rule="evenodd" d="${own.map(p => all(p.shape)).join('')}"/>`);
    }
    // The pattern on the face of a tile, each color as gray as it is dark, so that the yellow of the cuts and the numbers stay clear.
    for (const [m, own] of Map.groupBy(pieces, p => p.material)) for (const [color, shapes] of motifFills(m, own) ?? []) { const gray = 0.3 * (1 - lightOf(color) / 100); if (gray > 0.02) out.push(`<path data-motif="${m.id}" fill="#000" fill-opacity="${gray.toFixed(2)}" fill-rule="evenodd" d="${shapes.map(all).join('')}"/>`); }
    if (sheets) out.push(`<path data-sheets="${layer.id}" fill="none" stroke="#1d2224" stroke-width="${n(0.3 * k)}" d="${sheetLines(sheets, room).map(all).join('')}"/>`);
  }
  if (rest.length) out.push(`<path data-tiles="rest" fill="#dfe3e4" fill-rule="evenodd" stroke="#777" stroke-width="${n(0.12 * k)}" d="${rest.map(r => all(r.piece.shape)).join('')}"/>`);
  out.push(`<path data-tiles="narrow" fill="#f3b3a2" fill-rule="evenodd" stroke="#a3341f" stroke-width="${n(0.2 * k)}" d="${cuts.filter(c => c.narrow).flatMap(c => c.pieces).map(p => all(p.shape)).join('')}"/>`);
  for (const c of capsOn(job, surface)) out.push(`<path data-cap="${c.material.id}" fill="#dcebdd" fill-rule="evenodd" stroke="#3f8f4f" stroke-width="${n(0.2 * k)}" d="${c.shapes.map(all).join('')}"/>`);
  for (const o of surface.openings) {
    const q = bounds([o.outline]), round = roundOf(o), size = Math.min(2.4, 1.6 * (q.x1 - q.x0) / k / Math.max(1, o.name.length));
    out.push(`<path fill="#fff" stroke="#000" stroke-width="${n(0.3 * k)}" d="${path(o.outline)}"/>`, size > 0.9 ? text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, size, o.name, middle) : round ? `<path data-pipe="${o.id}" fill="none" stroke="#2f5d62" stroke-width="${n(0.2 * k)}" d="${path([[q.x0 - k, round.at[1]], [q.x1 + k, round.at[1]]], false)}${path([[round.at[0], q.y0 - k], [round.at[0], q.y1 + k]], false)}"/>` : '');
  }
  out.push(`<path fill="none" stroke="#000" stroke-width="${n(0.5 * k)}" d="${path(surface.outline)}"/>`);
  if (surface.movementJoints.length) out.push(`<path data-movement="" fill="#3b7fc4" fill-rule="evenodd" d="${intersect(movementArea(surface), [poly(surface.outline)]).map(all).join('')}"/>`);
  for (const x of sidesOf(surface)) { // sealant just inside the edge, trim just outside it
    const e = edgeAt(x), [i, j] = x.inward, beside = (d: number, color: string, what: string) => out.push(`<path data-edge="${what}" fill="none" stroke="${color}" stroke-width="${n(0.7 * k)}" d="${path([[x.a[0] + i * d * k, x.a[1] + j * d * k], [x.b[0] + i * d * k, x.b[1] + j * d * k]], false)}"/>`);
    if (e.sealant) beside(0.6, '#3b7fc4', 'sealant');
    if (e.strips.length) beside(-0.6, '#3f8f4f', 'strip');
  }
  for (const { layer: l } of layout.layers) if (l.type === 'field' && l.trim) for (const { side: x, from, to } of freeEnds(job, l)) {
    const at = (d: number): Point => [x.a[0] + (x.b[0] - x.a[0]) * d / x.length - x.inward[0] * 0.6 * k, x.a[1] + (x.b[1] - x.a[1]) * d / x.length - x.inward[1] * 0.6 * k];
    out.push(`<path data-edge="end" fill="none" stroke="#3f8f4f" stroke-width="${n(0.7 * k)}" d="${path([at(from), at(to)], false)}"/>`);
  }
  // A doorway: the wall is open there, with a tick at each jamb, the transition just outside and its name past that, where nothing else is written.
  for (const { side: x, door: d } of doorsOf(surface)) {
    const at = (along: number, off: number): Point => [x.a[0] + (x.b[0] - x.a[0]) * along / x.length + x.inward[0] * off * k, x.a[1] + (x.b[1] - x.a[1]) * along / x.length + x.inward[1] * off * k], to = d.from + d.width;
    out.push(`<g data-door="${d.id}"><path fill="none" stroke="#fff" stroke-width="${n(0.9 * k)}" d="${path([at(d.from, 0), at(to, 0)], false)}"/>${d.profile && edgeAt(x).sealant ? `<path fill="none" stroke="#fff" stroke-width="${n(0.8 * k)}" d="${path([at(d.from, 0.6), at(to, 0.6)], false)}"/>` : ''}<path fill="none" stroke="#000" stroke-width="${n(0.4 * k)}" d="${[d.from, to].map(v => path([at(v, -1.6), at(v, 1)], false)).join('')}"/>${d.profile ? `<path data-edge="door" fill="none" stroke="#3f8f4f" stroke-width="${n(0.7 * k)}" d="${path([at(d.from, -0.6), at(to, -0.6)], false)}"/>` : `<path data-edge="door-open" fill="none" stroke="${needOf(d) === 'none' ? '#777' : '#c0281c'}" stroke-width="${n(0.35 * k)}" stroke-dasharray="${n(k)} ${n(k)}" d="${path([at(d.from, -0.6), at(to, -0.6)], false)}"/>`}</g>`);
    const [tx, ty] = at(d.from + d.width / 2, -3.1), words = `${d.name}, ${formatLength(d.width, job.units)}`, size = Math.min(2.4, 1.7 * d.width / k / words.length); if (size > 0.8) late.push(text(tx, ty, size, words, `${middle} data-door-name="${d.id}" stroke="#fff" stroke-width="${n(size * k * 0.35)}" stroke-linejoin="round" paint-order="stroke"${Math.abs(x.inward[0]) > 0.7 ? ` transform="rotate(${x.inward[0] > 0 ? 90 : -90} ${n(tx)} ${n(-ty)})"` : ''}`));
  }
  for (const { cut: c, at, size, past } of numerals(cuts, k)) {
    out.push(text(at[0], at[1], Math.max(size, 0.4), String(c.number), `${middle} data-cut="${c.number}"${past || kinds.some(x => x.style && x.material === c.material) ? ` stroke="#fff" stroke-width="${n(size * k * 0.35)}" stroke-linejoin="round" paint-order="stroke"` : ''}`));
  }
  const panels = layout.layers.flatMap(l => l.pieces.filter(p => isPanel(p.material))), named = panels.length ? panelLabels(job) : null;
  for (const p of panels) { const label = named!(surface.id, p); if (label) { const { at, room } = spotOn(p.shape), size = Math.max(LEGIBLE, Math.min(3.2, 1.6 * room / k, 3.2 * room / k / label.length)); out.push(text(at[0], at[1], size, label, `${middle} data-panel="${label}" font-weight="bold" stroke="#fff" stroke-width="${n(size * k * 0.35)}" stroke-linejoin="round" paint-order="stroke"`)); } }
  for (const { piece, label } of rest) if (label) { // the number it has on the sheet of the next room, where there is room for it
    const { at, room } = spotOn(piece.shape), size = Math.min(2.2, 1.6 * room / k, 3.2 * room / k / label.length); if (size >= 1) out.push(text(at[0], at[1], size, label, `${middle} data-rest="${label}" fill="#4a5357"`));
  }
  // An inlay's pieces have a map of their own; here only its letter.
  for (const { layer, pieces } of layout.layers) if (hasMap(layer) && pieces.length) {
    const box = bounds(pieces.map(p => p.shape.outer)), [x, y] = layer.type === 'border' ? spotOn(pieces[0].shape).at : [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
    out.push(`<circle cx="${n(x)}" cy="${n(-y)}" r="${n(3 * k)}" fill="#fff" stroke="#000" stroke-width="${n(0.3 * k)}"/>`, text(x, y, 3.4, letterOf(job, layer), `${middle} font-weight="700"`));
  }
  // Layout lines run a little past the surface, so they are not taken for joints.
  layout.layers.filter(l => l.layer.type === 'field').forEach(l => {
    const s = setOut(surface, l);
    if (!s) return;
    out.push(`<path data-first="${l.layer.id}" fill="none" stroke="#c0281c" stroke-width="${n(0.6 * k)}" d="${path(s.sheet?.ring ?? s.first.shape.outer)}"/>`);
    for (const g of s.lines) if (g) {
      const [p, q] = [g.a.at, g.b.at], len = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / len * 3 * k, dy = (q[1] - p[1]) / len * 3 * k;
      out.push(`<path data-guide="${l.layer.id}" fill="none" stroke="#c0281c" stroke-width="${n(0.35 * k)}" stroke-dasharray="${n(3 * k)} ${n(1.2 * k)}" d="${path([[p[0] - dx, p[1] - dy], [q[0] + dx, q[1] + dy]], false)}"/>`);
    }
    if (s.at) out.push(`<circle cx="${n(s.at[0])}" cy="${n(-s.at[1])}" r="${n(0.9 * k)}" fill="#c0281c"/>`);
  });
  if (level) { // past the right edge, where no other line has words
    const p = level.line.a.at, q = level.line.b.at;
    out.push(`<path data-level="" fill="none" stroke="#7a3db8" stroke-width="${n(0.45 * k)}" stroke-dasharray="${n(5 * k)} ${n(1 * k)} ${n(1 * k)} ${n(1 * k)}" d="${path([[p[0] - 3 * k, p[1]], [q[0] + (plate ? 11 : 3) * k, q[1]]], false)}"/>`, plate ? text(q[0] + 11.6 * k, q[1], 2.4, `level ${short(q[1] - b.y0, job.units)}`, 'dominant-baseline="central" fill="#7a3db8" font-weight="700"') : text(q[0] + 3.4 * k, q[1], 2.2, 'level', 'dominant-baseline="central" fill="#7a3db8"'));
  }
  out.push(...late);
  const turn = signedArea(surface.outline) < 0 ? -1 : 1, r = surface.outline, c = r.length;
  r.forEach((p, i) => { // outside the corner, halfway between its two sides
    const unit = ([x, y]: Point, [x1, y1]: Point): Point => { const d = Math.hypot(x1 - x, y1 - y) || 1; return [(y1 - y) / d * turn, (x - x1) / d * turn]; };
    const [ax, ay] = unit(r[(i + c - 1) % c], p), [bx, by] = unit(p, r[(i + 1) % c]), d = Math.hypot(ax + bx, ay + by) || 1, x = p[0] + (ax + bx) / d * 4 * k, y = p[1] + (ay + by) / d * 4 * k;
    out.push(`<circle cx="${n(x)}" cy="${n(-y)}" r="${n(2 * k)}" fill="#fff" stroke="#2f5d62" stroke-width="${n(0.25 * k)}"/>`, text(x, y, 2.6, String(i + 1), `${middle} fill="#2f5d62"`));
  });
  // Running dimensions from the lowest and the leftmost point.
  const line = (a: Ring) => `<path fill="none" stroke="#2f5d62" stroke-width="${n(0.18 * k)}" d="${path(a, false)}"/>`;
  const across = stations(surface, 0), up = stations(surface, 1), xs = spread(across, 3.2 * k, w + 5 * k), ys = spread(up, 3.2 * k, h + 5 * k);
  if (plate) out.push(dimensions(job, surface, layout, k));
  else {
  across.forEach((v, i) => { const y = b.y0 - 11 * k; out.push(line([[b.x0 + v, b.y0 - 7 * k], [b.x0 + v, b.y0 - 8 * k], [b.x0 + xs[i], y]]), text(b.x0 + xs[i], y - 0.5 * k, 2.4, short(v, job.units), `text-anchor="end" dominant-baseline="central" fill="#2f5d62" data-across="${n(v)}" transform="rotate(-90 ${n(b.x0 + xs[i])} ${n(-(y - 0.5 * k))})"`)); });
  up.forEach((v, i) => { const x = b.x0 - 11 * k; out.push(line([[b.x0 - 7 * k, b.y0 + v], [b.x0 - 8 * k, b.y0 + v], [x, b.y0 + ys[i]]]), text(x - 0.5 * k, b.y0 + ys[i], 2.4, short(v, job.units), `text-anchor="end" dominant-baseline="central" fill="#2f5d62" data-up="${n(v)}"`)); });
  }
  const W = w + (left + right) * k, H = h + (below + spare) * k;
  // Outside the group, so that the parts, which show the group again, do not repeat it.
  const map = parts.map(({ name, from: [x0, y0], to: [x1, y1] }) => `<path data-part="${name}" fill="none" stroke="#2f5d62" stroke-width="${n(0.4 * k)}" stroke-dasharray="${n(k)} ${n(k)}" d="${path([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])}"/>${text((x0 + x1) / 2, (y0 + y1) / 2, 9, name, `${middle} fill="#2f5d62" fill-opacity="0.55" font-weight="700" stroke="#fff" stroke-width="${n(0.8 * k)}" stroke-opacity="0.7" paint-order="stroke"`)}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" role="img" aria-label="${escape(surface.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left * k)} ${n(-b.y1 - spare * k)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif"><g id="${drawingId(job, surface)}">${out.join('')}</g>${map}</svg>`;
}

/** Square notches too small for their lengths to stand in them: the sides (by their first corner) that get none on the drawing, and the same in words, from the edges of the piece. */
export function smallNotches({ shape: { outer: r }, tile, kind }: Pick<TileCut, 'shape' | 'tile' | 'kind'>, units: Units): { sides: number[]; words: string }[] {
  if (kind !== 'notch' || r.length > 24) return [];
  const t = bounds([tile]), k = Math.max(t.x1 / 40, t.y1 / 24), b = bounds([r]), n = r.length, at = (i: number) => r[(i + n) % n], len = (v: number) => short(v, units), ROOM = 12 * k, turn = signedArea(r) < 0 ? -1 : 1;
  /** Level or upright, or nearly, as over a floor that falls. */
  const way = (i: number): 'x' | 'y' | null => { const [p, q] = [at(i), at(i + 1)], [x, y] = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])]; return y < 0.05 * x ? 'x' : x < 0.05 * y ? 'y' : null; }, long = (i: number) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
  const inward = (i: number) => { const [o, p, q] = [at(i - 1), at(i), at(i + 1)]; return ((p[0] - o[0]) * (q[1] - p[1]) - (p[1] - o[1]) * (q[0] - p[0])) * turn < 0; }, off = { x: 0.05 * (b.x1 - b.x0), y: 0.05 * (b.y1 - b.y0) };
  const ends = ([x, y]: Point) => ({ left: x - b.x0 < off.x, right: b.x1 - x < off.x, bottom: y - b.y0 < off.y, top: b.y1 - y < off.y }), found: { sides: number[]; words: string }[] = [];
  for (let i = 0; i < n; i++) {
    if (!inward(i) || inward(i - 1)) continue;
    const [a, c] = [way(i - 1), way(i)]; if (!a || !c || a === c) continue;
    if (inward(i + 1)) { // two corners that turn in: a notch in the middle of a side
      const [p, q] = [ends(at(i - 1)), ends(at(i + 2))], side = (['top', 'bottom', 'left', 'right'] as const).find(s => p[s] && q[s]), deep = [long(i - 1), long(i + 1)]; if (!side || way(i + 1) !== a || inward(i + 2) || Math.abs(deep[0] - deep[1]) > 0.5 || Math.min(long(i), deep[0]) > ROOM) continue;
      const over = side === 'top' || side === 'bottom', from = over ? Math.min(at(i)[0], at(i + 1)[0]) - b.x0 : Math.min(at(i)[1], at(i + 1)[1]) - b.y0;
      found.push({ sides: [i - 1, i, i + 1].map(v => (v + n) % n), words: `Notch ${len(long(i))} wide and ${len(deep[0])} deep in the ${side} edge, ${len(from)} from the ${over ? 'left' : 'bottom'} end.` });
    } else {
      const [p, q] = [ends(at(i - 1)), ends(at(i + 1))], [level, plumb] = a === 'x' ? [i - 1, i] : [i, i - 1], [side, foot] = a === 'x' ? [p, q] : [q, p]; if (!(side.left || side.right) || !(foot.top || foot.bottom) || Math.min(long(level), long(plumb)) > ROOM) continue;
      found.push({ sides: [i - 1, i].map(v => (v + n) % n), words: `Notch ${len(long(level))} wide and ${len(long(plumb))} high out of the ${foot.top ? 'upper' : 'lower'} ${side.left ? 'left' : 'right'} corner.` });
    }
  }
  return found;
}

/** One cut: the finished piece on its tile, face up, with the length of each side. */
export function cutSvg({ shape, tile, kind, rounds, material }: TileCut, units: Units): string {
  const told = new Set(smallNotches({ shape, tile, kind }, units).flatMap(x => x.sides));
  const b = bounds([tile]), k = Math.max(b.x1 / 40, b.y1 / 24), n = (v: number) => fixed(v), r = shape.outer, W = 54, H = 36, out: string[] = [];
  out.push(`<path fill="#eee" stroke="#999" stroke-width="${n(0.2 * k)}" stroke-dasharray="${n(k)} ${n(0.7 * k)}" d="${path(tile)}"/>`, `<path fill="#fdedc4" fill-rule="evenodd" stroke="#000" stroke-width="${n(0.35 * k)}" d="${[r, ...shape.holes].map(x => path(x)).join('')}"/>`);
  // The pattern on its face, pale: which end is cut off decides which part of it is left.
  const face = motifOn(material, { whole: tile, shape, cut: true }); if (face) out.push(`<path data-motif="" fill="#00000038" fill-rule="evenodd" d="${face.filter(f => f.color !== material.motif!.colors[0]).flatMap(f => [f.shape.outer, ...f.shape.holes]).map(x => path(x)).join('')}"/>`);
  const turn = signedArea(r) < 0 ? -1 : 1, box = bounds([r]);
  const label = (x: number, y: number, words: string, deg = 0) => out.push(`<text x="${n(x)}" y="${n(-y)}" font-size="${n(2.7 * k)}" text-anchor="middle" dominant-baseline="central"${deg ? ` transform="rotate(${n(deg)} ${n(x)} ${n(-y)})"` : ''}>${escape(words)}</text>`);
  if (kind === 'shaped' || (kind === 'straight' && r.length === 4)) { // two sizes say it all, or the template does
    label((box.x0 + box.x1) / 2, box.y0 - 2.2 * k, short(box.x1 - box.x0, units)); label(box.x0 - 2.2 * k, (box.y0 + box.y1) / 2, short(box.y1 - box.y0, units), -90);
  } else r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (told.has(i) || onRound(rounds, p, q)) return; // its size and middle are in words under the drawing
    const out = [(q[1] - p[1]) / len * turn, (p[0] - q[0]) / len * turn];
    let deg = -Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
    if (deg > 90.01) deg -= 180; else if (deg <= -90.01) deg += 180;
    if (len > 2.2 * k) label((p[0] + q[0]) / 2 + out[0] * 2 * k, (p[1] + q[1]) / 2 + out[1] * 2 * k, short(len, units), Math.abs(deg) < 0.01 ? 0 : deg);
  });
  for (const { at: [x, y] } of rounds) out.push(`<path data-middle="" fill="none" stroke="#a3341f" stroke-width="${n(0.25 * k)}" d="${path([[x - 1.2 * k, y], [x + 1.2 * k, y]], false)}${path([[x, y - 1.2 * k], [x, y + 1.2 * k]], false)}"/>`);
  const cx = b.x1 / 2, cy = b.y1 / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="${n(cx - W / 2 * k)} ${n(-cy - H / 2 * k)} ${n(W * k)} ${n(H * k)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}
/** Sides too short for their length to be written on the drawing. */
export const unlabelled = ({ shape, tile, kind, rounds }: TileCut): number[] => {
  const b = bounds([tile]), k = Math.max(b.x1 / 40, b.y1 / 24), r = shape.outer;
  const told = new Set(smallNotches({ shape, tile, kind }, 'mm').flatMap(x => x.sides)), own = tile.length > 8 ? cutSides(shape, tile) : null; // the curves of a fish scale are drawn with many short lines, which are not cut
  return kind === 'shaped' || (kind === 'straight' && r.length === 4) ? [] : r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; return told.has(i) || onRound(rounds, p, q) || own?.every(([a]) => a !== p) ? [] : [Math.hypot(q[0] - p[0], q[1] - p[1])]; }).filter(d => d <= 2.2 * k);
};
/** What the drawing of a cut cannot say by itself: holes, notches and short sides, in words. */
export function cutNotes(c: TileCut, u: Units): string[] {
  const small = unlabelled(c).filter(d => short(d, u) !== '0'), holes = c.shape.holes.filter(h => !onRound(c.rounds, h[0], h[1])).map(h => { const b = bounds([h]); return `Hole ${short(b.x1 - b.x0, u)} × ${short(b.y1 - b.y0, u)}, ${short(b.x0, u)} from the left and ${short(b.y0, u)} from the bottom of the tile.`; });
  const from = (v: number, low: string) => v < -0.05 ? `${short(-v, u)} outside the ${low} edge` : `${short(v, u)} from the ${low} edge`, [tw, th] = [bounds([c.tile]).x1, bounds([c.tile]).y1];
  const rounds = c.rounds.map(({ at: [x, y], d }) => `Hole ${short(d, u)} across. Its middle, marked in red, is ${from(x, 'left')} and ${from(y, 'bottom')} of the whole tile${x < 0 || y < 0 || x > tw || y > th ? ', so it lies off this tile' : ''}.`);
  return [...c.into ? [`Lies across the doorway into ${c.into.join(' and ')}. Cut it in one piece.`] : [], ...rounds, ...holes, ...smallNotches(c, u).map(x => x.words), ...(small.length ? [`Short ${small.length === 1 ? 'side' : 'sides'} not marked: ${small.map(d => short(d, u)).join(', ')}.`] : [])];
}
