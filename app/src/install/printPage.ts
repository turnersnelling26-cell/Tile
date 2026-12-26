// The part of the installer's papers about a picture painted or printed on the tile of a layer: where every numbered tile goes, how it is made, what it stands, and what is still open.
import type { Job, Layer } from '../core/job.ts';
import { methodFindings, methodOf, placeOf } from '../core/decorPlace.ts';
import { NOT_STONE } from '../core/printed.ts';
import { artOf, layersOf, printFindings, printsOn, together } from '../core/prints.ts';
import { formatLength } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { madeFor, printMap, UNPROVEN_PRINT } from '../make/printFiles.ts';

/** Nothing for a layer without a picture. */
export function printHtml(job: Job, layer: Layer): string {
  if (layer.type !== 'field') return '';
  return printsOn(job, layer.id).filter(p => together(job, p)[0] === p).map(p => {
    const group = together(job, p), made = group.flatMap(q => madeFor(job, q)), here = made.flatMap(m => m.tiles.filter(t => t.layer.id === layer.id)); if (!here.length) return '';
    const m = methodOf(p), cut = here.filter(t => t.d.piece.cut).length, turned = made.some(x => x.tiles.some(t => t.turn)), more = layersOf(job, p).filter(l => l.id !== layer.id).map(l => job.surfaces.find(s => s.id === l.surface)!.name), len = (mm: number) => formatLength(mm, job.units);
    const open = [...printFindings(job), ...methodFindings(job)].filter(f => group.some(q => q.id === f.print) && f.surface === layer.surface).map(f => f.text), at = placeOf(job, p, layer), care = m?.limits.filter(l => l.about === 'cleaners' || l.about === 'wear' && (at.floor || !m.under) || l.about === 'water' && (at.wet || at.outdoors)) ?? [];
    return `<div data-print=""><h3>${e(p.name)}: picture on the tile</h3>
${artOf(job, p).from ? `<p><b>${NOT_STONE}</b></p>` : ''}
<p>${plural(here.length, 'tile')} of ${e(layer.name)} ${here.length === 1 ? 'carries' : 'carry'} it here${cut ? `, ${cut} of them cut` : ''}. ${p.lies === 'each' ? group.length > 1 ? `${group.map(q => { const own = madeFor(job, q); return `${own[0]?.no ?? ''}: ${e(q.name)}, ${plural(own.reduce((t, m) => t + m.tiles.length, 0), 'tile')}`; }).join('. ')}.` : 'The whole picture is on every tile.' : `The picture is ${len(p.size[0])} x ${len(p.size[1])}${p.repeat === 'none' ? '' : ' and repeats'}.`}${more.length ? ` It runs on over ${e(more.join(', '))}, and the numbers go on there.` : ''} ${m ? `Made as: ${e(m.name.charAt(0).toLowerCase() + m.name.slice(1).replace(/^v print/, 'V print'))}.` : 'How it is made is not chosen yet.'}</p>
${open.length ? `<ul class="bad">${open.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${printMap(job, p, layer, made)}
<ol><li>Write the number of the map on the back of every tile before it is made, and an arrow to its upper edge.</li><li>${made.length === 1 ? 'All tiles are alike.' : group.length > 1 ? 'Lay out one corner with its border dry, and check that the lines meet.' : 'Lay the whole picture out dry on the floor and look at it from where people will stand.'}${turned ? ' The arrow on the map points to the upper edge of the picture on that tile.' : ''}</li>${cut ? '<li>Tiles at an edge are made whole and cut afterwards. Cut one spare first and see whether the picture chips at the saw.</li>' : ''}<li>${p.lies === 'each' ? 'Make spares.' : p.joints === 'hide' ? `The picture goes on behind the grout, so keep the joint at ${len(layer.joint)}: with another width it no longer meets.` : `The picture is divided among the tiles without a loss at the joint of ${len(layer.joint)}.`}</li></ol>
${care.length ? `<h3>Looking after it</h3><ul>${care.map(c => `<li>${e(c.says)}</li>`).join('')}</ul>` : ''}
<p class="bad">${UNPROVEN_PRINT}</p></div>`;
  }).join('');
}
