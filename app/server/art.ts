// Stone art for an LLM: the design library, designs drawn by rule for a surface, and drawings of its own, with what the shop rules say about them and where.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { ArtError, coversAll, drawingFits, fillOf, MADE_ART, madeArt, madeFits, madeKind, madeShelf, placeArt, shelfOf, SHELVES, spokenName, waysOf, type Place, type Shelf } from '../src/core/artShelf.ts';
import { CENTER_ART, centerFloor, layCenter } from '../src/core/centerArt.ts';
import { drainFloor, floorArt, FLOOR_SHOP } from '../src/core/floorArt.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { MAT } from '../src/core/inlay-engine.js';
import { designSize, readDesigns, type InlayDesign } from '../src/core/inlayDesign.ts';
import type { InlayLayer, Job, MosaicLayer, Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { readRatings, type AllRatings, type Rating } from '../src/core/ratings.ts';
import { formatLength, inches, MM_PER_IN } from '../src/core/units.ts';
import { plural } from '../src/core/words.ts';
import { lockNote } from '../src/install/lockPage.ts';

const BATCHES = new URL('../../inlay/designs/', import.meta.url);
type Kept = { design: InlayDesign; batch: string; rating: Rating | null };
let shelf: Kept[] | null = null;
/** The drawings of the inlay project with the ratings filed beside them; `mine` are those given in the app, which count before them. */
export function library(mine: AllRatings = {}): Kept[] {
  shelf ??= (existsSync(BATCHES) ? readdirSync(BATCHES).filter(n => /^batch-\d+$/.test(n)).sort().reverse() : []).flatMap(batch => {
    const at = new URL(`${batch}/`, BATCHES), filed = existsSync(new URL('ratings.json', at)) ? readRatings(readFileSync(new URL('ratings.json', at), 'utf8')).ratings : {};
    return readDesigns(readFileSync(new URL('candidates.json', at), 'utf8')).map(design => ({ design, batch, rating: filed[design.id] ?? null }));
  });
  return shelf.map(k => ({ ...k, rating: mine[k.batch]?.ratings[k.design.id] ?? k.rating }));
}

const inchesOf = ([w, h]: [number, number]) => `${+w.toFixed(1)} x ${+h.toFixed(1)} in`;
/** What there is to choose from, for a surface or in general. */
export function artList(job: Job, surface: Surface | null, find: string, kept: Kept[]): string {
  const word = find.trim().toLowerCase(), has = (...text: string[]) => !word || text.join(' ').toLowerCase().includes(word), lines: string[] = [], pan = surface && drainFloor(job, surface), room = surface && fillOf(surface, pan);
  if (pan) lines.push('Shower floors drawn for this pan and its drain:', ...floorArt(pan.size).filter(d => has(d.id, d.request ?? '')).map(d => `- ${d.id}: ${d.request}`), '');
  if (surface && centerFloor(job, surface)) lines.push('Shower floors drawn for the drain in the middle, laid on all four slopes at once:', ...CENTER_ART.filter(r => has(r.id, r.words)).map(r => `- ${r.id}: ${r.words}`), '');
  const made = MADE_ART.filter(g => has(g.id, g.name, g.words, madeKind(g), SHELVES[madeShelf(g)]) && (!room || madeFits(g, room) && (surface!.type === 'floor' ? g.suits.includes('floor') : g.suits.some(x => x !== 'floor'))));
  for (const [kind, of] of [['Pictures', made.filter(g => g.family === 'picture')], ['Geometric designs', made.filter(g => g.family !== 'picture')]] as const) if (of.length) lines.push(`${kind}, drawn by rule for the size you give${room ? ` (the whole of ${surface!.name}, ${inchesOf(room)}, when you give none)` : ''}:`, ...of.map(g => `- ${g.id} (${g.family === 'picture' ? SHELVES[g.shelf] : madeKind(g)}; for ${g.suits.join(', ')}; at least ${inchesOf(g.least)}${waysOf(g) > 1 ? `; way 1 to ${waysOf(g)}` : ''}): ${g.words}`), '');
  const drawn = kept.filter(k => k.rating?.verdict !== 'reject' && has(k.design.id, k.design.request ?? '', SHELVES[shelfOf(k.design.id)]) && (!room || drawingFits(k.design, room))), out = kept.filter(k => k.rating?.verdict === 'reject').length;
  for (const k of Object.keys(SHELVES) as Shelf[]) { const of = drawn.filter(x => shelfOf(x.design.id) === k); if (of.length) lines.push(`${SHELVES[k]}:`, ...of.map(({ design, rating }) => `- ${design.id}, ${inchesOf(designSize(design))}${rating ? `, the user said ${rating.verdict}` : ''}: ${design.request ?? spokenName(design.id)}`), ''); }
  if (out) lines.push(`${plural(out, 'design')} the user rejected ${out === 1 ? 'is' : 'are'} left out.`);
  return lines.length ? lines.join('\n') : 'Nothing matches. Try another word, or draw your own.';
}

export type ArtAsk = { surface: string; design?: string; draw?: Record<string, unknown>; width?: number; height?: number; at?: [number, number]; turned?: number; as?: 'inlay' | 'mosaic'; replace?: string; name?: string; grout?: string; way?: number; joint?: number; longest?: number; clear?: boolean };
/** Which of the ways a design can be drawn. */
function ways(a: ArtAsk): number {
  const one = MADE_ART.find(g => g.id === a.design)!, most = waysOf(one);
  if (a.way !== undefined && a.way > most) throw new ArtError(most > 1 ? `“${one.id}” is drawn ${most} ways, so “way” is 1 to ${most}.` : `“${one.id}” is drawn one way only: leave out “way”.`);
  return a.way ?? 1;
}
/** Places a design by name, or one that is drawn in the call. Lengths in mm. */
export function putArt(job: Job, a: ArtAsk, kept: Kept[]): { job: Job; layers: string[]; said: string[] } {
  const s = job.surfaces.find(x => x.id === a.surface);
  if (!s) throw new ArtError(`There is no surface “${a.surface}”. The surfaces are ${job.surfaces.map(x => x.id).join(', ')}.`);
  if (!a.design === !a.draw) throw new ArtError('Give either “design”, the id of one from the list, or “draw”, a drawing of your own.');
  const old = a.replace === undefined ? null : job.layers.find(l => l.id === a.replace && l.surface === s.id && (l.type === 'inlay' || l.type === 'mosaic'));
  if (old === undefined) throw new ArtError(`“${a.replace}” is not an inlay or mosaic on ${s.name}. ${job.layers.filter(l => l.surface === s.id && (l.type === 'inlay' || l.type === 'mosaic')).map(l => l.id).join(', ') || 'It has none'}.`);
  const rule = a.design && CENTER_ART.find(r => r.id === a.design);
  if (rule) {
    const faces = centerFloor(job, s), grout = a.grout ?? job.layers.find(l => l.surface === s.id)?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
    if (!faces) throw new ArtError(`“${rule.id}” needs a shower floor of four slopes round a drain in the middle, and ${s.name} is none.`);
    if (a.width !== undefined || a.height !== undefined || a.at || a.turned || a.replace || a.as === 'mosaic') throw new ArtError(`“${rule.id}” is drawn for the pan it lies in, one piece of stone for each shape: it takes no size, place, turn, “replace” or mosaic. It takes the place of what is there.`);
    if (job.materials.find(m => m.id === grout)?.type !== 'grout') throw new ArtError(a.grout ? `“${a.grout}” is not a grout of this job.` : 'The job has no grout yet. Add one first.');
    const { job: next, layers, gone } = layCenter(job, rule, faces, grout!);
    return { job: next, layers, said: gone.length ? [`Taken off the four slopes: ${[...new Set(gone)].join(', ')}. undo brings it back.`] : [] };
  }
  const said: string[] = [], pan = drainFloor(job, s), fill = fillOf(s, pan), size: [number, number] = [a.width === undefined ? fill[0] : a.width / MM_PER_IN, a.height === undefined ? fill[1] : a.height / MM_PER_IN];
  // Beside a drain along the whole low side, all lies in the middle of what is left of the floor.
  let design: InlayDesign, center = a.at ?? pan?.center, width: number | undefined, shop: Partial<InlayLayer> = {}, instead = a.clear;
  const floor = pan && a.design && floorArt(pan.size).find(d => d.id === a.design);
  if (floor) {
    if (a.width !== undefined || a.height !== undefined || a.at) throw new ArtError(`“${a.design}” is drawn for the pan it lies in, so it takes no size or place.`);
    design = floor; center = pan.center; shop = FLOOR_SHOP; instead ??= true;
  } else if (a.draw) {
    // Without a canvas it is as big as the surface, and nothing else has to be said twice.
    design = readDesigns(JSON.stringify({ id: 'my-drawing', canvas: { rect: size }, sure: 1, ...a.draw }))[0];
    const strange = [...new Set(Object.values(design.stones))].filter(n => !MAT[n]); if (strange.length) throw new ArtError(`There is no stone called ${strange.join(', ')}. The stones are ${Object.keys(MAT).join(', ')}. To cut from a tile of the job, use the nearest of these and change the layer’s “stones” with edit_job.`);
  } else if (MADE_ART.some(g => g.id === a.design)) design = madeArt(a.design!, ...size, ways(a));
  else {
    const found = kept.find(k => k.design.id === a.design);
    if (!found) throw new ArtError(`There is no design “${a.design}”${/^(river-stones|shoreline|ridges)$/.test(a.design!) ? ` for ${s.name}: it needs a wet floor that falls one way to a drain along its whole low side` : ''}. Call this without “design” for the list.`);
    design = found.design; const [w, h] = designSize(design);
    if (a.width !== undefined || a.height !== undefined) width = Math.min(a.width ?? Infinity, (a.height ?? Infinity) * w / h);
  }
  // Tile under something that takes the whole surface would only be reported as having nowhere to go.
  if (coversAll(job, design, { surface: s.id, center: a.at, turned: a.turned })) instead ??= true;
  const place: Place = { surface: s.id, as: a.as ?? 'inlay', center, width, turned: a.turned, name: a.name ?? old?.name, grout: a.grout, instead: old?.id };
  const { job: next, layer } = placeArt(instead ? { ...job, layers: job.layers.filter(l => l.surface !== s.id || l === old) } : job, design, place);
  if (layer.type === 'inlay' && (a.joint !== undefined || a.longest !== undefined || Object.keys(shop).length)) Object.assign(layer, shop, a.joint === undefined ? {} : { joint: a.joint }, a.longest === undefined ? {} : { maxPiece: a.longest });
  if (layer.type === 'mosaic' && a.joint !== undefined) layer.joint = a.joint;
  if (old) layer.id = old.id;
  if (instead) { const gone = job.layers.filter(l => l.surface === s.id && l !== old); if (gone.length) said.push(`Taken off ${s.name}: ${gone.map(l => l.name).join(', ')}. undo brings it back.`); }
  return { job: next, layers: [layer.id], said };
}

const MOST = 12;
/** What was laid, and every place the shop could not cut or that looks like a mistake, by where it is on the surface. */
export function artReport(job: Job, id: string): string {
  const l = job.layers.find(x => x.id === id) as InlayLayer | MosaicLayer, laid = layoutSurface(job, l.surface).layers.find(x => x.layer.id === id), at = (mm: number) => formatLength(mm, job.units).replace('≈ ', ''), size = designSize(l.design).map(n => at(inches(n) * l.scale)).join(' x ');
  if (!laid || !laid.pieces.length) return `${l.name} (${l.id}) has nowhere to go: something lies over it, or it is off the surface.`;
  const where = (p: typeof laid.pieces[number]) => { const b = bounds([p.shape.outer]); return `${p.tile} (${p.material.name}, ${at(b.x1 - b.x0)} x ${at(b.y1 - b.y0)}) at ${at((b.x0 + b.x1) / 2)} from the left, ${at((b.y0 + b.y1) / 2)} up`; };
  const lines = [`${l.name} (${l.id}), ${size}: ${plural(laid.pieces.length, l.type === 'mosaic' ? 'chip' : 'piece')} on ${job.surfaces.find(s => s.id === l.surface)!.name}.`];
  const lock = lockNote(job, l); if (lock) lines.push(`${lock.words} The installer’s package has the shop drawing of one sheet and a map of all of them.`);
  if (l.type === 'inlay') {
    const weak = laid.pieces.filter(p => p.thin || p.weak), small = laid.pieces.filter(p => !weak.includes(p) && area([p.shape]) < 0.3 * MM_PER_IN ** 2), list = (words: string, of: typeof weak) => of.length && lines.push(`${words} (${of.length}):`, ...of.slice(0, MOST).map(p => `- ${where(p)}`), ...of.length > MOST ? [`- and ${of.length - MOST} more`] : []);
    const stones = new Map<string, number>(); for (const p of laid.pieces) stones.set(p.material.name, (stones.get(p.material.name) ?? 0) + area([p.shape])); const sum = [...stones.values()].reduce((a, b) => a + b, 0);
    lines.push(`Stones by area: ${[...stones].sort((a, b) => b[1] - a[1]).map(([n, a]) => `${n} ${Math.round(a / sum * 100)}%`).join(', ')}.`);
    list(`TOO THIN TO CUT: narrower than ${at(l.minWidth)} in some part`, weak); list('Very small, under 0.3 sq in: hard to hold and to set', small);
    const f = laid.fixes, did = f && [f.thick && `${plural(f.thick, 'ribbon part')} widened`, f.tips && `${plural(f.tips, 'sharp tip')} rounded`, f.dropped && `${plural(f.dropped, 'speck')} left out`, f.seams && `${plural(f.seams, 'seam')} added to pieces longer than ${at(l.maxPiece)}`, f.spots && `${plural(f.spots, 'spot')} left to the grout`].filter(Boolean);
    if (did?.length) lines.push(`Changed so that it can be cut: ${did.join(', ')}.`);
    if (!weak.length && !small.length) lines.push('Every piece can be cut by these shop rules.');
  }
  return [...lines, 'Cutting is unproven until a test piece was cut and measured. Look at it with look, what “drawing” or “3d”.'].join('\n');
}
export const STONES = () => Object.entries(MAT).map(([id, m]) => `${id} (${m.n})`).join(', ');
