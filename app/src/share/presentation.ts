// The client presentation: pictures, each surface in its own colors, materials, a price if wanted, and room to approve. No cut lists.
// Made from the job alone, like the job package; the day it was made is handed in.
import { bounds, type Ring } from '../core/geometry.ts';
import { cutFrom, isTile, type Job, type Material, type Picture, type Surface } from '../core/job.ts';
import type { SurfaceLayout } from '../core/layout.ts';
import { sceneMark } from '../core/marks.ts';
import { jobTakeoff } from '../core/takeoff.ts';
import { faceWords } from '../core/tileShape.ts';
import { formatLength } from '../core/units.ts';
import { KIND_WORDS, money } from '../core/words.ts';
import { page, sheets, type Sheet } from '../install/package.ts';
import { agreedHtml } from '../install/record.ts';
import { escape as e, fixed, path } from '../make/cutfile.ts';

/** A color made lighter or darker, by a share of the way to white or black. */
export function shade(color: string, by: number): string {
  const to = by > 0 ? 255 : 0;
  return '#' + [1, 3, 5].map(i => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (to - v) * Math.min(1, Math.abs(by))).toString(16).padStart(2, '0'); }).join('');
}
const STEPS = 5; // shades a tile can have, so tiles of one shade can share a path
const shadeOf = (tile: string): number => { let h = 7; for (let i = 0; i < tile.length; i++) h = Math.imul(h ^ tile.charCodeAt(i), 16777619); return (h ^ h >>> 13) >>> 0; };

/** The surface square on, in the colors of its materials. */
export function colorSvg(job: Job, surface: Surface, layout: SurfaceLayout, room: [number, number] = [245, 118]): string {
  // Tile can run a little past the surface, over the edge of the next.
  const b = bounds([surface.outline, ...layout.layers.flatMap(l => l.pieces.map(p => p.shape.outer))]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = Math.max(w / room[0], h / room[1]), n = (v: number) => fixed(v), out: string[] = [];
  const all = (p: { outer: Ring; holes: Ring[] }) => [p.outer, ...p.holes].map(r => path(r)).join('');
  out.push(`<path fill="${surface.color}" d="${path(surface.outline)}"/>`);
  for (const { layer, pieces, grouted } of layout.layers) {
    out.push(`<path fill="${job.materials.find(m => m.id === layer.grout)!.color}" fill-rule="evenodd" d="${grouted.map(all).join('')}"/>`);
    for (const [m, own] of Map.groupBy(pieces, p => p.material)) for (const [step, same] of Map.groupBy(own, p => shadeOf(p.tile) % STEPS))
      out.push(`<path fill="${shade(m.color, (step / (STEPS - 1) - 0.5) * m.variation / 100)}" fill-rule="evenodd" d="${same.map(p => all(p.shape)).join('')}"/>`);
  }
  for (const o of surface.openings) out.push(`<path fill="#fff" stroke="#777" stroke-width="${n(0.25 * k)}" d="${path(o.outline)}"/>`);
  out.push(`<path fill="none" stroke="#555" stroke-width="${n(0.35 * k)}" d="${path(surface.outline)}"/>`);
  const pad = 0.5 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" role="img" aria-label="${e(surface.name)}" width="${n(w / k + 1)}mm" height="${n(h / k + 1)}mm" viewBox="${n(b.x0 - pad)} ${n(-b.y1 - pad)} ${n(w + 2 * pad)} ${n(h + 2 * pad)}">${out.join('')}</svg>`;
}

export type PriceLine = { text: string; amount: number };
export type Price = { lines: PriceLine[]; total: number; /** Materials that have no cost yet, so the total leaves them out. */ missing: string[]; /** Other reasons why materials are not all counted. */ gaps: string[] };
/** The price for the client: materials from the buying list, with what the user adds, and the user's own lines. */
export function priceOf(job: Job): Price {
  const { offer } = job, lines: PriceLine[] = [], cents = (n: number) => Math.round(n * 100) / 100;
  let missing: string[] = [], gaps: string[] = [];
  if (offer.materials) {
    const t = jobTakeoff(job);
    lines.push({ text: 'Materials', amount: cents(t.total * (1 + offer.markupPercent / 100)) });
    missing = [...t.items.filter(i => i.cost === null).map(i => i.material.name), ...t.parts.filter(p => p.cost === null).map(p => p.part.name)];
    gaps = [...t.failed.map(f => `${f} could not be counted.`), ...t.gaps];
  }
  lines.push(...offer.lines.map(l => ({ text: l.text, amount: cents(l.amount) })));
  return { lines, total: cents(lines.reduce((s, l) => s + l.amount, 0)), missing, gaps };
}

/** Whether the design still looks as it did when the picture was made. */
export const isCurrent = (job: Job, p: Picture, now = sceneMark(job)): boolean => p.made === now;

const figure = (p: Picture, current: boolean) => `<figure><img src="${p.jpeg}" alt="${e(p.name)}"><figcaption>${e(p.name)}${current ? '' : ' <span class="bad">Made before the last change of the design.</span>'}</figcaption></figure>`;
const STYLE = `<style>figure { margin: 0 0 4mm; break-inside: avoid } figure img { display: block; max-width: 100%; max-height: 150mm; margin: 0 auto } figcaption { text-align: center; color: #5d676b; margin-top: 1.5mm } .swatch { display: inline-block; width: 9mm; height: 9mm; border: 1px solid #c9cfd0; vertical-align: middle; margin-right: 2mm; -webkit-print-color-adjust: exact; print-color-adjust: exact } .cover { font-size: 12pt } .intro { white-space: pre-line } table.price { max-width: 130mm }</style>`;

function materialRow(job: Job, m: Material, where: string[]): string {
  const len = (v: number) => formatLength(v, job.units), size = m.shape === 'none' ? KIND_WORDS[m.type] : faceWords(m, len);
  return `<tr><td><span class="swatch" style="background:${m.color}"></span>${e(m.name)}${m.maker ? `<br><span class="soft">${e(m.maker)}</span>` : ''}${m.verified ? '' : '<br><span class="bad">Stand-in: the real product is still to be confirmed</span>'}</td><td>${size}</td><td>${isTile(m) ? m.finish : ''}</td><td>${where.map(e).join('<br>')}</td></tr>`;
}

export function presentationHtml(job: Job, day: string, list: Sheet[] = sheets(job)): string {
  const now = sceneMark(job), [first, ...others] = job.pictures.map(p => figure(p, isCurrent(job, p, now)));
  const shown = list.filter(s => s.layout), layers = job.layers.filter(l => list.some(s => s.surface.id === l.surface)), len = (v: number) => formatLength(v, job.units);
  const used = new Map<Material, Set<string>>();
  for (const l of layers) for (const id of [...cutFrom(l), l.grout]) {
    const m = job.materials.find(x => x.id === id)!;
    used.set(m, (used.get(m) ?? new Set()).add(`${list.find(s => s.surface.id === l.surface)!.surface.name}, ${l.name}`));
  }
  const front = `${STYLE}<h1>${e(job.name)}</h1><div class="cover"><p>${job.client ? `For ${e(job.client)}. ` : ''}${e(day)}.</p>${job.offer.intro ? `<p class="intro">${e(job.offer.intro)}</p>` : ''}</div>${first ?? ''}`;
  const drawings = shown.map(({ surface: s, layout }, i) => {
    const b = bounds([s.outline]), on = layers.filter(l => l.surface === s.id);
    return `<section data-surface="${e(s.id)}"${i || first ? '' : ' style="break-before: avoid"'}><h2>${e(s.name)}</h2><p class="soft">${len(b.x1 - b.x0)} × ${len(b.y1 - b.y0)} overall</p>${colorSvg(job, s, layout!)}<p>${on.map(l => `${e(l.name)}: ${e(cutFrom(l).map(id => job.materials.find(m => m.id === id)!.name).join(', '))}`).join('<br>')}</p></section>`;
  });
  const materials = `<section><h2>Materials</h2><table><tr><th>Material</th><th>Size</th><th>Finish</th><th>Where</th></tr>${[...used].sort(([a], [b]) => Number(isTile(b)) - Number(isTile(a))).map(([m, where]) => materialRow(job, m, [...where])).join('')}</table>
<p class="soft">Pictures and drawings are made by computer from the colors entered for each material, and screens and paper change colors. Real tile and stone differ from piece to piece. Judge color, finish and grout from real samples in the light of the room.</p></section>`;
  const p = job.offer.showPrice ? priceOf(job) : null, amount = (n: number) => e(n < 0 ? `−${money(-n, job.currency)}` : money(n, job.currency));
  const price = p ? `<h2>Price</h2><table class="price">${p.lines.map(l => `<tr><td>${e(l.text)}</td><td class="n">${amount(l.amount)}</td></tr>`).join('')}<tr><th>Total</th><th class="n">${amount(p.total)}</th></tr></table>${p.missing.length ? `<p class="bad">Not in this price yet: ${e(p.missing.join(', '))}.</p>` : ''}${p.gaps.length ? '<p class="bad">Some materials are still to be chosen or counted, so this price will change.</p>' : ''}` : '';
  const agreed = agreedHtml(job), line = '<span class="write" style="min-width:55mm"></span>';
  const end = `<section>${price}<h2>Approval</h2>${agreed}<p>I approve the design${p ? ' and the price' : ''} as shown here, for: ${e(shown.map(s => s.surface.name).join(', '))}.</p><p style="margin-top:9mm">Name ${line} &nbsp; Signature ${line} &nbsp; Date <span class="write"></span></p></section>`;
  const missing = list.filter(s => !s.layout).map(s => s.surface.name);
  return page(`${job.name}: presentation`, [front, ...(missing.length ? [`<p class="bad">Not shown yet: ${e(missing.join(', '))}.</p>`] : []), ...(others.length ? [`<section>${others.join('')}</section>`] : []), ...drawings, materials, end].join('\n'));
}
