// What goes in before the boards and the tile, on paper: the framing with its openings and solid wood, and the base of the shower with tray or mortar bed, drain,
// curb and glass, in plan and with heights, and the order in which its maker wants it built.
import { basePoints, bases, stepOver, slantOf, betweenStuds, baseSteps, BED_MM, HOLE_MOST, IN_BOX, TRAY_FALL, type Base } from '../core/base.ts';
import { BAR_WOOD } from '../core/blocking.ts';
import { framingWords, NOT_COUNTED, thickWords, together, type Curbless } from '../core/curbless.ts';
import { slantWords } from './curb.ts';
import { framing, framingPoints, GLASS_WOOD, STUD, topAt, type FramedWall } from '../core/framing.ts';
import { bounds, type Box, type Point } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { formatCut } from '../core/units.ts';
import { madeBy } from '../core/words.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';

const say = (mm: number, job: Job, unit = true) => formatCut(mm, job.units, unit);
const ul = (items: string[], bad = false) => items.length ? `<ul${bad ? ' class="bad"' : ''}>${items.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : '';

// ---- The base ----
const baseScale = (b: Base, job: Job) => scaleFrom(Math.max(b.size[0] / 108, (b.size[1] + 300) / 108, 5), job.units);
/** A line with its length, off the drawing. */
function measure(a: Point, b: Point, k: number, words: string): string {
  const up = Math.abs(a[0] - b[0]) < Math.abs(a[1] - b[1]), t = 1.1 * k, [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], tick = (p: Point): [Point, Point] => up ? [[p[0] - t, p[1]], [p[0] + t, p[1]]] : [[p[0], p[1] - t], [p[0], p[1] + t]], size = 2.6 * k;
  return `<path fill="none" stroke="#a3341f" stroke-width="${n(0.22 * k)}" d="${path([a, b], false)}${path(tick(a), false)}${path(tick(b), false)}"/><text transform="translate(${n(x)} ${n(-y)})${up ? ' rotate(-90)' : ''}" y="${n(-0.9 * k)}" font-size="${n(size)}" text-anchor="middle" fill="#a3341f" stroke="#fff" stroke-width="${n(0.7 * k)}" paint-order="stroke">${e(words)}</text>`;
}
/** A neo-angle shower in a right corner has its curb at the left, so the drain is measured from the wall at the right. */
const fromRight = (b: Base): boolean => slantOf(b) !== null && b.sides.some(s => s.kind === 'wall' && Math.abs(s.a[0] - s.b[0]) < 5 && s.a[0] > b.size[0] / 2);
/** The base from above, with the entrance at the bottom. */
export function baseSvg(job: Job, b: Base): string {
  const k = baseScale(b, job), [w, h] = b.size, out: string[] = [], text = (x: number, y: number, size: number, words: string, more = '') => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(size * k)}" text-anchor="middle" ${more}>${e(words)}</text>`;
  const turn = b.curb?.corner ?? null, c = b.curb && bounds(turn ? turn.runs.map(r => r.outline) : [b.curb.outline]), xl = turn ? Math.min(0, c!.x0) : 0, xr = turn ? Math.max(w, c!.x1) : w, low = Math.min(0, c ? c.y0 : 0, ...b.glass.flatMap(g => [g.a[1], g.b[1]]));
  out.push(`<path data-base="" fill="#eef0ef" stroke="#1d2224" stroke-width="${n(0.5 * k)}" d="${path(b.outline)}"/>`);
  if (b.curb && !turn) out.push(`<path data-curb="" fill="#f6e9c8" stroke="#1d2224" stroke-width="${n(0.35 * k)}" d="${path(b.curb.outline)}"/>`);
  if (turn) { // as it is cut from the ready curb: one run goes through at the corner, the other butts against it
    const boxes = turn.runs.map(r => { const q = bounds([r.outline]), cut = turn.plan?.cuts.find(x => x.label === r.label); for (const o of turn.runs) if (cut && o !== r && turn.plan!.corners.some(x => x.butts.label === r.label && x.past.label === o.label)) { const p = bounds([o.outline]); if (q.y1 - q.y0 > q.x1 - q.x0) { if (p.y0 > (q.y0 + q.y1) / 2) q.y1 = p.y0; else q.y0 = p.y1; } else if (p.x0 > (q.x0 + q.x1) / 2) q.x1 = p.x0; else q.x0 = p.x1; } return q; });
    turn.runs.forEach((r, i) => { const q = boxes[i], shape: Point[] = turn.plan && !turn.plan.corners.some(x => x.miter) ? [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]] : r.outline; out.push(`<path data-curb="${r.label}" fill="#f6e9c8" stroke="#1d2224" stroke-width="${n(0.35 * k)}" d="${path(shape)}"/>`, text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2 - k, 2.8, r.label, 'font-weight="700"')); });
  }
  for (const s of b.sides) {
    const [mx, my] = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], up = Math.abs(s.a[0] - s.b[0]) < Math.abs(s.a[1] - s.b[1]), long = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), outX = mx < w / 2 ? -1 : 1, outY = my < h / 2 ? -1 : 1;
    if (s.kind === 'wall') out.push(`<path fill="none" stroke="#5d676b" stroke-width="${n(1.6 * k)}" d="${path(up ? [[s.a[0] + outX * 0.8 * k, s.a[1]], [s.b[0] + outX * 0.8 * k, s.b[1]]] : [[s.a[0], s.a[1] + outY * 0.8 * k], [s.b[0], s.b[1] + outY * 0.8 * k]], false)}"/>`);
    if (s.kind === 'curb' || !s.name && s.kind !== 'open') continue;
    const words = s.name || 'Open', size = Math.min(2.8, long / k / words.length / 0.52), off = 3.6 * k;
    out.push(up ? `<text transform="translate(${n(mx + outX * off)} ${n(-my)}) rotate(${outX < 0 ? -90 : 90})" font-size="${n(size * k)}" font-weight="700" text-anchor="middle">${e(words)}</text>` : text(mx, my + (outY > 0 ? off - 1 * k : -off - 1.6 * k), size, words, 'font-weight="700"'));
  }
  const d = b.drain!, q = bounds([d.outline]);
  out.push(`<path data-drain="" fill="#1d4e6b" fill-opacity="0.35" stroke="#1d4e6b" stroke-width="${n(0.35 * k)}" d="${path(d.outline)}"/>`);
  if (b.tray && d.slot && q.y1 - q.y0 > q.x1 - q.x0) { // to a drain at the left or right
    const y = h * 0.3, [x0, x1]: [number, number] = d.at[0] > w / 2 ? [w * 0.18, w * 0.6] : [w * 0.82, w * 0.4], s = Math.sign(x1 - x0); out.push(`<path data-fall="" fill="none" stroke="#1d4e6b" stroke-width="${n(0.5 * k)}" d="${path([[x0, y], [x1, y]], false)}${path([[x1 - s * 2.4 * k, y - 1.6 * k], [x1, y], [x1 - s * 2.4 * k, y + 1.6 * k]], false)}"/>`, text((x0 + x1) / 2, y + 1.6 * k, 2.6, 'falls', 'fill="#1d4e6b"'));
  } else if (b.tray && d.slot) { // the way it falls
    const x = w * 0.7, [y0, y1]: [number, number] = d.at[1] > h / 2 ? [h * 0.18, h * 0.6] : [h * 0.82, h * 0.4], s = Math.sign(y1 - y0); out.push(`<path data-fall="" fill="none" stroke="#1d4e6b" stroke-width="${n(0.5 * k)}" d="${path([[x, y0], [x, y1]], false)}${path([[x - 1.6 * k, y1 - s * 2.4 * k], [x, y1], [x + 1.6 * k, y1 - s * 2.4 * k]], false)}"/>`, text(x + 7 * k, (y0 + y1) / 2, 2.6, 'falls', 'fill="#1d4e6b"'));
  }
  if (d.hole) {
    const [x, y] = d.hole, r = HOLE_MOST / 2;
    out.push(`<circle data-hole="" cx="${n(x)}" cy="${n(-y)}" r="${n(r)}" fill="none" stroke="#a3341f" stroke-width="${n(0.4 * k)}" stroke-dasharray="${n(1.4 * k)} ${n(0.9 * k)}"/><path fill="none" stroke="#a3341f" stroke-width="${n(0.3 * k)}" d="${path([[x - 1.8 * k, y], [x + 1.8 * k, y]], false)}${path([[x, y - 1.8 * k], [x, y + 1.8 * k]], false)}"/>`);
    out.push(fromRight(b) ? measure([x, h * 0.42], [w, h * 0.42], k, say(w - x, job)) : measure([0, h * 0.42], [x, h * 0.42], k, say(x, job)), measure([w - 5 * k, y], [w - 5 * k, h], k, h - y < 14 * k ? '' : say(h - y, job)), h - y < 14 * k ? text(w - 9 * k, y - 4 * k, 2.6, say(h - y, job), `fill="#a3341f" stroke="#fff" stroke-width="${n(0.7 * k)}" paint-order="stroke"`) : '');
  } else out.push(text((q.x0 + q.x1) / 2, q.y0 - 4 * k, 2.6, 'Outlet: see the drain', 'fill="#a3341f"'));
  for (const g of b.glass) out.push(`<path data-glass="" fill="none" stroke="#2f7f8f" stroke-width="${n(0.9 * k)}" d="${path([g.a, g.b], false)}"/>`);
  if (b.curb && c) out.push(text((c.x0 + c.x1) / 2, c.y0 - 4 * k, 2.8, b.glass.length ? 'Curb, with the glass in blue' : 'Curb', 'font-weight="700"'));
  // Overall sizes, clear of the names.
  const under = low - 11 * k, right = xr + 11 * k; out.push(measure([0, under], [w, under], k, say(w, job)), measure([right, 0], [right, h], k, say(h, job)));
  const x0 = xl - 8 * k, y1 = h + 8 * k, W = xr - xl + 22 * k, H = h - low + 23 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" style="max-width: none" data-base-plan="${e(b.id)}" role="img" aria-label="${e(b.name)} from above" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(x0)} ${n(-y1)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

/** Sizes to build the base by: what, and how much. */
export function baseRows(job: Job, b: Base): [string, string][] {
  const len = (v: number) => say(v, job), out: [string, string][] = [], { drain: d, tray, curb } = b;
  out.push([b.curb ? 'Floor between the boards and the curb' : b.curbless ? 'Floor from the boards to the entrance' : 'Floor between the boards', `${len(b.size[0])} × ${len(b.size[1])}`]);
  if (b.board) out.push(['The same between bare studs', betweenStuds(b).map(len).join(' × ')]);
  const across = slantOf(b); if (across) out.push(['Corner of the floor cut off by the slanted entrance, along the front', len(across[0])], ['The same along the side', len(across[1])], ['Slanted entrance, along the floor', len(Math.hypot(...across))]);
  if (curb?.corner?.plan) { const { cuts, count } = curb.corner.plan; for (const c of cuts) { if (c.slanted.length) { out.push([`Curb ${c.label}, ${slantWords(c)}, length of its long edge`, len(c.length)]); continue; } const into = curb.corner.plan.corners.filter(x => x.butts === c).map(x => x.past.label); out.push([into.length ? `Curb ${c.label}, butts against ${into.join(' and ')}, cut to length` : `Curb ${c.label}, goes through at the corner, cut to length`, len(c.length)]); } out.push(['Ready curbs to cut them from', `${count}`]); }
  else if (curb?.bought) out.push(['Curb, cut to length between the boards', len(Math.max(b.size[0], bounds([curb.outline]).x1 - bounds([curb.outline]).x0))]);
  if (tray) {
    out.push(['Tray as it is bought', `${len(tray.size[0])} × ${len(tray.size[1])}`]);
    for (const c of tray.cuts) if (Math.abs(c.by) > 1) out.push([c.where === 'ends' ? c.by > 0 ? 'Cut off one end, across the slope' : 'Fill up beside the tray with dry-pack mortar' : c.where === 'high' ? c.by > 0 ? 'Cut off the thicker end' : 'Fill up at the high end with dry-pack mortar' : c.by > 0 ? `Cut off beside: ${c.where}` : `Fill up with dry-pack mortar beside: ${c.where}`, len(Math.abs(c.by))]);
  }
  if (d?.hole) {
    const [x, y] = d.hole, [w, h] = b.size, right = fromRight(b), wall = d.side?.kind === 'wall' && b.board > 0 ? d.side : null;
    out.push(right ? ['Middle of the hole for the drain, from the right', `${len(w - x)}${b.board ? ` (${len(w - x + b.board)} from the studs)` : ''}`] : ['Middle of the hole for the drain, from the left', `${len(x)}${b.board ? ` (${len(x + b.board)} from the studs)` : ''}`], ['Middle of the hole, from the back', `${len(h - y)}${b.board && (!wall || h - y < h / 2) ? ` (${len(h - y + b.board)} from the studs)` : ''}`], ['Hole, at most', `${len(HOLE_MOST)} across`]);
  }
  if (b.low !== null) out.push([tray ? 'Top of the tray at the drain, over the subfloor' : 'Top of the mortar bed at the drain, over the subfloor', len(b.low)]);
  if (b.high !== null) out.push([tray && b.low === null ? 'Edge of the tray before it is cut, over the subfloor' : tray ? 'Top of the tray at its high end' : 'Top of the mortar bed at its highest edge', len(b.high)]);
  if (curb?.bought) out.push(['Curb that is bought, without tile', `${len(curb.bought.wide)} wide, ${len(curb.bought.high)} high`]);
  const step = stepOver(job, b); if (step !== null) out.push(['Step over the finished curb, from the tile of the floor outside', len(step)]);
  for (const g of b.glass) if (g.fromCurb !== null) out.push([`${g.name}: its middle, from the shower’s edge of the curb`, len(g.fromCurb)]);
  return out;
}

/** What stands on the subfloor on both sides of an entrance without a curb, layer by layer, so that it can be added up by hand. */
function entranceTable(job: Job, c: Curbless): string {
  const len = (v: number) => say(v, job), rows = (l: Curbless['room']) => l.map(x => `<tr><td>${e(x.what)}</td><td class="n">${thickWords(x.thick, len)}</td></tr>`).join(''), sum = (l: Curbless['room'], known: boolean) => l.length ? `<tr><td><b>${known ? 'Together' : 'Together, as far as it is known'}</b></td><td class="n"><b>${len(together(l))}</b></td></tr>` : '';
  return `<h3>Entrance without a curb</h3><table data-entrance=""><tr><th>In the shower, over the subfloor</th><th></th></tr>${rows(c.shower)}${sum(c.shower, c.step !== null)}<tr><th>In the room, over the subfloor</th><th></th></tr>${rows(c.room)}${sum(c.room, c.step !== null)}${c.step === null ? '' : `<tr><td><b>${c.step < 0 ? 'The shower would lie lower by' : 'The shower would stand higher by'}</b></td><td class="n"><b>${len(Math.abs(c.step))}</b></td></tr>`}</table><p class="soft">${NOT_COUNTED}</p>${c.solved ? `<p><b>As written down:</b> ${e(c.solved)}</p>` : ''}`;
}

/** Everything about the base of each shower. Nothing when there is none with a drain. `brief`: the drawing, its sizes and what to look at, without the order of work and the parts. */
export function baseSection(job: Job, brief = false): string {
  const list = bases(job); if (!list.length) return '';
  const len = (v: number) => say(v, job);
  return `<section data-base-sheet=""><h2>${list.some(b => b.curb) ? 'Shower base: drain, floor and curb' : 'Shower base: drain and floor'}</h2>${list.map(b => {
    const how = baseSteps(b), parts = Object.values(b.parts).filter(p => p !== undefined), k = baseScale(b, job), points = basePoints(b, len), box = b.parts.drain && IN_BOX[b.parts.drain.product ?? ''];
    return `${list.length > 1 ? `<h3>${e(b.name)}</h3>` : ''}<div class="columns" style="grid-template-columns: max-content 1fr"><div style="width: min-content">${baseSvg(job, b)}${scaleNote(k, job.units)}<p class="soft">From above, to the boards, before tile. Red ring: the hole through the subfloor.</p></div>
<div><table data-base-sizes="">${baseRows(job, b).map(([a, v]) => `<tr><td>${e(a)}</td><td class="n">${e(v)}</td></tr>`).join('')}</table>${b.low !== null || b.high !== null ? `<p class="soft">Heights are without the thin-set under it.${b.tray && b.low !== null ? ` Worked out from the height in the maker’s list and a fall of ${TRAY_FALL * 100}%: measure the tray itself.` : ''}${b.parts.bed ? ` ${len(BED_MM)} of mortar at the drain is our own starting value.` : ''}</p>` : ''}</div></div>
${points.length ? `<h3>Look at this first</h3>${ul(points, true)}` : ''}${b.curbless ? entranceTable(job, b.curbless) : ''}${brief ? '' : `
<h3>In this order</h3>${how ? `<p class="soft">${e(`Read in: ${how.source}.`)} Pages in brackets are those of that handbook. The handbook that comes with the parts and the local code decide.</p><ol data-base-steps="">${how.steps.map(t => `<li>${e(t)}</li>`).join('')}</ol>` : `<p class="bad">The instructions of these makers for ${b.curbless ? 'tray and drain' : 'tray, drain and curb'} were not read, so there are no steps here. Follow the ones that come with the parts.</p>`}
${parts.length ? `<h3>Parts</h3><table>${parts.map(p => `<tr><td style="padding: 0; border: 0">${e(p.name)}${madeBy(p) ? `, ${e(madeBy(p))}` : ''}</td></tr>`).join('')}</table>${box ? `<p>In the box of the drain: ${box}. They are not on the buying list again.</p>` : ''}` : ''}`}`;
  }).join('')}</section>`;
}

// ---- The framing ----
const frameScale = (x: FramedWall, job: Job) => scaleFrom(Math.max((x.box.x1 - x.box.x0) / 205, (x.box.y1 - x.box.y0) / 118, 6), job.units);
export function frameSvg(job: Job, x: FramedWall): string {
  const { box: b } = x, k = frameScale(x, job), w = b.x1 - b.x0, h = b.y1 - b.y0, out: string[] = [], left = 15 * k, below = 12 * k, spare = 4 * k;
  const bar = (q: Box, fill: string, more = '') => `<path fill="${fill}" stroke="#6b4a22" stroke-width="${n(0.2 * k)}" ${more} d="${path([[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]])}"/>`, text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * k)}" ${more}>${e(words)}</text>`;
  const wood = '#ead6b5', half = STUD / 2, stand = (s: number, y0: number, y1: number) => bar({ x0: s - half, x1: s + half, y0, y1 }, wood, 'data-stud=""');
  for (const s of [...x.ends, ...x.studs]) { // cut where an opening is
    const cut = x.gaps.filter(g => g.cut.includes(s)).sort((p, q) => p.box.y0 - q.box.y0); let from = b.y0;
    for (const g of cut) { out.push(stand(s, from, g.box.y0 - STUD)); from = g.box.y1 + STUD; }
    out.push(stand(s, from, topAt(x, s)));
  }
  out.push(bar({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y0 + STUD }, wood), Math.abs(topAt(x, b.x0) - topAt(x, b.x1)) < 1 ? bar({ x0: b.x0, x1: b.x1, y0: b.y1 - STUD, y1: b.y1 }, wood) : `<path data-slope="" fill="${wood}" stroke="#6b4a22" stroke-width="${n(0.2 * k)}" d="${path([[b.x0, topAt(x, b.x0) - STUD], [b.x1, topAt(x, b.x1) - STUD], [b.x1, topAt(x, b.x1)], [b.x0, topAt(x, b.x0)]])}"/>`);
  for (const g of x.gaps) {
    const q = g.box, lo = Math.max(b.x0, ...x.studs.filter(s => s < q.x0 && !g.cut.includes(s))), hi = Math.min(b.x1, ...x.studs.filter(s => s > q.x1 && !g.cut.includes(s)));
    const l = lo + (lo > b.x0 ? half : STUD), r = hi - (hi < b.x1 ? half : STUD);
    out.push(bar({ x0: l, x1: r, y0: q.y1, y1: q.y1 + STUD }, '#dcae6c'), bar({ x0: l, x1: r, y0: q.y0 - STUD, y1: q.y0 }, '#dcae6c'), bar({ x0: Math.min(q.x0, Math.max(l, q.x0 - STUD)), x1: q.x0, y0: q.y0, y1: q.y1 }, '#dcae6c'), bar({ x0: q.x1, x1: Math.max(q.x1, Math.min(r, q.x1 + STUD)), y0: q.y0, y1: q.y1 }, '#dcae6c'), bar(q, '#fff', `data-gap="${e(g.name)}"`), text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, Math.min(2.6, 1.6 * (q.x1 - q.x0) / k / g.name.length), g.name, 'text-anchor="middle" dominant-baseline="central"'));
  }
  for (const q of x.blocks) out.push(bar(q.box, q.kind === 'glass' ? '#a9d0d6' : '#dcae6c', `data-block="${q.kind}" fill-opacity="0.85"`));
  for (const q of x.blocks) if (q.kind === 'valve' || q.kind === 'pipe') out.push(`<circle cx="${n(q.at[0])}" cy="${n(-q.at[1])}" r="${n(q.kind === 'valve' ? 2 * k : 1.1 * k)}" fill="#fff" stroke="#1d4e6b" stroke-width="${n(0.5 * k)}"/>`);
  out.push(`<path fill="none" stroke="#000" stroke-width="${n(0.35 * k)}" d="${path(x.surface.outline)}"/>`);
  let last = -Infinity, low = false;
  for (const s of [...x.studs, b.x1]) { low = s - last < 14 * k && !low; last = s; out.push(`<path fill="none" stroke="#1d2224" stroke-width="${n(0.2 * k)}" d="${path([[s, b.y0 - k], [s, b.y0 - (low ? 6 : 3) * k]], false)}"/>`, text(s, b.y0 - (low ? 9 : 5.8) * k, 2.5, say(s - b.x0, job, false), 'text-anchor="middle"')); }
  let high = -Infinity;
  for (const v of [...new Set([...x.gaps.flatMap(g => [g.box.y0, g.box.y1]), ...x.blocks.filter(q => q.kind !== 'glass' && q.kind !== 'seam').map(q => q.at[1]), topAt(x, b.x0), topAt(x, b.x1), b.y1])].sort((p, q) => p - q)) { if (v - high < 3 * k) continue; high = v; out.push(`<path fill="none" stroke="#1d2224" stroke-width="${n(0.2 * k)}" d="${path([[b.x0 - k, v], [b.x0 - 3 * k, v]], false)}"/>`, text(b.x0 - 3.6 * k, v, 2.5, say(v - b.y0, job, false), 'text-anchor="end" dominant-baseline="central"')); }
  const W = w + left + spare, H = h + below + spare;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-frame="${e(x.surface.id)}" role="img" aria-label="Framing of ${e(x.surface.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left)} ${n(-b.y1 - spare)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}
const WHAT = { valve: 'Cross piece behind the valve body', pipe: 'Cross piece for the elbow of the pipe', glass: 'Upright wood behind the edge of the glass', seam: 'Upright wood behind a seam of the boards', bar: 'Cross piece behind both ends' } as const;

/** Openings and solid wood of every framed wall. Nothing when no board goes on studs, or a wall has neither. `brief`: the drawings, the list and what is wrong, without the advice. */
export function frameSection(job: Job, brief = false): string {
  const walls = framing(job).filter(x => x.gaps.length || x.blocks.length);
  if (!walls.length) return '';
  const len = (v: number) => say(v, job), points = [...bases(job).flatMap(b => b.curbless ? framingWords(b.curbless, len) : []), ...framingPoints(job, walls, len)], bare = walls.every(x => x.lift === 0), lifted = !bare && walls.some(x => x.lift !== null), rows = walls.flatMap(x => {
    const line = (what: string, l: string, v: number, size: string) => `<tr><td>${e(x.surface.name)}</td><td>${e(what)}</td><td class="n">${l}</td><td class="n">${len(v - x.box.y0)}</td>${lifted ? `<td class="n">${x.lift === null ? '' : len(v - x.box.y0 + x.lift)}</td>` : ''}<td class="n">${size}</td></tr>`;
    return [...x.gaps.map(g => line(g.ready ? `${g.name}: hole in the board` : `${g.name}: opening between the framing`, len(g.box.x0 - x.box.x0), g.box.y0, `${len(g.box.x1 - g.box.x0)} × ${len(g.box.y1 - g.box.y0)}${g.deep === null ? '' : ` × ${len(g.deep)} deep`}`)),
      ...x.blocks.map(b => line(b.kind === 'seam' ? WHAT.seam : `${WHAT[b.kind]}: ${b.name}`, len(b.at[0] - x.box.x0), b.kind === 'glass' || b.kind === 'seam' ? b.box.y0 : b.at[1], b.kind === 'glass' || b.kind === 'seam' ? `${len(b.box.y1 - b.box.y0)} tall` : b.kind === 'bar' ? `${len(b.box.x1 - b.box.x0)} × ${len(b.box.y1 - b.box.y0)}` : ''))];
  });
  return `<section data-frame-sheet=""><h2>Framing: openings and solid wood</h2>${brief ? '' : `<p>What the studs have to leave open and what has to be in the wall before the boards close it. Seen from the shower${bare ? ', measured between the bare studs and from the subfloor' : ', to the face of the boards'}; the studs are those of the board sheets.</p>`}
<div class="faces">${walls.map(x => `<div class="cut" style="border:0;padding:0"><h3>${e(x.surface.name)}</h3>${frameSvg(job, x)}${brief && walls.every(y => frameScale(y, job) === frameScale(x, job)) ? '' : scaleNote(frameScale(x, job), job.units)}</div>`).join('')}</div>${brief && walls.every(y => frameScale(y, job) === frameScale(walls[0], job)) ? scaleNote(frameScale(walls[0], job), job.units) : ''}
<p class="soft">Light: studs and plates. Darker: header, sill and cross pieces. Blue: wood for the glass. Numbers at the edges: middles of the studs from the left, and heights from ${bare ? 'the subfloor' : 'the bottom of the wall'}.${bare ? ' The black line inside is the wall as it is tiled.' : ''}</p>
<table data-frame-list=""><tr><th>Wall</th><th>What</th><th class="n">From the left</th><th class="n">${bare ? 'From the subfloor' : 'From the bottom of the wall'}</th>${lifted ? '<th class="n">Over the subfloor</th>' : ''}<th class="n">Size</th></tr>${rows.join('')}</table>
<p class="soft">From the left: to the near side of an opening, and to the middle of a pipe, a bar or the glass. An opening for a niche built of board is larger than the niche by the board on each side.${lifted ? ' Heights over the subfloor count the base of the shower, without thin-set.' : ''}</p>
${points.length ? ul(points, true) : ''}${brief ? '' : `<ul>${[
    'The valve sets how deep its cross piece sits: see its depth under Fixtures and glass, and hold the real body against a scrap of board, mortar and tile.',
    `Wood for the glass is drawn ${len(GLASS_WOOD)} wide, which is our own starting value. The manual of the door says where its screws go. Where a stud stands there already, fill only the rest.`,
    ...walls.some(x => x.gaps.some(g => !g.ready)) ? ['The boards that line a niche go behind the board of the wall: its two sides stand between sill and top, and its back between the four others. Then the sizes of the board list fit.'] : [],
    ...walls.some(x => x.blocks.some(b => b.kind === 'bar')) ? [`Wood behind a grab bar is drawn ${len(BAR_WOOD.high)} high and ${len(BAR_WOOD.past)} longer than the bar at each end, which is our own starting value. The sheet that comes with the bar says where its screws go.`] : [],
    'Grab bars, seats that hang and other heavy things are screwed into solid wood, not into board. Put wood in now for any that may come later, and write down where it is.',
    'How the wall is framed and nailed, and whether it may be cut, is for a carpenter and the local code to say.'].map(t => `<li>${e(t)}</li>`).join('')}</ul>`}</section>`;
}
