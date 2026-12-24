// The job package: one page to print or save, with everything the installer and the buyer need. Made from the job alone, so it
// always agrees with the drawings; the day it was made is handed in.
import { narrowPieces, openProblems, suitability } from '../core/checks.ts';
import { cutFrom, inlayOf, type Job, type Material, type Surface } from '../core/job.ts';
import { inlayOutline } from '../core/inlay.ts';
import { area, bounds } from '../core/geometry.ts';
import { layoutSurface, type SurfaceLayout } from '../core/layout.ts';
import { crossed, tileable } from '../core/surface.ts';
import { jobTakeoff } from '../core/takeoff.ts';
import { formatArea, formatLength } from '../core/units.ts';
import { money, perWords, plural } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import { SAME, surfaceCuts, type SurfaceCuts, type TileCut } from '../make/cutlist.ts';
import { letterOf } from '../make/nest.ts';
import { placed, setOut, siteChecks, type Mark } from './setout.ts';
import { cutSvg, short, surfaceSvg, unlabelled } from './sheet.ts';

export type Sheet = { surface: Surface; /** Its place in the job, from 1. */ number: number; layout: SurfaceLayout | null; cuts: SurfaceCuts; problems: string[] };

/** The warnings about materials, with those that say the same put together. */
const suits = (job: Job, id: string): string[] => [...Map.groupBy(suitability(job, id), s => s.text.replace(s.material.name, '{}'))].map(([text, same]) =>
  same.length === 1 ? same[0].text : (same[0].unsuitable ? text.replace('{} is', '{} are') : text.replace('{} suits', '{} suit').replace('its data sheet', 'their data sheets')).replace('{}', () => same.map(s => s.material.name).join(', ')));

/** Every surface with something laid on it. */
export function sheets(job: Job): Sheet[] {
  return job.surfaces.flatMap((surface, i): Sheet[] => {
    if (!job.layers.some(l => l.surface === surface.id)) return [];
    let layout: SurfaceLayout | null = null, error = '';
    if (crossed(job, surface)) error = 'An outline crosses itself, so this surface could not be laid out.';
    else try { layout = layoutSurface(job, surface.id); } catch (x) { error = (x as Error).message; }
    const problems = [...(error ? [error] : []), ...openProblems(job, surface, layout, layout ? narrowPieces(job, layout) : []), ...suits(job, surface.id)];
    return [{ surface, number: i + 1, layout, problems, cuts: layout ? surfaceCuts(job, surface, layout) : { cuts: [], whole: new Map() } }];
  });
}

const STYLE = `@page { size: landscape; margin: 10mm } * { box-sizing: border-box } body { font: 10.5pt/1.4 "Segoe UI", Arial, sans-serif; color: #1d2224; max-width: 257mm; margin: 0 auto; padding: 4mm 0; background: #fff }
h1 { font-size: 20pt; margin: 0 0 2mm } h2 { font-size: 15pt; margin: 0 0 1mm } h3 { font-size: 11pt; margin: 5mm 0 1.5mm; break-after: avoid } p { margin: 0 0 2mm } .soft { color: #5d676b } .bad { color: #a3341f }
section { break-before: page; border-top: 1px solid #d5dadb; padding-top: 5mm; margin-top: 8mm } @media screen { body { padding: 4mm 6mm } } @media print { section { border: 0; padding: 0; margin: 0 } body { padding: 0 } }
table { border-collapse: collapse; width: 100%; font-size: 9.5pt } th, td { text-align: left; vertical-align: top; padding: 1mm 2mm 1mm 0; border-bottom: 1px solid #d5dadb } th { font-weight: 600 } tr { break-inside: avoid } .n { text-align: right; white-space: nowrap }
.write { border-bottom: 1px solid #1d2224; display: inline-block; min-width: 24mm; height: 5mm } ol, ul { margin: 0 0 2mm; padding-left: 6mm } li { margin-bottom: 1mm; break-inside: avoid } svg.surface { display: block; max-width: 100%; height: auto }
.columns { display: grid; grid-template-columns: 1fr 1fr; gap: 0 10mm; align-items: start } .cuts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm } .cut { border: 1px solid #c9cfd0; border-radius: 1mm; padding: 1.5mm; break-inside: avoid; font-size: 8.5pt } .cut svg { display: block; margin: 0 auto; max-width: 100% } .cut b { font-size: 12pt }
.labels { display: flex; flex-wrap: wrap } .label { width: 50mm; height: 25mm; border: 1px dashed #aaa; padding: 2mm; font-size: 8pt; line-height: 1.25; overflow: hidden; break-inside: avoid } .label b { font-size: 17pt; line-height: 1.1 }`;
const page = (title: string, body: string) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${e(title)}</title><style>${STYLE}</style></head><body>\n${body}\n</body></html>\n`;

const KINDS = { straight: 'Straight cut', angled: 'Angled cut', notch: 'Notch', hole: 'Hole', shaped: 'Shaped: use the full-size template' };
const sizeOf = (m: Material, job: Job) => m.shape === 'hexagon' ? `${formatLength(m.size[0], job.units)} hexagon` : `${formatLength(m.size[0], job.units)} × ${formatLength(m.size[1], job.units)}`;
const INSIDE = 'Sizes are to the bare surface. Where two tiled surfaces meet in an inside corner, the cuts do not yet allow for the thickness of the tile and mortar on the other one: measure those tiles in place before cutting them.';
const blank = '<span class="write"></span>';

function cutCard(c: TileCut, job: Job): string {
  const u = job.units, small = unlabelled(c), holes = c.shape.holes.map(h => { const b = bounds([h]); return `Hole ${short(b.x1 - b.x0, u)} × ${short(b.y1 - b.y0, u)}, ${short(b.x0, u)} from the left and ${short(b.y0, u)} from the bottom of the tile.`; });
  const notes = [...holes, ...(small.length ? [`Short ${small.length === 1 ? 'side' : 'sides'} not marked: ${small.map(d => short(d, u)).join(', ')}.`] : [])];
  return `<div class="cut">${cutSvg(c, u)}<b>${c.number}</b> &nbsp;cut ${c.pieces.length}<br>${KINDS[c.kind]}, ${short(c.size[0], u)} × ${short(c.size[1], u)}<br><span class="soft">${e(c.material.name)}</span>${notes.map(t => `<br>${e(t)}`).join('')}${c.narrow ? '<br><span class="bad">Has a very narrow part</span>' : ''}</div>`;
}

const markWords = (m: Mark, job: Job) => m.distance < 0.5 ? `corner ${m.from}` : `${short(m.distance, job.units)} ${job.units} from corner ${m.from} towards corner ${m.towards}`;

/** What to do on site, in an order to start from. Every number comes from the job; nothing here is a rule of the trade. */
function steps(job: Job, { surface, layout }: Sheet): string[] {
  if (!layout) return [];
  const len = (mm: number) => `${short(mm, job.units)} ${job.units}`, wall = Math.abs(surface.place.tiltDeg) >= 45, out = ['Measure the surface and fill in the sizes on this sheet. If one is off, correct it in the job and print again: the cuts change with it.'];
  if (surface.wet) out.push('This surface gets wet. Its waterproofing has to be in place before any tile; this package does not plan it.');
  for (const l of layout.layers) if (l.layer.type === 'field') {
    const s = setOut(surface, l);
    if (!s) continue;
    if (!s.at) { out.push(`${l.layer.name}: every tile loses its corners here, so there are no lines to snap. Lay it by the sizes of the cuts.`); continue; }
    const hex = s.first.whole.length === 6, turned = l.layer.rotationDeg % 90 !== 0, names = turned ? ['one', 'the other'] : wall ? ['the level line', 'the upright line'] : ['the line across the sheet', 'the line up the sheet'];
    const lines = s.lines.map((g, i) => g ? `${names[i]} from ${markWords(g.a, job)}, to ${markWords(g.b, job)}` : `${names[i]} is the edge of the surface`);
    out.push(`${l.layer.name}: snap the red lines: ${lines.join('; ')}.`,
      `${l.layer.name}: lay the tile outlined in red first, ${hex ? 'with its middle' : `with ${s.lowerLeft ? 'its lower left' : 'the marked'} corner`} where the lines cross.${s.lowest && l.pieces.some(p => p.cut && bounds([p.whole]).y0 < bounds([s.first.whole]).y0 - 1) ? ' It is in the lowest row of whole tiles; the cut tiles below that row can follow.' : ''}`);
  }
  for (const { layer, pieces } of layout.layers) if (inlayOf(layer) && pieces.length) out.push(`${layer.name}: lay all ${pieces.length} pieces out dry on map ${letterOf(job, layer)} before setting any. The full-size map is under Cutting.`);
  for (const { layer } of layout.layers) {
    const g = job.materials.find(m => m.id === layer.grout)!;
    out.push(`${layer.name}: ${len(layer.joint)} joints, ${g.name}.${layer.edgeJoint && layer.type === 'field' ? ` Leave ${len(layer.edgeJoint)} open at the edges of the surface and around openings, for sealant or trim.` : ''}`);
  }
  return out;
}

function surfaceSection(job: Job, sheet: Sheet): string {
  const { surface: s, number, layout, cuts, problems } = sheet, u = job.units, len = (mm: number) => formatLength(mm, u);
  const spot = (what: string, r: Parameters<typeof placed>[1], write = true) => { const p = placed(s, r); return `<tr><td>${e(what)}</td><td class="n">${p.left === null ? 'at the edge' : short(p.left, u)}</td><td class="n">${p.bottom === null ? 'at the edge' : short(p.bottom, u)}</td><td class="n">${short(p.width, u)} × ${short(p.height, u)}</td><td>${write ? blank : ''}</td></tr>`; };
  const areas = (layout?.layers ?? []).flatMap(({ layer: l, pieces }) => l.type === 'inlay' && pieces.length ? [spot(`${l.name} (map ${letterOf(job, l)})`, inlayOutline(l), false)] : l.type === 'field' && l.region ? [spot(l.name, l.region, false)] : []);
  const bands = (layout?.layers ?? []).flatMap(({ layer: l }) => l.type === 'border' ? [`${l.name}${inlayOf(l) ? ` (map ${letterOf(job, l)})` : ''}: a band ${len(l.width)} wide, ${l.inset ? `${len(l.inset)} inside` : 'just inside'} ${l.region ? 'an outline of its own' : 'the edge of the surface'}.`] : []);
  const places = [...s.openings.map(o => spot(o.name, o.outline)), ...areas];
  const cut = cuts.cuts.reduce((n, c) => n + c.pieces.length, 0);
  return `<section data-surface="${e(s.id)}"><h2>${number}. ${e(s.name)}</h2>
<p class="soft">${layout ? `${formatArea(layout.net, u)} to tile. ` : ''}Seen from ${Math.abs(s.place.tiltDeg) < 45 ? 'above' : 'the front'}. Sizes in ${u === 'in' ? 'inches, to the nearest 1/32' : 'millimetres, to the nearest 0.1'}. Not drawn to a set scale: go by the numbers.</p>
${problems.length ? `<ul class="bad">${problems.map(p => `<li>${e(p)}</li>`).join('')}</ul>` : ''}
${layout ? surfaceSvg(job, s, layout, cuts) : ''}
<p class="soft">Yellow: cut tiles, with the number of the cut. Pink: cuts with a very narrow part. Red dashes: layout lines. Red outline: the first tile. Numbers in circles: corners.</p>
<div class="columns"><div><h3>Check on site first</h3><table><tr><th>Size</th><th class="n">In the drawing</th><th>Measured</th></tr>${siteChecks(s).map(c => `<tr><td>${c.what}</td><td class="n">${short(c.size, u)}</td><td>${blank}</td></tr>`).join('')}</table>
${places.length ? `<h3>Places</h3><table><tr><th></th><th class="n">From the left</th><th class="n">From the bottom</th><th class="n">Size</th><th>Measured</th></tr>${places.join('')}</table>` : ''}${bands.map(b => `<p>${e(b)}</p>`).join('')}</div>
<div><h3>Setting out, in an order to start from</h3><ol>${steps(job, sheet).map(t => `<li>${e(t)}</li>`).join('')}</ol></div></div>
${cuts.cuts.length ? `<h3>Cuts: ${plural(cut, 'piece')} in ${plural(cuts.cuts.length, 'kind')}</h3><p class="soft">Face up, on the outline of the whole tile. Some are used turned round. Cuts that differ by less than ${u === 'in' ? 'about 1/64 in' : `${SAME} mm`} share a number. ${INSIDE} Whole tiles: ${[...cuts.whole].map(([l, n]) => `${e(l.name)} ${n}`).join(', ')}.</p><div class="cuts">${cuts.cuts.map(c => cutCard(c, job)).join('')}</div>` : ''}</section>`;
}

function buying(job: Job): string {
  const { items, total, unpriced } = jobTakeoff(job);
  const rows = items.map(({ material: m, unit, need, packs, cost }) => `<tr><td>${e(m.name)}${m.maker ? `, ${e(m.maker)}` : ''}${unit === 'area' ? ' (for inlay)' : ''}</td><td class="n">${unit === 'litres' ? `${need.toFixed(2)} litres` : unit === 'area' ? formatArea(need, job.units) : plural(need, 'tile')}</td><td class="n">${packs === null ? '' : plural(packs, m.pack.kind)}</td><td class="n">${m.price ? `${e(money(m.price.amount, job.currency))} per ${perWords(m)}` : ''}</td><td class="n">${cost === null ? '' : e(money(cost, job.currency))}</td></tr>`);
  return `<h3>To buy, with ${job.rules.wastePercent}% waste</h3><table><tr><th>Material</th><th class="n">Amount</th><th class="n">Buy</th><th class="n">Price</th><th class="n">Cost</th></tr>${rows.join('')}<tr><th colspan="4">${unpriced ? `Total so far, without ${plural(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no cost` : 'Total'}</th><th class="n">${e(money(total, job.currency))}</th></tr></table>`;
}

/** Everything on paper. `day` is written on the front. */
export function packageHtml(job: Job, day: string, list = sheets(job)): string {
  const layers = job.layers.filter(l => list.some(s => s.surface.id === l.surface)), find = (id: string) => job.materials.find(m => m.id === id)!;
  const used = job.materials.filter(m => layers.some(l => l.grout === m.id || cutFrom(l).includes(m.id)));
  const troubled = list.filter(s => s.problems.length);
  const front = `<h1>${e(job.name)}</h1><p>${job.client ? `For ${e(job.client)}. ` : ''}Job package, ${e(day)}.</p>${job.notes ? `<p>${e(job.notes)}</p>` : ''}
<p class="bad">Unproven until checked on site: measure every surface before cutting, and cut one test tile of each kind.</p>
<div class="columns"><div><h3>Surfaces</h3><table><tr><th></th><th>Surface</th><th class="n">To tile</th><th class="n">Cut pieces</th></tr>${list.map(s => `<tr><td>${s.number}</td><td>${e(s.surface.name)}</td><td class="n">${s.layout ? formatArea(area(tileable(s.surface)), job.units) : ''}</td><td class="n">${s.cuts.cuts.reduce((n, c) => n + c.pieces.length, 0)}</td></tr>`).join('')}</table></div>
<div><h3>To settle before work starts</h3>${troubled.length ? `<ul>${troubled.map(s => `<li>${e(s.surface.name)}: ${plural(s.problems.length, 'point')}, listed on its sheet.</li>`).join('')}</ul>` : ''}<p>Not worked out in this package: mortar, movement joints, sealant, trim, waterproofing and the wall or floor behind the tile. The installer has to settle these, by the local code and the makers’ instructions.</p><p class="bad">${INSIDE}</p>
<h3>Agreed</h3><p>Client ${blank} &nbsp; Date ${blank}</p><p>Installer ${blank} &nbsp; Date ${blank}</p></div></div>`;
  const materials = `<section><h2>Materials</h2><table><tr><th>Material</th><th>Size</th><th class="n">Thickness</th><th>Checked against the real product</th></tr>${used.map(m => `<tr><td>${e(m.name)}${m.maker ? `, ${e(m.maker)}` : ''}</td><td>${m.type === 'grout' ? 'Grout' : sizeOf(m, job)}</td><td class="n">${m.type === 'grout' ? '' : formatLength(m.thickness, job.units)}</td><td>${m.verified ? `Yes: ${e(m.source)}` : `<span class="bad">No. ${m.type === 'grout' ? 'Check its data sheet before ordering.' : 'Measure it before ordering or cutting.'}</span>`}</td></tr>`).join('')}</table>
<h3>Where it goes</h3><table><tr><th>Surface</th><th>Layer</th><th>Tile</th><th class="n">Joint</th><th>Grout</th></tr>${layers.map(l => `<tr><td>${e(list.find(s => s.surface.id === l.surface)!.surface.name)}</td><td>${e(l.name)}</td><td>${inlayOf(l) ? `Inlay, map ${letterOf(job, l)}` : e(cutFrom(l).map(id => find(id).name).join(', '))}</td><td class="n">${formatLength(l.joint, job.units)}</td><td>${e(find(l.grout).name)}</td></tr>`).join('')}</table>${buying(job)}</section>`;
  return page(`${job.name}: job package`, [front, materials, ...list.map(s => surfaceSection(job, s))].join('\n'));
}

/** One label for every cut tile, to print, cut apart and stick on. */
export function labelsHtml(job: Job, list = sheets(job)): string {
  const labels = list.flatMap(s => s.cuts.cuts.flatMap(c => c.pieces.map((_, i) => `<div class="label"><b>${c.label}</b> &nbsp;${i + 1} of ${c.pieces.length}<br>${e(s.surface.name)}<br>${e(c.material.name)}<br>${short(c.size[0], job.units)} × ${short(c.size[1], job.units)} ${job.units}</div>`)));
  return page(`${job.name}: labels`, `<div class="labels">${labels.join('')}</div>`);
}
