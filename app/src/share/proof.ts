// The proof of a picture or pattern on tile, for the client: how it falls on its tiles, how large it is, how it is made, and what to look at before saying yes.
import { methodOf } from '../core/decorPlace.ts';
import { bounds } from '../core/geometry.ts';
import type { Job, Print } from '../core/job.ts';
import { layoutSurface } from '../core/layout.ts';
import { blanksOf, madePrints } from '../core/making.ts';
import { colorsOf } from '../core/myKiln.ts';
import { NOT_STONE } from '../core/printed.ts';
import { artOf, decorated, drawn, layersOf, together } from '../core/prints.ts';
import { formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';

/** A photo of many megabytes would make the paper too large to send. */
const MOST = 6e6, WIDE = 172, HIGH = 118;
/** The picture on the tile of one layer, with its joints, as large as the page allows. A pattern that covers a wall is shown as a part of it. */
function picture(job: Job, p: Print): string {
  const [layer] = layersOf(job, p), group = together(job, p), own = decorated(job, p, layer), laid = layoutSurface(job, layer.surface).layers.find(l => l.layer.id === layer.id); if (!own.length || !laid || group.some(q => artOf(job, q).data.length > MOST)) return '';
  const all = bounds(group.flatMap(q => decorated(job, q, layer)).map(d => d.piece.shape.outer)), pad = layer.joint, side = Math.max(...own[0].piece.material.size), part = p.lies === 'each' && Math.max(all.x1 - all.x0, all.y1 - all.y0) > 9 * side;
  const b = part ? { x0: all.x0, x1: Math.min(all.x1, all.x0 + 8 * (side + layer.joint)), y1: all.y1, y0: Math.max(all.y0, all.y1 - 5 * (side + layer.joint)) } : all, w = b.x1 - b.x0 + 2 * pad, h = b.y1 - b.y0 + 2 * pad, k = Math.max(w / WIDE, h / HIGH), color = (id: string) => job.materials.find(m => m.id === id)!.color;
  const near = laid.pieces.filter(x => { const o = bounds([x.shape.outer]); return o.x1 > b.x0 - pad && o.x0 < b.x1 + pad && o.y1 > b.y0 - pad && o.y0 < b.y1 + pad; });
  return `<figure class="proof" style="margin:0 0 3mm"><svg style="max-width:100%;height:auto;-webkit-print-color-adjust:exact;print-color-adjust:exact" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${e(p.name)}" width="${n(w / k)}mm" height="${n(h / k)}mm" viewBox="${n(b.x0 - pad)} ${n(-b.y1 - pad)} ${n(w)} ${n(h)}"><rect x="${n(b.x0 - pad)}" y="${n(-b.y1 - pad)}" width="${n(w)}" height="${n(h)}" fill="${color(layer.grout)}"/>${[...Map.groupBy(near, x => x.material.color)].map(([c, own]) => `<path fill="${c}" fill-rule="evenodd" d="${own.map(x => [x.shape.outer, ...x.shape.holes].map(r => path(r)).join('')).join('')}"/>`).join('')}${drawn(job, layer.id, `proof-${p.id}`)}</svg><figcaption>${part ? 'A part of it, drawn' : 'Drawn'} on its tiles, with the joints.</figcaption></figure>`;
}
export function proofSection(job: Job): string {
  const all = madePrints(job); if (!all.length) return '';
  const len = (mm: number) => formatLength(mm, job.units);
  return `<section data-proof="" style="break-before:page"><h2>${all.length > 1 ? 'Pictures on your tile' : 'The picture on your tile'}</h2>${all.map(p => {
    const m = methodOf(p), art = artOf(job, p), tiles = [...blanksOf(job, p)], names = [...new Set(layersOf(job, p).map(l => job.surfaces.find(s => s.id === l.surface)!.name))], colors = colorsOf(art), shown = picture(job, p);
    return `<div><h3>${e(p.name)}</h3>${shown || '<p class="bad">The picture is too large for this paper. Ask to see it on a screen.</p>'}
<p>${p.lies === 'each' ? 'A pattern on every tile' : `${len(p.size[0])} wide and ${len(p.size[1])} high`}, on ${tiles.map(([id, k]) => { const t = job.materials.find(x => x.id === id)!; return `${plural(k, 'tile')} of ${len(t.size[0])} × ${len(t.size[1])}`; }).join(' and ')}: ${e(names.join(', '))}. ${m ? `Made as: ${e(m.name.charAt(0).toLowerCase() + m.name.slice(1).replace(/^v print/, 'V print'))}.` : 'How it is made is still to be decided.'}</p>
${art.from ? `<p><b>${NOT_STONE}</b></p>` : ''}${colors.length && colors.length <= 16 ? `<p>Its colors: ${colors.map(c => `<span class="chip" style="background:${c}"></span>`).join('')}</p>` : ''}</div>`;
  }).join('')}<p>Colors on a screen, on this paper and on finished tile are never quite the same${all.some(p => methodOf(p)?.ownKiln) ? ', and the fire changes them again' : ''}. Go by a finished test tile, held in the light of your room.</p></section>`;
}
/** What the client is asked about it. Null when nothing is on the tile. */
export const proofAsks = (job: Job): [title: string, text: string, ...boxes: string[]] | null => madePrints(job).length ? ['The picture on the tile', 'Look at its size, its colors, and every word and number in it. Once the tiles are made, a change means making them again.', 'It is right as shown', 'I want to see a finished test tile first', 'Please change it, see my last page'] : null;
