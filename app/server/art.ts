// Stone art for an LLM: the design library, designs drawn by rule for a surface, and drawings of its own, with what the shop rules say about them and where.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { bandCuts } from '../src/core/bandCuts.ts';
import { borderArt } from '../src/core/borderArt.ts';
import { borderDesign, readBorders, type BorderDesign } from '../src/core/borderDesign.ts';
import { ArtError, coversAll, drawingFits, fillOf, MADE_ART, madeArt, madeFits, madeKind, madeShelf, placeArt, placeBorder, shelfOf, SHELVES, spokenName, waysOf, type Place, type Shelf } from '../src/core/artShelf.ts';
import { CENTER_ART, centerFloor, centerRules, layCenter } from '../src/core/centerArt.ts';
import { drainFloor, floorArt, FLOOR_SHOP } from '../src/core/floorArt.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { MAT } from '../src/core/inlay-engine.js';
import { borderWay, colorWaysOf, tileAmong, waySwaps } from '../src/core/colorWays.ts';
import { designSize, readDesigns, type InlayDesign } from '../src/core/inlayDesign.ts';
import { isTile, type BorderLayer, type InlayLayer, type Job, type MosaicLayer, type Surface } from '../src/core/job.ts';
import { inlayStone } from '../src/core/starter.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { readRatings, type AllRatings, type Rating } from '../src/core/ratings.ts';
import { restone, stonesUsed, stoneWords } from '../src/core/restone.ts';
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

/** Every design that can have a star. */
export const designNames = (kept: Kept[]): Set<string> => new Set([...MADE_ART.map(g => g.id), ...CENTER_ART.map(r => r.id), ...kept.map(k => k.design.id)]);

let bands: BorderDesign[] | null = null;
/** Borders that are ready: those in the manner of the vines first. */
const borders = (): BorderDesign[] => bands ??= [...borderArt(), ...readBorders(readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8'))];
/** A border by name or drawn in the call: one repeat as any drawing, with what fills a corner beside it. */
function borderOf(a: ArtAsk): BorderDesign {
  if (a.design) { const found = borders().find(b => b.id === a.design); if (!found) throw new ArtError(`There is no border “${a.design}”. The borders are ${borders().map(b => b.id).join(', ')}.`); return found; }
  const { corner, turn, request, ...rest } = a.draw as Record<string, unknown>, rect = (rest.canvas as { rect?: [number, number] } | undefined)?.rect;
  if (!rect) throw new ArtError('A border is drawn as one repeat: “draw” needs "canvas": {"rect": [length of one repeat, height of the band]} in inches.');
  if (rect[0] < 1 || rect[1] < 0.5) throw new ArtError(`A repeat of ${rect.join(' x ')} in is too small. The first number is its length along the wall and the second the height of the band, in inches.`);
  const block = (parts: unknown, id: string) => parts === undefined ? null : { ...rest, id, canvas: { rect: [rect[1], rect[1]] }, parts };
  const made = borderDesign({ id: 'my-border', ...typeof request === 'string' ? { request } : {}, repeat: { id: 'my-repeat', ...rest }, corner: block(corner, 'my-corner'), turn: block(turn, 'my-turn') }, 'draw');
  const strange = [...new Set(Object.values(made.repeat.stones))].filter(n => !MAT[n]); if (strange.length) throw new ArtError(`There is no stone called ${strange.join(', ')}. The stones are ${Object.keys(MAT).join(', ')}.`);
  return made;
}
function putBorder(job: Job, a: ArtAsk, s: Surface): { job: Job; layers: string[]; said: string[] } {
  const old = a.replace === undefined ? null : job.layers.find(l => l.id === a.replace && l.surface === s.id && l.type === 'border'), run = a.run ?? 'round', b = bounds([s.outline]), said: string[] = [];
  if (old === undefined) throw new ArtError(`“${a.replace}” is not a border on ${s.name}. ${job.layers.filter(l => l.surface === s.id && l.type === 'border').map(l => l.id).join(', ') || 'It has none'}.`);
  if (a.height !== undefined || a.turned || a.way || a.clear || a.longest) throw new ArtError('A border takes “width” (of the band), “inset”, “run”, “left” or “up”, “joint”, “name”, “grout” and “replace”, and none of “height”, “turned”, “way”, “clear”, “longest”.');
  if (run === 'round' && a.at) throw new ArtError('A border that runs round follows the edge, “inset” from it: “left” and “up” are for one that runs level or upright.');
  if (run !== 'round' && a.inset !== undefined) throw new ArtError('“inset” is for a border that runs round. Say with “up” or “left” where the middle of a straight one is.');
  const design = borderOf(a), at = a.at ?? [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], { job: next, layer } = placeBorder(job, design, { surface: s.id, width: a.width, inset: a.inset, joint: a.joint, name: a.name ?? old?.name, grout: a.grout, instead: old?.id, ...run === 'round' ? {} : { strip: { upright: run === 'upright', middle: at[run === 'upright' ? 0 : 1] } } });
  if (old) layer.id = old.id;
  if (run === 'round' && !design.corner) said.push('It has no drawing for its corners, so they are plain blocks. Give “corner” in “draw” to fill them.');
  return { job: next, layers: [layer.id], said };
}

const inchesOf = ([w, h]: [number, number]) => `${+w.toFixed(1)} x ${+h.toFixed(1)} in`;
/** What there is to choose from, for a surface or in general. */
export function artList(job: Job, surface: Surface | null, find: string, kept: Kept[], stars: string[] = []): string {
  const word = find.trim().toLowerCase(), parts = word.split(/[\s,]+/).filter(w => w && !/^(a|an|and|the|of|with|on|for|in)$/.test(w)).map(w => w.length > 3 ? w.replace(/s$/, '') : w), has = (...text: string[]) => { const all = text.join(' ').toLowerCase(); return parts.every(w => all.includes(w)); }, lines: string[] = [], pan = surface && drainFloor(job, surface), room = surface && fillOf(surface, pan);
  // What the user starred comes first, by its name alone: size and words stand in the list below.
  const liked = stars.filter(id => has(id, 'favorite') || has(id, kept.find(k => k.design.id === id)?.design.request ?? '', MADE_ART.find(g => g.id === id)?.words ?? ''));
  if (liked.length) lines.push(`Favorites of the user, marked with a star in the library. Begin with these: ${liked.join(', ')}.`, '');
  if (pan) lines.push('Shower floors drawn for this pan and its drain:', ...floorArt(pan.size).filter(d => has(d.id, d.request ?? '')).map(d => `- ${d.id}: ${d.request}`), '');
  const slopes = surface && centerFloor(job, surface);
  if (slopes) lines.push(`Shower floors drawn for the drain in the middle, laid on all ${slopes.length === 5 ? 'five' : 'four'} slopes at once:`, ...centerRules(slopes).filter(r => has(r.id, r.words)).map(r => `- ${r.id}: ${r.words}`), '');
  const made = MADE_ART.filter(g => has(g.id, g.name, g.words, madeKind(g), SHELVES[madeShelf(g)]) && (!room || madeFits(g, room) && (surface!.type === 'floor' ? g.suits.includes('floor') : g.suits.some(x => x !== 'floor'))));
  for (const [kind, of] of [['Pictures', made.filter(g => g.family === 'picture')], ['Geometric designs', made.filter(g => g.family !== 'picture')]] as const) if (of.length) lines.push(`${kind}, drawn by rule for the size you give${room ? ` (the whole of ${surface!.name}, ${inchesOf(room)}, when you give none)` : ''}:`, ...of.map(g => `- ${g.id} (${g.family === 'picture' ? SHELVES[g.shelf] : madeKind(g)}; for ${g.suits.join(', ')}; at least ${inchesOf(g.least)}${waysOf(g) > 1 ? `; way 1 to ${waysOf(g)}` : ''}${(c => c.length ? `; colors ${c.map(w => w.id).join(', ')}` : '')(colorWaysOf(g.id))}): ${g.words}`), '');
  if (!surface || surface.type === 'floor' || !pan) { const of = borders().filter(b => has(b.id, b.request ?? '', 'border')); if (of.length) lines.push('Borders, with “as”: "border": a band round the surface that turns its corners, or a strip across it:', ...of.map(b => `- ${b.id} (border, ${inchesOf(designSize(b.repeat))} a repeat${(c => c.length ? `; colors ${c.map(w => w.id).join(', ')}` : '')(colorWaysOf(borderWay(b).id))}): ${b.request ?? spokenName(b.id)}`), ''); }
  const drawn = kept.filter(k => k.rating?.verdict !== 'reject' && has(k.design.id, k.design.request ?? '', SHELVES[shelfOf(k.design.id)]) && (!room || drawingFits(k.design, room))), out = kept.filter(k => k.rating?.verdict === 'reject').length;
  for (const k of Object.keys(SHELVES) as Shelf[]) { const of = drawn.filter(x => shelfOf(x.design.id) === k); if (of.length) lines.push(`${SHELVES[k]}:`, ...of.map(({ design, rating }) => `- ${design.id}, ${inchesOf(designSize(design))}${rating ? `, the user said ${rating.verdict}` : ''}: ${design.request ?? spokenName(design.id)}`), ''); }
  if (lines.length === (liked.length ? 2 : 0)) lines.push(`Nothing${liked.length ? ' else' : ''} has all the words “${find.trim()}”${surface ? ` and fits ${surface.name}` : ''}. Try one word, or draw your own.`, '');
  if (out) lines.push(`${plural(out, 'design')} the user rejected ${out === 1 ? 'is' : 'are'} left out.`);
  return lines.join('\n');
}

export type ArtAsk = { surface: string; design?: string; draw?: Record<string, unknown>; width?: number; height?: number; at?: [number, number]; turned?: number; as?: 'inlay' | 'mosaic' | 'border'; run?: 'round' | 'level' | 'upright'; inset?: number; replace?: string; name?: string; grout?: string; way?: number; joint?: number; longest?: number; clear?: boolean; stones?: Record<string, string>; /** A ready color way, by name. */ colors?: string };
/** Which of the ways a design can be drawn. */
function ways(a: ArtAsk): number {
  const one = MADE_ART.find(g => g.id === a.design)!, most = waysOf(one);
  if (a.way !== undefined && a.way > most) throw new ArtError(most > 1 ? `“${one.id}” is drawn ${most} ways, so “way” is 1 to ${most}.` : `“${one.id}” is drawn one way only: leave out “way”.`);
  return a.way ?? 1;
}
/** A drawing that names tiles or stones of the job among its stones, drawn in the nearest stones the drawings know, and what takes the place of those. */
function ownStones(job: Job, draw: object): { draw: object; swaps: Record<string, string> } | null {
  const stones = (draw as { stones?: Record<string, string> }).stones; if (!stones || typeof stones !== 'object') return null;
  const own = [...new Set(Object.values(stones))].flatMap(n => { const m = typeof n === 'string' && !MAT[n] ? job.materials.find(m => m.id === n.trim() && isTile(m)) : undefined; return m ? [{ n, m }] : []; }); if (!own.length) return null;
  const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), free = Object.keys(MAT).filter(n => !Object.values(stones).includes(n)).map(n => ({ n, c: rgb(inlayStone(n, []).color) })), as = new Map<string, string>();
  for (const { n, m } of own) { const c = rgb(m.color), far = (x: { c: number[] }) => Math.hypot(...x.c.map((v, i) => v - c[i])), best = free.sort((x, y) => far(x) - far(y)).shift(); if (!best) throw new ArtError('That is more stones than a drawing can have.'); as.set(n, best.n); }
  return { draw: { ...draw, stones: Object.fromEntries(Object.entries(stones).map(([k, n]) => [k, as.get(n) ?? n])) }, swaps: Object.fromEntries([...as].map(([n, stand]) => [stand, n.trim()])) };
}
/** Places a design by name, or one that is drawn in the call, or gives one that is there other stones. Lengths in mm. */
export function putArt(job: Job, a: ArtAsk, kept: Kept[]): { job: Job; layers: string[]; said: string[] } {
  const named = a.draw ? ownStones(job, a.draw) : null; if (named) return putArt(job, { ...a, draw: named.draw as ArtAsk['draw'], stones: { ...named.swaps, ...a.stones } }, kept);
  const { stones, colors, ...rest } = a;
  if (colors !== undefined) {
    if (stones) throw new ArtError('Give “colors”, a ready color way, or “stones”, your own choice. To change one stone of a ready way, place it first and then call again with “replace” and “stones”.');
    if (a.draw) throw new ArtError('“colors” is for the designs of the list that name color ways. A drawing of your own takes “stones”.');
    const made = a.design ? layArt(job, rest, kept) : null, l = (made?.job ?? job).layers.find(l => l.id === (made?.layers[0] ?? a.replace) && l.surface === a.surface);
    const drawing = l?.type === 'inlay' || l?.type === 'mosaic' ? l.design : l?.type === 'border' && l.fill.type === 'inlay' ? borderWay(l.fill.design) : null;
    if (!l || !drawing) throw new ArtError('Say with “design” what to place in these colors, or with “replace” which inlay, mosaic or drawn border there gets them.');
    const swaps = waySwaps(drawing, colors, tileAmong(job)), next = Object.keys(swaps).some(s => swaps[s] !== s) ? putArt(made?.job ?? job, made ? { surface: a.surface, replace: l.id, stones: swaps } : { ...rest, stones: swaps }, kept) : { job: made?.job ?? job, layers: [l.id], said: ['It has these stones already.'] };
    return { ...next, layers: made?.layers ?? next.layers, said: [...made?.said ?? [], ...next.said] };
  }
  if (!stones) return layArt(job, rest, kept);
  if (!Object.keys(stones).length) throw new ArtError('“stones” is empty. Say what a stone is now and what it becomes, such as {"shell": "petal"}.');
  let made: ReturnType<typeof layArt> = { job, layers: [], said: [] };
  if (a.design || a.draw) made = layArt(job, rest, kept);
  else {
    const l = job.layers.find(l => l.id === a.replace && l.surface === a.surface), more = Object.keys(rest).filter(k => !['job', 'surface', 'replace', 'as', 'stones', 'favorite', 'find'].includes(k) && rest[k as keyof typeof rest] !== undefined);
    if (!l) throw new ArtError(`Say with “replace” which inlay, mosaic or border gets other stones, or place one with “design”. On this surface there ${(n => n.length ? `is ${n.join(', ')}` : 'is none')(job.layers.filter(l => l.surface === a.surface && stonesUsed(job, l).length).map(l => l.id))}.`);
    if (more.length) throw new ArtError(`“stones” with “replace” alone only changes the stones. For ${more.map(m => `“${m}”`).join(', ')} give “design” or “draw” too.`);
    made.layers = [l.id];
  }
  const said = new Set<string>(); let next = made.job;
  // A shower floor of four slopes is four layers, of five slopes five layers, of one drawing.
  for (const id of made.layers) { const r = restone(next, id, stones); next = r.job; r.said.forEach(x => said.add(x)); }
  return { job: next, layers: made.layers, said: [...made.said, ...said] };
}
function layArt(job: Job, a: Omit<ArtAsk, 'stones'>, kept: Kept[]): { job: Job; layers: string[]; said: string[] } {
  const s = job.surfaces.find(x => x.id === a.surface);
  if (!s) throw new ArtError(`There is no surface “${a.surface}”. The surfaces are ${job.surfaces.map(x => x.id).join(', ')}.`);
  if (!a.design === !a.draw) throw new ArtError('Give either “design”, the id of one from the list, or “draw”, a drawing of your own.');
  if (a.as === 'border') return putBorder(job, a, s);
  if (a.run || a.inset !== undefined) throw new ArtError('“run” and “inset” are for borders: say “as”: "border".');
  if (a.design && borders().some(b => b.id === a.design) && !MADE_ART.some(g => g.id === a.design) && !kept.some(k => k.design.id === a.design)) throw new ArtError(`“${a.design}” is a border: say “as”: "border".`);
  const old = a.replace === undefined ? null : job.layers.find(l => l.id === a.replace && l.surface === s.id && (l.type === 'inlay' || l.type === 'mosaic'));
  if (old === undefined) throw new ArtError(`“${a.replace}” is not an inlay or mosaic on ${s.name}. ${job.layers.filter(l => l.surface === s.id && (l.type === 'inlay' || l.type === 'mosaic')).map(l => l.id).join(', ') || 'It has none'}.`);
  const rule = a.design && CENTER_ART.find(r => r.id === a.design);
  if (rule) {
    const faces = centerFloor(job, s), grout = a.grout ?? job.layers.find(l => l.surface === s.id)?.grout ?? job.materials.find(m => m.type === 'grout')?.id;
    if (!faces) throw new ArtError(`“${rule.id}” needs a shower floor of four slopes round a drain in the middle, and ${s.name} is none.`);
    if (!centerRules(faces).some(r => r.id === rule.id)) throw new ArtError(`“${rule.id}” is drawn for four slopes, and this floor has ${faces.length}. Take one of ${centerRules(faces).map(r => r.id).join(', ')}.`);
    if (a.width !== undefined || a.height !== undefined || a.at || a.turned || a.replace || a.as === 'mosaic') throw new ArtError(`“${rule.id}” is drawn for the pan it lies in, one piece of stone for each shape: it takes no size, place, turn, “replace” or mosaic. It takes the place of what is there.`);
    if (job.materials.find(m => m.id === grout)?.type !== 'grout') throw new ArtError(a.grout ? `“${a.grout}” is not a grout of this job.` : 'The job has no grout yet. Add one first.');
    const { job: next, layers, gone } = layCenter(job, rule, faces, grout!);
    return { job: next, layers, said: gone.length ? [`Taken off the ${faces.length === 5 ? 'five' : 'four'} slopes: ${[...new Set(gone)].join(', ')}. undo brings it back.`] : [] };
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
    const strange = [...new Set(Object.values(design.stones))].filter(n => !MAT[n]); if (strange.length) throw new ArtError(`There is no stone called ${strange.join(', ')}. The stones are ${Object.keys(MAT).join(', ')}, or the id of a tile or stone of this job.`);
  } else if (MADE_ART.some(g => g.id === a.design)) design = madeArt(a.design!, ...size, ways(a));
  else {
    const found = kept.find(k => k.design.id === a.design);
    if (!found) throw new ArtError(`There is no design “${a.design}”${/^(river-stones|shoreline|ridges)$/.test(a.design!) ? ` for ${s.name}: it needs a wet floor that falls one way to a drain along its whole low side` : ''}. Call this without “design” for the list.`);
    design = found.design; const [w, h] = designSize(design);
    if (a.width !== undefined || a.height !== undefined) width = Math.min(a.width ?? Infinity, (a.height ?? Infinity) * w / h);
  }
  // Tile under something that takes the whole surface would only be reported as having nowhere to go.
  if (coversAll(job, design, { surface: s.id, center: a.at, turned: a.turned })) instead ??= true;
  const place: Place = { surface: s.id, as: a.as === 'mosaic' ? 'mosaic' : 'inlay', center, width, turned: a.turned, name: a.name ?? old?.name, grout: a.grout, instead: old?.id };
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
  const band = job.layers.find(x => x.id === id); if (band?.type === 'border') return borderReport(job, band);
  const l = band as InlayLayer | MosaicLayer, laid = layoutSurface(job, l.surface).layers.find(x => x.layer.id === id), at = (mm: number) => formatLength(mm, job.units).replace('≈ ', ''), size = designSize(l.design).map(n => at(inches(n) * l.scale)).join(' x ');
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
  lines.push(stoneWords(job, l));
  return [...lines, 'Cutting is unproven until a test piece was cut and measured. Look at it with look, what “drawing” or “3d”.'].join('\n');
}
function borderReport(job: Job, l: BorderLayer): string {
  const laid = layoutSurface(job, l.surface).layers.find(x => x.layer.id === l.id), at = (mm: number) => formatLength(mm, job.units).replace('≈ ', ''), name = job.surfaces.find(s => s.id === l.surface)!.name;
  if (!laid?.pieces.length || !laid.plan) return `${l.name} (${l.id}) has nowhere to go on ${name}: the band is too wide or too far in, or something lies over it.`;
  const lines = [`${l.name} (${l.id}), a band ${at(l.width)} wide on ${name}: ${plural(laid.pieces.length, 'piece')}.`, `Repeats: ${laid.plan.sides.map((s, i) => `${l.strip ? '' : `side ${i + 1} `}${s.repeats} of ${at((s.end - s.start) / s.repeats)}${Math.abs(s.stretch - 1) < 0.005 ? '' : ` (${Math.abs((s.stretch - 1) * 100).toFixed(0)}% ${s.stretch > 1 ? 'longer' : 'shorter'} than drawn)`}`).join(', ')}.`];
  const far = laid.plan.sides.filter(s => s.stretch > 1.25 || s.stretch < 0.8).length; if (far) lines.push('More than a fifth longer or shorter shows in the flowers: another “width” or “inset” brings the repeats nearer to how they were drawn.');
  if (laid.plan.skewed) lines.push(`${plural(laid.plan.skewed, 'corner')} not square: cut on the diagonal there.`);
  const weak = laid.pieces.filter(p => p.thin || p.weak);
  // The same fault comes back in every repeat, so it is said once, by where it is in the drawing.
  const faults = new Map<string, { say: string; n: number }>(), high = l.fill.type === 'inlay' ? designSize(l.fill.design.repeat)[1] : 1, scale = l.width / (high * MM_PER_IN);
  for (const p of weak) {
    const b = bounds([p.shape.outer]), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, side = laid.plan.sides[Number(/^side (\d+)/.exec(p.tile)?.[1] ?? NaN) - 1] ?? (l.strip ? laid.plan.sides[0] : undefined);
    let key = p.tile.replace(/^corner \d+/, 'corner'), say = `${p.tile} (${p.material.name}) at ${at(x)} from the left, ${at(y)} up`;
    if (side && !/^corner/.test(p.tile)) {
      const t = -side.deg * Math.PI / 180, dx = x - side.from[0], dy = y - side.from[1], long = (side.end - side.start) / side.repeats, u = dx * Math.cos(t) - dy * Math.sin(t) - side.start, v = dx * Math.sin(t) + dy * Math.cos(t) - (l.strip ? 0 : l.inset), X = ((u % long) / long - 0.5) * long / side.stretch / scale / MM_PER_IN, Y = high / 2 - v / scale / MM_PER_IN;
      key = `${X.toFixed(0)} ${Y.toFixed(0)}`; say = `${p.material.name}, near x ${X.toFixed(1)}, y ${Y.toFixed(1)} of the drawing (inches, y down)`;
    }
    const f = faults.get(key); if (f) f.n++; else faults.set(key, { say, n: 1 });
  }
  if (weak.length) lines.push(`TOO THIN TO CUT: narrower than ${at(l.fill.type === 'inlay' ? l.fill.minWidth : 0)} in some part (${plural(faults.size, 'place')}, ${plural(weak.length, 'piece')} in all):`, ...[...faults.values()].slice(0, MOST).map(f => `- ${f.say}${f.n > 1 ? `, ${f.n} times` : ''}`), 'Usual causes: a line that ends right at the end of the repeat (let it run an inch past), a sharp turn in a “rib”, two shapes that nearly touch, or a band laid much narrower than it was drawn.'); else lines.push('Every piece can be cut by these shop rules.');
  lines.push(...besideBorder(job, l, at));
  lines.push(stoneWords(job, l));
  return [...lines, 'Cutting is unproven until a test piece was cut and measured. Look at it with look, what “drawing” or “3d”.'].join('\n');
}
/** What the band leaves of the tile beside it, in words. */
function besideBorder(job: Job, l: BorderLayer, at: (mm: number) => string): string[] {
  const cuts = bandCuts(job, l), strip = l.strip; if (!cuts) return [];
  const { more, better } = cuts, say = `The tile beside it is left with ${plural(more, 'more narrow cut')} than without the band.`;
  if (!strip) return [`${say} Another “inset” or “width”, or move_tile, may mend that.`];
  if (!better) return [`${say} No place within 6 in is better: move_tile may be.`];
  return [`${say} With its middle at ${at(better.at + l.width / 2)} ${strip.upright ? '(“left”)' : '(“up”)'} there would be ${better.left || 'none'}.`];
}
export const STONES = () => Object.entries(MAT).map(([id, m]) => `${id} (${m.n})`).join(', ');
