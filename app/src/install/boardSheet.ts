// Backer board on paper: each wall and floor with its boards, seams, studs and screws, the list of pieces to cut, and how they come out of the sheets.
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { workGroups } from '../core/amounts.ts';
import { boardPlans, boardProblems, overheadOf, type BoardPiece, type BoardPlan, type BoardSheet, type BoardSurface, type CutOut } from '../core/boards.ts';
import { bounds, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import { lookingUp } from '../core/ceiling.ts';
import type { Job } from '../core/job.ts';
import { formatArea, formatCut, formatLength, formatRun, inches } from '../core/units.ts';
import { madeBy, plural } from '../core/words.ts';
import { labelPoint } from '../make/nest.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';

export const boardsOf = (job: Job): BoardPlan[] => boardPlans(job, workGroups(job));
const all = (p: { outer: Ring; holes: Ring[] }) => [p.outer, ...p.holes].map(r => path(r)).join('');
/** To the nearest 1/16 in or mm, without its unit: nobody cuts board closer. */
const say = (mm: number, job: Job) => formatCut(mm, job.units, false);
export const span = (from: string[]) => from.length > 2 && from.every((l, i) => !i || +l.slice(1) === +from[i - 1].slice(1) + 1) ? `${from[0]} to ${from.at(-1)}` : from.join(', ');

/** Small faces, such as the sides of a niche, are one plain piece each: the list says all there is to say. */
export const isDrawn = (x: BoardSurface): boolean => { const b = bounds([x.surface.outline]); return x.pieces.length > 1 || x.pieces.some(p => p.cutOuts.length) || Math.min(b.x1 - b.x0, b.y1 - b.y0) >= inches(24); };

/** Where there is most room for the words on a piece, as a box round that place. */
export function roomIn(shape: Poly, box: Box): Box {
  if (!shape.holes.length && shape.outer.length === 4) return box;
  const { at: [x, y], room } = labelPoint(shape), half = Math.min(x - box.x0, box.x1 - x), up = Math.min(y - box.y0, box.y1 - y), wide = half >= up;
  return { x0: x - (wide ? Math.min(half, room * 2) : room), x1: x + (wide ? Math.min(half, room * 2) : room), y0: y - (wide ? room : Math.min(up, room * 2)), y1: y + (wide ? room : Math.min(up, room * 2)) };
}
/** The label of a piece and its size, as large as it fits. */
export function named(p: { label: string; size: Point }, b: Box, k: number, job: Job, most = 4): string {
  const wide = (b.x1 - b.x0) / k, high = (b.y1 - b.y0) / k, words = `${say(p.size[0], job)} × ${say(p.size[1], job)}`, up = wide < 16 && high > wide * 1.4, [along, across] = up ? [high, wide] : [wide, high];
  const big = Math.min(most, across * 0.4, along / (0.75 * p.label.length)), little = Math.min(2.8, big * 0.75, across * 0.28, along / (0.56 * words.length)), [x, y] = [(b.x0 + b.x1) / 2, -(b.y0 + b.y1) / 2], two = little >= 1.3;
  return `<g transform="translate(${n(x)} ${n(y)})${up ? ' rotate(-90)' : ''}" text-anchor="middle" stroke="#fff" stroke-width="${n(0.7 * k)}" stroke-linejoin="round" paint-order="stroke"><text y="${n((two ? 0 : 0.35 * big) * k)}" font-size="${n(big * k)}" font-weight="700">${p.label}</text>${two ? `<text y="${n((little * 1.25) * k)}" font-size="${n(little * k)}">${e(words)}</text>` : ''}</g>`;
}

const boardScale = (x: BoardSurface, job: Job): number => { const b = bounds([x.outline]); return scaleFrom(Math.max((b.x1 - b.x0) / 205, (b.y1 - b.y0) / 118, 6), job.units); };
/** One surface with its boards as they go up, seen from the front. `zoom` makes the lettering larger, for a small drawing on the screen. */
export function boardSvg(job: Job, x: BoardSurface, zoom = 1): string {
  const b = bounds([x.outline]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = boardScale(x, job), out: string[] = [], z = k * zoom, left = 15 * z, below = 12 * z, spare = 4 * k;
  const line = (p: Point, q: Point, color: string, wide: number, more = '') => `<path fill="none" stroke="${color}" stroke-width="${n(wide * k)}" ${more} d="${path([p, q], false)}"/>`;
  const text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`;
  out.push(`<path fill="#fff" d="${path(x.outline)}"/>`, ...x.pieces.map(p => `<path data-board="${p.label}" fill="${p.thin ? '#f3b3a2' : p.whole ? '#e3e6e4' : '#f6e9c8'}" fill-rule="evenodd" stroke="#1d2224" stroke-width="${n(0.35 * k)}" d="${all(p.shape)}"/>`));
  for (const s of x.studs) out.push(x.joists === 'across' ? line([b.x0, s], [b.x1, s], '#9a6b34', 0.25, `data-stud="" stroke-dasharray="${n(2 * k)} ${n(1.2 * k)}"`) : line([s, b.y0], [s, b.y1], '#9a6b34', 0.25, `data-stud="" stroke-dasharray="${n(2 * k)} ${n(1.2 * k)}"`));
  out.push(`<path data-screws="" fill="none" stroke="#5a6468" stroke-linecap="round" stroke-width="${n(0.75 * k)}" d="${x.pieces.flatMap(p => p.screws).map(([a, c]) => `M${n(a)} ${n(-c)}h0`).join('')}"/>`);
  for (const l of x.loose) out.push(line(l.a, l.b, '#c23b22', 0.9));
  for (const o of x.surface.openings) { const q = bounds([o.outline]), size = Math.min(2.4, 1.6 * (q.x1 - q.x0) / z / Math.max(1, o.name.length)); out.push(`<path fill="#fff" stroke="#1d2224" stroke-width="${n(0.25 * k)}" d="${path(o.outline)}"/>`, size > 0.9 ? text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, size, o.name, 'text-anchor="middle" dominant-baseline="central"') : ''); }
  out.push(...x.pieces.map(p => named(p, roomIn(p.shape, p.box), z, job)), x.first === null ? '' : `<path data-seen="" fill="none" stroke="#1d4e6b" stroke-width="${n(0.35 * k)}" stroke-dasharray="${n(1.4 * k)} ${n(0.9 * k)}" d="${path(x.surface.outline)}"/>`, `<path fill="none" stroke="#000" stroke-width="${n(0.5 * k)}" d="${path(x.outline)}"/>`);
  // Seams from the left and from the bottom, as a tape reads them.
  const level = (s: { a: Point; b: Point }) => Math.abs(s.a[1] - s.b[1]) < 0.1, marks = (at: number[]) => [...new Set(at.map(v => +v.toFixed(1)))].sort((p, q) => p - q);
  let last = -Infinity, low = false;
  for (const s of [...marks(x.seams.filter(q => !level(q)).map(q => q.a[0])), b.x1]) { low = s - last < 14 * z && !low; last = s; out.push(line([s, b.y0 - k], [s, b.y0 - (low ? 6 : 3) * z], '#1d2224', 0.2), text(s, b.y0 - (low ? 9 : 5.8) * z, 2.5, say(s - b.x0, job), 'text-anchor="middle"')); }
  for (const s of [...marks(x.seams.filter(level).map(q => q.a[1])), b.y1]) out.push(line([b.x0 - k, s], [b.x0 - 3 * z, s], '#1d2224', 0.2), text(b.x0 - 3.6 * z, s, 2.5, say(s - b.y0, job), 'text-anchor="end" dominant-baseline="central"'));
  const W = w + left + spare, H = h + below + spare;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-boards="${e(x.surface.id)}" role="img" aria-label="Boards on ${e(x.surface.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left)} ${n(-b.y1 - spare)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

/** A sheet with the pieces that are cut from it, its long side across. */
export function sheetSvg(job: Job, plan: BoardPlan, sheet: BoardSheet, number: number): string {
  const [high, wide] = plan.sheet, k = wide / 74, m = 5 * k, out = [`<path fill="#fff" d="${path([[0, 0], [wide, 0], [wide, high], [0, high]])}"/>`];
  for (const f of sheet.left) out.push(`<path fill="#eef0ef" d="${path([[f.x0, f.y0], [f.x1, f.y0], [f.x1, f.y1], [f.x0, f.y1]])}"/><text x="${n((f.x0 + f.x1) / 2)}" y="${n(-(f.y0 + f.y1) / 2)}" font-size="${n(Math.min(2.3, (f.x1 - f.x0) / k / 9, (f.y1 - f.y0) / k / 2) * k)}" text-anchor="middle" dominant-baseline="central" fill="#5d676b">left ${e(say(f.x1 - f.x0, job))} × ${e(say(f.y1 - f.y0, job))}</text>`);
  for (const { piece: p, at, turned } of sheet.pieces) {
    const put = (r: Ring): Ring => r.map(([x, y]): Point => turned ? [at.x0 + p.box.y1 - y, at.y0 + x - p.box.x0] : [at.x0 + x - p.box.x0, at.y0 + y - p.box.y0]);
    out.push(`<path fill="none" stroke="#1d2224" stroke-width="${n(0.3 * k)}" stroke-dasharray="${n(k)} ${n(0.6 * k)}" d="${path([[at.x0, at.y0], [at.x1, at.y0], [at.x1, at.y1], [at.x0, at.y1]])}"/><path fill="#f6e9c8" fill-rule="evenodd" stroke="#1d2224" stroke-width="${n(0.4 * k)}" d="${[p.shape.outer, ...p.shape.holes].map(r => path(put(r))).join('')}"/>`);
    out.push(named({ label: p.label, size: turned ? [p.size[1], p.size[0]] : p.size }, roomIn({ outer: put(p.shape.outer), holes: p.shape.holes.map(put) }, at), k, job, 5));
  }
  out.push(`<path fill="none" stroke="#000" stroke-width="${n(0.6 * k)}" d="${path([[0, 0], [wide, 0], [wide, high], [0, high]])}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sheet ${number}" width="${n((wide + 2) / k)}mm" height="${n((high + m) / k)}mm" viewBox="${n(-k)} ${n(-high - k)} ${n(wide + 2 * k)} ${n(high + 2 * k)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

const cutWords = (c: CutOut, job: Job): string => c.round ? `${c.name}: round hole ${say(c.width, job)} across, middle ${say(c.left, job)} from the left, ${say(c.bottom, job)} up`
  : `${c.name}: ${c.notch ? 'notch' : 'hole'} ${say(c.width, job)} × ${say(c.height, job)}, ${c.left < 1 ? 'at the left edge' : `${say(c.left, job)} from the left`}, ${c.bottom < 1 ? 'at the bottom' : `${say(c.bottom, job)} up`}`;
/** How long opposite sides of a piece are that is not square: what a tape finds at its left and right, or bottom and top. */
function sidesOut({ shape: { outer }, box: b, cutOuts }: BoardPiece, job: Job): string {
  if (cutOuts.some(c => c.notch)) return 'a side is not square: cut to the drawing, or measure in place';
  const reach = (i: 0 | 1, at: number) => { const on = outer.filter(p => Math.abs(p[i] - at) < 1).map(p => p[1 - i]); return on.length > 1 ? Math.max(...on) - Math.min(...on) : 0; };
  const [left, right, bottom, top] = [reach(0, b.x0), reach(0, b.x1), reach(1, b.y0), reach(1, b.y1)];
  return Math.abs(left - right) > 1.5 ? `not square: ${say(left, job)} high at the left, ${say(right, job)} at the right` : Math.abs(bottom - top) > 1.5 ? `not square: ${say(bottom, job)} wide at the bottom, ${say(top, job)} at the top` : 'not square: cut to the drawing, or measure in place';
}
export type PieceRow = { piece: BoardPiece; sheet: number; about: string };
/** The cut list: every piece in the order it goes up, its sheet, and what is cut out of it. */
export function pieceRows(job: Job, plan: BoardPlan): PieceRow[] {
  const at = new Map(plan.sheets.flatMap((s, i) => s.pieces.map(p => [p.piece, i + 1] as const)));
  return plan.pieces.map(piece => ({ piece, sheet: at.get(piece)!, about: [piece.whole ? 'whole sheet' : '', piece.skew ? sidesOut(piece, job) : '', ...piece.cutOuts.map(c => cutWords(c, job)), piece.thin ? 'very narrow' : ''].filter(Boolean).join('; ') }));
}
/** Whole sheets by their pieces, and those that are cut with their number. */
export const sheetsApart = (plan: BoardPlan) => ({ whole: plan.sheets.flatMap(s => s.pieces.length === 1 && s.pieces[0].piece.whole ? [s.pieces[0].piece.label] : []), cut: plan.sheets.flatMap((s, i) => s.pieces.length === 1 && s.pieces[0].piece.whole ? [] : [{ sheet: s, number: i + 1 }]) });
export const planLine = (job: Job, plan: BoardPlan): string => `${plural(plan.sheets.length, 'sheet')} of ${plan.sheet.map(v => formatLength(v, job.units)).join(' × ')} for ${plural(plan.pieces.length, 'piece')} on ${formatArea(plan.area, job.units)}, ${plural(plan.screws, 'screw')}, ${formatRun(plan.seamLength, job.units)} of seams`;
/** What the sheet asks the reader to know before cutting. */
const BOARD_NOTES = ['Sizes are of the board as it stands on its wall, seen from the front, with the gaps already taken off. Measure on site before you cut.', 'Where two walls meet, the board that goes up first runs on behind the other: add the thickness of the board to that piece.', 'No spare sheet is counted, and nothing is added for the width of a saw cut: scoring and snapping loses nothing.'];

/** What a ceiling asks for besides, one line each, with where the spacing of its screws was read. */
export function ceilingNotes(plans: BoardPlan[]): string[] {
  const own = plans.filter(p => p.surfaces.some(x => x.joists)); if (!own.length) return [];
  return ['On a ceiling the long side of a sheet lies across the joists, and its ends meet on one. The joists are drawn the short way over the room, as far apart as the studs: find the real ones first, and enter which way they run and where the first one is.', 'Put wood along the walls too, so that the edges of the ceiling boards hold in something. The joists have to carry board, mortar and tile: ask a carpenter or engineer.',
    ...own.map(p => { const { every, says } = overheadOf(p.rule); return `Screws on the ceiling, ${p.part.name}: every ${every} in. ${says}`; })];
}

/** `curb`: whether the shower has one. */
export const boardNotes = (plans: BoardPlan[], curb = true): string[] => [...wallNotes(plans, curb), ...ceilingNotes(plans)];
function wallNotes(plans: BoardPlan[], curb: boolean): string[] {
  const down = plans.flatMap(p => p.surfaces).filter(x => x.first !== null), lead = down.filter(x => x.first).map(x => x.surface.name), after = down.filter(x => !x.first).map(x => x.surface.name);
  if (!down.length) return BOARD_NOTES;
  return [BOARD_NOTES[0], `These boards go up before the base of the shower and run down to the subfloor. ${curb ? 'The curb stands between them, so nothing is cut out for it. Blue dashes: where the drawn wall ends at the base and the curb.' : 'Blue dashes: where the drawn wall ends at the base.'}`,
    ...lead.length ? [`First ${lead.join(', ')}: its boards run into the corners as far as the studs, and that is in their sizes.`, ...after.length ? [`Then ${after.join(', ')}: the boards stop at those that are up.`] : [], 'The maker does not say which wall goes first: this is our choice.'] : [], BOARD_NOTES[2]];
}

/** Everything about the boards of a job, for the installer's package. Nothing when there are none. */
export function boardSection(job: Job): string {
  const plans = boardsOf(job);
  if (!plans.length) return '';
  const studs = job.build?.studs ?? inches(16);
  return `<section data-board-sheets=""><h2>Backer board</h2>${boardNotes(plans, workGroups(job).groups.has('curb')).map(t => `<p>${e(t)}</p>`).join('')}
${plans.map(plan => {
    const problems = boardProblems(plan, studs), { whole, cut } = sheetsApart(plan), rows = pieceRows(job, plan), walls = plan.surfaces.some(x => x.studs.length && !x.joists), ceiling = plan.surfaces.some(x => x.joists), floors = plan.surfaces.some(x => x.floor);
    return `<h3>${e(plan.part.name)}${madeBy(plan.part) ? `, ${e(madeBy(plan.part))}` : ''}</h3><p><b>${e(planLine(job, plan))}.</b></p>${problems.length ? `<ul class="bad">${problems.map(p => `<li>${e(p)}</li>`).join('')}</ul>` : ''}
<p class="soft">${walls ? `Studs are drawn ${formatLength(studs, job.units)} apart, the first one ${plan.surfaces.some(x => job.build?.boards?.some(b => b.surface === x.surface.id && b.first !== undefined)) ? 'where it was entered' : `that far from the left end${plan.surfaces.some(x => x.first !== null) ? ' of the bare framing' : ''}`}. Find the real ones first: if they are elsewhere, enter it under Cutting and print again. ` : ''}${floors ? 'The joints of the subfloor are not in the drawing: keep the seams off them. ' : ''}Screws: every ${plan.rule.wall === plan.rule.floor || !floors || !walls ? floors ? plan.rule.floor : plan.rule.wall : `${plan.rule.wall} in on walls and ${plan.rule.floor}`} in. ${e(plan.rule.says)} ${e(plan.rule.layout)}</p>
<div class="faces">${plan.surfaces.filter(isDrawn).map(x => `<div class="cut" style="border:0;padding:0"><h3>${e(x.surface.name)}: ${span(x.pieces.map(p => p.label))}</h3>${x.joists ? `<p class="soft">${e(lookingUp(job, x.surface))}</p>` : ''}${boardSvg(job, x)}${scaleNote(boardScale(x, job), job.units)}</div>`).join('')}</div>
<p class="soft">Gray: whole sheets. Yellow: cut boards. Dots: screws. ${walls || ceiling ? `Brown dashes: ${!ceiling ? 'studs' : walls ? 'studs, and joists of a ceiling' : 'joists'}. ` : ''}Numbers at the edges: seams from the left and from the bottom.</p>
<h3>Pieces to cut</h3><table data-board-list=""><tr><th>Done</th><th>Piece</th><th>Goes on</th><th class="n">Width × height</th><th class="n">Sheet</th><th>Cut out of it</th></tr>${rows.map(r => `<tr><td>☐</td><td><b>${r.piece.label}</b></td><td>${e(r.piece.surface.name)}</td><td class="n">${say(r.piece.size[0], job)} × ${say(r.piece.size[1], job)}</td><td class="n">${r.sheet}</td><td>${e(r.about)}</td></tr>`).join('')}</table>
<h3>How to cut the sheets</h3>${whole.length ? `<p>${plural(whole.length, 'sheet')} without a cut: ${whole.join(', ')}.</p>` : ''}<div class="cuts" style="grid-template-columns:repeat(3,1fr)">${cut.map(c => `<div class="cut"><b>Sheet ${c.number}</b>${sheetSvg(job, plan, c.sheet, c.number)}</div>`).join('')}</div>`;
  }).join('')}</section>`;
}
