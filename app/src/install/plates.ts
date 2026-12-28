// One sheet for each surface, to work from at the wall: the drawing with its dimension lines as large as the paper takes it, and beside it what is set, the lines to
// snap, the cuts and what goes along the edges. The faces of a curb, a bench and a niche share a sheet, at one scale and opened out flat.
import { workGroups } from '../core/amounts.ts';
import { undecidedEdge } from '../core/edges.ts';
import { bounds } from '../core/geometry.ts';
import { roundOf } from '../core/round.ts';
import { cutFrom, type Group, type Job, type Material } from '../core/job.ts';
import { insideOf } from '../core/openings.ts';
import { isPanel } from '../core/panels.ts';
import { setTight } from '../core/raised.ts';
import { corners, edgeAt, endOf, freeEnds, lengthOf, meetings, metBy, outsides, sameSide, sidesOf, type Meeting } from '../core/sides.ts';
import { isCeiling } from '../core/surface.ts';
import { formatArea, formatLength } from '../core/units.ts';
import { laidWords } from '../core/words.ts';
import { escape as e } from '../make/cutfile.ts';
import type { TileCut } from '../make/cutlist.ts';
import { letterOf } from '../make/nest.ts';
import { scaleNote } from '../make/scale.ts';
import type { LevelLine } from './levelLine.ts';
import { extrasHtml, siteNotes, type Sheet } from './package.ts';
import { leanOf } from './plumb.ts';
import { onPanelSheet } from './saw.ts';
import { placed, setOut, siteChecks, type Mark } from './setout.ts';
import { cutNotes, cutSvg, hatched, hatchKey, LARGE, partScale, partsOf, partSvg, roomRound, scaleOf, short, surfaceSvg } from './sheet.ts';
import { needsMap } from './tileMap.ts';

/** Room for one drawing with its dimension lines (mm): beside the lists when it is upright, over them when it is wide. */
const TALL: [number, number] = [164, 158], WIDE: [number, number] = [256, 88];
/** Scales for a sheet with all its sizes written on it: finer steps than on a scale rule, so that each drawing is as large as the paper takes. */
const STEPS = { in: [1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 60, 72, 96, 120, 144, 192, 240], mm: [1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250] };
/** Wider than this many times its height, a surface is drawn over the lists. */
const LONG = 1.45;

const color = (c: string) => `<span class="chip" style="background:${c}"></span>`;
/** The part of a name that tells it from the others: “Twilight” of a series that is the same tile in four colors. */
export function telling(m: Material, all: Material[]): string {
  const parts = (x: Material) => x.name.split(', '), own = parts(m).filter(p => !all.every(x => parts(x).includes(p)));
  return own.join(', ');
}
/** What is laid here, in one line for each layer. */
function setLine(job: Job, { layout }: Sheet): string {
  const find = (id: string | null) => job.materials.find(m => m.id === id), len = (v: number) => formatLength(v, job.units);
  return (layout?.layers ?? []).filter(l => l.pieces.length).map(({ layer: l }, _, all) => {
    const tiles = cutFrom(l).map(id => find(id)!), one = tiles[0], said = l.type === 'field' ? laidWords(l, one) : l.type === 'border' ? '' : `map ${letterOf(job, l)}`;
    return `<p class="set">${all.length > 1 ? `<b>${e(l.name)}:</b> ` : ''}${tiles.slice(0, 6).map(m => color(m.color)).join('')}<b>${tiles.length > 3 ? `${tiles.length} tiles` : e([tiles[0].name, ...tiles.slice(1).map(m => telling(m, tiles) || m.name)].join(' + '))}</b>${said ? ` · <span>${e(said)}</span>` : ''} · ${setTight(job, l) ? '<span>set tight, no grout</span>' : `<span>${len(l.joint)} joint</span> · ${color(find(l.grout)!.color)}<span>${e(find(l.grout)!.name)}</span>`}${l.mortar ? ` · <span>${e(find(l.mortar)!.name)}</span>` : ''}</p>`;
  }).join('');
}
/** A mark on an edge: from which corner, along which side, how far. */
const mark = (m: Mark, job: Job) => m.distance < 0.5 ? `<b>${m.from}</b>` : `<b>${m.from}→${m.towards}</b> ${short(m.distance, job.units)}`;
/** The red lines in words: where they meet the edges, measured along them. */
function lines(job: Job, { surface: s, layout }: Sheet, level: LevelLine | null): string {
  const rows = (layout?.layers ?? []).flatMap(l => {
    if (l.layer.type !== 'field') return [];
    const at = setOut(s, l), slanted = l.layer.rotationDeg % 90 !== 0; if (!at?.at) return [];
    const own = at.lines.flatMap((g, i) => g ? [`<tr><td>${slanted ? i ? 'Other line' : 'One line' : i ? 'Upright' : 'Level'}</td><td>${mark(g.a, job)}</td><td>${mark(g.b, job)}</td></tr>`] : []);
    return layout!.layers.filter(x => x.layer.type === 'field').length > 1 && own.length ? [`<tr><td colspan="3"><b>${e(l.layer.name)}</b></td></tr>`, ...own] : own;
  });
  if (level) rows.push(`<tr class="purple"><td>Level line</td><td>${mark(level.line.a, job)}</td><td>${mark(level.line.b, job)}</td></tr>`);
  return rows.length ? `<div class="keep"><h3>Lines to snap <small>from corner <span>→</span> towards corner</small></h3><table data-lines="">${rows.join('')}</table></div>` : '';
}
/** Sides and diagonals to hold a tape to before anything is cut, with room for what it says. */
function tape(job: Job, { surface: s }: Sheet): string {
  const rows = siteChecks(s).map(c => { const m = job.site.sizes.find(x => x.surface === s.id && x.check === c.check); return `<span><i>${c.what.replace(/^(Corner|Diagonal) (\d+) to (\d+)$/, (_, w: string, a: string, b: string) => `${w === 'Diagonal' ? '⤢ ' : ''}${a}–${b}`)}</i> ${short(c.size, job.units)} <u>${m ? short(m.measured, job.units) : ''}</u></span>`; });
  return `<div class="keep"><h3>Measure first <small>write what you find</small></h3><div class="tape">${rows.join('')}</div></div>`;
}
/** Niches, windows and holes for pipes: from the left, from the bottom, and how large. */
function places(job: Job, { surface: s }: Sheet): string {
  const u = job.units; if (!s.openings.length) return '';
  return `<div class="keep"><h3>Openings</h3><table data-places=""><tr><th></th><th class="n">From left</th><th class="n">Up</th><th class="n">Size</th></tr>${s.openings.map(o => { const p = placed(s, o), r = roundOf(o); return `<tr><td>${e(o.name)}${r ? ', middle' : ''}</td><td class="n">${p.left === null ? 'edge' : short(p.left, u)}</td><td class="n">${p.bottom === null ? 'edge' : short(p.bottom, u)}</td><td class="n">${r ? r.square ? `□ ${short(p.width, u)}` : `⌀ ${short(p.width, u)}` : `${short(p.width, u)} × ${short(p.height, u)}`}</td></tr>`; }).join('')}</table></div>`;
}
/** Along which edges what goes. Sides that wear the same share a line. */
function edges(job: Job, { surface: s }: Sheet, all: Meeting[], head = true): string {
  const find = (id: string) => job.materials.find(m => m.id === id)!, len = (v: number) => formatLength(v, job.units), by = new Map<string, { sides: string[]; bad: boolean }>(), put = (what: string, side: string, bad = false) => { const had = by.get(what); if (had) had.sides.push(side); else by.set(what, { sides: [side], bad }); };
  const inside = corners(job, all), out = outsides(job, all).filter(c => c.square);
  for (const x of sidesOf(s)) {
    if (lengthOf(x) < 1) continue;
    const own = edgeAt(x), name = x.opening ? x.name : x.name.replace(/^Side (\d+) to (\d+)$/, '$1–$2'), open = undecidedEdge(job, x, all); if (open) { put(open, name, true); continue; }
    const there = metBy(x, all).filter(m => m.corner === 'inside').map(m => edgeAt(m.other).sealant).find(Boolean) ?? null, seal = own.sealant ?? there, turn = out.filter(c => sameSide(c.one, x)), met = inside.filter(c => sameSide(c.one, x));
    // Band belongs to the waterproofing sheets, not to the edge of the tile.
    const strips = own.strips.map(find).filter(m => !/band/i.test(m.name)).map(m => m.name);
    const what = [...strips, ...seal ? [find(seal).name] : [], ...own.laps === 'miter' && turn.length ? ['miter'] : typeof own.laps === 'number' && turn.length ? ['tile laps over'] : turn.some(c => endOf(c) === 'under') ? ['tile stops behind'] : own.against ? ['tile stops against the next'] : met.some(c => edgeAt(c.other).against) ? ['tile runs behind'] : []];
    if (what.length) put(what.join('; '), name);
  }
  for (const l of job.layers) if (l.type === 'field' && l.surface === s.id) for (const x of freeEnds(job, l)) put(l.trim ? `${find(l.trim.strip).name}, where the tile stops` : 'finished edge, where the tile stops', len(x.to - x.from));
  for (const j of s.movementJoints) put(`movement joint ${len(j.width)}: ${j.profile ? find(j.profile).name : j.sealant ? find(j.sealant).name : 'nothing chosen'}`, len(j.at - bounds([s.outline])[j.runs === 'across' ? 'y0' : 'x0']));
  return by.size ? `<div class="keep">${head ? '<h3>Edges</h3>' : ''}<table data-edges="">${[...by].map(([what, { sides, bad }]) => `<tr${bad ? ' class="bad"' : ''}><td><b>${sides.map(t => `<span class="one">${e(t)}</span>`).join(', ')}</b></td><td>${e(what)}</td></tr>`).join('')}</table></div>` : '';
}
/** Tile up to this size (mm) is nipped or scored as it is set, from sheets: nobody cuts it from a list. Our own choice, 2 1/2 in. */
const TINY = 64;
const tiny = ({ layout }: Sheet): boolean => { const all = layout?.layers.flatMap(l => l.pieces) ?? []; return all.length > 0 && all.every(p => Math.max(...p.material.size) <= TINY); };
/** Every cut with its number, how many and its size; with a drawing where two sizes do not say it. */
function cutsHtml(job: Job, sheet: Sheet, head = true): string {
  const { cuts, layout } = sheet, u = job.units, all = cuts.cuts.filter(c => !onPanelSheet(c)), small = tiny(sheet), own = small ? [] : all, whole = [...cuts.whole].map(([, n]) => n).reduce((a, b) => a + b, 0), kinds = [...new Set((layout?.layers ?? []).flatMap(l => l.pieces.map(p => p.material)))], mixed = kinds.length > 1, plain = (c: TileCut) => (c.kind === 'straight' || c.kind === 'angled') && c.shape.outer.length === 4 && !c.shape.holes.length, count = all.reduce((n, c) => n + c.pieces.length, 0);
  const name = (c: TileCut) => mixed ? ` <span class="soft">${color(c.material.color)}${e(telling(c.material, kinds))}</span>` : '', size = (c: TileCut) => {
    if (c.kind === 'straight') return `${short(c.size[0], u)} × ${short(c.size[1], u)}`;
    // A slanted cut leaves two sides of different length: both are marked, then the line between them is cut.
    const r = c.shape.outer, side = r.map((p, i) => Math.hypot(r[(i + 1) % r.length][0] - p[0], r[(i + 1) % r.length][1] - p[1])), pairs = r.length === 4 ? [[side[0], side[2]], [side[1], side[3]]].sort((a, b) => Math.abs(b[0] - b[1]) - Math.abs(a[0] - a[1])) : null;
    return pairs && c.kind === 'angled' ? `${short(Math.max(...pairs[0]), u)} / ${short(Math.min(...pairs[0]), u)} × ${short(Math.min(...pairs[1]), u)}` : `${short(c.size[0], u)} × ${short(c.size[1], u)}`;
  }, slant = own.some(c => plain(c) && c.kind === 'angled');
  if (!layout?.layers.some(l => l.pieces.length)) return '';
  return `${head ? `<h3>Tiles: ${whole} whole${count ? `, ${count} cut` : ''}${slant ? ' <small>a / b: long and short side of a slanted cut</small>' : ''}</h3>` : ''}${small && count ? '<p>Small tile: cut it at the edges as it is set.</p>' : ''}${own.length ? `<div class="cutlist">${own.filter(plain).map(c => `<div${c.narrow ? ' class="bad"' : ''}><b>${c.number}</b> <span class="times">×${c.pieces.length}</span> ${size(c)}${name(c)}</div>`).join('')}</div><div class="cutlist shaped">${own.filter(c => !plain(c)).map(c => `<div${c.narrow ? ' class="bad"' : ''}>${cutSvg(c, u)}<b>${c.number}</b> <span class="times">×${c.pieces.length}</span> ${size(c)}${name(c)}${cutNotes(c, u).map(t => `<br><span>${e(t)}</span>`).join('')}</div>`).join('')}</div>` : ''}`;
}
const countOf = ({ cuts }: Sheet): string => { const cut = cuts.cuts.filter(c => !onPanelSheet(c)).reduce((n, c) => n + c.pieces.length, 0); return `${[...cuts.whole].reduce((n, [, x]) => n + x, 0)} whole${cut ? `, ${cut} cut` : ''}`; };
const notes = (job: Job, sheet: Sheet): string => {
  const { surface: s, cuts, layout } = sheet, b = bounds([s.outline]), lean = Math.abs(s.place.tiltDeg - 90) < 20 ? leanOf(s, 1) * (b.y1 - b.y0) : 0, len = (v: number) => formatLength(v, job.units);
  const all = [...siteNotes(job, s, cuts.cuts.length > 0), ...Math.abs(lean) >= 0.5 ? [`This wall is drawn out of plumb, as it was found: its top leans ${len(Math.abs(lean))} ${lean > 0 ? 'into the room' : 'away from the room'}. The cuts are made for that.`] : []];
  return `${all.map(t => `<p class="bad">${e(t)}</p>`).join('')}${layout?.layers.some(needsMap) ? `<p><b>Which color goes where is on the tile map of this surface.</b></p>` : ''}${layout?.layers.some(l => l.pieces.some(p => isPanel(p.material))) ? '<p><b>Sizes and cut-outs of the panels are under Large panels.</b></p>' : ''}`;
};
const title = (sheet: Sheet, job: Job) => `<b class="num">${sheet.number}</b> ${e(sheet.surface.name)} <small>${sheet.layout ? formatArea(sheet.layout.net, job.units) : ''}${isCeiling(sheet.surface) ? ', seen from below' : ''}</small>`;

/** What the colors mean, once, over the first sheet. */
export const KEY = `<p class="key"><span class="k"><i style="background:#fff"></i>whole tile</span> <span class="k"><i style="background:#fdedc4"></i>cut tile, with its number</span> <span class="k"><i style="background:#f3b3a2"></i>very narrow cut</span> <span class="k"><i style="background:#fff;border:.6mm solid #c0281c"></i>first tile, and the lines to snap</span> <span class="k"><i class="line" style="background:#7a3db8"></i>level line round the room</span> <span class="k"><i class="line" style="background:#3f8f4f"></i>trim or band</span> <span class="k"><i class="line" style="background:#3b7fc4"></i>sealant, no grout</span> <span class="k"><i class="ring"></i>corners</span></p>`;

/** A surface on a sheet of its own. */
export function plate(job: Job, sheet: Sheet, all: Meeting[], level: LevelLine | null, key = ''): string {
  const { surface: s, layout, cuts } = sheet, u = job.units, head = `<h2>${title(sheet, job)}</h2>${setLine(job, sheet)}${notes(job, sheet)}${key}`;
  if (!layout) return `<section data-surface="${e(s.id)}">${head}<p class="bad">This surface could not be laid out.</p></section>`;
  // What stands above the drawing takes its height: about 150 characters to a line, 5 mm each.
  const said = 5 * [...notes(job, sheet).matchAll(/<p[^>]*>(.*?)<\/p>/gs)].reduce((n, m) => n + Math.ceil(m[1].replace(/<[^>]*>/g, '').length / 150), 0);
  const b = bounds([s.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, wide = w > LONG * h, room = wide ? WIDE : TALL, fits = (k: number) => { const r = roomRound(s, layout, !!level, k); return w / k + r.left + r.right <= room[0] && h / k + r.top + r.below <= room[1] - (key ? 6 : 0) - said; };
  const k = STEPS[u].find(fits) ?? 300, leaf = { page: [w / k + 32, h / k + 33] as [number, number], part: [250, 150] as [number, number] }, small = tiny(sheet) ? [] : partsOf(s, cuts, u, leaf);
  // Numbers too small to read here: the drawing gets a large sheet, and parts of it if that is not enough.
  const big = small.length > 0, parts = big ? partsOf(s, cuts, u, LARGE) : [], scale = big ? scaleOf(s, u, LARGE) : k, svg = surfaceSvg(job, s, layout, cuts, level, parts, big ? LARGE : leaf, scale), round = roomRound(s, layout, !!level, scale);
  const lists = `${tape(job, sheet)}${lines(job, sheet, level)}${places(job, sheet)}${edges(job, sheet, all)}`, extra = extrasHtml(job, sheet, all).trim(), low = b;
  return `<section data-surface="${e(s.id)}">${big ? '<div class="large">' : ''}${head}<div class="plate${wide || big ? ' wide' : ''}"><div class="drawing"${wide || big ? '' : ` style="width: ${Math.ceil(Math.max(92, w / k + round.left + round.right))}mm"`}>${svg}${scaleNote(scale, u)}${hatched(layout).length && !layout.layers.some(needsMap) ? `<p class="hatches">${hatchKey(layout, `s${sheet.number}`)}</p>` : ''}</div>${big ? '</div></div>' : ''}<div class="lists">${lists}</div>${cutsHtml(job, sheet)}${big ? '' : '</div>'}${extra ? `<div class="extra">${extra}</div>` : ''}
${parts.map(p => `<div class="part large"><h3>${sheet.number}. ${e(s.name)}, part ${p.name}</h3><p class="soft">From ${formatLength(p.from[0] - low.x0, u)} to ${formatLength(p.to[0] - low.x0, u)} from the left, and from ${formatLength(p.from[1] - low.y0, u)} to ${formatLength(p.to[1] - low.y0, u)} from the bottom.</p>${partSvg(job, s, p, LARGE)}${scaleNote(partScale(p, u, LARGE), u)}</div>`).join('')}</section>`;
}

type Shared = { name: string; list: Sheet[]; /** Rows of the sheet, each from left to right. */ rows: Sheet[][] };
/** Faces that belong together, and how they lie when opened out: the sides round the back of a niche, the top of a curb between its two faces, a bench with its seat over its front. */
export function sharedSheets(job: Job, list: Sheet[], all = meetings(job)): Shared[] {
  const { groups } = workGroups(job), out: Shared[] = [], of = (g: Group[]) => list.filter(s => s.layout && g.some(x => groups.get(x)?.includes(s.surface))), taken = new Set<Sheet>(), flat = (s: Sheet) => Math.abs(s.surface.place.tiltDeg) < 45 || Math.abs(s.surface.place.tiltDeg) > 135;
  const put = (name: string, own: Sheet[], rows: Sheet[][]) => { const known = rows.map(r => r.filter(s => own.includes(s))).filter(r => r.length), rest = own.filter(s => !known.flat().includes(s)); for (const s of own) taken.add(s); out.push({ name, list: own, rows: rest.length ? [...known, rest] : known }); };
  for (const wall of list) for (const o of wall.surface.openings) if (o.type === 'niche') {
    const ids = insideOf(wall.surface, o, all), own = of(['niches', 'ready-niches']).filter(s => ids.includes(s.surface.id) && !taken.has(s)); if (own.length < 2) continue;
    const up = (s: Sheet) => s.surface.place.tiltDeg, turn = (s: Sheet) => (((s.surface.place.turnDeg - wall.surface.place.turnDeg) % 360) + 360) % 360, back = own.find(s => !flat(s) && (turn(s) < 45 || turn(s) > 315)), side = (left: boolean) => own.filter(s => !flat(s) && s !== back && turn(s) < 180 === left), level = (over: boolean) => own.filter(s => flat(s) && Math.abs(up(s)) > 135 === over);
    put(o.name, own, [level(true), [...side(true), ...back ? [back] : [], ...side(false)], level(false)]);
  }
  for (const [name, g] of [['Curb', ['curb']], ['Bench', ['seats']]] as [string, Group[]][]) {
    // Two benches are two sheets: faces that touch belong together.
    const left = of(g).filter(s => !taken.has(s));
    while (left.length) {
      const own = [left.shift()!]; for (const s of own) for (const t of [...left]) if (all.some(m => m.one.surface === s.surface && m.other.surface === t.surface || m.other.surface === s.surface && m.one.surface === t.surface)) { left.splice(left.indexOf(t), 1); own.push(t); }
      own.sort((a, b) => a.number - b.number); if (own.length < 2) continue;
      put(name, own, name === 'Curb' ? own.map(s => [s]) : [own.filter(flat), own.filter(s => !flat(s))]);
    }
  }
  return out;
}
/** Several small faces on one sheet, all at one scale. */
export function sharedPlate(job: Job, { name, list, rows: lie }: Shared, all: Meeting[]): string {
  const u = job.units, box = (s: Sheet) => { const b = bounds([s.surface.outline]); return [b.x1 - b.x0, b.y1 - b.y0]; }, GAP = 4, HEAD = 5, long = list.reduce((n, s) => n + (tiny(s) ? 0 : s.cuts.cuts.length), 0) > 24, most = long ? 80 : 145, /* Many cuts need the paper under the drawings: those stand in one row then. */ rows = long && name !== 'Curb' && lie.length < 3 ? [lie.flat()] : lie, wide = (s: Sheet, k: number) => { const m = roomRound(s.surface, s.layout!, false, k); return box(s)[0] / k + m.left + m.right; };
  // The least room that takes them all: every row across the paper, all rows down it.
  const fits = (k: number) => rows.every(r => r.reduce((n, s) => n + wide(s, k) + GAP, -GAP) <= (long ? 256 : 158)) && rows.reduce((n, r) => n + Math.max(...r.map(s => { const m = roomRound(s.surface, s.layout!, false, k); return box(s)[1] / k + m.top + m.below; })) + HEAD, 0) <= most, k = STEPS[u].find(fits) ?? 60, across = Math.max(100, ...rows.map(r => r.reduce((n, s) => n + wide(s, k) + GAP, -GAP)));
  const alike = [...Map.groupBy(list, s => setLine(job, s)).entries()];
  const face = (s: Sheet) => `<div class="face" data-surface="${e(s.surface.id)}"><h3>${title(s, job)}</h3>${surfaceSvg(job, s.surface, s.layout!, s.cuts, null, [], { page: [box(s)[0] / k + 32, box(s)[1] / k + 33], part: [250, 150] }, k)}</div>`;
  const lists = (s: Sheet) => `<div class="own"><h3>${title(s, job)} · <small>${countOf(s)}</small></h3>${notes(job, s)}${cutsHtml(job, s, false)}${edges(job, s, all, false)}${extrasHtml(job, s, all)}</div>`;
  return `<section data-shared="${e(name)}"><h2>${e(name)} <small>${list.map(s => s.number).join(', ')}, opened out flat</small></h2>${alike.map(([line, own]) => alike.length > 1 ? line.replace('<p class="set">', `<p class="set"><b>${own.map(s => s.number).join(', ')}:</b> `) : line).join('')}
<div class="${long ? 'stacked' : 'shared'}"${long ? '' : ` style="grid-template-columns: ${Math.ceil(across)}mm minmax(0, 1fr)"`}><div class="opened">${rows.map(r => `<div class="row">${r.map(face).join('')}</div>`).join('')}${scaleNote(k, u)}</div><div class="together">${list.map(lists).join('')}</div></div></section>`;
}
/** All sheets, in the order of the numbers of the surfaces; faces that belong together where the first of them stands. */
export function plates(job: Job, list: Sheet[], levels: Map<string, LevelLine>, all = meetings(job)): string[] {
  const shared = sharedSheets(job, list, all), out: string[] = []; let key = KEY;
  for (const s of list) { const own = shared.find(x => x.list.includes(s)); if (own && own.list[0] !== s) continue; out.push(own ? sharedPlate(job, own, all) : plate(job, s, all, levels.get(s.surface.id) ?? null, key)); if (!own) key = ''; }
  return out;
}
/** The look of them. */
export const PLATE_STYLE = `small { font-size: 10pt; font-weight: 400; color: #5d676b } .num { display: inline-block; min-width: 6.4mm; height: 6.4mm; line-height: 5.8mm; border: .4mm solid #1d2224; border-radius: 4mm; text-align: center; font-size: 11pt; padding: 0 1mm } .set { margin: 0 0 .8mm; font-size: 9.5pt } .chip { display: inline-block; width: 5mm; height: 3.4mm; border: 1px solid #8b9599; margin-right: 1.2mm; vertical-align: -.4mm } .keep { break-inside: avoid }
.plate { display: flow-root } .drawing { float: left; margin: 0 5mm 1mm 0 } .drawing svg.surface { max-width: none } .wide .drawing { float: none } .hatches { font-size: 8pt; margin: 1mm 0 0 } .cutlist .chip { width: 3mm; height: 2.4mm; margin-right: .6mm; vertical-align: 0 } .plate h3 { margin: 1.5mm 0 .6mm; font-size: 10pt } .plate table { width: 100%; font-size: 8.5pt } .plate td, .plate th { padding: .45mm 1.5mm .45mm 0 } .lists { display: flow-root; columns: 58mm; column-gap: 5mm } .wide .lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(58mm, 1fr)); gap: 0 6mm }
.one { white-space: nowrap } .scale { font-size: 8pt } .tape { display: flex; flex-wrap: wrap; gap: .8mm 4mm; font-size: 8.5pt } .tape span { white-space: nowrap } .tape i { font-style: normal; font-weight: 700; color: #2f5d62 } .tape u { display: inline-block; min-width: 11mm; text-decoration: none; border-bottom: 1px solid #8b9599 } .plate th { white-space: normal } .lists td:first-child { min-width: 12mm } .purple td { color: #7a3db8 } .cutlist { display: flex; flex-wrap: wrap; gap: .7mm 1.4mm; font-size: 8pt } .cutlist > div { border: 1px solid #c9cfd0; border-radius: .8mm; padding: .2mm 1mm; break-inside: avoid; background: #fffbf0 } .cutlist b { font-size: 9.5pt } .times { color: #5d676b } .cutlist + .cutlist { margin-top: 1.2mm } .shaped > div { background: #fff; width: 29mm; font-size: 7.5pt; line-height: 1.2 } .shaped svg { display: block; width: 28mm; height: auto }
.key { font-size: 8pt; margin: 0 0 1mm; color: #3a4448 } .k { margin-right: 3mm; white-space: nowrap } .k i { display: inline-block; width: 4.4mm; height: 3mm; border: 1px solid #777; vertical-align: -.4mm; margin-right: 1mm } .k i.line { height: 1mm; border: 0; vertical-align: .9mm } .k i.ring { width: 3.4mm; height: 3.4mm; border: .3mm solid #2f5d62; border-radius: 2mm }
.opened .row { display: flex; justify-content: safe center; align-items: flex-end; gap: 4mm } .opened .face h3 { margin: 0 0 -1mm; font-size: 9pt } .opened svg.surface { max-width: none } .shared { display: grid; gap: 4mm } .stacked .together { columns: 3; column-gap: 5mm; margin-top: 2mm } .stacked .own { break-inside: auto } .own h3 { break-after: avoid } .opened .scale { font-size: 8pt } .own { break-inside: avoid; margin-bottom: 2mm } .own:last-child, .own:last-child > :last-child, .own:last-child > :last-child > :last-child { margin-bottom: 0 } .shared .own { margin-bottom: 1.4mm } .own h3 { margin: 0 0 .6mm; font-size: 9.5pt } .own table { font-size: 8pt } .own td, .own th { padding: .3mm 1.2mm .3mm 0 } .own .num, .face .num { min-width: 5mm; height: 5mm; line-height: 4.4mm; font-size: 9pt }`;
