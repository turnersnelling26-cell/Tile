// What somebody needs to make decorated tile: every tile numbered, a map of where each goes, and a paper with all of them at true size, for a decal printer, a print shop or a brush.
import { bounds, type Box, type Point, type Ring } from '../core/geometry.ts';
import { layoutSurface } from '../core/layout.ts';
import type { Artwork, FieldLayer, Job, Print } from '../core/job.ts';
import { artOf, artSymbol, artUrl, decorated, drawn, layersOf, svgUrl, tileFace, together, useOf, type Decorated, type Laid } from '../core/prints.ts';
import { formatLength, MM_PER_IN } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n } from './cutfile.ts';
import { NOT_STONE } from '../core/printed.ts';
import { paintTile, printDpi, wholeUrl } from './stonePaint.ts';

export const UNPROVEN_PRINT = 'Unproven: nobody has made a tile from these files yet. Make one tile first, and hold it against the drawing and beside its neighbors, before the rest.';
/** One picture to make, and the tiles that carry it. Tiles that show the same share a number. */
export type Made = { no: string; one: Decorated; tiles: { layer: FieldLayer; d: Decorated; /** Quarter turns, counterclockwise. */ turn: number }[]; size: [number, number] };
const mod = (a: number, b: number) => (a % b + b) % b, places = (p: Print, tile: string): number => { const [r, c] = tile.split(':').map(Number), line = p.turns[mod(r || 0, p.turns.length)]; return line[mod(c || 0, line.length)]; };

/** Every picture to make for a print, numbered as one reads the wall: from the upper left, row by row, surface after surface. */
export function madeFor(job: Job, p: Print): Made[] {
  const found = new Map<string, Made>(), each = p.lies === 'each';
  for (const layer of layersOf(job, p)) {
    const own = decorated(job, p, layer).map(d => ({ d, b: bounds([d.piece.whole]) })), high = Math.min(...own.map(o => o.b.y1 - o.b.y0)) / 2 || 1;
    own.sort((a, b) => Math.abs(b.b.y1 - a.b.y1) > high ? b.b.y1 - a.b.y1 : a.b.x0 - b.b.x0);
    for (const { d } of own) {
      const { arts, box } = tileFace(d), size: [number, number] = [box.x1 - box.x0, box.y1 - box.y0], turn = each ? places(p, d.piece.tile) : 0;
      // Turned ones are the same tile set another way round. Only a square tile can be turned by a quarter; others show the picture turned on them.
      const alike = each && Math.abs(size[0] - size[1]) < 0.05, key = `${size.map(v => v.toFixed(1))}/${alike ? 'each' : arts.map(m => m.map(v => v.toFixed(1)).join()).sort().join(';')}`, had = found.get(key);
      if (had) { had.tiles.push({ layer, d, turn: alike ? turn : 0 }); if (alike && !turn && had.tiles.every((t, i) => i === had.tiles.length - 1 || t.turn)) had.one = d; }
      else found.set(key, { no: '', one: d, tiles: [{ layer, d, turn: alike ? turn : 0 }], size });
    }
  }
  // A pattern is A, its border B and the corner C, so that one map can show them all.
  const group = together(job, p), letter = group.length > 1 ? String.fromCharCode(65 + group.indexOf(p) % 26) : '', all = [...found.values()], wide = String(all.length).length; return all.map((m, i) => ({ ...m, no: letter && all.length === 1 ? letter : letter + String(i + 1).padStart(wide, '0') }));
}

const path = (r: Ring) => `M${r.map(([x, y]) => `${n(x)} ${n(-y)}`).join('L')}Z`;
/** Where every number goes on one surface: the picture pale, each tile with its number, an arrow for its upper edge where tiles are turned. `whole` shows all of the surface, else only where the picture is. */
export function printMap(job: Job, p: Print, layer: FieldLayer, made = together(job, p).flatMap(q => madeFor(job, q)), most = 180, high = 150): string {
  const own = made.flatMap(m => m.tiles.filter(t => t.layer.id === layer.id).map(t => ({ ...t, no: m.no }))); if (!own.length) return '';
  const near = bounds(own.map(t => t.d.piece.whole)), room = 0.6 * Math.max(...own.map(t => { const b = bounds([t.d.piece.whole]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); })), b = { x0: near.x0 - room, y0: near.y0 - room, x1: near.x1 + room, y1: near.y1 + room }, w = b.x1 - b.x0, h = b.y1 - b.y0, scale = Math.min(most / w, high / h), id = `map-${p.id}-${layer.id}`;
  const rest = (layoutSurface(job, layer.surface).layers.find(l => l.layer.id === layer.id)?.pieces ?? []).map(x => path(x.shape.outer) + x.shape.holes.map(path).join('')).join(''), turned = own.some(t => t.turn), line = 0.18 / scale, a = artOf(job, p);
  const label = ({ d, no, turn }: typeof own[number]) => { const q = bounds([d.piece.shape.outer]), x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2, size = Math.min((q.x1 - q.x0) / (no.length * 0.62 + 0.5), (q.y1 - q.y0) * 0.6, 4.2 / scale, turned ? Math.min(q.x1 - q.x0, q.y1 - q.y0) * 0.33 : Infinity), up = [0, -90, 180, 90][turn]; return `${turned ? `<path d="M0 ${n(-size * 1.35)}l${n(size * 0.36)} ${n(size * 0.5)}h${n(-size * 0.72)}Z" transform="translate(${n(x)} ${n(-y)}) rotate(${up})"/>` : ''}<text x="${n(x)}" y="${n(-y)}" font-size="${n(size)}">${no}</text>`; };
  return `<svg xmlns="http://www.w3.org/2000/svg" data-print-map="" role="img" aria-label="${e(`Where every tile of ${p.name} goes`)}" width="${n(w * scale)}mm" height="${n(h * scale)}mm" viewBox="${n(b.x0)} ${n(-b.y1)} ${n(w)} ${n(h)}" font-family="Arial, Helvetica, sans-serif" font-weight="700"><path d="${rest}" fill="#fff" stroke="#9aa3a6" stroke-width="${n(line)}"/>${a.data.length > SMALL ? '' : `<g opacity=".4">${drawn({ ...job, prints: together(job, p) }, layer.id, id)}</g>`}<path d="${own.map(t => path(t.d.piece.shape.outer) + t.d.piece.shape.holes.map(path).join('')).join('')}" fill="none" stroke="#1d2224" stroke-width="${n(line * 1.6)}"/><g text-anchor="middle" dominant-baseline="central" fill="#1d2224" stroke="#fff" stroke-width="${n(line * 5)}" paint-order="stroke">${own.map(label).join('')}</g></svg>`;
}
/** Characters of a picture that a map on paper still takes along. Every book of a job has the map, and a photo of 9 MB in each makes them too large to send. */
const SMALL = 3e6;

// ---- At true size ----
export type SheetAsk = { /** Of the paper or film, in mm, either way round. */ paper: [number, number]; /** mm of picture past the sides of the tile. */ bleed: number; /** For transfers that are laid on face down. */ mirror: boolean; /** Only the outlines, to trace or pounce for painting by hand. Drawings only. */ lines: boolean; /** Each picture as often as it is needed, or once. */ all: boolean };
export const SHEET_START: SheetAsk = { paper: [8.5 * MM_PER_IN, 11 * MM_PER_IN], bleed: MM_PER_IN / 8, mirror: false, lines: false, all: true };
/** From the edge of the paper, and the line of words under each tile. */
const MARGIN = 5, WORDS = 5, FOOT = 5, MARK = 2.5;
/** A drawing with nothing but its outlines, `stroke` thick in its own units. Null for a photo or scan: an outline of one has to be drawn by somebody. */
export const linesOf = (a: Artwork, stroke: number): Artwork | null => a.kind !== 'svg' ? null : { ...a, data: a.data.replace(/<svg\b[^>]*>/, s => `${s}<style>*{fill:none!important;stroke:#000!important;stroke-width:${+stroke.toPrecision(3)}!important;filter:none!important;opacity:1!important}</style>`) };
/** mm: of an outline to trace. Our own. */
const LINE = 0.4;
export type Placed = { made: Made; page: number; /** Lower left corner of the tile on the paper, from the upper left of the page, in mm. */ at: Point };
export type Sheets = { page: [number, number]; pages: number; placed: Placed[]; /** Said when the paper is too small for one tile. */ grown: boolean };

/** Lays the tiles on pages in rows, the paper the way round that takes more. A tile larger than the paper gets a page of its own size. */
export function sheetsFor(made: Made[], ask: SheetAsk): Sheets {
  const w = Math.max(...made.map(m => m.size[0])) + 2 * ask.bleed + MARK, h = Math.max(...made.map(m => m.size[1])) + 2 * ask.bleed + MARK + WORDS, fit = ([a, b]: [number, number]) => [Math.floor((a - 2 * MARGIN + MARK) / w + 1e-9), Math.floor((b - 2 * MARGIN - FOOT) / h + 1e-9)];
  const ways = [ask.paper, [ask.paper[1], ask.paper[0]] as [number, number]].toSorted((a, b) => fit(b)[0] * fit(b)[1] - fit(a)[0] * fit(a)[1]), grown = !(fit(ways[0])[0] * fit(ways[0])[1]), page: [number, number] = grown ? [w + 2 * MARGIN, h + 2 * MARGIN + FOOT] : ways[0], [across, down] = grown ? [1, 1] : fit(page);
  const list = made.flatMap(m => Array.from({ length: ask.all ? m.tiles.length : 1 }, () => m)), placed = list.map((m, i): Placed => { const k = i % (across * down); return { made: m, page: Math.floor(i / (across * down)), at: [MARGIN + k % across * w + ask.bleed, MARGIN + Math.floor(k / across) * h + ask.bleed + MARK / 2 + m.size[1]] }; });
  return { page, pages: Math.ceil(list.length / (across * down)), placed, grown };
}
const stoneDpi = (made: Made[], bleed: number): number => printDpi(made.reduce((t, m) => t + (m.size[0] + 2 * bleed) * (m.size[1] + 2 * bleed), 0));
/** All tiles of a print at true size, as a page to be made into a PDF or printed at 100%. The picture is in it once and as fine as it came, so nothing is lost. */
export function sheetsHtml(job: Job, p: Print, ask: SheetAsk): string {
  const made = madeFor(job, p), { page: [w, h], pages, placed } = sheetsFor(made, ask), a = artOf(job, p), only = ask.lines ? linesOf(a, LINE * a.size[0] * p.crop[2] / (p.lies === 'each' ? made[0].size[0] : p.size[0])) : null;
  // Cut work that is printed: each tile painted for itself, with its veins, as fine as it will be printed.
  const stone = !only && a.from?.look === 'stone' ? a.from : null, alone = stone && p.lies === 'across' && made.every(m => m.one.arts.length === 1), dpi = stoneDpi(made, ask.bleed), faces = new Map<Made, string>();
  const painted = (m: Made, art: Laid, box: Box) => { const had = faces.get(m); if (had) return had; const url = paintTile(stone!, p.crop, art, box, dpi); faces.set(m, url); return url; };
  const one = ({ made: m, at: [x, y] }: Placed) => {
    const face = tileFace(m.one), { box: { x0, y0, x1, y1 } } = face, b = ask.bleed, id = `c${m.no}`, corners = ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Point[]).map(([cx, cy]) => { const [sx, sy] = [cx === x0 ? -1 : 1, cy === y0 ? 1 : -1]; return `M${n(cx + sx * (b + 0.3))} ${n(-cy)}h${sx * 0.8}M${n(cx)} ${n(-cy + sy * (b + 0.3))}v${sy * 0.8}`; }).join('');
    const art = `<clipPath id="${id}"><rect x="${n(x0 - b)}" y="${n(-y1 - b)}" width="${n(x1 - x0 + 2 * b)}" height="${n(y1 - y0 + 2 * b)}"/></clipPath><g clip-path="url(#${id})">${alone ? `<image x="${n(x0 - b)}" y="${n(-y1 - b)}" width="${n(x1 - x0 + 2 * b)}" height="${n(y1 - y0 + 2 * b)}" preserveAspectRatio="none" href="${painted(m, face.arts[0], { x0: x0 - b, y0: y0 - b, x1: x1 + b, y1: y1 + b })}"/>` : face.arts.map(q => useOf('art', q)).join('')}</g>`;
    return `<g transform="translate(${n(x - x0)} ${n(y + y0)})"><g${ask.mirror ? ` transform="translate(${n(x0 + x1)} 0) scale(-1 1)"` : ''}>${art}</g><path d="${corners}" stroke="#000" stroke-width=".15"/>${face.ring.length === 4 ? '' : `<path d="${path(ask.mirror ? face.ring.map(([q, v]): Point => [x0 + x1 - q, v]) : face.ring)}" fill="none" stroke="#000" stroke-width=".1" stroke-dasharray="1 1"/>`}<text x="${n(x0)}" y="${n(-y0 + b + 4.4)}" font-size="2.8">${m.no}${m.tiles.length > 1 ? ` (${m.tiles.length} alike)` : ''}, ${e(p.name)}${ask.mirror ? ', mirrored' : ''}</text></g>`;
  };
  const by = Map.groupBy(placed, x => x.page), foot = `${job.name}. The line above is 100 mm (3 15/16 in) long: check it with a rule. ${UNPROVEN_PRINT}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${e(job.name)}: ${e(p.name)}, tiles at true size</title><style>@page { size: ${n(w)}mm ${n(h)}mm; margin: 0 } html, body { margin: 0; padding: 0; background: #fff } .leaf { display: block; width: ${n(w)}mm; height: ${n(h - 0.3)}mm; break-after: page; break-inside: avoid; font-family: Arial, Helvetica, sans-serif } .leaf:last-child { break-after: auto } .store { position: absolute; width: 0; height: 0 }</style></head><body>
${alone ? '' : `<svg class="store" aria-hidden="true"><defs>${artSymbol(job, p, 'art', x => only ? svgUrl(only.data) : stone ? wholeUrl({ ...x, from: stone }, 4096) : artUrl(x))}</defs></svg>`}
${Array.from({ length: pages }, (_, i) => `<svg class="leaf" viewBox="0 0 ${n(w)} ${n(h - 0.3)}" data-leaf="${i + 1}">${(by.get(i) ?? []).map(one).join('')}<path d="M${MARGIN} ${n(h - 6)}h100m0 -1v2M${MARGIN} ${n(h - 7)}v2" stroke="#000" stroke-width=".2" fill="none"/><text x="${MARGIN}" y="${n(h - 2.6)}" font-size="1.9">${e(foot)}</text><text x="${n(w - MARGIN)}" y="${n(h - 5)}" font-size="2.6" text-anchor="end">${i + 1} of ${pages}</text></svg>`).join('\n')}
</body></html>
`;
}
/** The sheets to begin with: Letter or A4 as the job has it, and one of each where all tiles are alike. */
export const sheetStart = (job: Job, p: Print): SheetAsk => ({ ...SHEET_START, ...job.units === 'mm' ? { paper: [210, 297] as [number, number], bleed: 3 } : {}, all: p.lies !== 'each' });
/** What the sheets are, in a line for the person who prints them. */
export function sheetLine(job: Job, p: Print, ask: SheetAsk): string {
  const made = madeFor(job, p); if (!made.length) return 'Nothing to print: no tile carries the picture.';
  const s = sheetsFor(made, ask), all = made.reduce((t, m) => t + m.tiles.length, 0), len = (mm: number) => formatLength(mm, job.units);
  return `${plural(made.length, 'picture')} for ${plural(all, 'tile')}, at true size with ${len(ask.bleed)} past the tile, on ${plural(s.pages, 'page')} of ${len(s.page[0])} x ${len(s.page[1])}${s.grown ? ', larger than your paper because one tile does not fit on it' : ''}${ask.mirror ? ', mirrored' : ''}. Colors are sRGB. Print at 100%.${artOf(job, p).from?.look === 'stone' && !ask.lines ? ` The stone is painted at ${stoneDpi(made, ask.bleed)} dots per inch; its veins are softer than the edges of the pieces.` : ''}${artOf(job, p).from ? ` ${NOT_STONE}` : ''}`;
}
