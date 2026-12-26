// Pictures that lie on the face of tile, painted, printed or fired on, and not cut out of anything: where each falls, tile by tile.
//
// The tile stays ordinary field tile: it is laid, cut and counted as before. A print only says which part of a picture lies on which piece. The drawing, the 3D view and the files to make
// it from all ask `drawn` or `tileArt` here, so they cannot disagree.
import { area, bounds, intersect, rotate, type Box, type Point, type Ring } from './geometry.ts';
import { isWall } from './courses.ts';
import type { Artwork, FieldLayer, Job, Print, Surface } from './job.ts';
import { contains, layoutSurface, type Piece } from './layout.ts';
import { toRoom } from './surface.ts';
import { formatLength, MM_PER_IN } from './units.ts';

/** A picture coarser than this as it is laid looks soft from near by. Our own choice: seen from 6 ft, 100 are enough, and at a counter one stands closer. */
export const LEAST_DPI = 150;
/** With less than this share of it on tile, the user is told. Joints alone take about 5 percent. Our own choice. */
const MOSTLY = 0.75;
/** So many copies of a repeat are drawn at most. */
const MOST_COPIES = 4000;

export const artOf = (job: Job, p: Print): Artwork => job.artworks!.find(a => a.id === p.art)!;
/** The layers a print lies on that are still there, the first one first. */
export const layersOf = (job: Job, p: Print): FieldLayer[] => p.layers.flatMap(id => { const l = job.layers.find(l => l.id === id); return l?.type === 'field' ? [l] : []; });
/** A pattern with its border and corners is made and fired as one. Any other picture stands alone. */
export const together = (job: Job, p: Print): Print[] => artOf(job, p).pattern ? job.prints!.filter(q => q.layers[0] === p.layers[0] && artOf(job, q).pattern) : [p];
export const printsOn = (job: Job, layer: string): Print[] => (job.prints ?? []).filter(p => p.layers.includes(layer) && layersOf(job, p).length > 0);
/** The width over the height of the part that is used. */
export const shapeOf = (a: Artwork, crop: Print['crop']): number => a.size[0] * crop[2] / (a.size[1] * crop[3]);
/** Prints whose tile is gone, and pictures nobody uses, taken away. */
export function tidyPrints(job: Job): Job {
  const prints = (job.prints ?? []).filter(p => layersOf(job, p).length), artworks = (job.artworks ?? []).filter(a => prints.some(p => p.art === a.id));
  const { prints: _, artworks: __, ...rest } = job; return { ...rest, ...artworks.length ? { artworks } : {}, ...prints.length ? { prints } : {} } as Job;
}

/** After tile was laid anew, or taken off: a print stays with the tile of its surface, and goes when there is none. */
export function followPrints(before: Job, after: Job): Job {
  if (!after.prints?.length || before.layers === after.layers || after.prints.every(p => p.layers.every(id => after.layers.some(l => l.id === id && l.type === 'field')))) return after;
  const taken = new Set<string>(), prints = after.prints.map(p => ({ ...p, layers: [...new Set(p.layers.flatMap(id => {
    if (after.layers.some(l => l.id === id && l.type === 'field')) return [id];
    const on = before.layers.find(l => l.id === id)?.surface, next = after.layers.find(l => l.type === 'field' && l.surface === on && !taken.has(l.id) && !before.layers.some(b => b.id === l.id)) ?? after.layers.find(l => l.type === 'field' && l.surface === on); return next ? [next.id] : [];
  }))] }));
  return tidyPrints({ ...after, prints: prints.filter(p => p.layers.length) });
}

/** Where a picture of one surface goes on over the next: how much to add to a point of `to` to get the same point as `from` counts, its wall unfolded into the same plane. Null where the two walls do not meet
 *  end to end. */
export function unfold(from: Surface, to: Surface): Point | null {
  if (!isWall(from) || !isWall(to)) return null;
  const a = bounds([from.outline]), b = bounds([to.outline]), up = to.place.z - from.place.z, near = (p: Point, q: Point) => { const [x, y] = [toRoom(from, p), toRoom(to, q)]; return Math.hypot(x[0] - y[0], x[1] - y[1]) < 60; }; // board and mortar can stand between them
  return near([a.x1, 0], [b.x0, -up]) ? [a.x1 - b.x0, up] : near([a.x0, 0], [b.x1, -up]) ? [a.x0 - b.x1, up] : null;
}
/** What to add to a point of each layer's surface to get a point of the first one, for the layers that can be reached. */
export function offsets(job: Job, p: Print): Map<string, Point> {
  const all = layersOf(job, p), found = new Map<string, Point>(), of = (l: FieldLayer) => job.surfaces.find(s => s.id === l.surface)!;
  if (all[0]) found.set(all[0].id, [0, 0]);
  for (let more = true; more;) { more = false; for (const l of all) if (!found.has(l.id)) for (const had of all) { const by = found.get(had.id); if (!by) continue; const step = had.surface === l.surface ? [0, 0] : unfold(of(had), of(l)); if (step) { found.set(l.id, [by[0] + step[0], by[1] + step[1]]); more = true; break; } } }
  return found;
}

/** Lays the used part of the picture, 1 wide and 1 high with its lower left corner at 0,0 and y up, on the surface: x' = a x + c y + e, y' = b x + d y + f. */
export type Laid = [a: number, b: number, c: number, d: number, e: number, f: number];
const put = ([a, b, c, d, e, f]: Laid, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f];
const cornersOf = (m: Laid): Ring => ([[0, 0], [1, 0], [1, 1], [0, 1]] as Point[]).map(p => put(m, p));

/** Every copy of the picture that reaches into a box of the surface. */
function copies(p: Print, by: Point, box: Box): Laid[] {
  const [w, h] = p.size, mid: Point = [p.at[0] + w / 2 - by[0], p.at[1] + h / 2 - by[1]], t = p.turnDeg * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
  /** The copy `i` across and `j` up from the first, `flip`ped across and up. */
  const at = (i: number, j: number, fx = false, fy = false): Laid => {
    const x = (i - 0.5 + (fx ? 1 : 0)) * w, y = (j - 0.5 + (fy ? 1 : 0)) * h, sx = fx ? -w : w, sy = fy ? -h : h;
    return [sx * cos, sx * sin, -sy * sin, sy * cos, mid[0] + x * cos - y * sin, mid[1] + x * sin + y * cos];
  };
  if (p.repeat === 'none') return [at(0, 0)];
  const own = ([[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]] as Point[]).map(q => rotate([q[0] - mid[0], q[1] - mid[1]], -p.turnDeg)), b = bounds([own]);
  const i0 = Math.floor(b.x0 / w + 0.5 + 1e-6), i1 = Math.ceil(b.x1 / w + 0.5 - 1e-6), j0 = Math.floor(b.y0 / h + 0.5 + 1e-6) - (p.repeat === 'half-drop' ? 1 : 0), j1 = Math.ceil(b.y1 / h + 0.5 - 1e-6), out: Laid[] = [];
  if ((i1 - i0) * (j1 - j0) > MOST_COPIES) throw new Error(`This picture would lie there more than ${MOST_COPIES} times. Make it larger.`);
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) out.push(p.repeat === 'mirror' ? at(i, j, i % 2 !== 0, j % 2 !== 0) : at(i, j + (p.repeat === 'half-drop' && i % 2 !== 0 ? 0.5 : 0)));
  return out;
}

/** The edge of a picture that lies there once, on the surface of a layer. */
export function outlineOn(job: Job, p: Print, layer: string): Ring | null { const by = offsets(job, p).get(layer); return by ? cornersOf(copies({ ...p, repeat: 'none' }, by, { x0: 0, y0: 0, x1: 0, y1: 0 })[0]) : null; }

/** What lies on one piece of tile: the picture so often, each at its place, before it is cut to the piece. */
export type Decorated = { piece: Piece; arts: Laid[] };
/** Row and column of a tile in a pattern of straight rows, from its name. */
const spotOf = (tile: string): [number, number] => { const m = /^(-?\d+):(-?\d+)/.exec(tile); return m ? [+m[1], +m[2]] : [0, 0]; };
const mod = (n: number, by: number) => (n % by + by) % by;
/** How far a tile reaches past its own sides when it takes a share of the joints: as a scale about its middle, across and up the tile. */
function spreadOver(whole: Ring, joint: number): Laid | null {
  if (whole.length !== 4) return null;
  const [o, x, , y] = whole, w = Math.hypot(x[0] - o[0], x[1] - o[1]), h = Math.hypot(y[0] - o[0], y[1] - o[1]), ux = (x[0] - o[0]) / w, uy = (x[1] - o[1]) / w, sx = w / (w + joint), sy = h / (h + joint), cx = (x[0] + y[0]) / 2, cy = (x[1] + y[1]) / 2;
  const a = sx * ux * ux + sy * uy * uy, b = (sx - sy) * ux * uy, d = sx * uy * uy + sy * ux * ux;
  return [a, b, b, d, cx - a * cx - b * cy, cy - b * cx - d * cy];
}
const times = (m: Laid, n: Laid): Laid => { const [e, f] = put(m, [n[4], n[5]]); return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], e, f]; };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.y0 < b.y1 - 0.01 && a.y1 > b.y0 + 0.01;

/** Every piece of a layer that a print lies on, with what lies on it. */
export function decorated(job: Job, p: Print, layer: FieldLayer): Decorated[] {
  const by = offsets(job, p).get(layer.id); if (!by) return [];
  const laid = layoutSurface(job, layer.surface).layers.find(l => l.layer.id === layer.id)?.pieces ?? [], only = p.tiles && new Set(p.tiles), pieces = only ? laid.filter(x => only.has(x.tile)) : laid;
  if (!pieces.length) return [];
  if (p.lies === 'each') return pieces.map(piece => {
    // On the whole tile, so that a cut tile shows what is left of it.
    const r = piece.whole, square = r.length === 4, b = bounds([r]), [o, x, , y] = square ? r : [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as Ring, [row, col] = spotOf(piece.tile), line = p.turns[mod(row, p.turns.length)], turn = line[mod(col, line.length)];
    const full: Laid = [x[0] - o[0], x[1] - o[1], y[0] - o[0], y[1] - o[1], o[0], o[1]], quarter: Laid = ([[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, 1, 0], [-1, 0, 0, -1, 1, 1], [0, -1, 1, 0, 0, 1]] as Laid[])[turn];
    return { piece, arts: [times(full, quarter)] };
  });
  const reach = bounds(pieces.map(x => x.whole)), all = copies(p, by, { x0: reach.x0 - layer.joint, y0: reach.y0 - layer.joint, x1: reach.x1 + layer.joint, y1: reach.y1 + layer.joint }).map(m => ({ m, box: bounds([cornersOf(m)]) }));
  return pieces.flatMap(piece => {
    const s = p.joints === 'spread' ? spreadOver(piece.whole, layer.joint) : null, b = bounds([piece.whole]), j = s ? layer.joint / 2 : 0, cell = { x0: b.x0 - j, y0: b.y0 - j, x1: b.x1 + j, y1: b.y1 + j };
    const arts = all.filter(c => overlaps(c.box, cell) && (p.turnDeg % 90 === 0 || intersect([{ outer: cornersOf(c.m), holes: [] }], [piece.shape]).length > 0)).map(c => s ? times(s, c.m) : c.m);
    return arts.length ? [{ piece, arts }] : [];
  });
}

// ---- As a drawing ----
const n = (v: number) => String(Math.round(v * 1000) / 1000), n6 = (v: number) => String(Math.round(v * 1e6) / 1e6);
const ringPath = (r: Ring) => `M${r.map(([x, y]) => `${n(x)} ${n(-y)}`).join('L')}Z`;
const outline = (x: Piece) => [x.shape.outer, ...x.shape.holes].map(ringPath).join('');
const escaped = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
/** An SVG as an address that can stand in another drawing. Scripts in it do not run there. */
export const svgUrl = (text: string): string => `data:image/svg+xml;base64,${btoa(Array.from(new TextEncoder().encode(text), c => String.fromCharCode(c)).join(''))}`;
const urls = new WeakMap<Artwork, string>();
/** The picture itself as an address. */
export const artUrl = (a: Artwork): string => a.kind === 'picture' ? a.data : urls.get(a) ?? (urls.set(a, svgUrl(a.data)), urls.get(a)!);
/** The used part of the picture as a square of 1 by 1, y down from its lower left corner, to be put to its place. */
function symbolOf(id: string, [x, y, w, h]: Print['crop'], href: string): string {
  return `<symbol id="${id}" viewBox="${n6(x)} ${n6(y)} ${n6(w)} ${n6(h)}" preserveAspectRatio="none" overflow="hidden"><image x="0" y="0" width="1" height="1" preserveAspectRatio="none" href="${escaped(href)}"/></symbol>`;
}
/** The drawing has y down: the picture stands on its lower left corner and reaches up from there. */
const useOf = (id: string, [a, b, c, d, e, f]: Laid) => `<use href="#${id}" y="-1" width="1" height="1" transform="matrix(${[a, -b, -c, d, e, -f].map(n6).join(' ')})"/>`;

/** What lies on the tile of a layer, as the inside of an SVG drawing whose units are mm with y down, the joints left free. Empty when nothing does. `name` keeps drawings on one page apart; `href` says where a
 *  picture is found. The same job gives the same text. */
export function drawn(job: Job, layerId: string, name = 'art', href: (a: Artwork) => string = artUrl): string {
  return printsOn(job, layerId).map((p, i) => {
    const layer = job.layers.find(l => l.id === layerId) as FieldLayer, own = decorated(job, p, layer), id = `${name}-${layerId}-${i}`; if (!own.length) return '';
    const a = artOf(job, p), symbol = `<defs>${symbolOf(id, p.crop, href(a))}`;
    // Where the picture runs on behind the joints, one outline of all pieces is enough. Otherwise each piece has its own.
    if (p.lies === 'across' && p.joints === 'hide') {
      const all = [...new Map(own.flatMap(o => o.arts).map(m => [m.join(), m])).values()];
      return `${symbol}<clipPath id="${id}-tile"><path d="${own.map(o => outline(o.piece)).join('')}" clip-rule="evenodd"/></clipPath></defs><g data-print="${p.id}" clip-path="url(#${id}-tile)">${all.map(m => useOf(id, m)).join('')}</g>`;
    }
    return `${symbol}${own.map((o, k) => `<clipPath id="${id}-${k}"><path d="${outline(o.piece)}" clip-rule="evenodd"/></clipPath>`).join('')}</defs><g data-print="${p.id}">${own.map((o, k) => `<g clip-path="url(#${id}-${k})">${o.arts.map(m => useOf(id, m)).join('')}</g>`).join('')}</g>`;
  }).join('');
}
/** The box of all tile of a layer that something lies on (mm), or null. */
export function reachOf(job: Job, layerId: string): Box | null {
  const l = job.layers.find(l => l.id === layerId) as FieldLayer | undefined, all = printsOn(job, layerId).flatMap(p => decorated(job, p, l!).map(d => d.piece.whole)); return all.length ? bounds(all) : null;
}
/** The names of all tiles of a layer that something lies on. */
export const decoratedTiles = (job: Job, layerId: string): Set<string> => { const l = job.layers.find(l => l.id === layerId) as FieldLayer; return new Set(printsOn(job, layerId).flatMap(p => decorated(job, p, l).map(d => d.piece.tile))); };

/** One whole tile turned level, its lower left corner at the origin: the outline, and the pictures as they fall there. What a cut leaves of it does not count here. */
export function tileFace(d: Decorated): { ring: Ring; box: Box; arts: Laid[]; /** Back from the tile to its place on the surface. */ back: Laid } {
  const r = d.piece.whole, b = bounds([r]), [o, x] = r.length === 4 ? r : [[b.x0, b.y0], [b.x1, b.y0]] as Point[], t = -Math.atan2(x[1] - o[1], x[0] - o[0]), [cos, sin] = [Math.cos(t), Math.sin(t)];
  const home: Laid = [cos, sin, -sin, cos, -(o[0] * cos - o[1] * sin), -(o[0] * sin + o[1] * cos)], ring = r.map(q => put(home, q));
  return { ring, box: bounds([ring]), arts: d.arts.map(m => times(home, m)), back: [cos, -sin, sin, cos, o[0], o[1]] };
}
/** What a drawing needs once, before `useOf` can place it. */
export const artSymbol = (job: Job, p: Print, id: string, href: (a: Artwork) => string = artUrl): string => symbolOf(id, p.crop, href(artOf(job, p)));
export { useOf };
/** That tile as somebody paints or prints it, in millimetres, with `bleed` past its sides. */
export function tileArt(job: Job, p: Print, d: Decorated, bleed = 0, href: (a: Artwork) => string = artUrl): string {
  const { box: c, arts } = tileFace(d), w = c.x1 - c.x0 + 2 * bleed, h = c.y1 - c.y0 + 2 * bleed;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="${n(c.x0 - bleed)} ${n(-c.y1 - bleed)} ${n(w)} ${n(h)}"><defs>${artSymbol(job, p, 'art', href)}</defs>${arts.map(m => useOf('art', m)).join('')}</svg>`;
}

// ---- What to look out for ----
/** Dots per inch as laid, the lower of the two ways; null for a drawing, which has none. */
export function dpiOf(job: Job, p: Print): number | null {
  const a = artOf(job, p); if (a.kind === 'svg') return null;
  const l = layersOf(job, p)[0], [w, h] = p.lies === 'each' ? job.materials.find(m => m.id === l?.material)?.size ?? p.size : p.size;
  return Math.min(a.size[0] * p.crop[2] / w, a.size[1] * p.crop[3] / h) * MM_PER_IN;
}
type SpotAt = { name: string; layer: string; ring: Ring };
/** Where what must stay whole comes to lie: face, eye, lettering. */
function spotsOf(p: Print, a: Artwork, layer: FieldLayer, by: Point, box: Box): SpotAt[] {
  const [cx, cy, cw, ch] = p.crop;
  return copies(p, by, box).flatMap(m => a.spots.flatMap(({ name, box: [x, y, w, h] }) => {
    const u0 = Math.max(0, (x - cx) / cw), u1 = Math.min(1, (x + w - cx) / cw), v1 = Math.min(1, 1 - (y - cy) / ch), v0 = Math.max(0, 1 - (y + h - cy) / ch); if (u1 <= u0 || v1 <= v0) return [];
    const ring = ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as Point[]).map(q => put(m, q)); return overlaps(bounds([ring]), box) ? [{ name, layer: layer.id, ring }] : [];
  }));
}
/** Which way a spot is broken: null when it lies whole on one tile. */
function brokenBy({ ring }: SpotAt, pieces: { p: Piece; b: Box }[]): 'joint' | 'cut' | null {
  const b = bounds([ring]), on = pieces.filter(x => overlaps(x.b, b));
  if (on.some(({ p }) => ring.every(q => contains([p.shape.outer, ...p.shape.holes], q)) && Math.abs(area(intersect([{ outer: ring, holes: [] }], [p.shape])) - area([{ outer: ring, holes: [] }])) < 1)) return null;
  return on.length > 1 && !on.some(x => x.p.cut) ? 'joint' : on.some(x => x.p.cut) || !on.length ? 'cut' : 'joint';
}
const boxed = (pieces: Piece[]) => pieces.map(p => ({ p, b: bounds([p.shape.outer]) }));
const piecesOf = (job: Job, l: FieldLayer): Piece[] => layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id)?.pieces ?? [];

export type PrintFinding = { print: string; kind: 'coarse' | 'joint' | 'cut' | 'off' | 'apart' | 'stretched' | 'hidden'; surface: string; text: string };
/** What will not look right, in words. */
export function printFindings(job: Job): PrintFinding[] {
  return (job.prints ?? []).flatMap(p => {
    const all = layersOf(job, p), a = artOf(job, p), out: PrintFinding[] = []; if (!all.length) return [];
    const say = (kind: PrintFinding['kind'], surface: string, text: string) => out.push({ print: p.id, kind, surface, text }), nameOf = (id: string) => job.surfaces.find(s => s.id === id)!.name, by = offsets(job, p), dpi = dpiOf(job, p);
    if (dpi !== null && dpi < LEAST_DPI) say('coarse', all[0].surface, `${p.name}: the picture has only ${Math.round(dpi)} dots per inch at this size, and looks soft from near by. ${LEAST_DPI} or more are better (our own limit). Use a larger file, or lay it smaller.`);
    const bend = p.lies === 'across' ? shapeOf(a, p.crop) / (p.size[0] / p.size[1]) : 1;
    if (Math.abs(bend - 1) > 0.02) say('stretched', all[0].surface, `${p.name}: the picture is pulled ${bend > 1 ? 'taller' : 'wider'} by ${Math.round(Math.abs((bend > 1 ? bend : 1 / bend) - 1) * 100)}%. Crop it instead to keep its shape.`);
    // A marked part that hangs past the tile on every side of it is not seen at all.
    if (p.lies === 'across' && p.repeat === 'none' && a.spots.length) {
      const reach = all.filter(l => by.has(l.id)).map(l => ({ l, box: bounds(piecesOf(job, l).map(x => x.whole)) })), far = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
      const gone = a.spots.filter(s => !reach.some(({ l, box }) => spotsOf(p, { ...a, spots: [s] }, l, by.get(l.id)!, far).some(x => overlaps(bounds([x.ring]), box)))); if (gone.length) say('cut', all[0].surface, `${p.name}: ${gone.map(s => s.name).join(', ')} ${gone.length === 1 ? 'does' : 'do'} not show: that part is cropped, or hangs past the tile.`);
    }
    if (p.lies === 'across' && p.repeat === 'none') {
      const on = all.filter(l => by.has(l.id)).flatMap(l => { const ring = outlineOn(job, p, l.id)!, d = decorated(job, p, l); return d.length ? [area(intersect(d.map(x => x.piece.shape), [{ outer: ring, holes: [] }]))] : []; }).reduce((t, v) => t + v, 0), part = on / (p.size[0] * p.size[1]);
      if (on && part < MOSTLY) say('hidden', all[0].surface, `${p.name}: only ${Math.round(part * 100)}% of the picture shows. The rest hangs past the tile, or lies behind an opening or another tile. Move it, make it smaller, or lay it on that tile.`);
    }
    for (const l of all) {
      if (!by.has(l.id)) { say('apart', l.surface, `${p.name}: ${nameOf(l.surface)} does not meet the wall the picture comes from, so nothing lies on it.`); continue; }
      const pieces = piecesOf(job, l); if (!decorated(job, p, l).length) { say('off', l.surface, `${p.name}: no part of the picture falls on the tile of ${nameOf(l.surface)}.`); continue; }
      if (p.lies === 'each' || !a.spots.length) continue;
      const near = boxed(pieces), broken = Map.groupBy(spotsOf(p, a, l, by.get(l.id)!, bounds(pieces.map(x => x.whole))).flatMap(s => { const how = brokenBy(s, near); return how ? [{ how, name: s.name }] : []; }), x => x.how);
      for (const [how, list] of broken) say(how, l.surface, `${p.name}: ${[...new Set(list.map(x => x.name))].join(', ')} ${how === 'joint' ? 'falls on a joint' : 'falls on a cut tile, an opening or the edge'} on ${nameOf(l.surface)}.`);
    }
    return out;
  });
}

/** The least move of the picture (mm) that keeps as many as can be of its marked spots whole on a tile, up to half a tile each way; null when no place is better than where it is. The tile can be moved the
 *  other way instead (`moveTile`). */
export function shiftFor(job: Job, p: Print): { by: Point; broken: number; was: number } | null {
  const a = artOf(job, p), by = offsets(job, p), all = layersOf(job, p).filter(l => by.has(l.id)); if (!a.spots.length || p.lies === 'each' || !all.length) return null;
  const [w, h] = job.materials.find(m => m.id === all[0].material)!.size, step: Point = [w + all[0].joint, h + all[0].joint], sets = all.map(l => ({ l, near: boxed(piecesOf(job, l)) })), PARTS = 12;
  const count = (move: Point): number => { const q = { ...p, at: [p.at[0] + move[0], p.at[1] + move[1]] as Point }; return sets.reduce((t, { l, near }) => t + (near.length ? spotsOf(q, a, l, by.get(l.id)!, bounds(near.map(x => x.p.whole))).filter(s => brokenBy(s, near)).length : 0), 0); };
  const was = count([0, 0]); if (!was) return null;
  let best = { by: [0, 0] as Point, broken: was };
  for (let i = -PARTS; i <= PARTS; i++) for (let j = -PARTS; j <= PARTS; j++) {
    const move: Point = [step[0] * i / 2 / PARTS, step[1] * j / 2 / PARTS], far = Math.hypot(...move); if (!i && !j) continue;
    if (best.broken === 0 && far >= Math.hypot(...best.by)) continue;
    const broken = count(move); if (broken < best.broken || broken === best.broken && broken < was && far < Math.hypot(...best.by)) best = { by: move, broken };
  }
  return best.broken < was ? { ...best, was } : null;
}
/** The picture ending where whole tiles of its first surface end, so that none is made for a sliver of it: moved and sized to the tiles it covers most of, and cropped by the little that keeps its shape. Null where
 *  that changes nothing, or cannot be: a picture that is turned or repeats, or tile that does not stand straight. */
export function fitTiles(job: Job, p: Print): { print: Print; tiles: number; was: number } | null {
  const l = layersOf(job, p)[0]; if (!l || p.lies === 'each' || p.repeat !== 'none' || p.turnDeg % 360 || l.rotationDeg % 90 || layersOf(job, p).length > 1) return null;
  const own = decorated(job, p, l).map(d => bounds([d.piece.whole])), [x, y] = p.at, [w, h] = p.size, inside = own.filter(b => { const u = (b.x0 + b.x1) / 2, v = (b.y0 + b.y1) / 2; return u > x && u < x + w && v > y && v < y + h; }); if (!inside.length) return null;
  const b = { x0: Math.min(...inside.map(b => b.x0)), y0: Math.min(...inside.map(b => b.y0)), x1: Math.max(...inside.map(b => b.x1)), y1: Math.max(...inside.map(b => b.y1)) }, size: [number, number] = [b.x1 - b.x0, b.y1 - b.y0];
  if (Math.abs(b.x0 - x) < 1 && Math.abs(b.y0 - y) < 1 && Math.abs(size[0] - w) < 1 && Math.abs(size[1] - h) < 1) return null;
  const [cx, cy, cw, ch] = p.crop, now = w / h, want = size[0] / size[1], share: Point = want > now ? [1, now / want] : [want / now, 1], print: Print = { ...p, at: [b.x0, b.y0], size, crop: [cx + cw * (1 - share[0]) / 2, cy + ch * (1 - share[1]) / 2, cw * share[0], ch * share[1]] };
  const tiles = decorated({ ...job, prints: [print] }, print, l).length; return tiles <= own.length ? { print, tiles, was: own.length } : null;
}
export const movePrint = (job: Job, id: string, [x, y]: Point): Job => ({ ...job, prints: job.prints!.map(p => p.id === id ? { ...p, at: [p.at[0] + x, p.at[1] + y] } : p) });
/** Moves the tile under the picture instead, the other way. Its cuts at the edges change with it. */
export const moveTile = (job: Job, id: string, [x, y]: Point): Job => { const p = job.prints!.find(p => p.id === id)!; return { ...job, layers: job.layers.map(l => l.type === 'field' && p.layers.includes(l.id) ? { ...l, origin: [l.origin[0] - x, l.origin[1] - y] } : l) }; };

/** A new print on this tile: as large as fits into `box` (all of the tile when left out) in the shape of the picture, in its middle; or, with `fill`, over all of the box, cropped at the sides or at top and bottom. */
export function newPrint(job: Job, a: Artwork, layers: string[], id: string, box?: Box, fill = false): Print {
  const l = job.layers.find(l => l.id === layers[0]) as FieldLayer, own = piecesOf(job, l), b = box ?? (own.length ? bounds(own.map(p => p.whole).map((r, i) => own[i].cut ? own[i].shape.outer : r)) : { x0: 0, y0: 0, x1: 100, y1: 100 }), w = b.x1 - b.x0, h = b.y1 - b.y0, shape = a.size[0] / a.size[1];
  const crop: Print['crop'] = !fill ? [0, 0, 1, 1] : shape > w / h ? [(1 - w / h / shape) / 2, 0, w / h / shape, 1] : [0, (1 - shape / (w / h)) / 2, 1, shape / (w / h)], size: [number, number] = fill ? [w, h] : shape > w / h ? [w, w / shape] : [h * shape, h];
  return { id, name: a.name, art: a.id, layers, lies: 'across', at: [b.x0 + (w - size[0]) / 2, b.y0 + (h - size[1]) / 2], size, turnDeg: 0, crop, repeat: 'none', joints: 'hide', tiles: null, turns: [[0]], method: null };
}
/** In one line, for lists and answers. */
export function printLine(job: Job, p: Print): string {
  const all = layersOf(job, p), dpi = dpiOf(job, p), tiles = all.reduce((t, l) => t + decorated(job, p, l).length, 0), on = all.map(l => job.surfaces.find(s => s.id === l.surface)!.name).join(' and '), size = (v: number) => formatLength(v, job.units);
  return `${p.name} on ${on}: ${p.lies === 'each' ? 'on every tile' : `${size(p.size[0])} x ${size(p.size[1])}${p.repeat === 'none' ? '' : ', repeated'}`}, ${tiles} pieces of tile${dpi === null ? '' : `, ${Math.round(dpi)} dots per inch`}${p.lies === 'each' ? '' : `; at the joints ${p.joints === 'hide' ? 'the grout hides a strip of it' : 'nothing is lost'}`}`;
}

/** A JPEG without what a camera wrote into it, but for how it was held. */
function withoutPlace(bytes: Uint8Array, drop: [number, number][], way: number): Uint8Array {
  const held = way > 1 && way < 9 ? [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0] : [], out: Uint8Array[] = [bytes.slice(0, 2), new Uint8Array(held)]; let from = 2;
  for (const [a, b] of drop) { out.push(bytes.slice(from, a)); from = b; }
  out.push(bytes.slice(from)); const all = new Uint8Array(out.reduce((t, x) => t + x.length, 0)); let at = 0; for (const x of out) { all.set(x, at); at += x.length; } return all;
}
/** Reads the size of a picture from its first bytes, as the app takes it: JPEG, PNG or WebP, or an SVG drawing. Null for anything else. */
export function readArt(bytes: Uint8Array): Pick<Artwork, 'kind' | 'data' | 'size'> | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), base64 = () => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }, has = (at: number, text: string) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  const of = (type: string, w: number, h: number) => w > 0 && h > 0 ? { kind: 'picture' as const, data: `data:image/${type};base64,${base64()}`, size: [w, h] as [number, number] } : null;
  if (bytes.length > 24 && has(1, 'PNG')) return of('png', v.getUint32(16), v.getUint32(20));
  if (bytes.length > 30 && has(0, 'RIFF') && has(8, 'WEBP')) return has(12, 'VP8X') ? of('webp', 1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(26, true) >>> 8)) : has(12, 'VP8L') ? of('webp', 1 + (v.getUint32(21, true) & 0x3fff), 1 + (v.getUint32(21, true) >>> 14 & 0x3fff)) : of('webp', v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let turned = false, way = 1; const drop: [number, number][] = []; // a phone writes how the camera was held, and browsers follow it; and where and when, which is nobody's business and is left out
    for (let i = 2; i + 9 < bytes.length && bytes[i] === 0xff;) {
      const m = bytes[i + 1], long = v.getUint16(i + 2);
      if (m === 0xe1) drop.push([i, i + 2 + long]);
      if (m === 0xe1 && has(i + 4, 'Exif')) { const t = i + 10, little = v.getUint8(t) === 0x49, at = t + v.getUint32(t + 4, little); if (at + 2 < bytes.length) for (let k = 0, count = v.getUint16(at, little); k < count && at + 12 * k + 12 < bytes.length; k++) if (v.getUint16(at + 2 + 12 * k, little) === 0x112) { way = v.getUint16(at + 10 + 12 * k, little); turned = way > 4; } }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { const [h, w] = [v.getUint16(i + 5), v.getUint16(i + 7)]; bytes = withoutPlace(bytes, drop, way); return turned ? of('jpeg', h, w) : of('jpeg', w, h); }
      i += 2 + long;
    }
    return null;
  }
  const text = new TextDecoder().decode(bytes); if (!/^\uFEFF?\s*(<\?xml|<!--|<!DOCTYPE|<svg)/.test(text)) return null;
  return readSvg(text);
}
/** An SVG drawing with its own view, made ready to stand in the app: with a size, and without what comes before it. */
export function readSvg(text: string): Pick<Artwork, 'kind' | 'data' | 'size'> | null {
  const start = text.search(/<svg[\s>]/); if (start < 0) return null;
  const body = text.slice(start), head = /^<svg[^>]*>/.exec(body)?.[0]; if (!head) return null;
  const value = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(head)?.[1], view = value('viewBox')?.trim().split(/[\s,]+/).map(Number), size: [number, number] | null = view?.length === 4 && view[2] > 0 && view[3] > 0 ? [view[2], view[3]] : value('width') && value('height') && parseFloat(value('width')!) > 0 && parseFloat(value('height')!) > 0 && !value('width')!.includes('%') ? [parseFloat(value('width')!), parseFloat(value('height')!)] : null;
  if (!size) return null;
  // The size a file was meant for does nothing here, and a browser wants the name of the language and a plain size before it shows it inside another picture.
  const rest = head.slice(4, -1).replace(/\s(width|height|preserveAspectRatio|viewBox)\s*=\s*(["'])[^"']*\2/g, ''), named = /\sxmlns\s*=/.test(rest) ? '' : ' xmlns="http://www.w3.org/2000/svg"', closed = head.endsWith('/>');
  return { kind: 'svg', size, data: `<svg${named}${closed ? rest.slice(0, -1) : rest} viewBox="${view?.length === 4 ? view.join(' ') : `0 0 ${size.join(' ')}`}" width="${size[0]}" height="${size[1]}" preserveAspectRatio="none">${closed ? '</svg>' : body.slice(head.length)}` };
}
