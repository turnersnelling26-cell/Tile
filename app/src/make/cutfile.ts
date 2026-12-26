// Writes cut files: DXF for the machine, SVG to look at or print. Both are in real millimetres, y up on the sheet, face up.
import { bounds, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { fitArcs } from './arcs.ts';
import type { TileCut } from './cutlist.ts';
import { labelPoint, type LayerMap, type Numbered, type StonePlan } from './nest.ts';
import { alongRun, veinRun } from '../core/veins.ts';
import { FACES, keyWords, patternDrawing, type Pattern } from './sections.ts';

/** Space between two sheets in one file (mm). */
const BETWEEN = 60;
const RULER = 100;
/** How far a corner of the drawing may be from the cut in a DXF, where short lines are made into arcs (mm). Between corners it can be twice that,
 *  an eighth of a 1/32 in joint. */
export const ARC_OFF = 0.05;
export type Text = { layer: 'LABEL' | 'NOTE'; at: Point; height: number; text: string; middle: boolean };
export type Line = { layer: 'SHEET' | 'CUT' | 'ID' | 'NOTE'; ring: Ring; closed: boolean };
export type Page = { lines: Line[]; texts: Text[] };

export const UNPROVEN = 'UNPROVEN until a test piece has been cut and measured.';
export const fixed = (v: number): string => { const s = v.toFixed(3).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const plain = (s: string) => s.normalize('NFKD').replace(/[×]/g, 'x').replace(/[^\x20-\x7e]/g, '').trim();

/** As large as fits in the piece, up to 6 mm. */
export function label(text: string, shape: Poly): Text {
  const { at, room } = labelPoint(shape);
  return { layer: 'LABEL', at, text, middle: true, height: Math.max(1, Math.min(6, room, 2 * room / (0.7 * text.length))) };
}
/** An arrow with two heads through the middle of a piece, the way its veins run: lines that stay inside it. None where the shop may turn it as it likes. */
export function veinArrow({ piece: { tile, whole, shape, material } }: Pick<Numbered, 'piece'>): Ring[] {
  const run = veinRun(material, { tile, whole }); if (run === null) return [];
  const { at: [x, y], room } = labelPoint(shape), [c, s] = alongRun(run), half = room * 0.86, head = Math.min(half * 0.3, 5), at = (u: number, v: number): Point => [x + u * c - v * s, y + u * s + v * c];
  return [[at(-half, 0), at(half, 0)], ...[1, -1].map(k => [at(k * (half - head), head * 0.6), at(k * half, 0), at(k * (half - head), -head * 0.6)])];
}
export const outlines = (layer: Line['layer'], shape: Poly): Line[] => [shape.outer, ...shape.holes].map(ring => ({ layer, ring, closed: true }));

/** All the sheets of one stone, side by side, with what the shop has to know written underneath. */
function stonePage(job: Job, { material: m, sheets }: StonePlan): Page {
  const lines: Line[] = [], texts: Text[] = [];
  let x = 0;
  sheets.forEach(({ size: [w, h], stock, placed }, i) => {
    const at = x, move = (r: Ring): Ring => r.map(([a, b]) => [a + at, b]);
    lines.push({ layer: 'SHEET', closed: true, ring: move([[0, 0], [w, 0], [w, h], [0, h]]) });
    texts.push({ layer: 'NOTE', at: [at, h + 6], height: 8, middle: false, text: `Sheet ${i + 1} of ${sheets.length}${stock ? `, on hand: ${stock.name}` : ''}, ${fixed(w)} x ${fixed(h)}` });
    x += w + BETWEEN;
    for (const p of placed) {
      const shape = { outer: move(p.shape.outer), holes: p.shape.holes.map(move) };
      lines.push(...outlines('CUT', shape)); texts.push(label(p.label, shape));
    }
  });
  const notes = [`${job.name}: ${m.name}`, UNPROVEN, `Millimetres, full size, face up. ${fixed(m.thickness)} thick.`, 'Outlines are the finished size: allow for the width of the cut in the machine.',
    ...m.grain === 'any' ? [] : ['Veins run left to right on every sheet, so that they run in each piece as the numbered map shows.'],
    ...m.verified ? [] : ['The size of this stone has not been checked against the real tile or slab.'], `Check the scale: this line is ${RULER} mm long.`];
  notes.forEach((text, i) => texts.push({ layer: 'NOTE', at: [0, -16 - i * 12], height: 7, middle: false, text }));
  const y = -16 - notes.length * 12;
  lines.push({ layer: 'NOTE', closed: false, ring: [[0, y], [RULER, y]] });
  return { lines, texts };
}

const COLORS = { SHEET: 8, CUT: 7, LABEL: 3, NOTE: 5 } as const, ENGRAVED = 1;
/** DXF R12, as in fabrication/src/opus_sectile/dxf.py: every cutting program reads it. Not all of them read its field for units,
 *  so those are written on the sheet too. */
export function dxf({ lines, texts }: Page): string {
  const out: string[] = [], g = (code: number, value: string | number) => out.push(String(code), typeof value === 'number' ? fixed(value) : value);
  for (const t of texts) if (t.layer === 'NOTE' && t.at[1] < 0) g(999, plain(t.text));
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, '4'); g(9, '$MEASUREMENT'); g(70, '1');
  const b = bounds(lines.map(l => l.ring));
  g(9, '$EXTMIN'); g(10, b.x0); g(20, b.y0); g(30, 0); g(9, '$EXTMAX'); g(10, b.x1); g(20, b.y1); g(30, 0); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, '1'); g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, '0'); g(3, 'Solid line'); g(72, '65'); g(73, '0'); g(40, 0); g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER');
  const layers = Object.entries({ ...COLORS, ...(lines.some(l => l.layer === 'ID') ? { ID: ENGRAVED } : {}) });
  g(70, String(layers.length));
  for (const [name, color] of layers) { g(0, 'LAYER'); g(2, name); g(70, '0'); g(62, String(color)); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const { layer, ring, closed } of lines) {
    g(0, 'POLYLINE'); g(8, layer); g(66, '1'); g(10, 0); g(20, 0); g(30, 0); g(70, closed ? '1' : '0');
    for (const { at: [x, y], bulge } of layer === 'CUT' ? fitArcs(ring, ARC_OFF) : ring.map(at => ({ at, bulge: 0 }))) { g(0, 'VERTEX'); g(8, layer); g(10, x); g(20, y); g(30, 0); if (bulge) g(42, bulge.toFixed(9)); }
    g(0, 'SEQEND'); g(8, layer);
  }
  for (const { layer, at: [x, y], height, text, middle } of texts) {
    g(0, 'TEXT'); g(8, layer); g(10, x); g(20, y); g(30, 0); g(40, height); g(1, plain(text));
    if (middle) { g(72, '1'); g(73, '2'); g(11, x); g(21, y); g(31, 0); }
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\n') + '\n';
}

export const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const path = (r: Ring, closed = true) => 'M' + r.map(([x, y]) => `${fixed(x)} ${fixed(-y)}`).join('L') + (closed ? 'Z' : '');
export const words = ({ at: [x, y], height, text, middle }: Text) => `<text x="${fixed(x)}" y="${fixed(-y)}" font-size="${fixed(height * 1.4)}"${middle ? ' text-anchor="middle" dominant-baseline="central"' : ''}>${escape(text)}</text>`;
/** Its width and height are in millimetres, so it prints and imports at full size. */
function svg(body: string, points: Ring, textWidth: number): string {
  const b = bounds([points]), pad = 10, w = Math.max(b.x1 - b.x0, textWidth) + 2 * pad, h = b.y1 - b.y0 + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${fixed(w)}mm" height="${fixed(h)}mm" viewBox="${fixed(b.x0 - pad)} ${fixed(-b.y1 - pad)} ${fixed(w)} ${fixed(h)}" font-family="Arial, sans-serif">\n${body}\n</svg>\n`;
}
const reach = (texts: Text[]) => Math.max(0, ...texts.filter(t => !t.middle).map(t => t.text.length * t.height * 0.8));

export const stoneDxf = (job: Job, plan: StonePlan): string => dxf(stonePage(job, plan));
export const stoneSvg = (job: Job, plan: StonePlan): string => pageSvg(stonePage(job, plan));
export function pageSvg({ lines, texts }: Page): string {
  const color = { SHEET: '#999', CUT: '#000', ID: '#c22', NOTE: '#25c' };
  const body = (['SHEET', 'CUT', 'ID', 'NOTE'] as const).filter(k => k !== 'ID' || lines.some(l => l.layer === k)).map(k => `<g id="${k}" fill="none" stroke="${color[k]}" stroke-width="0.2">${lines.filter(l => l.layer === k).map(l => `<path d="${path(l.ring, l.closed)}"/>`).join('')}</g>`)
    .concat((['LABEL', 'NOTE'] as const).map(k => `<g fill="${k === 'LABEL' ? '#080' : '#25c'}">${texts.filter(t => t.layer === k).map(words).join('')}</g>`)).join('\n');
  return svg(body, [...lines.flatMap(l => l.ring), ...texts.filter(t => !t.middle).map((t): Point => [t.at[0], t.at[1] + t.height])], reach(texts));
}

/** The cut field tiles of a surface that need a template: each once, at full size, inside the outline of its tile. */
function templatePage(job: Job, surface: string, cuts: TileCut[]): Page {
  const lines: Line[] = [], texts: Text[] = [], across = 1200;
  let x = 0, y = 0, row = 0; // rows go down the sheet
  for (const c of cuts) {
    const b = bounds([c.tile]);
    if (x && x + b.x1 > across) { x = 0; y -= row + BETWEEN; row = 0; }
    const dy = y - b.y1, dx = x, move = (r: Ring): Ring => r.map(([p, q]) => [p + dx, q + dy]), shape = { outer: move(c.shape.outer), holes: c.shape.holes.map(move) };
    lines.push({ layer: 'SHEET', closed: true, ring: move(c.tile) }, ...outlines('CUT', shape));
    texts.push(label(c.label, shape), { layer: 'NOTE', at: [x, dy - 9], height: 6, middle: false, text: `${c.label}: cut ${c.pieces.length} from ${c.material.name}` });
    x += Math.max(b.x1, 110) + BETWEEN; row = Math.max(row, b.y1);
  }
  const top = y - row - 40, notes = [`${job.name}: ${surface}, templates for shaped cuts`, UNPROVEN, 'Millimetres, full size, face up. The grey outline is the whole tile.', 'Outlines are the finished size: allow for the width of the cut.', `Check the scale: this line is ${RULER} mm long.`];
  notes.forEach((text, i) => texts.push({ layer: 'NOTE', at: [0, top - i * 12], height: 7, middle: false, text }));
  const line = top - notes.length * 12;
  lines.push({ layer: 'NOTE', closed: false, ring: [[0, line], [RULER, line]] });
  return { lines, texts };
}
export const templateSvg = (job: Job, surface: string, cuts: TileCut[]): string => pageSvg(templatePage(job, surface, cuts));
export const templateDxf = (job: Job, surface: string, cuts: TileCut[]): string => dxf(templatePage(job, surface, cuts));

/** A layer as it is laid, seen from the front, with every piece numbered: which piece goes where. */
export function mapSvg(job: Job, { layer, surface, pieces, letter }: LayerMap): string {
  const texts = pieces.map(p => label(p.label.slice(letter.length + 1), p.piece.shape)), b = bounds(pieces.map(p => p.piece.shape.outer));
  const arrows = pieces.flatMap(veinArrow), notes = [`${job.name}: ${surface}, ${layer.name}`, `Full size, seen from the front. Every number starts with ${letter}-, as on the cut files.`, ...arrows.length ? ['Arrows: the way the veins run. The slab in the pictures is our own likeness: choose on the real one where each piece is cut.'] : [], UNPROVEN];
  const under = notes.map((text, i): Text => ({ layer: 'NOTE', at: [b.x0, b.y0 - 24 - i * 16], height: 9, text, middle: false }));
  const body = `<g stroke="#000" stroke-width="0.2" fill-rule="evenodd">${pieces.map(({ piece: { shape, material } }) => `<path fill="${material.color}" fill-opacity="0.35" d="${[shape.outer, ...shape.holes].map(r => path(r)).join('')}"/>`).join('')}</g>\n${arrows.length ? `<g id="VEINS" fill="none" stroke="#25c" stroke-opacity="0.55" stroke-width="0.5">${arrows.map(r => `<path d="${path(r, false)}"/>`).join('')}</g>\n` : ''}<g>${[...texts, ...under].map(words).join('')}</g>`;
  return svg(body, [...pieces.flatMap(p => p.piece.shape.outer), ...under.map(t => t.at)], reach(under));
}

/** The working pattern of a mosaic at full size. */
export function patternSvg(job: Job, p: Pattern, mirrored: boolean): string {
  const { chips, lines, texts } = patternDrawing(p, mirrored), b = bounds(chips.map(c => c.shape.outer));
  const notes = [`${job.name}: ${p.surface}, ${p.layer.name}. Pattern ${p.letter}${mirrored ? ', mirrored' : ''}`, `Full size. ${mirrored ? FACES.back : FACES.front}`, 'A chip belongs to the section its middle is in. Letters say what it is made of:', ...keyWords(p), 'UNPROVEN until a test section has been made and measured.', `Check the scale: this line is ${RULER} mm long.`];
  const under = notes.map((text, i): Text => ({ layer: 'NOTE', at: [b.x0, b.y0 - 24 - i * 16], height: 9, text, middle: false })), y = b.y0 - 24 - notes.length * 16, ruler: Ring = [[b.x0, y], [b.x0 + RULER, y]];
  const body = `<g stroke="#000" stroke-width="0.15">${chips.map(({ shape, material }) => `<path fill="${material.color}" fill-opacity="0.5" d="${[shape.outer, ...shape.holes].map(r => path(r)).join('')}"/>`).join('')}</g>
<g id="SECTIONS" fill="none" stroke="#25c" stroke-width="0.6">${[...lines.map(l => l.ring), ruler].map(r => `<path d="${path(r, false)}"/>`).join('')}</g>
<g>${texts.filter(t => t.layer === 'LABEL').map(words).join('')}</g><g fill="#25c" fill-opacity="0.4" font-weight="bold">${texts.filter(t => t.layer === 'NOTE').map(words).join('')}</g><g>${under.map(words).join('')}</g>`;
  return svg(body, [...chips.flatMap(c => c.shape.outer), ...under.map(t => t.at), ...ruler], reach(under));
}
