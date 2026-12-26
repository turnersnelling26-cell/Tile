// Pictures on tile for a program: brings one in, lays it, moves it, and says what will not look right. The rules are in src/core/prints.ts.
import { readFileSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute } from 'node:path';
import { bounds } from '../src/core/geometry.ts';
import { ART_LIMIT, newId, type Artwork, type FieldLayer, type Job, type Print } from '../src/core/job.ts';
import { artOf, fitTiles, layersOf, moveTile, movePrint, newPrint, offsets, printFindings, printLine, readArt, readSvg, shapeOf, shiftFor, tidyPrints, together } from '../src/core/prints.ts';
import { choicesFor, methodFindings, methodOf, placeOfAll, placeWords } from '../src/core/decorPlace.ts';
import { coneCelsius, loadLine } from '../src/core/kiln.ts';
import { firingPlan, type MyKiln } from '../src/core/myKiln.ts';
import { METHOD_IDS } from '../src/core/decorMethods.ts';
import { madeFor, sheetLine, sheetsHtml, sheetStart, UNPROVEN_PRINT } from '../src/make/printFiles.ts';
import { noColors } from '../src/make/printShop.ts';
import { FIELDS_OF_OURS, laidPattern, layPattern, MANNERS, secondChoice } from '../src/core/patternLay.ts';
import { layMural, muralIn, muralNamed, startSize } from '../src/core/muralArtLay.ts';
import { MURALS, muralOf } from '../src/core/muralArt.ts';
import { plural } from '../src/core/words.ts';
import { formatLength } from '../src/core/units.ts';

export type PrintAsk = {
  file?: string; svg?: string; art?: string; name?: string; made_by?: string; keep_whole?: { name: string; box: [number, number, number, number] }[];
  surfaces?: string[]; layer?: string; width?: number; height?: number; left?: number; up?: number; turned?: number; fill?: boolean; crop?: [number, number, number, number]; repeat?: Print['repeat']; joints?: Print['joints']; each?: boolean; turns?: (0 | 1 | 2 | 3)[][]; tiles?: string[] | null;
  method?: string | null; firings?: { what: string; cone: string | null }[]; change?: string; remove?: string; settle?: 'picture' | 'tile'; whole_tiles?: boolean;
};
export const RIGHTS = 'Ask the user once whether they made this picture or have the right to use it: the app cannot know.';
export { UNPROVEN_PRINT };
const listed = (items: { id: string }[]) => items.length ? `There ${items.length === 1 ? 'is' : 'are'}: ${items.map(x => x.id).join(', ')}.` : 'There are none yet.';

/** Reads a picture on this PC, or an SVG that was sent. */
function bringIn(job: Job, a: PrintAsk): Artwork {
  let read: Pick<Artwork, 'kind' | 'data' | 'size'> | null;
  if (a.file) {
    if (!isAbsolute(a.file)) throw new Error('“file” has to be a whole path, such as C:\\Pictures\\mural.jpg.');
    let bytes: Buffer; try { if (statSync(a.file).size > ART_LIMIT * 0.75) throw new Error(`The file is larger than ${Math.round(ART_LIMIT * 0.75 / 1e6)} MB. Save it as a JPEG of that size or less; 150 to 200 dots per inch as laid are enough.`); bytes = readFileSync(a.file); } catch (e) { throw (e as NodeJS.ErrnoException).code ? new Error(`“${a.file}” cannot be read: ${(e as Error).message}`) : e; }
    read = readArt(bytes); if (!read) throw new Error(`“${basename(a.file)}” is not a picture this app takes. It takes JPEG, PNG, WebP and SVG${/\.(heic|heif)$/i.test(a.file) ? '; save the HEIC photo as a JPEG first' : ''}.`);
  } else { read = readSvg(a.svg!); if (!read) throw new Error('“svg” has to be a whole drawing, <svg viewBox="0 0 60 36">…</svg>, with a viewBox or a width and height.'); }
  const name = a.name ?? (a.file ? basename(a.file, extname(a.file)) : 'Drawing');
  return { id: newId(name, (job.artworks ?? []).map(x => x.id)), name, ...read, source: a.made_by ?? (a.svg ? 'Drawn for this job' : ''), spots: a.keep_whole ?? [] };
}
function layersFor(job: Job, a: PrintAsk): string[] {
  if (a.layer) { const l = job.layers.find(l => l.id === a.layer); if (l?.type !== 'field') throw new Error(`“${a.layer}” is not a layer of field tile. ${listed(job.layers.filter(l => l.type === 'field'))}`); }
  return [...a.layer ? [a.layer] : [], ...(a.surfaces ?? []).flatMap(id => {
    if (!job.surfaces.some(s => s.id === id)) throw new Error(`There is no surface “${id}”. ${listed(job.surfaces)}`);
    const l = job.layers.findLast((l): l is FieldLayer => l.type === 'field' && l.surface === id); if (!l) throw new Error(`There is no field tile on “${id}” yet. Lay it first, with lay_tile; the picture then lies on it.`); return l.id === a.layer ? [] : [l.id];
  })];
}

export function putPrint(was: Job, a: PrintAsk): { job: Job; id: string | null; said: string[] } {
  let job = was; const said: string[] = [], find = (id: string): Print => { const p = job.prints?.find(p => p.id === id); if (!p) throw new Error(`There is no picture on the tile called “${id}”. ${listed(job.prints ?? [])}`); return p; };
  const stone = [a.remove, a.change].flatMap(id => id ? [find(id)] : []).find(p => artOf(job, p).from);
  if (stone && (a.remove || a.file || a.svg || a.art || a.surfaces || a.layer || a.crop || a.repeat || a.each !== undefined || a.fill !== undefined || a.whole_tiles || a.settle || [a.width, a.height, a.left, a.up, a.turned].some(v => v !== undefined))) throw new Error(`${stone.name} is a cut design that is printed, so its drawing, size and place are kept. Cut it again with cut_or_print, change it with stone_art, and print it again.`);
  if (a.remove) { const gone = together(job, find(a.remove)); return { job: tidyPrints({ ...job, prints: job.prints!.filter(p => !gone.includes(p)) }), id: null, said: ['Taken off. The tile stays as it is.'] }; }
  const old = a.change ? find(a.change) : null;
  let art = old ? job.artworks!.find(x => x.id === old.art)! : null;
  // A mural of our own is drawn for the size it gets, also when only the size of one that lies there is changed.
  const had = old && muralIn(artOf(job, old)), named = !a.file && !a.svg && a.art && !job.artworks?.some(x => x.id === a.art) ? muralNamed(a.art) : null, mural = named ?? (had && !a.file && !a.svg && !a.art && !a.crop && (a.width !== undefined || a.height !== undefined || a.fill) ? had : null);
  if (mural) {
    if (a.crop || a.repeat && a.repeat !== 'none' || a.each) throw new Error('A mural of ours lies there once and is drawn for its size, so it is not cropped or repeated. Give “width” and “height” instead.');
    const m = muralOf(mural.id)!, layers = a.surfaces || a.layer ? layersFor(job, a) : old?.layers ?? []; if (!layers.length) throw new Error('Say on which “surfaces”: the first is where it is placed, and it runs on over the walls that meet it.');
    const b = bounds([job.surfaces.find(s => s.id === (job.layers.find(l => l.id === layers[0]) as FieldLayer).surface)!.outline]), like = old && !named ? old.size : old?.size ?? startSize(job, layers[0], m), size: [number, number] = [a.width ?? like[0], a.height ?? like[1]];
    const laid = layMural(job, layers, mural, a.fill ? {} : { size, at: [a.left === undefined ? undefined : b.x0 + a.left, a.up === undefined ? undefined : b.y0 + a.up], whole: a.whole_tiles }, old), { file: _, svg: _s, art: _a, surfaces: _u, layer: _l, width: _w, height: _h, left: _x, up: _y, fill: _f, crop: _c, repeat: _r, each: _e, whole_tiles: _t, change: _i, ...rest } = a, q = putPrint(laid.job, { ...rest, change: laid.id });
    return { ...q, said: [`${m.name} is drawn for ${formatLength(laid.size[0], job.units)} x ${formatLength(laid.size[1], job.units)}${a.fill || a.whole_tiles === false ? '' : ' (on tile in straight rows it ends where whole tiles end)'}. It was drawn by this app, so it may be used. Colors: ${m.ways.map(w => `${m.id}/${w.id}`).join(' or ')}.`, ...q.said] };
  }
  if (a.file || a.svg) { const fresh = bringIn(job, a); art = fresh; job = { ...job, artworks: [...job.artworks ?? [], fresh] }; if (a.file && !a.made_by && !was.artworks?.some(x => x.source === '')) said.push(RIGHTS); }
  else if (a.art) { art = job.artworks?.find(x => x.id === a.art) ?? null; if (!art) throw new Error(`There is no picture “${a.art}” in this job. ${listed(job.artworks ?? [])} ${muralList()}`); }
  if (!art) throw new Error('Give the picture: “file” (a path on this PC), “svg” (your own drawing), or “art” (one the job has already, or a mural of ours: “art”: "murals" lists them).');
  if (a.keep_whole && !(a.file || a.svg) || a.made_by && !(a.file || a.svg)) { const next = { ...art, ...a.keep_whole ? { spots: a.keep_whole } : {}, ...a.made_by ? { source: a.made_by } : {} }; job = { ...job, artworks: job.artworks!.map(x => x.id === next.id ? next : x) }; art = next; }
  const layers = a.surfaces || a.layer ? layersFor(job, a) : old?.layers ?? []; if (!layers.length) throw new Error('Say on which “surfaces”: the first is where it is placed, and it runs on over the walls that meet it.');
  if (a.method && !(METHOD_IDS as readonly string[]).includes(a.method)) throw new Error(`“${a.method}” is not a way of making it. There are: ${METHOD_IDS.join(', ')}.`);
  // A pattern and its border are made and fired alike, and go together.
  const group = old && artOf(job, old).pattern ? together(job, old).map(q => q.id) : [];
  let p: Print = old && !(a.fill !== undefined && old.lies === 'across') ? { ...old, layers, art: art.id } : { ...newPrint(job, art, layers, old?.id ?? newId(a.name ?? art.name, (job.prints ?? []).map(x => x.id)), undefined, a.fill), ...old ? { name: old.name, joints: old.joints, repeat: old.repeat, tiles: old.tiles, method: old.method } : {} };
  if (a.name) p = { ...p, name: a.name };
  if (a.crop) p = { ...p, crop: a.crop, ...a.width === undefined && a.height === undefined ? { size: [p.size[0], p.size[0] / shapeOf(art, a.crop)] as [number, number] } : {} };
  if (a.width !== undefined || a.height !== undefined) {
    const shape = shapeOf(art, p.crop), mid = [p.at[0] + p.size[0] / 2, p.at[1] + p.size[1] / 2]; let size: [number, number] = [a.width ?? a.height! * shape, a.height ?? a.width! / shape];
    // Both given: cropped to them, not pulled out of shape.
    if (a.width !== undefined && a.height !== undefined && !a.crop) { const full = shapeOf(art, [0, 0, 1, 1]), want = a.width / a.height; size = [a.width, a.height]; p = { ...p, crop: full > want ? [(1 - want / full) / 2, 0, want / full, 1] : [0, (1 - full / want) / 2, 1, full / want] }; if (Math.abs(full / want - 1) > 0.01) said.push(`The picture has another shape than ${formatLength(a.width, job.units)} x ${formatLength(a.height, job.units)}, so ${Math.round((1 - Math.min(full / want, want / full)) * 100)}% of it is cut off at ${full > want ? 'both sides' : 'top and bottom'}. “crop” chooses what stays.`); }
    p = { ...p, size, at: [mid[0] - size[0] / 2, mid[1] - size[1] / 2] };
  }
  const s = job.surfaces.find(s => s.id === (job.layers.find(l => l.id === layers[0]) as FieldLayer).surface)!, b = bounds([s.outline]);
  if (a.left !== undefined) p = { ...p, at: [b.x0 + a.left, p.at[1]] };
  if (a.up !== undefined) p = { ...p, at: [p.at[0], b.y0 + a.up] };
  p = { ...p, ...a.turned === undefined ? {} : { turnDeg: a.turned }, ...a.repeat ? { repeat: a.repeat } : {}, ...a.joints ? { joints: a.joints } : {}, ...a.each === undefined ? {} : { lies: a.each ? 'each' as const : 'across' as const }, ...a.turns ? { turns: a.turns } : {}, ...a.tiles === undefined ? {} : { tiles: a.tiles }, ...a.method === undefined ? {} : { method: a.method }, ...a.firings ? { firings: a.firings.map(f => { if (f.cone !== null && coneCelsius(f.cone) === null) throw new Error(`“${f.cone}” is no cone of the Orton chart, such as 06, 018 or 6.`); return { what: f.what, cone: f.cone === null ? null : f.cone.replace(/^(cone|\^)\s*/i, '') }; }) } : {} };
  job = { ...job, prints: old ? job.prints!.map(x => x === old ? p : x) : [...job.prints ?? [], p] };
  if (group.length > 1 && (a.method !== undefined || a.firings)) job = { ...job, prints: job.prints!.map(x => group.includes(x.id) ? { ...x, method: p.method, ...p.firings ? { firings: p.firings } : {} } : x) };
  if (a.whole_tiles) {
    const fit = fitTiles(job, p); if (!fit) said.push('It ends at whole tiles already, or cannot: it is turned, repeats, runs over several surfaces, or the tile lies at an angle.');
    else { p = fit.print; job = { ...job, prints: job.prints!.map(x => x.id === p.id ? p : x) }; said.push(`It now ends at whole tiles, ${formatLength(p.size[0], job.units)} x ${formatLength(p.size[1], job.units)}: ${fit.tiles} tiles in place of ${fit.was}.`); }
  }
  if (a.settle) {
    const shift = shiftFor(job, p); if (!shift) said.push('Nothing to settle: no place near here keeps more of the marked parts whole.');
    else { job = a.settle === 'picture' ? movePrint(job, p.id, shift.by) : moveTile(job, p.id, shift.by); said.push(`${a.settle === 'picture' ? 'The picture' : 'The tile under it'} was moved ${shiftWords(job, a.settle === 'picture' ? shift.by : [-shift.by[0], -shift.by[1]])}. ${shift.broken ? `${shift.broken} marked parts still fall on a joint or cut` : 'Every marked part now lies whole on one tile'}.${a.settle === 'tile' ? ' The cuts at the edges have changed: check_job tells of narrow ones.' : ''}`); }
  }
  return { job: tidyPrints(job), id: p.id, said };
}
const shiftWords = (job: Job, [x, y]: [number, number]) => [Math.abs(x) > 0.5 ? `${formatLength(Math.abs(x), job.units)} to the ${x > 0 ? 'right' : 'left'}` : '', Math.abs(y) > 0.5 ? `${formatLength(Math.abs(y), job.units)} ${y > 0 ? 'up' : 'down'}` : ''].filter(Boolean).join(' and ') || 'by less than a hair';

/** One print as it stands, with everything to look out for. */
export function printReport(job: Job, id: string): string {
  const p = job.prints!.find(p => p.id === id)!, shift = shiftFor(job, p), by = offsets(job, p), a = job.artworks!.find(a => a.id === p.art)!;
  return [`${p.id}: ${printLine(job, p)}.`, ...printFindings(job).filter(f => f.print === id).map(f => `LOOK: ${f.text}`),
    ...shift ? [`Moving the picture ${shiftWords(job, shift.by)} leaves ${shift.broken || 'none'} of ${shift.was} marked parts on a joint or cut: “settle”: "picture" does it, or "tile" moves the tile instead.`] : [],
    ...(() => { const fit = fitTiles(job, p); return fit && fit.tiles < fit.was ? [`It ends in the middle of tiles. “whole_tiles” makes it ${formatLength(fit.print.size[0], job.units)} x ${formatLength(fit.print.size[1], job.units)}, on ${fit.tiles} tiles in place of ${fit.was}.`] : []; })(),
    ...!a.spots.length && p.lies === 'across' && !muralIn(a) ? ['Nothing is marked to stay whole. Look at the picture, and give faces, eyes and lettering in “keep_whole”, so that joints through them are found.'] : [],
    ...methodFindings(job).filter(f => f.print === id).map(f => `${f.firm ? 'WRONG' : 'LOOK'}: ${f.text}`),
    ...methodOf(p) ? [] : [methodChoices(job, p)],
    ...layersOf(job, p).some(l => !by.has(l.id)) ? ['It only runs on over walls that meet end to end.'] : []].join('\n');
}
/** The ways to make it that suit where it lies, and why the others are left out. */
export function methodChoices(job: Job, p: Print): string {
  const all = choicesFor(job, p), line = (ok: string[]) => all.filter(c => ok.includes(c.verdict.ok)).map(c => `  ${c.method.id} (${c.method.name}${c.method.ownKiln ? ', can be fired in an own kiln' : ''}): ${c.verdict.why}`);
  const [good, care, no] = [line(['yes']), line(['care', 'unknown']), line(['no'])];
  return [`Ways to make it (“method”) on ${placeWords(placeOfAll(job, p))}. Let the user choose:`, ...good, ...care.length ? [' With care, or not known:', ...care] : [], ...no.length ? [' Not offered here:', ...no] : []].join('\n');
}
/** Loads, firings, days and cost of one print in words. */
export function firingSaid(job: Job, p: Print, my: MyKiln): string {
  const plan = firingPlan(job, p, my);
  return [`${p.name} (${p.id}):`, ...plan.load.loads === null ? [] : [`  ${loadLine(plan.load)} ${plan.load.sizes.map(s => `${s.perShelf} of ${s.label} to a shelf`).join(', ')}.`], ...plan.firings.length ? [`  Firings, hottest first: ${plan.firings.map(f => `${f.what} ${f.cone ? `cone ${f.cone}` : '(cone not known)'}`).join(', then ')}.`] : [],
    ...plan.days === null ? [] : [`  The kiln is busy for about ${Math.ceil(plan.days)} days.`], ...plan.cost === null ? [] : [`  Firing costs ${job.currency}${plan.cost.toFixed(2)}.`], ...plan.missing.length ? [`  Still to ask the user: ${plan.missing.join('; ')}.`] : [], ...[...plan.load.problems, ...plan.warnings, ...plan.load.notes].map(t => `  LOOK: ${t}`)].join('\n');
}
/** Our own murals in words. */
export const muralList = (): string => [`Murals drawn by this app, each drawn anew for the size it gets. Lay one with “art” and “surfaces”:`, ...MURALS.map(m => `- ${m.id}: ${m.name}. ${m.words} ${m.place}. Best near ${m.best.map(v => Math.round(v / 25.4)).join(' x ')} in. Colors: ${m.ways.map(w => `${m.id}/${w.id}`).join(', ')}.`)].join('\n');
export type LayAsk = { find?: string; design?: string; way?: number; colors?: string | Record<string, string>; border?: boolean };
/** The library of our own patterns in words, or those a word finds. */
export function patternList(find = ''): string {
  const word = find.trim().toLowerCase(), list = FIELDS_OF_OURS.filter(t => !word || `${t.id} ${t.name} ${t.about} ${MANNERS[t.manner]}`.toLowerCase().includes(word)); if (!list.length) return `No pattern has “${find}”. The manners are: ${Object.values(MANNERS).join(', ')}.`;
  return [`${plural(list.length, 'pattern')} for square tile, drawn by this app:`, ...list.map(t => `- ${t.id}: ${t.name}, ${MANNERS[t.manner].toLowerCase()}. ${t.about} ${t.ways > 1 ? `way 1 to ${t.ways}. ` : ''}Color ways: ${t.colorWays.map(w => w.id).join(', ')}. Colors: ${t.colors.map(c => `${c.key} ${c.hex}`).join(', ')}.${t.border ? ' Has a border.' : ''}${secondChoice(t.id) ? ' Second choice: critics liked the others better.' : ''}`)].join('\n');
}
/** Lays a pattern on every surface named, or changes the one that is there. */
export function putPattern(was: Job, a: PrintAsk & { pattern: LayAsk }): { job: Job; ids: string[]; said: string[] } {
  const q = a.pattern, old = a.change ? was.prints?.find(p => p.id === a.change) : undefined; if (a.change && !old) throw new Error(`There is no picture on the tile called “${a.change}”. ${listed(was.prints ?? [])}`);
  const layers = a.surfaces || a.layer ? layersFor(was, a) : old?.layers ?? []; if (!layers.length) throw new Error('Say on which “surfaces” the pattern lies.');
  let job = was; const ids: string[] = [], said = new Set<string>();
  for (const layer of layers) {
    const had = laidPattern(job, layer), id = q.design ?? had?.ask.id, t = id && FIELDS_OF_OURS.find(t => t.id === id); if (!t) throw new Error(id ? `There is no pattern “${id}”. “pattern”: {} lists them.` : 'Give the pattern as “design”: an id from the list.');
    const same = had?.ask.id === t.id ? had.ask : null; if (q.way !== undefined && q.way > t.ways) throw new Error(`${t.name} has ${t.ways} ways.`);
    const set = typeof q.colors === 'string' ? t.colorWays.find(w => w.id === q.colors)?.colors ?? (q.colors === 'as-drawn' ? {} : null) : q.colors; if (set === null) throw new Error(`${t.name} has these color ways: as-drawn, ${t.colorWays.map(w => w.id).join(', ')}.`);
    const odd = typeof q.colors === 'object' ? Object.entries(q.colors).filter(([k, v]) => !t.colors.some(c => c.key === k) || !/^#[0-9a-f]{6}$/i.test(v)) : []; if (odd.length) throw new Error(`Not a color of ${t.name}: ${odd.map(([k, v]) => `${k} ${v}`).join(', ')}. It has ${t.colors.map(c => c.key).join(', ')}, each as #rrggbb.`);
    const next = layPattern(job, layer, { id: t.id, way: q.way !== undefined ? q.way - 1 : same?.way ?? 0, colors: typeof q.colors === 'object' ? { ...same?.colors, ...set } : set ?? same?.colors ?? {} }, q.border ?? had?.border ?? false); job = next.job; ids.push(...next.ids); next.said.forEach(s => said.add(s));
  }
  if (a.method !== undefined || a.firings) for (const id of ids) job = putPrint(job, { change: id, method: a.method, firings: a.firings }).job;
  return { job, ids, said: [...said] };
}
export type SheetsAsk = { paper?: [number, number]; bleed?: number; mirror?: boolean; lines?: boolean; one_of_each?: boolean; spares_each?: number; spares_percent?: number; /** The colors with what they cover, and a test tile, on pages at the end. */ color_key?: boolean };
/** The sheets at true size for one print, as a page for the press, with a line on what they are. */
export function sheetsOf(job: Job, id: string | undefined, a: SheetsAsk): { name: string; html: string; line: string } {
  const p = id ? job.prints?.find(p => p.id === id) : job.prints?.length === 1 ? job.prints[0] : undefined; if (!p) throw new Error(`Say for which picture on the tile, with “change”. ${listed(job.prints ?? [])}`);
  const art = job.artworks!.find(x => x.id === p.art)!; if (a.lines && art.kind !== 'svg') throw new Error('Outlines can only be made of a drawing (SVG). This is a photo or scan: print it as it is and trace it, or bring in a drawing.');
  if (a.paper?.some(v => !(v >= 50)) || a.bleed !== undefined && !(a.bleed >= 0 && a.bleed <= 25)) throw new Error('“paper” has to be 2 in or more each way, and “bleed” from 0 to 1 in.');
  if (a.spares_each !== undefined && a.spares_percent !== undefined) throw new Error('Give the spares as “spares_each” or as “spares_percent”, not both.'); const no = a.color_key ? noColors(job, p) : null; if (no) throw new Error(no);
  const spares = a.spares_each ? { each: a.spares_each } : a.spares_percent ? { percent: a.spares_percent } : undefined, start = sheetStart(job, p), ask = { ...start, ...a.paper ? { paper: a.paper } : {}, ...a.bleed === undefined ? {} : { bleed: a.bleed }, mirror: !!a.mirror, lines: !!a.lines, ...a.one_of_each === undefined ? spares ? { all: true } : {} : { all: !a.one_of_each }, ...spares ? { spares } : {}, ...a.color_key ? { key: true } : {} };
  if (!madeFor(job, p).length) throw new Error('No tile carries this picture yet, so there is nothing to print.');
  return { name: `${p.id}${ask.lines ? '-lines' : ''}${ask.mirror ? '-mirrored' : ''}`, html: sheetsHtml(job, p, ask), line: sheetLine(job, p, ask) };
}
export const printList = (job: Job): string => job.prints?.length ? job.prints.map(p => printReport(job, p.id)).join('\n\n') : 'Nothing lies on the tile of this job yet. Lay field tile first, then give a picture (“file”, your own “svg”, or a mural of ours as “art”) and the “surfaces”.';
