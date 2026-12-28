// The book of a job: what the designer, the client and the installer hold in their hands. The first page is the picture; after it come drawings and measurements in the order
// they are needed on site, and one bill of materials. Papers with every step in words (the installer's package, waterproofing, boards) are printed by themselves.
// Each reader has a copy of their own. What things cost the contractor and notes are in the complete copy or nowhere.
import type { OutOfDate } from '../core/assembly.ts';
import { beforeOf } from '../core/before.ts';
import { undecidedEdges } from '../core/edges.ts';
import { bounds } from '../core/geometry.ts';
import { cutFrom, type Job, type Material } from '../core/job.ts';
import { approvalNow, differs, otherPrice } from '../core/issue.ts';
import { dateWords, signed } from '../core/orders.ts';
import { priceOf } from '../core/price.ts';
import type { Catalog } from '../core/products.ts';
import { setTight } from '../core/raised.ts';
import { meetings, type Meeting } from '../core/sides.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { laidWords, money } from '../core/words.ts';
import { accessSection } from '../install/accessSheet.ts';
import { baseSection, frameSection } from '../install/baseSheet.ts';
import { BOM_STYLE, bomHtml } from '../install/bom.ts';
import { hourWords } from '../core/days.ts';
import { floorDrainSection } from '../install/floorDrainSheet.ts';
import { heatSection } from '../install/heatSheet.ts';
import { lateHtml, lateNow, lateTitle } from '../install/late.ts';
import { levelLines, type LevelLine } from '../install/levelLine.ts';
import { ceilingWords, recessOf, waitsOf } from '../install/orderSheet.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { panelSection } from '../install/panelSheet.ts';
import { PLATE_STYLE, plates, telling } from '../install/plates.ts';
import { prepSection } from '../install/prepSheet.ts';
import { agreedHtml, isRecorded, recordHtml } from '../install/record.ts';
import { short } from '../install/sheet.ts';
import { stairSection } from '../install/stairSheet.ts';
import { tapeHtml, tearoutSection } from '../install/tearoutSheet.ts';
import { mapSections } from '../install/tileMap.ts';
import { detailsHtml, isTrim, numbersOf, roomSvg, standpoints, stepsHtml, unfoldedHtml } from '../install/views.ts';
import { escape as e } from '../make/cutfile.ts';
import { figure, picturesOf } from './presentation.ts';
import { priceHtml, STYLE as SIGNED } from './proposal.ts';
import { versionOf } from './stamp.ts';

/** Whose copy it is. `complete` is the contractor's own. */
export const READERS = { complete: 'Complete book', client: 'Client’s copy', installer: 'Installer’s copy', buyer: 'Buyer’s copy' } as const;
export type Reader = keyof typeof READERS;

/** Who approved the design as it is now, or null: then every page says that it is a draft. */
export function approvedBy(job: Job): { by: string; on: string } | null { const a = approvalNow(job); return a ? { by: a.by, on: a.on } : null; }

/** Which book of the job it is, and the job in the book before it. */
export type Edition = { number: number; before: { number: number; job: Job; by: string; on: string } | null };
/** What is different from the book before, for whoever still has that one. Money is only for those who may see it. */
function changed(job: Job, { number, before }: Edition, cash: boolean): string {
  if (!before) return '';
  const { changes, seen } = differs(before.job, job), on = job.surfaces.filter(s => seen.has(s.id)).map(s => s.name), [a, b] = [before.job, job].map(j => priceOf(j).total), names = before.job.name !== job.name;
  return `<section data-changed=""><h2>Since book ${before.number}</h2><p>This is book ${number}. It takes the place of book ${before.number}, version ${versionOf(before.job)}, approved by ${e(before.by)} on ${dateWords(before.on)}. Put every page of that one away.</p>${changes.length ? `<ul>${changes.map(c => `<li>${e(c).replaceAll(' → ', ' <span>→</span> ')}</li>`).join('')}</ul>` : '<p>Nothing in the design or its products is different.</p>'}${on.length ? `<p>Look at the new sheets of: <b>${on.map(e).join(', ')}</b>.</p>` : ''}${cash && Math.abs(a - b) >= 0.005 ? `<p>Price: ${e(money(a, before.job.currency))} before, ${e(money(b, job.currency))} now.</p>` : ''}${names ? `<p>The job was called ${e(before.job.name)}.</p>` : ''}</section>`;
}

/** The rules of a paper, holding only inside its own part of the book. */
const within = (name: string, style: string) => `@scope (.${name}) { ${style.replace(/<\/?style>/g, '').replace(/@page \{[^}]*\}/g, '').replace(/\bbody \{[^}]*\}/g, '')} }`;
const LOOKS = `.cover { display: flex; flex-direction: column; height: 188mm } .cover.upright { height: 252mm } .cover header { display: flex; justify-content: space-between; align-items: flex-end; gap: 8mm; border-bottom: .8mm solid #1d2224; padding-bottom: 2mm; margin-bottom: 3mm } .cover h1 { font-size: 25pt; line-height: 1.1; margin: 0 } .cover p { margin: .6mm 0 0 } .cover .po { text-align: right; white-space: nowrap; font-size: 9.5pt; color: #5d676b } .cover .po b { display: block; font-size: 17pt; color: #1d2224; min-width: 42mm; min-height: 8mm; border-bottom: 1px solid #8b9599 } .cover .po b.set { border: 0 } .cover .render { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center } .cover .render img { width: 100%; height: 100%; object-fit: contain } .cover .render.fill img { object-fit: cover } .cover footer { font-size: 8.5pt; color: #5d676b; margin-top: 1.5mm }
.views { display: flex; justify-content: center; gap: 8mm; align-items: flex-end; margin: 1mm 0 2mm } .names { columns: 4; column-gap: 6mm; font-size: 8pt; margin-bottom: 2mm } .names div { break-inside: avoid } .finish { font-size: 9pt } .finish td, .finish th { padding: .7mm 3mm .7mm 0 } .swatch { display: inline-block; width: 10mm; height: 6.4mm; border: 1px solid #8b9599 } .pics { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin-top: 3mm } .pics figure { margin: 0 } .pics img { width: 100%; max-height: 62mm; object-fit: cover } .pics figcaption { font-size: 8pt; color: #5d676b } .pics figure.pair { grid-column: span 2 } .pics figure.pair > div { display: grid; grid-template-columns: 1fr 1fr; gap: 2mm }
.steps { display: grid; gap: 3mm 3mm } .step { break-inside: avoid; border: 1px solid #c9cfd0; border-radius: 1mm; padding: 1.5mm; font-size: 8.5pt; line-height: 1.3 } .step .pic { display: flex; align-items: center; justify-content: center } .step p { margin: 1mm 0 0 } .step .num { background: #d9531e; color: #fff; border-color: #d9531e } .waits { font-size: 9pt; margin: 3mm 0 0 } .waits span { margin-right: 5mm; white-space: nowrap }
.settle { columns: 3; column-gap: 7mm; font-size: 8pt; line-height: 1.25; margin: 1mm 0 0 } .settle li { margin-bottom: .5mm; break-inside: avoid } .details { display: flex; flex-wrap: wrap; gap: 2.5mm 4.5mm } .corners { gap: 2.5mm 6mm } [data-frame-sheet] .soft { font-size: 8pt; margin: .5mm 0 } [data-frame-sheet], [data-base-sheet] { font-size: 8.5pt } [data-frame-sheet] table, [data-base-sheet] table { font-size: 8.5pt } [data-frame-sheet] td, [data-base-sheet] td { padding-top: .5mm; padding-bottom: .5mm } [data-frame-sheet] td { padding-top: .2mm; padding-bottom: .2mm; font-size: 8pt } [data-frame-sheet] ul { columns: 3; margin: .5mm 0 0; line-height: 1.25; font-size: 8pt } [data-frame-sheet] h3, [data-base-sheet] h3 { margin: 1.5mm 0 .5mm } [data-frame-sheet] > p { margin-bottom: 1mm } .detail { break-inside: avoid; font-size: 8.5pt } .detail p { margin: .5mm 0 0; line-height: 1.3 } .corners .detail { width: 45.5mm } .green { color: #2c7a3c } .blue { color: #2c67a8 } .on { break-before: auto !important; margin-top: 5mm }
section { break-before: page } section.on { break-inside: avoid } ${PLATE_STYLE} ${BOM_STYLE}`;

const chip = (c: string) => `<span class="chip" style="background:${c}"></span>`;
/** The number alone, also where it was typed with PO before it. */
export const poOf = (job: Job): string => (job.po ?? '').trim().replace(/^P\.?\s?O\.?(?:\s*(?:number\b|no\b\.?|#)[\s:]*|[\s:]+)/i, '');
/** The first page: the name of the job, its purchase order, and the picture as large as the paper takes it. */
function cover(job: Job, day: string, list: Sheet[], said: string): string {
  const [first] = picturesOf(job), p = first?.picture, tall = p ? p.height > p.width : false, room = tall ? 196 / 228 : 259 / 164, shape = p ? p.width / p.height : room;
  // Trimmed a little rather than set in a white frame, where that is all it takes.
  const fill = Math.min(shape / room, room / shape) > 0.82, turn = list.length ? standpoints(list)[0] : 0;
  const picture = p ? `<div class="render${fill ? ' fill' : ''}"><img src="${p.jpeg}" alt="${e(p.name)}"></div>` : `<div class="render">${roomSvg(job, list, turn, { room: [250, 150] })}</div>`;
  const stale = !p ? '' : first.other ? ` Shown: design ${e(first.other)}.` : first.current ? '' : ' <span class="bad">Made before the last change of the design.</span>';
  return `<div class="cover${tall ? ' upright' : ''}"><header><div><h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}${e(day)}.${stale}</p>${said}</div><div class="po">PO<b${poOf(job) ? ' class="set"' : ''}>${e(poOf(job))}</b></div></header>${picture}${job.offer.from.trim() ? `<footer class="who">${e(job.offer.from.trim().split(/\s*\n\s*/).join(' · '))}</footer>` : ''}</div>`;
}

/** The whole design on one page: every surface numbered as on its sheet, and what goes where. */
function designPage(job: Job, list: Sheet[]): string {
  const shown = list.filter(s => s.layout), find = (id: string) => job.materials.find(m => m.id === id)!, len = (v: number) => formatLength(v, job.units), turns = standpoints(shown);
  const rows = new Map<string, { tiles: Material[]; laid: string; joint: string; grout: Material | null; on: number[] }>();
  for (const s of shown) for (const l of job.layers) if (l.surface === s.surface.id) {
    const tiles = cutFrom(l).map(find), laid = l.type === 'field' ? laidWords(l, tiles[0]) : l.name, tight = setTight(job, l), key = [tiles.map(m => m.id), laid, l.joint, l.grout].join('|'), had = rows.get(key);
    if (had) had.on.push(s.number); else rows.set(key, { tiles, laid, joint: tight ? 'none, set tight' : len(l.joint), grout: tight ? null : find(l.grout), on: [s.number] });
  }
  const trims = new Map<Material, number[]>(); for (const s of shown) for (const id of new Set([...s.surface.edges.flatMap(x => x.strips), ...job.layers.flatMap(l => l.type === 'field' && l.surface === s.surface.id && l.trim ? [l.trim.strip] : [])])) { const m = find(id); if (isTrim(m)) trims.set(m, [...trims.get(m) ?? [], s.number]); }
  const maker = (m: Material) => [m.maker, m.sku && `item ${m.sku}`].filter(Boolean).join(', '), pics = picturesOf(job).slice(1).filter(p => p.current).slice(0, 6), pair = picturesOf(job)[0], before = pair && beforeOf(job, pair.picture);
  // Colors of one series: what they share once, then each by its own name.
  const several = (all: Material[]) => `<b>${e(all[0].name.split(', ').filter(p => all.every(m => m.name.split(', ').includes(p))).join(', '))}</b><br>${all.map(m => `${chip(m.color)}${e(telling(m, all))}${m.sku ? ` <span class="soft">${e(m.sku)}</span>` : ''}`).join(', ')}`;
  const table = [...rows.values()].map(r => `<tr><td>${r.tiles.slice(0, 5).map(m => `<span class="swatch" style="background:${m.color}"></span>`).join(' ')}</td><td>${r.tiles.length > 2 && r.tiles.every(m => telling(m, r.tiles)) ? several(r.tiles) : r.tiles.map(m => `<b>${e(m.name)}</b>${maker(m) ? ` <span class="soft">${e(maker(m))}</span>` : ''}`).join('<br>')}</td><td>${[...new Set(r.tiles.map(m => e(faceWords(m, len))))].join('<br>')}</td><td>${e(r.laid)}</td><td>${r.joint}</td><td>${r.grout ? `${chip(r.grout.color)}${e(r.grout.name)}` : ''}</td><td><b>${numbersOf(r.on)}</b></td></tr>`).join('') + [...trims].map(([m, on]) => `<tr><td><span class="swatch" style="background:${m.color}"></span></td><td><b>${e(m.name)}</b>${maker(m) ? ` <span class="soft">${e(maker(m))}</span>` : ''}</td><td></td><td>Trim</td><td></td><td></td><td><b>${numbersOf(on)}</b></td></tr>`).join('');
  return `<section data-design=""><h2>Design <small>Colors are our own likeness: judge tile and grout from real samples in the light of the room.</small></h2>${shown.length ? `<div class="views">${turns.map(t => roomSvg(job, shown, t, { room: turns.length > 1 ? [126, 90] : [240, 90], tags: true })).join('')}</div>` : ''}
<div class="names">${list.map(s => { const b = bounds([s.surface.outline]), at = (v: number) => short(v, job.units); return `<div><b>${s.number}</b> ${e(s.surface.name)} <span class="soft">${at(b.x1 - b.x0)} × ${at(b.y1 - b.y0)} ${job.units}</span>${s.layout ? '' : ' <span class="bad">not laid out</span>'}</div>`; }).join('')}</div>
<table class="finish" data-finish=""><tr><th></th><th>Finish</th><th>Size</th><th>Laid</th><th>Joint</th><th>Grout</th><th>Surfaces</th></tr>${table}</table>${pics.length || before ? `<div class="pics">${before ? figure(pair.picture, pair.current, pair.other, before) : ''}${pics.map(p => figure(p.picture, true)).join('')}</div>` : ''}</section>`;
}

/** What nobody has settled yet, each thing once with the numbers of the surfaces it is about. Nothing when all is settled. */
function settle(job: Job, list: Sheet[], all: Meeting[]): string {
  const said = new Map<string, number[]>(), sided = new Map<string, string[]>(), side = (t: string) => t.replace(/ \([^()]*\)$/, '').replace(/^side (\d+) to (\d+)$/i, '$1–$2');
  // What is missing at sides of many surfaces is one point, with all of them.
  for (const s of list) for (const t of s.problems) {
    const at = /^(.+?) at: (.+?)\. (Choose .+?)(?:, under Setting)?\.$/.exec(t); if (!at) { said.set(t, [...said.get(t) ?? [], s.number]); continue; }
    const key = `${at[1]}. ${at[3]}.`; sided.set(key, [...sided.get(key) ?? [], `${s.number} (${at[2].split('; ').map(side).join(', ')})`]);
  }
  const edges = Map.groupBy(undecidedEdges(job, list, all).map(t => { const s = list.find(x => t.startsWith(`${x.surface.name}, `))!, [, side, why] = /^(.*?): (.*)$/.exec(t.slice(s.surface.name.length + 2))!; return { why, where: `${s.number} (${side.replace(/^Side (\d+) to (\d+)$/, '$1–$2')})` }; }), x => x.why);
  const stand = [...new Set(list.flatMap(s => job.layers.filter(l => l.surface === s.surface.id).flatMap(l => cutFrom(l))))].map(id => job.materials.find(m => m.id === id)!).filter(m => !m.verified).map(m => m.name);
  const items = [...[...said].map(([t, on]) => `<li><b>${numbersOf(on)}</b> <span>${e(t)}</span></li>`), ...[...sided].map(([t, on]) => `<li><b>${on.map(e).join(', ')}</b> <span>${e(t)}</span></li>`), ...[...edges].map(([why, on]) => `<li><b>${on.map(x => e(x.where)).join(', ')}</b> <span>${e(why)}</span></li>`), ...stand.length ? [`<li><span>Measure the real tile before cutting:</span> ${e([...new Set(stand)].join('; '))}</li>`] : []];
  return items.length ? `<h2>Settle before work starts</h2><ul class="settle" data-open="">${items.join('')}</ul>` : '';
}
/** The order of setting in pictures, the waits after it, and before all of it what is still open. */
function sequence(job: Job, list: Sheet[], all: Meeting[]): string {
  const steps = stepsHtml(job, list), waits = waitsOf(job), first = [...recessOf(job), ...ceilingWords(job)], open = settle(job, list, all);
  return `${steps ? `<section data-order=""><h2>Setting sequence</h2><p class="soft">Orange goes on now, in color is set already. Numbers are those of the surfaces. Cut each to the tile that is there.</p>${first.map(t => `<p>${e(t)}</p>`).join('')}${steps}${waits.length ? `<p class="waits"><b>Wait before:</b> ${waits.map(w => `<span>${w.before} <b>${e(hourWords(w.hours))}</b></span>`).join(' ')}</p>` : ''}</section>` : ''}${open || tapeHtml(job) ? `<section class="${steps ? 'on' : ''}">${tapeHtml(job)}${open}</section>` : ''}`;
}

export function bookHtml(job: Job, day: string, { catalog, reader = 'complete', list = sheets(job), edition, late = reader === 'client' ? null : lateNow(job, catalog) }: { catalog: Catalog; reader?: Reader; list?: Sheet[]; edition?: Edition; /** What the buying list lacks; worked out when it is not given. The client does not order, so that copy never says it. */ late?: OutOfDate | null }): string {
  const mine = (...who: Reader[]) => who.includes(reader), full = mine('complete'), crew = mine('complete', 'installer'), draw = !mine('buyer'), all = meetings(job), levels: Map<string, LevelLine> = levelLines(job, list, all), { offer } = job;
  const priced = offer.labor.length > 0 || offer.lines.length > 0, agreed = (job.orders ?? []).filter(o => o.state === 'agreed'), yes = approvedBy(job), other = yes && priced && mine('complete', 'client') ? otherPrice(job) : null;
  const section = (title: string, body: string, on = false) => body ? `<section${on ? ' class="on"' : ''}><h2>${title}</h2>${body}</section>` : '', lines = (t: string) => t.trim() ? `<p class="lines">${e(t.trim())}</p>` : '';
  const walls = draw ? unfoldedHtml(job, list, levels, all) : '', details = crew && list.some(s => s.layout) ? detailsHtml(job, list.filter(s => s.layout), all) : '';
  const parts = [
    edition ? changed(job, edition, priced && mine('complete', 'client')) : '',
    draw ? designPage(job, list) : '', section('Elevations', walls),
    ...crew ? [sequence(job, list, all), tearoutSection(job), prepSection(job), floorDrainSection(job), stairSection(job), frameSection(job, true), baseSection(job, true), accessSection(job), heatSection(job), section('Build-up and corners', details, !details.includes('data-corner'))] : [],
    ...draw ? plates(job, list, levels, all) : [], ...draw ? mapSections(job, list) : [], crew ? panelSection(job) : '',
    section('Bill of materials', `${mine('client') ? '' : lateHtml(late)}${bomHtml(job, list, full || mine('buyer'))}`),
    ...mine('complete', 'client') && priced ? [`<div class="as-signed">${other ? `<p class="bad" style="break-before: page">The price agreed on is ${e(money(other.agreed, job.currency))}. The one below was worked out later, with other rates, prices or tile already bought.</p>` : ''}<section${other ? ' class="on"' : ''}><h2>Price</h2>${priceHtml(job, priceOf(job), 'h3')}</section>${agreed.length ? section('Agreed changes', `<table>${agreed.map(o => `<tr><td>${o.number}. ${e(o.title)}</td><td class="n">${e(signed(o.amount, job.currency))}</td></tr>`).join('')}</table>`, true) : ''}${section('Not included', lines(offer.excludes), true)}${section('Conditions', lines(offer.terms), true)}${job.approvals.length ? section('Agreed', agreedHtml(job), true) : ''}</div>`] : [],
    full ? section('Notes', lines(job.notes), true) : '', full && isRecorded(job) ? section('As built', recordHtml(job)) : '',
  ].filter(Boolean);
  const state = `${yes ? `<p><b>Approved by ${e(yes.by)} on ${dateWords(yes.on)}.</b>${edition ? ` Book ${edition.number}, version ${versionOf(job)}.` : ''}</p>` : '<p class="bad"><b>Draft, not approved.</b></p>'}${late && !mine('client') ? `<p class="bad"><b>${lateTitle(late)}</b></p>` : ''}`;
  const style = `<style>${LOOKS} ${within('as-signed', SIGNED)}</style>`;
  return page(`${job.name}${poOf(job) ? `, PO ${poOf(job)}` : ''}: ${READERS[reader].toLowerCase()}${yes ? '' : ', draft, not approved'}`, `${style}${cover(job, day, list.filter(s => s.layout), state)}\n${parts.join('\n')}`);
}
