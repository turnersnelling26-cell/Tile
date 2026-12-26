// The complete book of a job: every part of the work in one PDF with a cover, contents and bookmarks, put together from the same sections as the separate papers.
// Each reader has a copy of their own. What things cost the contractor, notes and hours are in the complete copy or nowhere.
import { liveParts } from '../core/amounts.ts';
import type { OutOfDate } from '../core/assembly.ts';
import { basePoints, bases, baseSteps } from '../core/base.ts';
import { closingOf, closingPoints } from '../core/closing.ts';
import { planDays } from '../core/days.ts';
import { ringArea } from '../core/geometry.ts';
import { framing } from '../core/framing.ts';
import { fixtureProblems, schedule } from '../core/fixtures.ts';
import { cutFrom, isTile, settingOf, type Job, type Material } from '../core/job.ts';
import { approvalNow, differs, otherPrice } from '../core/issue.ts';
import { dateWords, signed } from '../core/orders.ts';
import { priceOf } from '../core/price.ts';
import type { Catalog } from '../core/products.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { usedIn } from '../core/warranty.ts';
import { KIND_WORDS, madeBy, money } from '../core/words.ts';
import { buyingTable } from '../install/buying.ts';
import { lateHtml, lateNow, lateTitle } from '../install/late.ts';
import { clientPlan, tellable } from '../install/daySheet.ts';
import { page, packageParts, sheets, type Sheet } from '../install/package.ts';
import { undecidedEdges } from '../core/edges.ts';
import { agreedHtml, isRecorded, recordHtml } from '../install/record.ts';
import { escape as e } from '../make/cutfile.ts';
import { careHtml, LOOK, warrantyHtml } from './closing.ts';
import { colorSvg, presentationParts } from './presentation.ts';
import { design, STYLE as SIGNED } from './proposal.ts';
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
  return `<section data-changed=""><h2>Since book ${before.number}</h2><p>This is book ${number}. It takes the place of book ${before.number}, version ${versionOf(before.job)}, approved by ${e(before.by)} on ${dateWords(before.on)}. Put every page of that one away.</p>${changes.length ? `<ul>${changes.map(c => `<li>${e(c)}</li>`).join('')}</ul>` : '<p>Nothing in the design or its products is different.</p>'}${on.length ? `<p>Look at the new sheets of: <b>${on.map(e).join(', ')}</b>.</p>` : ''}${cash && Math.abs(a - b) >= 0.005 ? `<p>Price: ${e(money(a, before.job.currency))} before, ${e(money(b, job.currency))} now.</p>` : ''}${names ? `<p>The job was called ${e(before.job.name)}.</p>` : ''}</section>`;
}

/** The rules of a paper, holding only inside its own part of the book. */
const within = (name: string, style: string) => `@scope (.${name}) { ${style.replace(/<\/?style>/g, '').replace(/@page \{[^}]*\}/g, '').replace(/\bbody \{[^}]*\}/g, '')} }`;
const LOOKS = `.cover { min-height: 165mm; display: flex; flex-direction: column } .cover h1 { font-size: 30pt; margin: 2mm 0 1mm } .cover .kind { font-size: 13pt } .cover figure { margin: 5mm 0 0 } .cover figure img { max-width: 100%; max-height: 104mm; display: block; margin: 0 } .cover figure.pair > div { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; max-width: 190mm } .cover figure.pair img { width: 100%; height: 100mm; object-fit: cover } .cover figcaption { font-size: 8.5pt; color: #5d676b; margin-top: 1mm } .cover .who { white-space: pre-line; margin-top: auto; padding-top: 4mm }
.contents { break-before: page } .contents > div { columns: 3; column-gap: 9mm } .contents li { font-size: 9.5pt } .contents ul { list-style: none; padding: 0; margin: 0 } .contents li { break-inside: avoid; margin: 0 } .contents li.top { font-weight: 600; margin-top: 3mm; break-after: avoid } .contents a { display: flex; gap: 3mm; justify-content: space-between; color: inherit; text-decoration: none; border-bottom: 1px dotted #b8c0c2; padding: .7mm 0 } .contents li:not(.top) a { padding-left: 4mm } .contents a span:last-child { min-width: 9mm; text-align: right }
.bookpart { break-before: page } .bookpart > h1 { border-bottom: 2px solid #1d2224; padding-bottom: 1.5mm; margin-bottom: 4mm; break-after: avoid } .bookpart > h1 + section, .bookpart > style + section { break-before: auto } .as-shown .faces h3 { margin-top: 1mm; font-size: 12pt } section.on { break-before: auto; margin-top: 7mm } .many { columns: 2; column-gap: 10mm } .chip { display: inline-block; width: 8mm; height: 5mm; border: 1px solid #b8c0c2; margin-right: 2mm; vertical-align: -1mm } td a, li a { color: #1f5a78 }`;

const ADDRESS = /https?:\/\/[^\s,;)]+/;
const addressIn = (source: string): string | null => ADDRESS.exec(source)?.[0] ?? null;
const link = (url: string, words = new URL(url).hostname.replace(/^www\./, '')) => `<a href="${e(url)}">${e(words)}</a>`;

/** What a page is called in the note of where a fact was read: the words before its address. */
const pageName = (source: string): string | undefined => source.slice(0, source.search(ADDRESS)).replace(/[\s,:(]+$/, '') || undefined;

/** Every product once: what it is, its item number and finish, where it goes and where its maker says so. */
function productTable(job: Job, list: Sheet[], used: Material[]): string {
  const len = (n: number) => formatLength(n, job.units);
  const places = (m: Material) => { const on = list.filter(s => settingOf(job, s.surface).includes(m.id) || job.layers.some(l => l.surface === s.surface.id && (l.grout === m.id || cutFrom(l).includes(m.id) || (l.type === 'field' && l.soldAs === m.id)))).map(s => s.surface.name); return on.length === list.length && on.length > 1 ? 'Everywhere' : on.join('; '); };
  return `<table data-products=""><tr><th>Product</th><th>What it is</th><th>Size</th><th>Finish</th><th>Where</th><th>Read in</th></tr>${used.toSorted((a, b) => Number(isTile(b)) - Number(isTile(a))).map(m => { const url = addressIn(m.source); return `<tr><td class="wide">${isTile(m) || m.type === 'grout' ? `<span class="chip" style="background:${m.color}"></span>` : ''}${e(m.name)}${madeBy(m) ? `<br><span class="soft">${e(madeBy(m))}</span>` : ''}</td><td>${KIND_WORDS[m.type]}</td><td>${isTile(m) ? `${e(faceWords(m, len))}, ${len(m.thickness)} thick` : ''}</td><td>${isTile(m) ? m.finish : ''}</td><td>${e(places(m))}</td><td>${url ? link(url, pageName(m.source)) : '<span class="soft">none noted</span>'}</td></tr>`; }).join('')}</table>`;
}

/** What nobody has settled or checked yet. An empty list says so. */
function openPoints(job: Job, list: Sheet[], used: Material[], reader: Reader): string {
  const unproven = [...used, ...liveParts(job).filter(p => p.count > 0)].filter(m => !m.verified), names = [...new Set(unproven.map(m => m.name))], price = reader === 'complete' ? priceOf(job) : null, after = reader === 'complete' && isRecorded(job) ? closingPoints(job).filter(p => !p.done) : [];
  const ul = (items: string[], many = false) => `<ul${many ? ' class="many"' : ''}>${items.map(t => `<li>${e(t)}</li>`).join('')}</ul>`, faults = list.filter(s => s.problems.length), loose = fixtureProblems(job), floors = bases(job), nowhere = schedule(job).filter(r => !r.where && !r.depth && !floors.some(b => b.glass.some(g => job.things.some(t => t.part === r.part.id && t.name === g.name)))).map(r => r.part.name), unread = floors.filter(b => !baseSteps(b)), points = floors.flatMap(b => basePoints(b, v => formatCut(v, job.units)).map(t => `${b.name}: ${t}`)), edges = undecidedEdges(job, list), frames = framing(job).some(x => x.gaps.length || x.blocks.length);
  return `<section data-open=""><h2>Not known or not checked</h2>${faults.map(s => `<h3>${e(s.surface.name)}</h3>${ul(s.problems)}`).join('')}${loose.length ? `<h3>Fixtures and glass</h3>${ul(loose.map(x => x.text))}` : ''}
${nowhere.length ? `<h3>Its place is not in this book</h3>${ul(nowhere)}` : ''}
${edges.length ? `<h3>Edges nobody has decided</h3>${ul(edges)}` : ''}${points.length ? `<h3>The base of the shower</h3>${ul(points)}` : ''}
${names.length ? `<h3>Products nobody has compared with the real thing</h3><p>Their sizes and item numbers come from the maker’s pages or were typed in. Measure tile before cutting it, and read the label of the rest.</p>${ul(names, true)}` : ''}
${price?.missing.length ? `<h3>Without a price</h3>${ul([...new Set(price.missing)], true)}` : ''}${after.length ? `<h3>Missing for the closing file</h3>${ul(after.map(p => p.text))}` : ''}
<h3>What this book does not tell or judge</h3>${ul([...unread.length ? [`How the shower tray${unread.some(b => !b.curbless) ? ', drain and curb' : ' and drain'} go together: the instructions of their makers were not read. Follow the ones that come with the parts.`] : [], frames ? 'How the framing is nailed together, and whether a wall carries load: this book has only its openings and where solid wood goes.' : 'How the framing is built: the studs round a niche, and solid wood for glass, valve, seat and grab bars.', 'Whether the framing, the floor and the pipes are sound, and what is hidden behind the old work.', 'The local code, permits and inspections.', 'Heat near a fireplace or cooktop, and handrails.', 'Whether products of different makers may be used together, beyond what their pages say.'])}</section>`;
}

/** Where every product fact comes from. */
function sources(job: Job, used: Material[]): string {
  const by = new Map<string, Set<string>>(), none: string[] = [];
  for (const m of [...used, ...liveParts(job).filter(p => p.count > 0)]) { const url = addressIn(m.source); if (url) by.set(url, (by.get(url) ?? new Set()).add(m.name)); else none.push(m.name); }
  return `<section data-sources=""><h2>Sources</h2>${by.size ? `<table><tr><th>Read for</th><th>Page</th></tr>${[...by].map(([url, names]) => `<tr><td class="wide">${[...names].map(e).join('<br>')}</td><td style="overflow-wrap: anywhere">${link(url, url)}</td></tr>`).join('')}</table>` : ''}${none.length ? `<p>No page is noted for: ${e([...new Set(none)].join(', '))}.</p>` : ''}</section>`;
}

export function bookHtml(job: Job, day: string, { catalog, reader = 'complete', list = sheets(job), edition, late = reader === 'client' ? null : lateNow(job, catalog) }: { catalog: Catalog; reader?: Reader; list?: Sheet[]; edition?: Edition; /** What the buying list lacks; worked out when it is not given. The client does not order, so that copy never says it. */ late?: OutOfDate | null }): string {
  const mine = (...who: Reader[]) => who.includes(reader), full = mine('complete'), used = usedIn(job), p = packageParts(job, list, true), look = presentationParts(job, list), { care, warranties } = closingOf(job, catalog), { offer } = job;
  const plan = job.plan, days = plan && tellable(plan, planDays(job, plan)), priced = offer.labor.length > 0 || offer.lines.length > 0, agreed = (job.orders ?? []).filter(o => o.state === 'agreed'), yes = approvedBy(job);
  const section = (title: string, body: string, on = false) => body ? `<section${on ? ' class="on"' : ''}><h2>${title}</h2>${body}</section>` : '';
  const other = yes && priced && mine('complete', 'client') ? otherPrice(job) : null;
  const parts: { title: string; look?: string; body: string[] }[] = [
    { title: 'What changed', body: edition ? [changed(job, edition, priced && mine('complete', 'client'))] : [] },
    { title: 'The design', look: 'as-shown', body: mine('buyer') ? [] : [look.others.length ? section('More pictures', look.others.join('')) : '', look.drawings.length ? section('Every surface in its colors', `<div class="faces">${look.drawings.join('\n').replace(/<(\/?)h2>/g, '<$1h3>')}</div>`) : '', look.missing.length ? `<p class="bad">Not shown yet: ${e(look.missing.join(', '))}.</p>` : '', look.note] },
    { title: 'Products', body: [section('Tile, stone and setting materials', productTable(job, list, used)), mine('client') ? look.fixtures.replace(' style="break-before: auto"', ' class="on"') : p.parts ? section('Fixtures and what is behind the tile', p.parts) : ''] },
    { title: 'Before the tile', body: mine('complete', 'installer') ? [section('Start here', `${p.start}</div></div>`), p.tearout, p.prep, p.stairs, p.frame, p.boards, p.base, p.glass, p.access, p.wet, p.heat] : [] },
    { title: 'Setting the tile', body: mine('complete', 'installer') ? [section('Which tile goes where', p.where.replace(/^<h3>.*?<\/h3>/, '')), p.order, p.saw, p.panels, ...p.surfaces] : [] },
    { title: 'Days', body: mine('complete', 'installer') ? [p.plan] : mine('client') && plan && days ? [`<section>${clientPlan(job, plan)}</section>`] : [] },
    { title: 'Buying', body: mine('client') ? [] : [section('Buying list', `${lateHtml(late)}<p class="bad">Counted from the drawings. Check it against the measured surfaces and the makers’ data sheets before ordering.</p>${buyingTable(job, true, !mine('installer'))}`)] },
    { title: 'Price', look: 'as-signed', body: mine('complete', 'client') && priced ? [other ? `<p class="bad">The price agreed on is ${e(money(other.agreed, job.currency))}. The one below was worked out later, with other rates, prices or tile already bought.</p>` : '', `<section>${design(job, list, priceOf(job))}</section>`, agreed.length ? section('Agreed changes', `<table>${agreed.map(o => `<tr><td>${o.number}. ${e(o.title)}</td><td class="n">${e(signed(o.amount, job.currency))}</td></tr>`).join('')}</table>`, true) : '', offer.excludes.trim() ? section('Not included', `<p class="lines">${e(offer.excludes.trim())}</p>`, true) : '', offer.terms.trim() ? section('Conditions', `<p class="lines">${e(offer.terms.trim())}</p>`, true) : '', job.approvals.length ? section('Agreed', agreedHtml(job), true) : ''] : [] },
    { title: 'Looking after it', look: 'as-kept', body: mine('buyer') ? [] : [mine('installer') || !care.length ? '' : section('Care', careHtml(care)), section('Warranties', warrantyHtml(warranties)), mine('client') && offer.from.trim() && job.site.closing?.promise.trim() ? section('Our own warranty', `<p class="lines">${e(job.site.closing.promise.trim())}</p>`, true) : ''] },
    { title: 'Open points and sources', body: [mine('complete', 'installer') ? openPoints(job, list, used, reader) : '', full && job.notes.trim() ? section('Notes', `<p class="lines">${e(job.notes.trim())}</p>`, true) : '', sources(job, used), full && isRecorded(job) ? section('As built', recordHtml(job)) : ''] },
  ].filter(x => x.body.some(Boolean));

  // Every heading of the first two ranks gets a name of its own, so the contents can point to it and say its page.
  const rows: string[] = []; let n = 0;
  const row = (id: string, title: string, top: boolean) => { rows.push(`<li${top ? ' class="top"' : ''}><a href="#${id}"><span>${title}</span><span data-page-of="${id}"></span></a></li>`); };
  const body = parts.map((x, i) => {
    const id = `part-${i + 1}`; row(id, x.title, true);
    const inner = x.body.filter(Boolean).join('\n').replace(/<h2>(.*?)<\/h2>/g, (_, t: string) => { const at = `at-${++n}`; row(at, t.replace(/<[^>]*>/g, ''), false); return `<h2 id="${at}">${t}</h2>`; });
    return `<div class="bookpart${x.look ? ` ${x.look}` : ''}"><h1 id="${id}">${x.title}</h1>${inner}</div>`;
  }).join('\n');
  const state = yes ? `<p><b>Approved by ${e(yes.by)} on ${dateWords(yes.on)}.</b>${edition ? ` Book ${edition.number}, version ${versionOf(job)}.` : ''}</p>` : '<p class="bad"><b>Draft, not approved.</b></p>', order = late && !mine('client') ? `<p class="bad"><b>${lateTitle(late)}</b> What is missing or left over is named under Buying.</p>` : '';
  // Without a picture the largest surface stands on the cover, in its colors.
  const [largest] = look.shown.toSorted((a, b) => ringArea(b.surface.outline) - ringArea(a.surface.outline)), drawn = largest ? `<figure>${colorSvg(job, largest.surface, largest.layout!, [180, 100])}<figcaption>${e(largest.surface.name)}</figcaption></figure>` : '';
  const cover = `<div class="cover"><p class="kind">${READERS[reader]}</p><h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}${e(day)}.</p>${state}${order}${look.first ?? drawn}<p class="who">${e(offer.from.trim())}</p></div>`;
  const style = `<style>${LOOKS} ${within('as-shown', look.style)} ${within('as-signed', SIGNED)} ${within('as-kept', LOOK)}</style>`;
  return page(`${job.name}: ${READERS[reader].toLowerCase()}${yes ? '' : ', draft, not approved'}`, `${style}${cover}<div class="contents"><h1>Contents</h1><div><ul>${rows.join('')}</ul></div></div>\n${body}`);
}
