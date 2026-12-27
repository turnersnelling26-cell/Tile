// “For your approval”: the short paper a client reads at home, on a phone or printed, and answers. It has to explain itself: nobody who knows the app is beside them.
// It is no copy of the book. What the job costs the contractor, their notes and what suppliers ask are not in it; the price comes from the same table as in the proposal.
import { openName } from '../core/choices.ts';
import { daysToClient } from '../install/daySheet.ts';
import { schedule } from '../core/fixtures.ts';
import { glassToClient } from '../core/glassOrder.ts';
import { bounds, ringArea } from '../core/geometry.ts';
import { askedPrice, showsPrice } from '../core/issue.ts';
import { NOT_STONE, printedOn } from '../core/printed.ts';
import { printsOn, together } from '../core/prints.ts';
import { proofAsks, proofSection } from './proof.ts';
import { cutFrom, type Job, type Material } from '../core/job.ts';
import { openPicks } from '../core/picks.ts';
import { priceOf, type Price } from '../core/price.ts';
import { isStandIn } from '../core/sheeted.ts';
import { tapeFirst } from '../core/taped.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { laidWords, madeBy, money, plural } from '../core/words.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { escape as e } from '../make/cutfile.ts';
import { colorSvg, isCurrent, presentationParts, priceTable } from './presentation.ts';
import { STYLE, until } from './proposal.ts';
import { versionOf } from './stamp.ts';

/** Larger than the papers of the crew: it is read on a phone as often as on paper. */
const LOOK = `<style>body { font-size: 12pt; line-height: 1.45 } h2 { font-size: 16pt; margin: 8mm 0 2.5mm } h2.new { break-before: page; margin-top: 0 } h3 { font-size: 12.5pt } table { font-size: 11.5pt } .code { white-space: nowrap; font-weight: 600 } .short { border: 1px solid #b8c0c2; border-radius: 2mm; padding: 4mm 5mm; margin: 4mm 0; break-inside: avoid } .short p { margin: 0 0 1.5mm } .short p:last-child { margin: 0 } .short .sum { font-size: 19pt; font-weight: 600; line-height: 1.2 }
.main { display: block; max-width: 100%; max-height: 128mm; margin: 0 auto } /* never cropped: an upright picture of a shower would lose its floor */ figure { margin: 0; break-inside: avoid } figcaption { font-size: 10pt; color: #5d676b; margin-top: 1mm } .more { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-top: 4mm; align-items: end } .more img { display: block; max-width: 100%; max-height: 96mm; margin: 0 auto }
.place { display: grid; grid-template-columns: 58mm minmax(0, 1fr); gap: 7mm; padding: 4mm 0; border-top: 1px solid #d5dadb; break-inside: avoid } .place h3 { margin: 0 0 1mm } .place p { margin: 0 0 1.5mm } .place svg.surface { max-width: 58mm; max-height: 46mm; width: auto; height: auto } .chip { display: inline-block; width: 6mm; height: 6mm; border: 1px solid #b8c0c2; vertical-align: -1.2mm; margin-right: 2mm; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.ask { padding: 3mm 0; border-top: 1px solid #d5dadb; break-inside: avoid } .ask p { margin: 0 0 1mm } .ask .tick { display: inline-block; margin-right: 8mm; white-space: nowrap } .answer { break-before: page } .answer h2 { margin-top: 0 } .answer .say { font-size: 13pt; margin: 4mm 0 2mm } .rule { border-bottom: 1px solid #9aa4a7; height: 9.5mm } .fill { display: grid; grid-template-columns: 24mm minmax(0, 1fr); gap: 0 3mm; align-items: end; margin-top: 3mm } .fill .rule { height: 10mm }</style>`;
const BOX = '<span class="box"></span>', tick = (words: string) => `<span class="tick">${BOX}${words}</span>`, listed = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '';

/** “Shower curb, top” and “Shower curb, outside” as “Shower curb (top, outside)”: a list of names with commas in them cannot be read. */
const placeNames = (names: string[]) => listed([...Map.groupBy(names, n => n.split(', ')[0])].map(([base, own]) => { const parts = own.flatMap(n => n.split(', ').slice(1)); return parts.length ? `${base} (${parts.join(', ')})` : base; }));
/** To the whole inch or centimeter: enough to know which wall it is. */
const about = (job: Job, w: number, h: number) => job.units === 'in' ? `about ${Math.round(w / 25.4)} × ${Math.round(h / 25.4)} in` : `about ${Math.round(w / 10)} × ${Math.round(h / 10)} cm`;

/** The places of the job that are laid alike, the largest first: one entry for all of them, with the drawing of the largest. */
function places(job: Job, list: Sheet[]): string {
  const find = (id: string) => job.materials.find(m => m.id === id)!, len = (n: number) => formatLength(n, job.units), chip = (m: Material) => `<span class="chip" style="background:${m.color}"></span>`;
  // Reinforcing band is a strip in the job, and nothing that anybody will see.
  const trims = (s: Sheet) => [...new Set([...s.surface.edges.flatMap(x => [...x.strips, ...(x.doors ?? []).flatMap(d => d.profile ?? [])]), ...job.layers.flatMap(l => l.surface === s.surface.id && l.type === 'field' && l.trim ? [l.trim.strip] : [])])].map(find).filter(m => !/band/i.test(m.name));
  const says = (s: Sheet) => job.layers.filter(l => l.surface === s.surface.id).map(l => {
    const tiles = cutFrom(l).map(find), how = l.type === 'field' ? `${laidWords(l, tiles[0])}${l.mix?.type === 'alternate' ? ', every other tile in the second color' : l.mix?.type === 'flowers' ? ', the second color as flowers' : l.mix ? ', the colors mixed' : ''}` : l.type === 'border' ? `border, ${len(l.width)} wide` : l.type === 'inlay' ? `picture in cut tile, “${l.name}”` : `mosaic, “${l.name}”`;
    // Most names of tile hold their size already, in the maker's round numbers.
    const row = (t: Material) => `<p>${chip(t)}<b>${e(t.name)}</b><br><span class="soft">${e([madeBy(t), /\d ?[x×] ?\d|\d in\b/i.test(t.name) ? '' : faceWords(t, len)].filter(Boolean).join(', '))}</span></p>`;
    return `${tiles.length > 4 ? `<p>${tiles.slice(0, 6).map(chip).join('')}<b>${e(tiles[0].name)} and ${tiles.length - 1} more</b></p>` : tiles.map(row).join('')}<p>Laid as: ${e(how)}</p>${printedOn(job, l.id) ? `<p><b>${NOT_STONE}</b></p>` : job.prints ? printsOn(job, l.id).filter(p => together(job, p)[0] === p).map(p => `<p>With the picture “${e(p.name)}” on it</p>`).join('') : ''}<p>${chip(find(l.grout))}Grout: ${e(find(l.grout).name)}, lines ${len(l.joint)} wide</p>`;
  }).join('');
  const laid = list.filter(s => s.layout).map(s => ({ s, size: ringArea(s.surface.outline), text: says(s) })).sort((a, b) => b.size - a.size);
  const bare = job.surfaces.filter(s => !job.layers.some(l => l.surface === s.id)).map(s => s.name);
  return [...Map.groupBy(laid, x => x.text).values()].map(own => {
    const [{ s, text }] = own, b = bounds([s.surface.outline]), edged = new Map<Material, string[]>();
    for (const x of own) for (const t of trims(x.s)) edged.set(t, [...edged.get(t) ?? [], x.s.surface.name]);
    return `<div class="place"><div>${colorSvg(job, s.surface, s.layout!, [56, 44])}</div><div><h3>${e(placeNames(own.map(x => x.s.surface.name)))}</h3><p class="soft">${own.length > 1 ? `Drawn: ${e(s.surface.name)}, ` : ''}${about(job, b.x1 - b.x0, b.y1 - b.y0)}</p>${text}${[...edged].map(([m, on]) => `<p>${chip(m)}Edge trim: ${e([m.name, m.maker].filter(Boolean).join(', '))}${on.length < own.length ? `. On: ${e(placeNames(on))}` : ''}</p>`).join('')}</div></div>`;
  }).join('') + (bare.length ? `<p><b>No tile on:</b> ${e(placeNames(bare))}.</p>` : '');
}

/** The price as in the proposal. What is not in it yet is told in the names a client knows; thin-set and board are counted together. */
function priceWords(job: Job, p: Price): string {
  if (!p.missing.length) return priceTable(job, p);
  const known = new Set([...job.layers.flatMap(l => [...cutFrom(l), l.grout]).map(id => job.materials.find(m => m.id === id)!.name), ...schedule(job).filter(r => !r.hidden).map(r => r.part.name)]), missing = [...new Set(p.missing)], named = missing.filter(m => known.has(m)), rest = missing.length - named.length;
  const words = named.length > 8 ? [`${plural(missing.length, 'material and fixture', 'materials and fixtures')}, such as ${named.slice(0, 2).join(' and ')}`] : [...named, ...rest ? [`${named.length ? `${rest} more` : plural(rest, 'material')} behind and around the tile`] : []];
  return `${priceTable(job, { ...p, missing: [], gaps: [], lines: p.lines.filter(l => l.amount) })}<p class="bad"><b>This price is not complete.</b> Not in it yet: ${e(words.join('; '))}. The total will be higher.</p>`;
}

/** What only the client can answer, each with boxes to tick. */
function questions(job: Job): string[] {
  const seen = new Set(job.layers.flatMap(l => [...cutFrom(l), l.grout])), open = job.materials.filter(m => seen.has(m.id) && isStandIn(m)), ask = (title: string, text: string, ...boxes: string[]) => `<div class="ask"><p><b>${title}</b></p><p>${text}</p><p>${boxes.map(tick).join('')}</p></div>`, out: string[] = [];
  if (open.length) out.push(ask('Products still to be chosen', `Drawn so far with a stand-in, not a product you can buy: ${e(listed(open.map(m => m.name)))}. Its look and price can still change.`, 'Please suggest some', 'I will choose myself'));
  const picks = openPicks(job); if (picks.length) out.push(ask('Tile you named', `You named ${e(listed(picks))}. We have not settled which tile that is, or whether it is in this design.`, 'The design is right without it', 'I would like it in the design'));
  const proof = proofAsks(job); if (proof) out.push(ask(...proof));
  if (job.surfaces.some(s => s.wet) && !schedule(job).some(r => !r.hidden)) out.push(ask(glassToClient(job).length ? 'Shower head and valve' : 'Shower head, valve and glass', 'None are chosen in this design, and none are in it.', 'I have my own', 'Please suggest some'));
  out.push(ask('Samples', 'Screens and paper change colors. Hold the real tile and grout in the light of your room before you say yes.', 'I have seen them', 'I want to see them first'));
  if (!job.plan?.start) out.push('<div class="ask"><p><b>When may the work start?</b></p><p>Not before <span class="write" style="min-width:45mm"></span> &nbsp; Days that do not suit us <span class="write" style="min-width:45mm"></span></p></div>');
  return out;
}

/** The paper for the client to answer at home. `job` has the pictures that go on it. */
export function forApprovalHtml(job: Job, day: string, list: Sheet[] = sheets(job)): string {
  const { offer } = job, p = showsPrice(job) ? priceOf(job) : null, cash = (n: number) => e(money(n, job.currency)), code = versionOf(job), [from, ...address] = offer.from.trim().split('\n'), design = openName(job), holds = askedPrice(job) !== null && until(day, offer.validDays);
  const pictures = job.pictures.filter(x => isCurrent(job, x)), [first, ...others] = pictures, whole = askedPrice(job) !== null, days = daysToClient(job), planned = days !== null, fixtures = schedule(job).filter(r => !r.hidden), glass = glassToClient(job), look = presentationParts(job, list);
  const when = days !== null ? e(days) : 'Still to be planned. You will hear the days before the work starts';
  const ours = [
    ...tapeFirst(job) || !job.site.sizes.length ? ['The room is still to be measured for the last time. Sizes and cuts can change a little.'] : [],
    ...!p ? ['The price. It follows.'] : !whole ? ['The price is not complete yet. You will get the full price before you are asked to agree to it.'] : [], ...!planned ? ['The working days.'] : [], ...look.missing.length ? [`The drawing of: ${e(listed(look.missing))}.`] : []];
  const paragraphs = (title: string, text: string) => text.trim() ? `<h2>${title}</h2><p class="lines">${e(text.trim())}</p>` : '';
  return page(`${job.name}: for your approval`, `${STYLE}${LOOK}<div class="head"><div class="who">${e(from ? [from, ...address].join('\n') : 'For your approval')}</div><div class="when">${from ? '<b>For your approval</b><br>' : ''}${e(day)}<br>Version <span class="code">${code}</span></div></div>
<h1>${e(job.name)}</h1>${job.client ? `<p>For ${e(job.client)}</p>` : ''}${design ? `<p>This is design ${design.letter}, ${e(design.name)}.</p>` : ''}${offer.intro.trim() ? `<p class="lines">${e(offer.intro.trim())}</p>` : ''}
<div class="short">${p ? `<p class="sum">${cash(p.total)}</p><p>${!whole ? 'So far: the price is not complete yet, see under Price.' : p.tax ? 'With tax.' : 'In all.'}${offer.materials ? '' : ' For the work only: tile and materials are not in it.'}${whole && p.deposit ? ` ${cash(p.deposit)} of it when the work is agreed.` : ''}</p>` : '<p><b>Price:</b> not on this paper. It follows.</p>'}<p><b>Work:</b> ${when}.</p><p><b>What we ask of you:</b> look through it, tick the boxes, and answer on the last page.</p></div>
${first ? `<figure><img class="main" src="${first.jpeg}" alt="${e(first.name)}"><figcaption>${e(first.name)}. A picture made by computer, not a photo.</figcaption></figure>` : ''}
${others.length ? `<h2 class="new">More pictures</h2><div class="more">${others.slice(0, 4).map(x => `<figure><img src="${x.jpeg}" alt="${e(x.name)}"><figcaption>${e(x.name)}</figcaption></figure>`).join('')}</div>${look.note}` : ''}
<h2 class="new">What goes where</h2>${places(job, list)}${others.length ? '' : look.note}
${proofSection(job)}
${fixtures.length || glass.length ? `<h2>Fixtures and glass</h2><table>${fixtures.map(r => `<tr><td>${e(r.slot)}</td><td>${e(r.part.name)}<br><span class="soft">${e([r.part.maker, r.part.sku && `item ${r.part.sku}`, r.finish].filter(Boolean).join(', '))}</span></td></tr>`).join('')}${glass.map(g => `<tr><td>${e(g.place)}</td><td>${e(g.what)}</td></tr>`).join('')}</table>` : ''}
<h2>Price</h2>${p ? `${priceWords(job, p)}${offer.materials ? '' : '<p><b>This price is for the work only.</b> Tile, grout and other materials are not in it.</p>'}${whole && p.deposit ? `<p>To pay when the work is agreed: <b>${cash(p.deposit)}</b> (${offer.depositPercent}% of the total).</p>` : ''}${holds ? `<p>This price is good until ${e(holds)}.</p>` : ''}${p.options.length ? `<h3>You can add. Tick what you want</h3><table>${p.options.map(o => `<tr><td>${BOX}${e(o.text)}${o.detail ? `, ${e(o.detail)}` : ''}</td><td class="n">+ ${cash(o.amount)}</td></tr>`).join('')}</table><p class="soft">These are not in the total above.</p>` : ''}` : '<p>There is no price on this paper. It follows, and a yes to the design is not a yes to a price you have not seen.</p>'}
${offer.excludes.trim() ? paragraphs('Not included', offer.excludes) : '<h2>Not included</h2><p>Nothing is listed here yet. If you are not sure about something, such as plumbing, painting or taking out the old tile, ask before you say yes.</p>'}
${paragraphs('Conditions', offer.terms)}
<h2>Please decide</h2>${questions(job).join('')}
${ours.length ? `<h2>Still open on our side</h2><ul>${ours.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
<div class="answer"><h2>Your answer</h2><p><b>${e(job.name)}</b>, version <span class="code">${code}</span>, ${e(day)}</p><p>Fill in this page and give it back${from ? ` to ${e(from)}` : ''}, or send a photo of it. A text or an email is fine too. Please name the version, so that we both mean the same design: “Yes to version <span class="code">${code}</span>.”</p>
<p class="say">${BOX}<b>Yes.</b> I approve the design${whole ? ` and the price of ${cash(p!.total)}` : ''} as shown on these pages${p?.options.length ? ', with the extras I ticked' : ''}.${whole ? '' : ' The price is not part of this yes.'}</p>
<p class="say">${BOX}<b>I would like to change:</b></p>${'<div class="rule"></div>'.repeat(6)}
<div class="fill" style="margin-top:8mm">${['Name', 'Signature', 'Date'].map(w => `<span>${w}</span><div class="rule"></div>`).join('')}</div>
<p class="soft" style="margin-top:6mm">A change after your yes can change the price and the days.</p></div>`);
}
