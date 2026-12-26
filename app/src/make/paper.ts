// Full-size drawings on ordinary paper: cut into pages that overlap, with marks to join them and a line on each to check the scale.
import { area, bounds, intersect, poly, rect, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { escape, fixed, label, outlines, path, UNPROVEN, words, type Line, type Text } from './cutfile.ts';
import type { TileCut } from './cutlist.ts';
import type { LayerMap } from './nest.ts';
import { FACES, keyWords, patternDrawing, type Pattern } from './sections.ts';

/** Upright width and height (mm). */
export const PAPERS = { letter: { name: 'Letter', size: [215.9, 279.4] }, a4: { name: 'A4', size: [210, 297] } } as const;
export type Paper = keyof typeof PAPERS;

const MARGIN = 10; // most printers cannot print closer to the edge than about 6 mm
const FOOT = 14; // the strip under each drawing with its name and scale line
const SPARE = 0.5; // a page as tall as its paper can spill onto the next through rounding
/** How far neighboring pages show the same thing. */
export const LAP = 10;
const AIR = 3; // around a drawing
const RULER = 100;

/** Something to print at full size, in mm with y up. Only pages that hold some of `parts` are printed. */
export type Drawing = { name: string; parts: Poly[]; lines: Line[]; texts: Text[] };
export type PaperPage = {
  /** A1 is the upper left. Empty when the drawing fits on one page. */ name: string;
  /** What the page shows. */ window: Box;
  /** The share of the drawing that is this page's own: up to the middle of each overlap. */ cell: Box;
  /** Crosses in the middle of an overlap. The page on the other side has the same one. */ joins: { at: Point; to: string }[];
  /** Pages it is laid over, so where it is cut first. */ right: boolean; below: boolean;
};
export type PrintedDrawing = { drawing: Drawing; pages: PaperPage[]; /** Rows and columns, with the pages that are left out. */ grid: [number, number] };

type Size = readonly [number, number];
const windowOf = ([w, h]: Size): Size => [w - 2 * MARGIN, h - 2 * MARGIN - SPARE - FOOT];
const ring = (b: Box): Ring => rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** A to Z, then AA. */
const letters = (n: number): string => n < 26 ? String.fromCharCode(65 + n) : letters(Math.floor(n / 26) - 1) + letters(n % 26);

/** Lays a grid of pages over a drawing, in its middle. */
export function split(drawing: Drawing, paper: Size): PrintedDrawing {
  const [w, h] = windowOf(paper), b = bounds(drawing.parts.map(p => p.outer)), boxes = drawing.parts.map(p => bounds([p.outer]));
  const along = (from: number, to: number, size: number) => {
    const length = to - from + 2 * AIR, n = length <= size ? 1 : Math.ceil((length - LAP) / (size - LAP) - 1e-9);
    return { n, start: (from + to) / 2 - (n * (size - LAP) + LAP) / 2, step: size - LAP };
  };
  const x = along(b.x0, b.x1, w), y = along(b.y0, b.y1, h), top = y.start + y.n * y.step + LAP, kept = new Map<string, PaperPage>(), key = (r: number, c: number) => `${letters(r)}${c + 1}`;
  for (let r = 0; r < y.n; r++) for (let c = 0; c < x.n; c++) {
    const x0 = x.start + c * x.step, y1 = top - r * y.step, window = { x0, y0: y1 - h, x1: x0 + w, y1 };
    const cell = { x0: c ? x0 + LAP / 2 : x0, x1: c < x.n - 1 ? window.x1 - LAP / 2 : window.x1, y0: r < y.n - 1 ? window.y0 + LAP / 2 : window.y0, y1: r ? y1 - LAP / 2 : y1 };
    if (drawing.parts.some((p, i) => meet(boxes[i], cell) && area(intersect([p], [poly(ring(cell))])) > 0.01)) kept.set(key(r, c), { name: '', window, cell, joins: [], right: false, below: false });
  }
  for (let r = 0; r < y.n; r++) for (let c = 0; c < x.n; c++) {
    const page = kept.get(key(r, c)), right = kept.get(key(r, c + 1)), below = kept.get(key(r + 1, c));
    if (!page) continue;
    if (kept.size > 1) page.name = key(r, c);
    const { x0, x1, y0 } = page.window;
    if (right) { page.right = true; for (const k of [0.25, 0.75]) { const at: Point = [page.cell.x1, y0 + k * h]; page.joins.push({ at, to: key(r, c + 1) }); right.joins.push({ at, to: key(r, c) }); } }
    if (below) { page.below = true; for (const k of [0.25, 0.75]) { const at: Point = [x0 + k * (x1 - x0), page.cell.y0]; page.joins.push({ at, to: key(r + 1, c) }); below.joins.push({ at, to: key(r, c) }); } }
  }
  return { drawing, pages: [...kept.values()], grid: [y.n, x.n] };
}

/** The part of a line inside a box, or null. */
function inBox([x0, y0]: Point, [x1, y1]: Point, b: Box): Ring | null {
  let from = 0, to = 1;
  for (const [d, room] of [[x0 - x1, x0 - b.x0], [x1 - x0, b.x1 - x0], [y0 - y1, y0 - b.y0], [y1 - y0, b.y1 - y0]]) {
    if (Math.abs(d) < 1e-9) { if (room < 0) return null; } else if (d < 0) from = Math.max(from, room / d); else to = Math.min(to, room / d);
  }
  return from < to ? [[x0 + from * (x1 - x0), y0 + from * (y1 - y0)], [x0 + to * (x1 - x0), y0 + to * (y1 - y0)]] : null;
}

const NOTE = 3; // mm: height of the two lines under a small template
/** Templates for shaped cuts. Small ones share a page; one too big for a page gets pages of its own. */
function templates(cuts: TileCut[], paper: Size): Drawing[] {
  const [w, h] = windowOf(paper).map(n => n - 2 * AIR), big: Drawing[] = [], shared: Drawing[] = [], gap = 8, edge = 4;
  let x = 0, y = 0, row = 0;
  for (const c of [...cuts].sort((a, b) => b.size[1] - a.size[1] || a.number - b.number)) {
    const b = bounds([c.shape.outer]), box = { x0: b.x0 - edge, y0: b.y0 - edge, x1: b.x1 + edge, y1: b.y1 + edge }, notes = [`${c.label}: cut ${c.pieces.length}`, c.material.name.slice(0, 40)];
    // Only as much of the whole tile as lies next to the cut.
    const rim = c.tile.flatMap((p, i) => inBox(p, c.tile[(i + 1) % c.tile.length], box) ?? []), sides = Array.from({ length: rim.length / 2 }, (_, i): Ring => [rim[2 * i], rim[2 * i + 1]]);
    const draw = (dx: number, dy: number): Omit<Drawing, 'name'> => {
      const move = (r: Ring): Ring => r.map(([p, q]) => [p + dx, q + dy]), shape = { outer: move(c.shape.outer), holes: c.shape.holes.map(move) };
      return { parts: [shape], lines: [...sides.map((s): Line => ({ layer: 'SHEET', ring: move(s), closed: false })), ...outlines('CUT', shape)], texts: [label(c.label, shape)] };
    };
    const under = 2.2 * NOTE * notes.length, width = Math.max(box.x1 - box.x0, ...notes.map(n => n.length * NOTE * 0.8)), height = box.y1 - box.y0 + under;
    if (width > w || height > h) { big.push({ name: `${notes[0]} from ${c.material.name}`, ...draw(0, 0) }); continue; }
    if (x && x + width > w) { x = 0; y += row + gap; row = 0; }
    if (!shared.length || y + height > h) { shared.push({ name: 'small templates', parts: [], lines: [], texts: [] }); x = 0; y = 0; row = 0; }
    const page = shared.at(-1)!, { parts, lines, texts } = draw(x - box.x0, -y - box.y1);
    page.parts.push(...parts); page.lines.push(...lines);
    page.texts.push(...texts, ...notes.map((text, i): Text => ({ layer: 'NOTE', at: [x, -y - (box.y1 - box.y0) - (i + 1) * 2 * NOTE], height: NOTE, text, middle: false })));
    x += width + gap; row = Math.max(row, height);
  }
  // One page each, whatever the notes reach to.
  for (const s of shared) s.parts.push(poly([[0, 0], [w, 0], [w, -h], [0, -h]]));
  return [...big, ...shared];
}

export type Print = { title: string; hints: string[]; paper: Paper; /** Width and height as printed. */ size: Size; drawings: PrintedDrawing[]; /** Without the cover. */ pages: number };
/** Upright or on its side, whichever takes fewer pages. */
function plan(title: string, hints: string[], paper: Paper, make: (size: Size) => Drawing[]): Print {
  const [w, h] = PAPERS[paper].size;
  const [up, side] = ([[w, h], [h, w]] as Size[]).map(size => { const drawings = make(size).map(d => split(d, size)); return { title, hints, paper, size, drawings, pages: drawings.reduce((n, d) => n + d.pages.length, 0) }; });
  return side.pages < up.pages ? side : up;
}
export const printTemplates = (job: Job, surface: string, cuts: TileCut[], paper: Paper): Print =>
  plan(`${job.name}: ${surface}, templates for shaped cuts`, ['Face up. The black outline is the finished tile, the grey line is the edge of the whole tile: lay it on the edge of a real one.', 'Outlines are the finished size: allow for the width of the cut.'], paper, size => templates(cuts, size));
export function printMap(job: Job, { layer, surface, pieces, letter }: LayerMap, paper: Paper): Print {
  let texts: Text[] | undefined;
  const map: Drawing = { name: 'map', parts: pieces.map(p => p.piece.shape), lines: pieces.flatMap(p => outlines('CUT', p.piece.shape)),
    // Where a number fits best takes long to find for hundreds of pieces, and only the printed page needs it, not how many pages there are.
    get texts() { return texts ??= pieces.map(p => label(p.label.slice(letter.length + 1), p.piece.shape)); } };
  return plan(`${job.name}: ${surface}, ${layer.name}`, [`Seen from the front. Every number starts with ${letter}-, as on the cut files.`], paper, () => [map]);
}

export function printPattern(job: Job, p: Pattern, mirrored: boolean, paper: Paper): Print {
  const { chips, lines, texts } = patternDrawing(p, mirrored), map: Drawing = { name: 'map', parts: chips.map(c => c.shape), lines: [...chips.flatMap(c => outlines('CUT', c.shape)), ...lines], texts };
  return plan(`${job.name}: ${p.surface}, ${p.layer.name}, pattern ${p.letter}${mirrored ? ' mirrored' : ''}`, [mirrored ? FACES.back : FACES.front, 'The blue lines divide it into sections, with a large number in each. A chip belongs to the section its middle is in.', `What each chip is made of: ${keyWords(p).join(', ')}.`], paper, () => [map]);
}

const STROKE = { SHEET: '#999', CUT: '#000', ID: '#c22', NOTE: '#25c' };
function pageHtml(print: Print, d: Drawing, page: PaperPage, number: number): string {
  const [w, h] = windowOf(print.size), { window: v, cell, joins } = page;
  const near = (r: Ring) => { const b = bounds([r]); return b.x0 <= v.x1 && b.x1 >= v.x0 && b.y0 <= v.y1 && b.y1 >= v.y0; };
  const lines = d.lines.filter(l => near(l.ring)).map(l => `<path stroke="${STROKE[l.layer]}" d="${path(l.ring, l.closed)}"/>`).join('');
  const seen = d.texts.filter(t => near([t.at, [t.at[0] + (t.middle ? 0 : 60), t.at[1]]])), large = (t: Text) => t.layer === 'NOTE' && t.middle; // the number of a section lies over its chips
  const texts = seen.filter(t => !large(t)).map(words).join(''), over = seen.filter(large).map(words).join('');
  const cross = joins.map(({ at: [x, y], to }) => {
    const across = x === cell.x0 || x === cell.x1, dx = across ? x === cell.x1 ? -7 : 7 : 6, dy = across ? 0 : y === cell.y0 ? 4 : -4;
    return `<path class="join" data-to="${to}" d="${path([[x - 5, y], [x + 5, y]], false)}${path([[x, y - 5], [x, y + 5]], false)}"/><text class="to" x="${fixed(x + dx)}" y="${fixed(-y - dy)}" text-anchor="${dx < 0 ? 'end' : 'start'}" dominant-baseline="central">${to}</text>`;
  }).join('');
  const cuts = [...page.right ? [path([[cell.x1, v.y0], [cell.x1, v.y1]], false)] : [], ...page.below ? [path([[v.x0, cell.y0], [v.x1, cell.y0]], false)] : []].join('');
  const title = `${print.title}${d.name === 'map' ? '' : `. ${d.name}`}${page.name && `. Page ${page.name}`}`, small = Math.min(3.4, w / title.length / 0.56);
  return `<svg class="sheet" xmlns="http://www.w3.org/2000/svg" width="${fixed(w)}mm" height="${fixed(h + FOOT)}mm" viewBox="0 0 ${fixed(w)} ${fixed(h + FOOT)}">
<svg data-page="${page.name}" width="${fixed(w)}" height="${fixed(h)}" viewBox="${fixed(v.x0)} ${fixed(-v.y1)} ${fixed(w)} ${fixed(h)}"><g fill="none" stroke-width="0.25">${lines}</g><g fill="#080">${texts}</g>${over && `<g fill="#25c" fill-opacity="0.3" font-weight="bold">${over}</g>`}
<g fill="none" stroke="#c0392b" stroke-width="0.2">${cuts && `<path stroke-dasharray="4 2" d="${cuts}"/>`}${cross}</g></svg>
<path class="ruler" d="M0.2 ${fixed(h + 10)}h${RULER}" stroke="#000" stroke-width="0.25"/><path d="M0.2 ${fixed(h + 8)}v4M${RULER + 0.2} ${fixed(h + 8)}v4" stroke="#000" stroke-width="0.25"/>
<text x="0" y="${fixed(h + 5)}" font-size="${fixed(small)}">${escape(title)}</text><text x="${RULER + 3}" y="${fixed(h + 11)}" font-size="2.8">This line is ${RULER} mm (3 15/16 in). Sheet ${number} of ${print.pages}. Unproven until cut and measured.</text></svg>`;
}
/** Which page goes where, small. */
function overview({ drawing, pages, grid: [rows, columns] }: PrintedDrawing, single: boolean): string {
  const b = bounds(pages.map(p => ring(p.cell))), w = b.x1 - b.x0, h = b.y1 - b.y0, k = Math.min((single ? 150 : 55) / w, (single ? 110 : 55) / h), line = 0.2 / k, font = Math.min(5 / k, 0.35 * Math.min(w / columns, h / rows));
  return `<figure><svg width="${fixed(w * k)}mm" height="${fixed(h * k)}mm" viewBox="${fixed(b.x0)} ${fixed(-b.y1)} ${fixed(w)} ${fixed(h)}"><path fill="#dfe5e6" stroke="#555" stroke-width="${fixed(line)}" fill-rule="evenodd" d="${drawing.parts.flatMap(p => [p.outer, ...p.holes]).map(r => path(r)).join('')}"/>${pages.map(({ cell: c, name }) => `<path fill="none" stroke="#c0392b" stroke-width="${fixed(line)}" d="${path(ring(c))}"/><text x="${fixed((c.x0 + c.x1) / 2)}" y="${fixed(-(c.y0 + c.y1) / 2)}" font-size="${fixed(font)}" text-anchor="middle" dominant-baseline="central" fill="#c0392b">${name}</text>`).join('')}</svg>${single ? '' : `<figcaption>${escape(drawing.name)}</figcaption>`}</figure>`;
}

/** A cover that says how to print and join the pages, then the pages. */
export function printHtml(print: Print): string {
  const { title, hints, paper, size: [w, h], drawings, pages } = print, joined = drawings.filter(d => d.pages.length > 1);
  let n = 0;
  return `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${escape(title)}</title><style>
@page { size: ${w}mm ${h}mm; margin: ${MARGIN}mm } * { box-sizing: border-box } body { margin: 0; font: 11pt/1.45 "Segoe UI", Arial, sans-serif; color: #1d2224 } h1 { font-size: 16pt; margin: 0 0 3mm } li { margin-bottom: 1mm }
.sheet { display: block; break-before: page; break-inside: avoid } svg { font-family: Arial, sans-serif } .to { font-size: 3px; fill: #c0392b; stroke: none } .warn { color: #a33; font-weight: 600 }
.check { float: right; margin: 0 0 4mm 6mm; width: ${RULER}mm; height: ${RULER}mm; border: 0.3mm solid #000; display: grid; place-items: center; text-align: center } .figures { clear: both; display: flex; flex-wrap: wrap; gap: 6mm } figure { margin: 0; break-inside: avoid; max-width: 60mm } figure:only-child { max-width: none } figcaption { font-size: 8pt }
</style></head><body>
<h1>${escape(title)}</h1>
<div class="check">This square is ${RULER} mm (3 15/16 in)<br>wide and high.</div>
<p class="warn">${UNPROVEN}</p>
<p>${plural(pages, 'page')} of ${PAPERS[paper].name} paper and this cover, at full size.</p>
<ol><li>Print at 100% or “Actual size”, never “Fit to page”.</li><li>Measure the square here and the line on each page before using them. If one is not ${RULER} mm, print again.</li>
${joined.length ? '<li>Where a page has a red dashed line at its right or lower side, cut along it, through the middle of the crosses.</li><li>Lay it over the page named beside the crosses, so that each half cross meets its other half, and tape it.</li><li>Start with the upper left page and work to the right, then down. Before cutting any tile, measure the joined drawing against the job.</li>' : '<li>Before cutting any tile, measure the template against the job.</li>'}</ol>
${hints.map(t => `<p>${escape(t)}</p>`).join('')}
<div class="figures">${joined.map(d => overview(d, joined.length === 1)).join('')}</div>
${drawings.flatMap(d => d.pages.map(p => pageHtml(print, d.drawing, p, ++n))).join('\n')}
</body></html>\n`;
}
