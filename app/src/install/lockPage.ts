// Stone sheets that lock together, on paper: the shop drawing of one sheet with its stones and area, and where every sheet goes on the wall.
import { bounds } from '../core/geometry.ts';
import { lockOutline, sheetsOf } from '../core/lockArt.ts';
import type { Job, Layer } from '../core/job.ts';
import { formatArea, formatLength, inches, MM_PER_IN } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n } from '../make/cutfile.ts';

/** Spare sheets for breakage. Our own starting point: one in twenty, and never fewer than one. */
export const spareSheets = (all: number): number => Math.max(1, Math.ceil(all / 20));
const path = (r: [number, number][]) => `M${r.map(q => q.map(n).join(' ')).join('L')}Z`;
const PALE = ['#ffffff', '#ece6da', '#c9b79c', '#b9c4c4', '#d8c3bd'];

/** What there is to say about the sheets of a layer. Null when it is not made of them. */
export function lockNote(job: Job, layer: Layer) {
  if (layer.type !== 'inlay') return null;
  const of = sheetsOf(layer.design); if (!of) return null;
  const k = MM_PER_IN * layer.scale, side = formatLength(of.sheet.side * k, job.units), drop = formatLength(of.sheet.side * of.sheet.drop * k, job.units), all = of.hung.length, first = of.hung.find(h => h.whole) ?? of.hung[0], [w, h] = 'rect' in layer.design.canvas ? layer.design.canvas.rect : [0, 0];
  const stoneOf = (s: string): string => { const code = Object.entries(layer.design.stones).find(([c, id]) => id === s && c !== layer.design.ground)?.[0]; return job.materials.find(m => m.id === layer.stones.find(x => x.code === code)?.material)?.name ?? s; };
  return { of, k, side, /** How much lower the next column lies. */ drop, all, order: all + spareSheets(all), first, from: [formatLength((first.x + w / 2) * k, job.units), formatLength((h / 2 - first.y) * k, job.units)], size: [w, h] as [number, number], stones: of.stones.map((s, i) => ({ ...s, key: `S${i + 1}`, name: stoneOf(s.stone) })),
    words: `${plural(all, 'locking sheet')} of ${side} x ${side}: ${of.whole} whole, ${of.cut} cut at the edges. Order ${all + spareSheets(all)}, spares included.` };
}

/** One sheet as the shop makes it: every piece, its stones by key, the size it repeats by, and the outline. */
export function sheetSvg(job: Job, layer: Layer): string {
  const note = lockNote(job, layer); if (!note) return '';
  const { sheet } = note.of, out = lockOutline(sheet), b = bounds(out.map(o => o.outer)), H = sheet.side / 2, key = new Map(note.stones.map((s, i) => [s.stone, i])), x0 = Math.min(b.x0, -H) - 1.6, y0 = Math.min(b.y0, -H) - 1.6, w = Math.max(b.x1, H) + 0.4 - x0, h = Math.max(b.y1, H) + 0.4 - y0, said = new Set<string>();
  const inside = ({ p }: { p: [number, number][] }) => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
  // Each stone is named three times on its largest pieces, which is enough to read the rest by.
  const marks = [...note.stones].flatMap(s => [...sheet.pieces].filter(q => q.s === s.stone).map(q => ({ q, a: bounds([q.p]) })).sort((x, y) => (y.a.x1 - y.a.x0) * (y.a.y1 - y.a.y0) - (x.a.x1 - x.a.x0) * (x.a.y1 - x.a.y0)).slice(0, 3).map(({ q }) => { const [x, y] = inside(q); said.add(s.key); const at = nearestIn(q.p, x, y); return `<text x="${n(at[0])}" y="${n(at[1] + 0.2)}" font-size=".55" text-anchor="middle" font-weight="700" stroke="#fff" stroke-width=".14" paint-order="stroke">${s.key}</text>`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" data-lock-sheet="" role="img" aria-label="Shop drawing of one sheet" width="${n(w * 6.6)}mm" height="${n(h * 6.6)}mm" viewBox="${n(x0)} ${n(y0)} ${n(w)} ${n(h)}" font-family="Arial, Helvetica, sans-serif" fill="#1d2224">${sheet.pieces.map(q => `<path d="${path(q.p)}" fill="${PALE[key.get(q.s)!] ?? '#fff'}" stroke="#6b7274" stroke-width=".05"/>`).join('')}<path d="${out.map(o => path(o.outer as [number, number][])).join('')}" fill="none" stroke="#1d2224" stroke-width=".13"/><path d="M0-.7V.7M-.7 0H.7" stroke="#c8401b" stroke-width=".1"/>${marks.join('')}
<path d="M${-H} ${n(y0 + 1)}H${H}M${-H} ${n(y0 + 0.7)}v.6M${H} ${n(y0 + 0.7)}v.6M${n(x0 + 1)} ${-H}V${H}M${n(x0 + 0.7)} ${-H}h.6M${n(x0 + 0.7)} ${H}h.6" fill="none" stroke="#1d2224" stroke-width=".05"/><text x="0" y="${n(y0 + 0.75)}" font-size=".6" text-anchor="middle">${e(note.side)}</text><text transform="translate(${n(x0 + 0.75)} 0) rotate(-90)" font-size=".6" text-anchor="middle">${e(note.side)}</text></svg>`;
}
/** A place well inside a piece near its middle: a curl or a petal is often empty there. */
function nearestIn(p: [number, number][], x: number, y: number): [number, number] {
  const inside = (a: number, b: number) => { let is = false; p.forEach(([x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; if (y0 > b !== y1 > b && a < x0 + (x1 - x0) * (b - y0) / (y1 - y0)) is = !is; }); return is; }, gap = (a: number, b: number) => Math.min(...p.map(q => Math.hypot(q[0] - a, q[1] - b)));
  const b = bounds([p]); let best: [number, number] = [x, y], top = -Infinity;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const a = b.x0 + (b.x1 - b.x0) * i / 12, c = b.y0 + (b.y1 - b.y0) * j / 12; if (!inside(a, c)) continue; const v = gap(a, c) - 0.05 * Math.hypot(a - x, c - y); if (v > top) { top = v; best = [a, c]; } }
  return best;
}
/** The wall with the outline of every sheet and its row and place. Sheets that are cut are tinted. */
export function sheetMap(job: Job, layer: Layer): string {
  const note = lockNote(job, layer); if (!note) return '';
  const { of, size: [w, h] } = note, d = lockOutline(of.sheet).map(o => path(o.outer as [number, number][])).join(''), wide = Math.min(170, 150 * w / h), id = `wall-${layer.id}`.replace(/[^\w-]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" data-lock-map="" role="img" aria-label="Where every sheet goes" width="${n(wide)}mm" height="${n(wide * h / w)}mm" viewBox="${n(-w / 2)} ${n(-h / 2)} ${n(w)} ${n(h)}" font-family="Arial, Helvetica, sans-serif"><clipPath id="${id}"><rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}"/></clipPath><g clip-path="url(#${id})">${of.hung.map(o => `<path transform="translate(${n(o.x)} ${n(o.y)})" d="${d}" fill="${o === note.first ? '#f3d9cf' : o.whole ? '#fff' : '#fbf3d0'}" stroke="#1d2224" stroke-width="${n(w / 500)}"/>`).join('')}</g>${of.hung.map(o => { const x = Math.min(w / 2 - 2.2, Math.max(-w / 2 + 2.2, o.x)), y = Math.min(h / 2 - 1, Math.max(-h / 2 + 1.8, o.y)); return `<text x="${n(x)}" y="${n(y + 0.7)}" font-size="${n(Math.max(1.8, w / 45))}" text-anchor="middle" fill="#1d2224">${o.row}-${o.col}</text>`; }).join('')}<rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="#1d2224" stroke-width="${n(w / 250)}"/></svg>`;
}

/** The part of the installer's sheet about them, and nothing for any other layer. */
export function lockHtml(job: Job, layer: Layer): string {
  const note = lockNote(job, layer); if (!note) return '';
  const { of, side, drop, stones } = note, area = (sq: number) => formatArea(sq * inches(1) ** 2 * (layer.type === 'inlay' ? layer.scale ** 2 : 1), job.units);
  return `<div data-lock=""><h3>${e(layer.name)}: sheets that lock together</h3>
<p>${e(note.words)} Openings are not taken off.${of.fewest < note.all ? ` ${of.fewest} sheets hold every piece, if pieces cut off at one edge are used at another.` : ''}${of.joined ? ` ${plural(of.joined, 'piece')} at the edges ${of.joined === 1 ? 'is' : 'are'} cut in one with the crumb beside ${of.joined === 1 ? 'it' : 'them'}, from spare stone.` : ''}</p>
<h3>Shop drawing: one sheet</h3><p>All sheets are alike. The heavy outline follows the drawing and fits the next sheet on all four sides. It repeats every ${side}, across and up. The next column to the right lies ${drop} lower, half a sheet.</p>${sheetSvg(job, layer)}
<table><tr><th>Key</th><th>Stone</th><th class="n">In one sheet</th></tr>${stones.map(s => `<tr><td>${s.key}</td><td>${e(s.name)}</td><td class="n">${area(s.area)}</td></tr>`).join('')}<tr><td></td><td>${plural(of.sheet.pieces.length, 'piece')}, joints included</td><td class="n">${area(of.area)}</td></tr></table>
<h3>Where every sheet goes</h3><p>Row and place, from the lower left. Red: the first sheet. Yellow: cut at an edge.</p>${sheetMap(job, layer)}
<ol><li>Have the shop mark the middle of every sheet, the red cross of the drawing, on its paper or film.</li><li>Snap one line ${e(note.from[0])} from the left edge of the stone and one ${e(note.from[1])} up from its lower edge. Then snap lines every ${side} across and every ${drop} up. The middle of a sheet lies on every second crossing, as on the map.</li><li>Lay the first four sheets dry and check that the joint between them is as wide as inside them: ${formatLength(layer.joint, job.units)}.</li><li>Set the first sheet, ${note.first.row}-${note.first.col}, on its crossing. Work outward from it, and cut the edges last.</li></ol>
<p class="bad">No shop has made these sheets yet. Have one sheet cut and fitted to a second before the rest is ordered.</p></div>`;
}
