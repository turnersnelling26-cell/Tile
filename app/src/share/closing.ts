// The closing file: what the client keeps when the work is done. What was used and with which lot, what is behind the tile, the water test, the makers' warranties, how to
// look after it, and what was left for repairs. Only what was recorded; what is missing is left out or said to be missing, never filled in.
import { liveParts } from '../core/amounts.ts';
import { agreedOf, dateWords } from '../core/orders.ts';
import { approvedJob } from '../core/approve.ts';
import { closingOf, STAGE_WORDS, testsOf, type Care } from '../core/closing.ts';
import { hasWet, wetPlan } from '../core/wet.ts';
import { isTile, PHOTO_STAGES, type Job, type Material } from '../core/job.ts';
import type { Catalog } from '../core/products.ts';
import { formatCut } from '../core/units.ts';
import { KIND_WORDS, madeBy, plural } from '../core/words.ts';
import { usedIn, warrantyWords, READ_ON, type Judged } from '../core/warranty.ts';
import { page } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { isCurrent } from './presentation.ts';
import { STYLE } from './proposal.ts';

export const LOOK = `<style>table.keep { width: 100% } h2 + p { margin-top: 0 } .care { break-inside: avoid } .warranty { break-inside: avoid; margin: 0 0 6mm } .warranty h3 { margin-top: 3mm } .photos { grid-template-columns: repeat(2, 1fr) } a { color: inherit } dl { display: grid; grid-template-columns: 30mm 1fr; gap: 1.2mm 4mm; margin: 1mm 0 2mm } dt { color: #5d676b } dd { margin: 0 }</style>`;
const list = (items: string[]) => items.length ? `<ul>${items.map(x => `<li>${e(x)}</li>`).join('')}</ul>` : '';

/** How to look after what is used, by the makers' pages. */
export const careHtml = (care: Care[]): string => `${care.map(c => `<div class="care"><h3>${e(c.what)}</h3>${c.on.length && !c.what.includes(c.on[0]) ? `<p class="soft">${e(c.on.join('; '))}</p>` : ''}${list(c.clean)}${c.never.length ? `<p><b>Never use:</b></p>${list(c.never)}` : ''}${c.seal ? `<p>${e(c.seal)}</p>` : ''}${c.source ? `<p class="soft">From: <a href="${e(c.source.url)}">${e(c.source.title)}</a></p>` : ''}</div>`).join('')}<p class="soft">Summed up from the pages named. The label of the cleaner, and the maker’s own instructions for the product, come first.</p>`;
/** The makers' system warranties that the products can have. */
export function warrantyHtml(all: Judged[]): string {
  const whole = all.filter(w => w.fits);
  return `${whole.length ? whole.map(j => `<div class="warranty" data-warranty="${j.doc.id}"><h3>${e(j.doc.maker)}: ${e(j.doc.title)}</h3><p>The products in this file are of the kind it asks for, as far as this file tells. Only ${e(j.doc.maker)} decides whether it applies.</p><dl><dt>Runs</dt><dd>${e(j.doc.length)}</dd><dt>It asks for</dt><dd>${list(j.doc.asks)}</dd><dt>To make a claim</dt><dd>${e(j.doc.claim)}</dd><dt>Write to</dt><dd>${e(j.doc.to)}</dd><dt>Good to know</dt><dd>${list(j.doc.not)}</dd></dl><p class="soft">Summed up from the maker’s document (${e(j.doc.version)}), read on ${dateWords(READ_ON)}: <a href="${e(j.doc.url)}">the full text</a>${j.doc.seller ? ', as a seller publishes it' : ''}. The text in force on the day of the purchase counts.${warrantyWords(j).includes('ask:') ? ` ${e(warrantyWords(j).slice(warrantyWords(j).indexOf('It does not say')))}` : ''}</p></div>`).join('')
    : '<p data-warranty="">No system warranty of a single maker is named here. Each product keeps the warranty its own maker gives. Keep the receipts: every maker asks for them.</p>'}`;
}

export function closingHtml(job: Job, catalog: Catalog, day: string): string {
  const { site } = job, { warranties, care } = closingOf(job, catalog), end = site.closing, where = (id: string | null, all = 'All of it') => id === null ? all : job.surfaces.find(s => s.id === id)!.name;
  const from = job.offer.from.trim() || (agreedOf(job) ? approvedJob(agreedOf(job)!.contract).offer.from.trim() : ''), picture = job.pictures.find(p => isCurrent(job, p)) ?? null, done = site.photos.filter(p => p.stage === 'finished');
  const used = usedIn(job), lots = (m: Material) => site.lots.filter(l => l.material === m.id && l.lot.trim()).map(l => l.note ? `${l.lot} (${l.note})` : l.lot), parts = liveParts(job).filter(p => p.count > 0);
  const places = (m: Material) => { const on = job.surfaces.filter(s => s.waterproofing === m.id || job.layers.some(l => l.surface === s.id && JSON.stringify(l).includes(`"${m.id}"`)) || s.edges.some(x => x.sealant === m.id || x.strips.includes(m.id) || x.doors?.some(d => d.profile === m.id)) || s.movementJoints.some(j => j.sealant === m.id || j.profile === m.id)).map(s => s.name); return on.length > 4 ? `${on.slice(0, 3).join(', ')} and ${on.length - 3} more` : on.join(', '); };
  const cell = (name: string, by: string, soft = '') => `<td>${e(name)}${by ? `<br><span class="soft">${e(by)}</span>` : ''}${soft ? `<br><span class="soft">${e(soft)}</span>` : ''}</td>`;
  const shot = (p: Job['site']['photos'][number]) => `<figure><img src="${p.jpeg}" alt=""><figcaption>${dateWords(p.on)}${p.surface ? `. ${e(where(p.surface))}` : ''}.${p.note ? ` ${e(p.note)}` : ''}</figcaption></figure>`;
  const behind = PHOTO_STAGES.filter(s => s !== 'finished').map(s => ({ s, own: site.photos.filter(p => p.stage === s) })).filter(x => x.own.length), tests = testsOf(job), wet = hasWet(wetPlan(job));
  return page(`${job.name}: closing file`, `${STYLE}${LOOK}<div class="head"><div class="who">${e(from || 'Closing file')}</div><div class="when">${from ? '<b>Closing file</b><br>' : ''}${e(day)}</div></div>
<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}${end?.finished ? `Finished on ${dateWords(end.finished)}. ` : ''}Please keep this with the papers of the house, together with the receipts.</p>
${done.length ? `<img class="work" src="${done[0].jpeg}" alt="">` : picture ? `<img class="work" src="${picture.jpeg}" alt=""><p class="soft">A picture of the design, not a photograph.</p>` : ''}
<h2>What was used</h2><table class="keep" data-used=""><tr><th>Product</th><th>Kind</th><th>Lot or shade</th><th>Where</th></tr>${used.map(m => `<tr>${cell(m.name, madeBy(m), isTile(m) ? `${formatCut(m.size[0], job.units)} × ${formatCut(m.size[1], job.units)}` : '')}<td>${KIND_WORDS[m.type]}</td><td>${lots(m).map(e).join('<br>') || '<span class="soft">not written down</span>'}</td><td>${e(places(m))}</td></tr>`).join('')}</table>
${parts.length ? `<h3>Behind the tile, and fixtures</h3><table class="keep" data-parts=""><tr><th>Product</th><th class="n">How many</th><th>Where</th></tr>${parts.map(p => `<tr>${cell(p.name, madeBy(p))}<td class="n">${plural(p.count, p.unit)}</td><td>${e(p.note)}</td></tr>`).join('')}</table>` : ''}
${site.spare?.length ? `<h2>Left with you for repairs</h2><table class="keep" data-spare="">${site.spare.map(x => { const m = job.materials.find(m => m.id === x.material)!, l = lots(m); return `<tr>${cell(m.name, l.length ? `Lot or shade ${l.join(', ')}` : '')}<td>${e(x.amount)}</td><td>${e(x.note)}</td></tr>`; }).join('')}</table>` : ''}
${wet ? `<h2>Water test</h2>${tests.length ? `<table class="keep" data-tests=""><tr><th>Filled on</th><th>What</th><th>Stood for</th><th>Result</th><th>Tested by</th></tr>${tests.map(t => `<tr><td>${dateWords(t.on)}</td><td>${e(where(t.surface, 'The whole shower'))}</td><td>${plural(t.hours, 'hour')}</td><td${t.tight ? '' : ' class="bad"'}>${t.tight ? 'The water level held' : 'It lost water'}${t.note ? `. ${e(t.note)}` : ''}</td><td>${e(t.by)}</td></tr>`).join('')}</table>` : '<p data-tests="">No water test is recorded.</p>'}` : ''}
${behind.length ? `<h2>What is behind it</h2>${behind.map(x => `<h3>${STAGE_WORDS[x.s]}</h3><div class="photos" data-stage="${x.s}">${x.own.map(shot).join('')}</div>`).join('')}` : ''}
<h2>Looking after it</h2>${careHtml(care)}
<h2>Warranties</h2>${end?.promise.trim() ? `<h3>${e(from.split('\n')[0] || 'Your contractor')}</h3><p class="lines">${e(end.promise.trim())}</p>` : ''}
${warrantyHtml(warranties)}
<div class="sign"><h2>Handed over</h2><p style="margin-top:8mm">Client <span class="write" style="min-width:42mm"></span> &nbsp; Signature <span class="write" style="min-width:42mm"></span> &nbsp; Date <span class="write"></span></p><p style="margin-top:8mm">Contractor <span class="write" style="min-width:42mm"></span> &nbsp; Signature <span class="write" style="min-width:42mm"></span> &nbsp; Date <span class="write"></span></p></div>`);
}
