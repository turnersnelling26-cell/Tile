// The client presentation: pictures, each surface in its own colors, materials, a price if wanted, and room to approve. No cut lists.
// Made from the job alone, like the job package; the day it was made is handed in.
import { motifFills } from '../core/motifs.ts';
import { beforeOf } from '../core/before.ts';
import { capsOn } from '../core/caps.ts';
import { bounds } from '../core/geometry.ts';
import { artOf, drawn, printsOn } from '../core/prints.ts';
import { NOT_STONE, printedOn } from '../core/printed.ts';
import { cutFrom, isTile, type Job, type Material, type Picture, type Surface } from '../core/job.ts';
import { otherPictures } from '../core/choices.ts';
import { schedule } from '../core/fixtures.ts';
import { glassToClient } from '../core/glassOrder.ts';
import { STAGING } from '../core/things.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { sceneMark } from '../core/marks.ts';
import { priceOf, type Price } from '../core/price.ts';
import { faceWords } from '../core/tileShape.ts';
import { castHex, glazeStep, isGlaze } from '../view/slab.ts';
import { formatLength } from '../core/units.ts';
import { KIND_WORDS, money } from '../core/words.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { shapePath } from '../install/drawn.ts';
import { agreedHtml } from '../install/record.ts';
import { escape as e, fixed, path } from '../make/cutfile.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';

/** A color made lighter or darker, by a share of the way to white or black. */
export function shade(color: string, by: number): string {
  const to = by > 0 ? 255 : 0;
  return '#' + [1, 3, 5].map(i => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (to - v) * Math.min(1, Math.abs(by))).toString(16).padStart(2, '0'); }).join('');
}
/** The room for a drawing on a page (mm). */
const COLOR_ROOM: [number, number] = [245, 118];
const STEPS = 5; // shades a tile can have, so tiles of one shade can share a path
const shadeOf = (tile: string): number => { let h = 7; for (let i = 0; i < tile.length; i++) h = Math.imul(h ^ tile.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 0; };

const reach = (surface: Surface, layout: SurfaceLayout) => bounds([surface.outline, ...layout.layers.flatMap(l => l.pieces.map(p => p.shape.outer))]);
const colorScale = (job: Job, surface: Surface, layout: SurfaceLayout, room: [number, number] = COLOR_ROOM): number => { const b = reach(surface, layout); return scaleFrom(Math.max((b.x1 - b.x0) / room[0], (b.y1 - b.y0) / room[1]), job.units); };
/** The scale of that drawing in words. */
export const colorNote = (job: Job, surface: Surface, layout: SurfaceLayout, room?: [number, number]): string => scaleNote(colorScale(job, surface, layout, room), job.units);
/** The surface square on, in the colors of its materials. */
/** A photo of many megabytes would make the papers too large to send. */
const drawnSmall = (job: Job, layer: string): boolean => printsOn(job, layer).every(p => artOf(job, p).data.length < 3e6);
export function colorSvg(job: Job, surface: Surface, layout: SurfaceLayout, room: [number, number] = COLOR_ROOM): string {
  // Tile can run a little past the surface, over the edge of the next.
  const b = reach(surface, layout), w = b.x1 - b.x0, h = b.y1 - b.y0, k = colorScale(job, surface, layout, room), n = (v: number) => fixed(v), out: string[] = [];
  out.push(`<path fill="${surface.color}" d="${path(surface.outline)}"/>`);
  for (const { layer, pieces, grouted } of layout.layers) {
    out.push(`<path fill="${job.materials.find(m => m.id === layer.grout)!.color}" fill-rule="evenodd" d="${grouted.map(shapePath).join('')}"/>`);
    for (const [m, own] of Map.groupBy(pieces, p => p.material)) for (const [step, same] of Map.groupBy(own, p => isGlaze(m) ? glazeStep(p.tile) : shadeOf(p.tile) % STEPS))
      out.push(`<path fill="${isGlaze(m) ? castHex(m, step) : shade(m.color, (step / (STEPS - 1) - 0.5) * m.variation / 100)}" fill-rule="evenodd" d="${same.map(p => shapePath(p.shape)).join('')}"/>`);
    for (const [m, own] of Map.groupBy(pieces, p => p.material)) for (const [color, on] of motifFills(m, own) ?? []) out.push(`<path fill="${color}" fill-rule="evenodd" d="${on.map(shapePath).join('')}"/>`);
    if (job.prints && drawnSmall(job, layer.id)) out.push(drawn(job, layer.id, `color-${surface.id}`));
  }
  for (const c of capsOn(job, surface)) out.push(`<path fill="${c.color}" fill-rule="evenodd" stroke="#777" stroke-width="${n(0.15 * k)}" d="${c.shapes.map(shapePath).join('')}"/>`);
  for (const o of surface.openings) out.push(`<path fill="#fff" stroke="#777" stroke-width="${n(0.25 * k)}" d="${path(o.outline)}"/>`);
  out.push(`<path fill="none" stroke="#555" stroke-width="${n(0.35 * k)}" d="${path(surface.outline)}"/>`);
  const pad = 0.5 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" role="img" aria-label="${e(surface.name)}" width="${n(w / k + 1)}mm" height="${n(h / k + 1)}mm" viewBox="${n(b.x0 - pad)} ${n(-b.y1 - pad)} ${n(w + 2 * pad)} ${n(h + 2 * pad)}">${out.join('')}</svg>`;
}

/** Whether the design still looks as it did when the picture was made. */
export const isCurrent = (job: Job, p: Picture, now = sceneMark(job)): boolean => p.made === now;

/** With how it was beside it, when the picture was made from where the room was filmed. Both are cut to the same upright shape round their middle. */
export const figure = (p: Picture, current: boolean, other?: string, before: string | null = null) => `<figure${before ? ' class="pair"' : ''}>${before ? `<div><div><img src="${before}" alt="Before"><b>Before</b></div><div><img src="${p.jpeg}" alt="${e(p.name)}"><b>After, as designed</b></div></div>` : `<img src="${p.jpeg}" alt="${e(p.name)}">`}<figcaption>${before ? 'The room as it was filmed, and the new design from the same place' : e(p.name)}${other ? `, design ${e(other)}` : current ? '' : ' <span class="bad">Made before the last change of the design.</span>'}</figcaption></figure>`;
const STYLE = `<style>figure { margin: 0 0 4mm; break-inside: avoid } figure img { display: block; max-width: 100%; max-height: 150mm; margin: 0 auto } figure.pair > div { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; max-width: 172mm; margin: 0 auto } figure.pair img { width: 100%; height: 146mm; object-fit: cover } figure.pair b { display: block; margin-top: 1mm } figcaption { text-align: center; color: #5d676b; margin-top: 1.5mm } .swatch { display: inline-block; width: 9mm; height: 9mm; border: 1px solid #c9cfd0; vertical-align: middle; margin-right: 2mm; -webkit-print-color-adjust: exact; print-color-adjust: exact } .cover { font-size: 12pt } .intro { white-space: pre-line } table.price { max-width: 130mm }</style>`;

function materialRow(job: Job, m: Material, where: string[]): string {
  const len = (v: number) => formatLength(v, job.units), size = m.shape === 'none' ? KIND_WORDS[m.type] : faceWords(m, len);
  return `<tr><td><span class="swatch" style="background:${m.color}"></span>${e(m.name)}${m.maker ? `<br><span class="soft">${e(m.maker)}</span>` : ''}${m.verified ? '' : '<br><span class="bad">Stand-in: the real product is still to be confirmed</span>'}</td><td>${size}</td><td>${isTile(m) ? m.finish : ''}</td><td>${where.map(e).join('<br>')}</td></tr>`;
}

/** The price as the client sees it: every line or only the total, tax, and what is still open. */
export function priceTable(job: Job, p: Price): string {
  if (!p.total && !p.lines.some(l => l.amount)) return '<p data-no-price=""><b>The price follows.</b> Nothing has a price yet, so this paper shows the work alone.</p>'; // a total of 0 over a line to sign would be an offer to work for nothing
  const amount = (n: number) => e(n < 0 ? `−${money(-n, job.currency)}` : money(n, job.currency)), row = (text: string, n: number, detail = '') => `<tr><td>${e(text)}${detail ? `<br><span class="soft">${e(detail)}</span>` : ''}</td><td class="n">${amount(n)}</td></tr>`, { itemized, taxPercent, taxOn } = job.offer;
  const lines = itemized ? p.lines.map(l => row(l.text, l.amount, l.detail)) : [], tax = p.tax ? [...itemized ? [] : [row('Work and materials', p.subtotal)], row(`Tax, ${taxPercent}%${taxOn === 'materials' ? ' on materials' : ''}`, p.tax)] : [];
  return `<table class="price">${[...lines, ...tax].join('')}<tr><th>Total</th><th class="n">${amount(p.total)}</th></tr></table>${p.missing.length ? `<p class="bad">Not in this price yet: ${e(p.missing.join(', '))}.</p>` : ''}${p.gaps.length ? '<p class="bad">Some materials are still to be chosen or counted, so this price will change.</p>' : ''}`;
}

/** The pictures of a job, those that show the design as it is now first, and those of another design last. */
export function picturesOf(job: Job): { picture: Picture; current: boolean; /** The design it shows, when that is not the open one. */ other?: string }[] {
  const now = sceneMark(job), other = otherPictures(job), strange = (p: Picture) => Number(!isCurrent(job, p, now) && other.has(p.made));
  return job.pictures.toSorted((a, b) => strange(a) - strange(b)).map(p => ({ picture: p, current: isCurrent(job, p, now), ...isCurrent(job, p, now) ? {} : { other: other.get(p.made) } }));
}
/** What the presentation is made of; the complete book takes its pictures and drawings. No price is in it. */
export function presentationParts(job: Job, list: Sheet[] = sheets(job)) {
  const [first, ...others] = picturesOf(job).map(({ picture: p, current, other }) => figure(p, current, other, beforeOf(job, p)));
  const shown = list.filter(s => s.layout), layers = job.layers.filter(l => list.some(s => s.surface.id === l.surface)), len = (v: number) => formatLength(v, job.units);
  const used = new Map<Material, Set<string>>();
  for (const l of layers) for (const id of [...cutFrom(l), l.grout]) {
    const m = job.materials.find(x => x.id === id)!;
    used.set(m, (used.get(m) ?? new Set()).add(`${list.find(s => s.surface.id === l.surface)!.surface.name}, ${l.name}`));
  }
  const drawings = shown.map(({ surface: s, layout }) => {
    const b = bounds([s.outline]), on = layers.filter(l => l.surface === s.id);
    return `<section data-surface="${e(s.id)}"><h2>${e(s.name)}</h2><p class="soft">${len(b.x1 - b.x0)} × ${len(b.y1 - b.y0)} overall</p>${colorSvg(job, s, layout!)}${colorNote(job, s, layout!)}<p>${on.map(l => `${e(l.name)}: ${e(cutFrom(l).map(id => job.materials.find(m => m.id === id)!.name).join(', '))}${printedOn(job, l.id) ? `. <b>${NOT_STONE}</b>` : ''}`).join('<br>')}</p></section>`;
  });
  const note = `<p class="soft">Pictures and drawings are our own likeness of each material, made by computer and not the maker’s pictures, and screens and paper change colors. Real tile and stone differ from piece to piece. Judge color, finish and grout from real samples in the light of the room.${job.pictures.length && (job.room?.furnished || job.things.some(t => STAGING.has(t.kind))) ? ' Furniture, mirrors, towels, plants and the like in the pictures only show the room: they are not part of the work or the price.' : ''}${job.pictures.length && job.surfaces.some(s => s.outdoors) ? ' House, garden and planting in the pictures are drawn by the app and are not your own: they are not part of the work or the price.' : ''}</p>`;
  const materials = `<section><h2>Materials</h2><table><tr><th>Material</th><th>Size</th><th>Finish</th><th>Where</th></tr>${[...used].sort(([a], [b]) => Number(isTile(b)) - Number(isTile(a))).map(([m, where]) => materialRow(job, m, [...where])).join('')}</table>
${note}</section>`;
  const chosen = schedule(job).filter(r => !r.hidden), made = glassToClient(job), fixtures = chosen.length || made.length ? `<section style="break-before: auto"><h2>Fixtures and glass</h2><table data-fixtures=""><tr><th>Place</th><th>Product</th><th>Finish</th></tr>${chosen.map(r => `<tr><td>${e(r.slot)}</td><td>${e(r.part.name)}<br><span class="soft">${e([r.part.maker, r.part.sku && `item ${r.part.sku}`].filter(Boolean).join(', '))}</span></td><td>${e(r.finish)}</td></tr>`).join('')}${made.map(g => `<tr><td>${e(g.place)}</td><td colspan="2">${e(g.what)}</td></tr>`).join('')}</table></section>` : '';
  return { style: STYLE, note, first, others, shown, drawings, materials, fixtures, missing: list.filter(s => !s.layout).map(s => s.surface.name) };
}
export function presentationHtml(job: Job, day: string, list: Sheet[] = sheets(job)): string {
  const { first, others, shown, drawings, materials, fixtures, missing } = presentationParts(job, list);
  const front = `${STYLE}<h1>${e(job.name)}</h1><div class="cover"><p>${job.client ? `For ${e(job.client)}. ` : ''}${e(day)}.</p>${job.offer.intro ? `<p class="intro">${e(job.offer.intro)}</p>` : ''}</div>${first ?? ''}`;
  const p = job.offer.showPrice ? priceOf(job) : null, price = p ? `<h2>Price</h2>${priceTable(job, p)}` : '';
  const agreed = agreedHtml(job), line = '<span class="write" style="min-width:55mm"></span>';
  const end = `<section>${price}<h2>Approval</h2>${agreed}<p>I approve the design${p ? ' and the price' : ''} as shown here, for: ${e(shown.map(s => s.surface.name).join(', '))}.</p><p style="margin-top:9mm">Name ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p></section>`;
  return page(`${job.name}: presentation`, [front, ...(missing.length ? [`<p class="bad">Not shown yet: ${e(missing.join(', '))}.</p>`] : []), ...(others.length ? [`<section>${others.join('')}</section>`] : []), ...drawings.length ? [`<div class="faces"${first ? ' style="break-before: page"' : ''}>${drawings.join('\n')}</div>`] : [], materials, ...fixtures ? [fixtures] : [], end].join('\n'));
}
