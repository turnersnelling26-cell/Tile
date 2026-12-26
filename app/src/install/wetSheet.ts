// Waterproofing on paper: every wall and floor with its strips, laps, bands and seals, how the strips come off the roll, how much of a liquid goes on each
// surface, the order to work in, and the water test to sign.
import { scaleFrom, scaleNote } from '../make/scale.ts';
import { bounds, type Box, type Point, type Poly, type Ring } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { insideOf } from '../core/openings.ts';
import { meetings } from '../core/sides.ts';
import { isCeiling, toRoom } from '../core/surface.ts';
import { onSurface } from '../core/things.ts';
import { READY_NICHES } from '../core/niches.ts';
import { READY_SEATS, seatFix, seatHangs, seatKinds } from '../core/seats.ts';
import { formatArea, formatCut, formatLength, formatRun, inches, type Units } from '../core/units.ts';
import { gallons, hasWet, runRows, wetPlan, type Face, type Roll, type RunRow, type Sheeting, type WetPlan } from '../core/wet.ts';
import { MEMBRANE_NOTE, membraneOf } from '../core/curbless.ts';
import { steamFound } from '../core/steam.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { named, roomIn, span } from './boardSheet.ts';

export const wetOf = (job: Job): WetPlan => wetPlan(job);
const all = (p: Poly) => [p.outer, ...p.holes].map(r => path(r)).join(''), say = (mm: number, job: Job) => formatCut(mm, job.units, false);
const TINT = ['#fbe2cc', '#f6d2b3'], LAP = '#e07a35', BAND = '#b9501c';
/** How much liquid, in the unit on the pail. */
export const pailWords = (litres: number, job: Job) => job.units === 'in' ? gallons(litres) < 0.095 ? `${Math.max(1, Math.round(gallons(litres) * 128))} fl oz` : `${gallons(litres).toFixed(1)} gal` : litres < 0.95 ? `${Math.max(1, Math.round(litres * 100)) * 10} ml` : `${litres.toFixed(1)} l`;
const mils = (v: number, job: Job) => job.units === 'in' ? `${Math.round(v)} mils` : `${(v * 0.0254).toFixed(2)} mm`;
export const RUN_WORDS: Record<RunRow['kind'], string> = { inside: 'Inside corner', outside: 'Outside edge', seam: 'Seam', screws: 'Row of screws' };
export const SPOT_WORDS = { inside: 'Ready inside corner', outside: 'Ready outside corner', pipe: 'Pipe', valve: 'Mixing valve', drain: 'Drain' } as const;
/** Sides of a niche are a plain piece each: the list says all there is to say. */
export const isDrawnWet = (f: Face): boolean => Math.min(f.box.x1 - f.box.x0, f.box.y1 - f.box.y0) >= inches(14) || f.box.y1 - f.box.y0 >= inches(48);

const wetScale = ({ box: b }: Face, job: Job): number => scaleFrom(Math.max((b.x1 - b.x0) / 205, (b.y1 - b.y0) / 118, 6), job.units);
/** One face seen from the tiled side. `zoom` makes the lettering larger, for a small drawing on the screen. */
export function wetSvg(job: Job, plan: WetPlan, face: Face, zoom = 1): string {
  const b = face.box, w = b.x1 - b.x0, h = b.y1 - b.y0, k = wetScale(face, job), z = k * zoom, left = 15 * z, below = 12 * z, spare = 4 * k, about = plan.faces.find(x => x.face === face)!, sheet = plan.sheets.flatMap(s => s.faces).find(x => x.face === face), out: string[] = [];
  const text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`, line = (p: Point, q: Point, color: string, wide: number, more = '') => `<path fill="none" stroke="${color}" stroke-width="${n(wide * k)}" ${more} d="${path([p, q], false)}"/>`;
  const id = `lap-${face.id.replace(/[^\w-]/g, '')}`;
  out.push(`<defs><pattern id="${id}" width="${n(1.6 * k)}" height="${n(1.6 * k)}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${n(0.6 * k)}" height="${n(1.6 * k)}" fill="${LAP}"/></pattern></defs>`);
  if (sheet) out.push(...sheet.strips.map((s, i) => `<path data-strip="${s.label}" fill="${TINT[i % 2]}" fill-rule="evenodd" stroke="#1d2224" stroke-width="${n(0.35 * k)}" d="${all(s.shape)}"/>`), ...sheet.laps.map(l => `<path data-lap="" fill="url(#${id})" stroke="none" d="${all(l)}"/>`));
  else out.push(...face.shape.map(p => `<path data-cover="${about.how}" fill="${{ sheet: '#fff', liquid: '#f3cdc6', ready: '#e3e6e4', open: '#fff' }[about.how]}" fill-rule="evenodd" d="${all(p)}"/>`));
  // Bands: how far each covers this face. Rows and seams lie on both sides of their line.
  const mine = plan.runs.flatMap(r => r.on.filter(o => o.face === face).map(o => ({ r, o })));
  for (const { r, o } of mine) {
    const [dx, dy] = [o.b[0] - o.a[0], o.b[1] - o.a[1]], long = Math.hypot(dx, dy) || 1, side: Point = o.inward ? o.inward : [-dy / long, dx / long], from = o.inward ? 0 : -o.wide, at = ([x, y]: Point, d: number): Point => [Math.min(b.x1, Math.max(b.x0, x + side[0] * d)), Math.min(b.y1, Math.max(b.y0, y + side[1] * d))];
    out.push(`<path data-run="${r.label}" fill="${BAND}" fill-opacity="${r.kind === 'screws' ? 0.16 : 0.3}" stroke="${BAND}" stroke-width="${n(0.2 * k)}" d="${path([at(o.a, from), at(o.b, from), at(o.b, o.wide), at(o.a, o.wide)])}"/>`);
  }
  for (const s of face.surfaces) for (const o of s.openings) if (o.type === 'niche' || o.type === 'window' || o.type === 'door') { const q = bounds([o.outline]), size = Math.min(2.4, 1.6 * (q.x1 - q.x0) / z / Math.max(1, o.name.length)); if (face.surfaces.length === 1) out.push(`<path fill="#fff" stroke="#1d2224" stroke-width="${n(0.25 * k)}" d="${path(o.outline)}"/>`, size > 0.9 ? text((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, size, o.name, 'text-anchor="middle" dominant-baseline="central"') : ''); }
  // The name of a strip keeps clear of a pipe that goes through its middle.
  const clear = (q: Box): Box => { for (const s of plan.spots) if (s.kind === 'pipe' || s.kind === 'valve') for (const o of s.on) { const [x, y] = o.at; if (o.face === face && x > q.x0 && x < q.x1 && Math.abs(y - (q.y0 + q.y1) / 2) < 8 * z && Math.abs(x - (q.x0 + q.x1) / 2) < (q.x1 - q.x0) / 4) q = { ...q, x1: x - 2 * z }; } return q; };
  if (sheet) out.push(...sheet.strips.map(s => named(s, clear(roomIn(s.shape, s.box)), z, job)));
  else if (about.how === 'liquid' || about.how === 'open') { const coat = plan.coats.flatMap(c => c.faces).find(x => x.face === face), words = coat ? [formatArea(coat.area, job.units), coat.litres === null ? '' : `${pailWords(coat.litres, job)} in all`] : ['nothing chosen']; words.filter(Boolean).forEach((t, i) => out.push(text((b.x0 + b.x1) / 2, b.y0 + h * (h > 60 * z ? 0.28 : 0.5) - i * 4.4 * z, 3.4, t, `text-anchor="middle" stroke="#fff" stroke-width="${n(0.8 * z)}" stroke-linejoin="round" paint-order="stroke"${about.how === 'open' ? ' fill="#c23b22"' : ''}`))); }
  for (const s of plan.spots) for (const o of s.on) if (o.face === face) {
    const [x, y] = o.at, r = 1.5 * z;
    if (s.kind === 'inside' || s.kind === 'outside') out.push(`<path data-spot="${s.kind}" fill="${s.kind === 'inside' ? '#1d4e6b' : '#fff'}" stroke="#1d4e6b" stroke-width="${n(0.5 * z)}" d="${path([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]])}"/>`);
    else if (s.kind === 'drain') out.push(`<path data-spot="drain" fill="#1d4e6b" fill-opacity="0.75" d="${path([[x - o.size[0] / 2, y - o.size[1] / 2], [x + o.size[0] / 2, y - o.size[1] / 2], [x + o.size[0] / 2, y + o.size[1] / 2], [x - o.size[0] / 2, y + o.size[1] / 2]])}"/>`);
    else { const d = Math.max(o.size[0] / 2, 1.4 * z); out.push(`<circle data-spot="${s.kind}" cx="${n(x)}" cy="${n(-y)}" r="${n(d)}" fill="#fff" stroke="#1d4e6b" stroke-width="${n(0.6 * z)}"/>`, text(x + d + z, y, 2, s.name, `dominant-baseline="central" fill="#1d4e6b" stroke="#fff" stroke-width="${n(0.5 * z)}" paint-order="stroke"`)); }
  }
  // Each band by its number, once on a face, at the middle of its longest piece here.
  for (const [label, list] of Map.groupBy(mine, x => x.r.label)) {
    const { o } = list.toSorted((p, q) => Math.hypot(q.o.b[0] - q.o.a[0], q.o.b[1] - q.o.a[1]) - Math.hypot(p.o.b[0] - p.o.a[0], p.o.b[1] - p.o.a[1]))[0], third = o.inward ? 0.5 : 0.28, off = o.inward ? Math.max(o.wide / 2, 2 * z) : 0;
    out.push(text(o.a[0] + (o.b[0] - o.a[0]) * third + (o.inward?.[0] ?? 0) * off, o.a[1] + (o.b[1] - o.a[1]) * third + (o.inward?.[1] ?? 0) * off, 2.3, label, `text-anchor="middle" dominant-baseline="central" fill="#7a2f0c" font-weight="700" stroke="#fff" stroke-width="${n(0.6 * z)}" paint-order="stroke"`));
  }
  out.push(...face.shape.map(p => `<path fill="none" stroke="#000" stroke-width="${n(0.5 * k)}" d="${path(p.outer)}"/>`));
  // Where each strip begins, from the left and from the bottom, as a tape reads it: strips above and to the right lie over the one before.
  const marks = (at: number[]) => [...new Set(at.map(v => +v.toFixed(1)))].sort((p, q) => p - q), starts = (i: 'x0' | 'y0') => sheet ? sheet.strips.map(s => s.box[i]).filter(v => v > b[i] + 1 && sheet.laps.some(l => Math.abs(bounds([l.outer])[i] - v) < 1)) : [];
  let last = -Infinity, low = false;
  for (const s of [...marks(starts('x0')), b.x1]) { low = s - last < 14 * z && !low; last = s; out.push(line([s, b.y0 - k], [s, b.y0 - (low ? 6 : 3) * z], '#1d2224', 0.2), text(s, b.y0 - (low ? 9 : 5.8) * z, 2.5, say(s - b.x0, job), 'text-anchor="middle"')); }
  for (const s of [...marks(starts('y0')), b.y1]) out.push(line([b.x0 - k, s], [b.x0 - 3 * z, s], '#1d2224', 0.2), text(b.x0 - 3.6 * z, s, 2.5, say(s - b.y0, job), 'text-anchor="end" dominant-baseline="central"'));
  const W = w + left + spare, H = h + below + spare;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-wet="${e(face.id)}" role="img" aria-label="Waterproofing on ${e(face.name)}" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - left)} ${n(-b.y1 - spare)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

export type Unfolded = { name: string; back: Face; /** Each face with where its points go on the flat drawing. */ parts: { face: Face; role: 'back' | 'left' | 'right' | 'sill' | 'top'; at: (p: Point) => Point }[] };
/** Niches built on site, opened out flat: the back in the middle, and its four sides folded outwards. Ready-made ones are sealed at their flange only. */
export function openedNiches(job: Job, plan: WetPlan): Unfolded[] {
  const all = meetings(job);
  return job.surfaces.flatMap(wall => wall.openings.filter(o => o.type === 'niche' && !o.ready).flatMap((o): Unfolded[] => {
    const ids = insideOf(wall, o, all), faces = plan.faces.filter(x => x.how !== 'open' && x.face.surfaces.some(s => ids.includes(s.id))).map(x => x.face), back = faces.find(f => { const s = f.surfaces[0]; return Math.abs(s.place.tiltDeg - 90) < 1 && Math.abs(((s.place.turnDeg - wall.place.turnDeg) % 360 + 540) % 360 - 180) < 1; });
    if (!back || faces.length < 3 || faces.some(f => f.surfaces.length > 1)) return [];
    const b = back.box, plane = back.surfaces[0];
    return [{ name: o.name, back, parts: faces.map(face => {
      if (face === back) return { face, role: 'back' as const, at: (p: Point) => p };
      const on = (p: Point) => onSurface(plane, toRoom(face.surfaces[0], p)), [u, v] = on([(face.box.x0 + face.box.x1) / 2, (face.box.y0 + face.box.y1) / 2]), off = { left: b.x0 - u, right: u - b.x1, sill: b.y0 - v, top: v - b.y1 }, role = (['left', 'right', 'sill', 'top'] as const).toSorted((p, q) => off[q] - off[p])[0];
      return { face, role, at: (p: Point): Point => { const [x, y, out] = on(p); return role === 'left' ? [b.x0 - out, y] : role === 'right' ? [b.x1 + out, y] : role === 'sill' ? [x, b.y0 - out] : [x, b.y1 + out]; } };
    }) }];
  }));
}
/** How large the opened niche is on the drawing (mm). */
const flatBox = (x: Unfolded): Box => bounds(x.parts.flatMap(p => p.face.shape.map(q => q.outer.map(p.at))));
export const nicheScale = (job: Job, x: Unfolded): number => { const b = flatBox(x); return scaleFrom(Math.max((b.x1 - b.x0) / 150, (b.y1 - b.y0) / 90, 4), job.units); };
export function nicheSvg(job: Job, plan: WetPlan, x: Unfolded, zoom = 1): string {
  const b = flatBox(x), k = nicheScale(job, x), z = k * zoom, out: string[] = [], edge = 20 * z, back = x.back.box;
  const text = (px: number, py: number, size: number, words: string, more = '') => `<text x="${n(px)}" y="${n(-py)}" font-size="${n(size * z)}" ${more}>${e(words)}</text>`, middle = 'text-anchor="middle" dominant-baseline="central"', halo = `stroke="#fff" stroke-width="${n(0.6 * z)}" stroke-linejoin="round" paint-order="stroke"`;
  for (const { face, at } of x.parts) out.push(...face.shape.map(q => `<path fill="#f3f1ec" d="${path(q.outer.map(at))}"/>`));
  const marks = new Map<string, { at: Point; long: number }>();
  for (const { face, at } of x.parts) for (const r of plan.runs) for (const o of r.on) if (o.face === face) {
    const q = face.box, [dx, dy] = [o.b[0] - o.a[0], o.b[1] - o.a[1]], long = Math.hypot(dx, dy) || 1, side: Point = o.inward ?? [-dy / long, dx / long], from = o.inward ? 0 : -o.wide, put = ([u, v]: Point, d: number): Point => at([Math.min(q.x1, Math.max(q.x0, u + side[0] * d)), Math.min(q.y1, Math.max(q.y0, v + side[1] * d))]);
    out.push(`<path data-run="${r.label}" fill="${BAND}" fill-opacity="${r.kind === 'screws' ? 0.16 : 0.3}" stroke="${BAND}" stroke-width="${n(0.2 * k)}" d="${path([put(o.a, from), put(o.b, from), put(o.b, o.wide), put(o.a, o.wide)])}"/>`);
    // The number of a band once, on its longest line.
    const m: Point = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], reach = o.inward ? Math.min(o.wide, side[0] ? q.x1 - q.x0 : q.y1 - q.y0) / 2 : 0;
    if (long > (marks.get(r.label)?.long ?? 0) + 1) marks.set(r.label, { at: at([m[0] + side[0] * reach, m[1] + side[1] * reach]), long });
  }
  for (const { face, at } of x.parts) out.push(...face.shape.map(q => `<path fill="none" stroke="#000" stroke-width="${n(0.45 * k)}" d="${path(q.outer.map(at))}"/>`));
  for (const s of plan.spots) if (s.kind === 'inside' || s.kind === 'outside') for (const o of s.on) { const part = x.parts.find(p => p.face === o.face); if (part) { const [u, v] = part.at(o.at), q = 1.3 * z; out.push(`<path data-spot="${s.kind}" fill="${s.kind === 'inside' ? '#1d4e6b' : '#fff'}" stroke="#1d4e6b" stroke-width="${n(0.5 * z)}" d="${path([[u - q, v - q], [u + q, v - q], [u + q, v + q], [u - q, v + q]])}"/>`); } }
  for (const [label, m] of marks) out.push(text(m.at[0], m.at[1], 2.4, label, `${middle} fill="#7a2f0c" font-weight="700" ${halo}`));
  const [cx, cy] = [(back.x0 + back.x1) / 2, (back.y0 + back.y1) / 2], NAMES = { back: 'Back', left: 'Left side', right: 'Right side', sill: 'Sill', top: 'Top' };
  out.push(text(cx, cy + 2 * z, 3, NAMES.back, `${middle} ${halo}`), text(cx, cy - 2 * z, 2.6, `${say(back.x1 - back.x0, job)} × ${say(back.y1 - back.y0, job)}`, `${middle} ${halo}`));
  for (const { face, role, at } of x.parts) if (role !== 'back') {
    const q = bounds(face.shape.map(p => p.outer.map(at))), deep = say(role === 'left' || role === 'right' ? q.x1 - q.x0 : q.y1 - q.y0, job), words = `${NAMES[role]}, ${deep}`, up = role === 'left' ? `transform="rotate(-90 ${n(q.x0 - 5 * z)} ${n(-cy)})"` : `transform="rotate(-90 ${n(q.x1 + 5 * z)} ${n(-cy)})"`;
    out.push(role === 'left' ? text(q.x0 - 5 * z, cy, 2.6, words, `${middle} ${up}`) : role === 'right' ? text(q.x1 + 5 * z, cy, 2.6, words, `${middle} ${up}`) : text(cx, role === 'sill' ? q.y0 - 5 * z : q.y1 + 5 * z, 2.6, words, middle));
  }
  const W = b.x1 - b.x0 + edge, H = b.y1 - b.y0 + edge;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" data-niche="${e(x.back.id)}" role="img" aria-label="Inside of ${e(x.name)}, opened out flat" width="${n(W / k)}mm" height="${n(H / k)}mm" viewBox="${n(b.x0 - edge / 2)} ${n(-b.y1 - edge / 2)} ${n(W)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

/** A roll as it is cut, in lengths that fit the page, each beginning at a cut that goes right across. */
export function rollSvg(job: Job, { roll: [, wide] }: Sheeting, roll: Roll, number: number): string {
  const most = 4200, cuts = [0, ...new Set(roll.pieces.map(p => +p.at.x1.toFixed(1)))].filter(x => !roll.pieces.some(p => p.at.x0 < x - 1 && p.at.x1 > x + 1)).sort((a, b) => a - b), rows: [number, number][] = [];
  for (let i = 1, from = 0; i < cuts.length; i++) if (i === cuts.length - 1 || cuts[i + 1] - from > most) { rows.push([from, cuts[i]]); from = cuts[i]; }
  const long = Math.max(most, ...rows.map(([a, b]) => b - a)), k = long / 180, step = wide + 9 * k, out: string[] = [];
  rows.forEach(([a, b], r) => {
    const put = (x: number, y: number): Point => [x - a, y - r * step], box = (q: Box): Ring => [put(q.x0, q.y0), put(q.x1, q.y0), put(q.x1, q.y1), put(q.x0, q.y1)];
    out.push(`<path fill="#eef0ef" stroke="#000" stroke-width="${n(0.5 * k)}" d="${path(box({ x0: a, x1: b, y0: 0, y1: wide }))}"/><text x="0" y="${n(r * step + 4 * k)}" font-size="${n(3 * k)}">${e(`${formatRun(a, job.units)} to ${formatRun(b, job.units)} on the roll`)}</text>`);
    for (const { strip, at, turned } of roll.pieces) if (at.x0 >= a - 1 && at.x1 <= b + 1) { const q = bounds([box(at)]); out.push(`<path fill="${TINT[0]}" stroke="#1d2224" stroke-width="${n(0.35 * k)}" d="${path(box(at))}"/>`, named({ label: strip.label, size: turned ? [strip.size[1], strip.size[0]] : strip.size }, q, k, job, 5)); }
  });
  const H = (rows.length - 1) * step + wide + 6 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Roll ${number}" width="${n((long + 2 * k) / k)}mm" height="${n(H / k)}mm" viewBox="${n(-k)} ${n(-wide - k)} ${n(long + 2 * k)} ${n(H)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

/** Strips in the order they are set. */
export const stripRows = (s: Sheeting) => s.strips.map(strip => ({ strip, roll: s.rolls.findIndex(r => r.pieces.some(p => p.strip === strip)) + 1 }));
/** What each part does, in one line for the head of the page. */
export function wetLines(job: Job, p: WetPlan): string[] {
  const ready = Map.groupBy(p.faces.filter(x => x.how === 'ready'), x => x.by), band = p.runs.filter(r => r.by === 'band').reduce((t, r) => t + r.length, 0), inCorners = p.runs.filter(r => r.by === 'band' && r.kind === 'inside').reduce((t, r) => t + r.length, 0), atDoor = p.runs.filter(r => r.entrance).reduce((t, r) => t + r.length, 0), past = atDoor ? membraneOf(job) : '', bead = p.runs.filter(r => r.by === 'sealant').reduce((t, r) => t + r.length, 0), of = (kind: string) => p.spots.filter(s => s.kind === kind).length;
  return [
    ...p.sheets.map(s => `${s.material.name}: ${plural(s.strips.length, 'strip')} from ${plural(s.rolls.length, 'roll')} for ${formatArea(s.area, job.units)}, laps of ${formatLength(inches(s.rule.lap), job.units)}`),
    ...p.coats.map(c => `${c.material.name}: ${formatArea(c.area, job.units)}${c.litres === null ? '' : `, ${pailWords(c.litres, job)} for ${c.rule.coats ? `all ${c.rule.coats} coats` : 'all coats'}`}${c.mils === null ? '' : `, about ${mils(c.mils, job)} wet for each`}, before waste`),
    ...[...ready].map(([by, on]) => `${by}: waterproof itself on ${on.map(x => x.face.name).join(', ')}`),
    ...band ? [`${p.rule?.must ? p.rule.band : 'Corners to coat first'}: ${formatRun(band, job.units)}`, ...p.rule?.must && inCorners > 0 && band - inCorners - atDoor > 0 ? [`Of it ${formatRun(inCorners, job.units)} in inside corners and ${formatRun(band - inCorners - atDoor, job.units)} on seams, screws and outside edges: the buying list has a line for each`] : []] : [], ...bead ? [`Sealant on the seams of boards: ${formatRun(bead, job.units)}`] : [],
    ...atDoor ? [`At the entrance without a curb: ${formatRun(atDoor, job.units)}`] : [], ...past ? [`${MEMBRANE_NOTE} ${past.replace(/\.$/, '')}`] : [],
    ...p.steam && p.rule?.band === 'RedGard Seam Tape' ? ['RedGard Seam Tape, ready corners and seals for pipes and valve are not in the catalog, so they are not on the buying list: the lengths here are before waste'] : [],
    `To seal: ${(['inside', 'outside', 'pipe', 'valve', 'drain'] as const).filter(of).map(s => plural(of(s), s === 'inside' ? 'inside corner' : s === 'outside' ? 'outside corner' : s === 'valve' ? 'mixing valve' : s)).join(', ') || 'nothing goes through'}`,
  ];
}
const labels = (rows: { label: string }[]) => span([...new Set(rows.map(r => r.label))].sort((a, b) => +a.slice(1) - +b.slice(1)));
/** What steam asks for besides. The makers' words come with their page; what is our own or was not read says so. */
function steamSteps(job: Job, p: WetPlan): string[] {
  if (!p.steam) return [];
  const board = p.faces.some(x => x.how === 'ready' && /^HYDRO BAN Board/.test(x.by)), L = p.rule?.maker === 'LATICRETE', above = p.faces.filter(x => x.face.surfaces.some(s => s.steam && isCeiling(s)) && !/niche/i.test(x.face.group)), pan = job.parts.some(x => x.role === 'tray' && x.count > 0 && x.product?.startsWith('laticrete')), drains = p.spots.some(s => s.kind === 'drain');
  return [
    'This is a steam shower. Steam reaches every wall, the ceiling, niches and benches up to the top, so no seam, corner, screw or pipe may stay open anywhere.',
    ...board ? ['HYDRO BAN Board: in a steam room only the tape in fortified thin-set is allowed on seams and corners, not the sealant and not the liquid membrane (its data sheet, page 3). Leave HYDRO BAN Adhesive & Sealant off: its own sheet rules it out for steam (page 2).'] : [],
    ...board && pan ? ['At the edge of a ready shower pan the same page still asks for a bead of that sealant under the board. The two sheets do not agree there: ask LATICRETE before the boards go up.'] : [],
    ...L && drains ? ['The HYDRO BAN Drain Collar is not for steam showers (its data sheet, page 2).'] : [],
    ...above.length ? [`${above.map(x => x.face.name).join(', ')}: sealed like the walls, and its corners to them too. ${board ? 'Here the board needs tab washers with its screws every 6 in and framing at most 16 in apart, and the finish weighs at most 7.5 lb per sq ft (its data sheet, pages 2 and 4). Cover washers and screws with the tape as well.' : 'What the maker asks for overhead was not read: ask before it goes up.'}`] : [],
    ...(steamFound(job)?.buts ?? []).filter(t => !t.startsWith('HYDRO BAN Board')).map(t => `For steam: ${t}`),
  ];
}
/** What to do, in the order to do it. Where a maker is silent the text says that it is ours. */
export function wetSteps(job: Job, p: WetPlan): string[] {
  const r = p.rule, out: string[] = [], rows = runRows(p), of = (kind: RunRow['kind'], by: RunRow['by'] = 'band') => rows.filter(x => x.kind === kind && x.by === by), len = (v: number) => formatLength(inches(v), job.units), pipes = p.spots.filter(s => s.kind === 'pipe' || s.kind === 'valve'), drains = p.spots.filter(s => s.kind === 'drain');
  if (!r) return out;
  out.push('Check that everything is solid, clean and flat, that the drain is fixed, and that the shower floor falls to it all the way.', ...steamSteps(job, p));
  const beads = rows.filter(x => x.by === 'sealant'); if (beads.length) out.push(`Boards: seal seams and corners ${labels(beads)} and every screw with the sealant their maker names.`);
  const corners = [...of('inside')], wide = corners.filter(x => x.wide), edges = [...of('outside')], seams = [...of('seam').filter(x => !x.entrance), ...of('screws')], doors = rows.filter(x => x.entrance), cornerWords = r.cove ? `${len(r.corner)} wide on both sides` : `${r.kind === 'sheet' ? `at least ${len(2)}` : r.corner === 2 ? `more than ${len(2)}` : `about ${len(r.corner)}`} on each side`;
  for (const [product, all] of Map.groupBy(p.niches, x => x.ready.product)) { const n = READY_NICHES[product]; if (n) out.push(`${[...new Set(all.map(x => x.opening.name))].join(', ')}: ready-made. ${n.fix} ${[...new Set(all.map(x => x.membrane ? n.membrane : n.board))].join(' ')} Read in: ${n.source}.`); }
  for (const line of new Set(seatKinds(job).flatMap(x => { const n = READY_SEATS[x.product]; return n ? [`Ready-made seat: ${seatFix(x.product, seatHangs(job, x))} ${n.seal} Read in: ${n.source}.`] : []; }))) out.push(line);
  if (r.kind === 'sheet') {
    const first = r.maker === 'LATICRETE'; if (first) out.push(r.corners); // it wants the ready corners in before any tape
    if (seams.length) out.push(`Seal the boards with ${r.band}, centered: ${labels(seams)}, on every seam and every row of screws.`);
    for (const s of p.sheets) out.push(`Set strips ${span(s.strips.map(x => x.label))} of ${s.material.name}: ${s.rule.film}`, `Lap each strip ${formatLength(inches(s.rule.lap), job.units)} over the one before it, where the drawings are hatched. On walls the upper one lies over the lower one; that order is ours, so that water runs over the lap.`);
    if (corners.length) out.push(`Set ${r.band} in the inside corners ${labels(corners)}, folded in the middle, ${cornerWords}.${wide.length ? ` In ${labels(wide)} take the ${bandWidth(wide[0].wide!, job.units)} band: the boards are screwed there, and it has to reach ${len(2)} past the screws (page 22).` : p.faces.some(x => x.how === 'ready' && /BOARD/.test(x.by)) ? ` In a corner with screws the band has to reach ${len(2)} past them, for which the 7 in band may be needed (page 22).` : ''}`);
    if (edges.length) out.push(`Fold ${r.band} over the outside edges ${labels(edges)}.`);
    if (!first) out.push(r.corners);
  } else {
    if (corners.length) out.push(`Coat the corners ${labels(corners)} first, ${cornerWords}. ${r.corners}`);
  }
  if (doors.length) out.push(`Where the shower meets the floor of the room, ${labels(doors)}: ${r.kind === 'sheet' ? `${r.band} centered over the joint, ${len(r.corner)} on each floor. The membrane or mat of the room has to be down first.` : `coat the joint with the corners, ${len(r.corner)} on each floor, with ${r.band} set in the wet coat. That is our own choice: we have read no maker’s drawing of this joint for a liquid membrane.`}`);
  if (drains.length) out.push(`Drain: ${r.maker === 'Schluter' && job.parts.some(x => x.role === 'drain' && x.product === 'schluter-kerdi-line-center') ? 'The KERDI collar is part of the channel. It is bonded to the shower floor and the walls with thin-set, cut and folded where the channel stands at a wall (page 34). There the band stops at both ends of the channel and laps onto the collar.' : r.drain}`);
  if (pipes.length) out.push(`${pipes.map(s => s.name).join(', ')}: ${r.pipes}`);
  for (const [i, c] of p.coats.entries()) out.push(`${c.material.name} on ${c.faces.length > 6 ? plural(c.faces.length, 'surface') : c.faces.map(f => f.face.name).join(', ')}: ${c.litres === null || !c.rule.coats ? '' : `${pailWords(c.litres / c.rule.coats, job)} for each coat${c.mils === null ? '' : `, about ${mils(c.mils, job)} wet, which is what the coverage on its sheet comes to`}. `}${p.coats.findIndex(x => x.rule === c.rule) < i ? 'Otherwise as before.' : `${c.rule.film}${c.rule.dry ? ` Dry film: ${c.rule.dry}.` : ''}`}`);
  out.push(`Look over every seam, corner and pipe, and mend what is open.`, `Wait. ${r.flood}`);
  if (drains.length || p.faces.some(x => x.face.group === 'pan')) out.push(doors.length ? 'Plug the drain, set a temporary dam at the entrance, fill the shower floor to just under the top of the dam, and mark the level. How high and for how long is for the local code and the inspector to say.' : 'Plug the drain, fill the shower floor to just under the top of the curb or a dam at the entrance, and mark the level. How high and for how long is for the local code and the inspector to say.');
  out.push(`Tile: ${r.tile}`);
  return out;
}
/** What the sheet asks the reader to know. */
export const WET_NOTES = ['Sizes are to the bare board, seen from the front. Cut a strip a little long and trim it in place.', 'The maker’s own instructions and the local code decide. No plumber, inspector or installer has checked these sheets.'];

/** Everything about the waterproofing of a job, for the installer's package. Nothing when no surface gets wet. */
export function wetSection(job: Job): string {
  const p = wetPlan(job);
  if (!hasWet(p)) return '';
  const rows = runRows(p), drawn = p.faces.filter(x => isDrawnWet(x.face)), high = p.rule?.height;
  return `<section data-wet-sheets=""><h2>Waterproofing</h2>${WET_NOTES.map(t => `<p>${e(t)}</p>`).join('')}<ul>${wetLines(job, p).map(t => `<li>${e(t)}.</li>`).join('')}</ul>
${p.problems.length ? `<ul class="bad">${p.problems.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : ''}
${p.rule ? `<h3>In this order</h3><ol>${wetSteps(job, p).map(t => `<li>${e(t)}</li>`).join('')}</ol><p class="soft">${e(`Height: ${high}`)}${p.rule.source ? ` Read in: ${e(p.rule.source)}.` : ''}</p>` : ''}
<div class="faces">${drawn.map(x => `<div class="cut" style="border:0;padding:0"><h3>${e(x.face.name)}${x.by ? `: ${e(x.by)}` : ''}</h3>${wetSvg(job, p, x.face)}${scaleNote(wetScale(x.face, job), job.units)}</div>`).join('')}${openedNiches(job, p).map(x => `<div class="cut" style="border:0;padding:0"><h3>${e(x.name)}, opened out flat</h3><p class="soft">The back is in the middle and the four sides are folded outwards; their outer edges are the front of the niche.</p>${nicheSvg(job, p, x)}${scaleNote(nicheScale(job, x), job.units)}</div>`).join('')}</div>
<p class="soft">Hatched: laps. Brown: bands, or corners that are coated first. Blue square: ready inside corner; open square: outside corner. Circles: pipes and valve. Numbers at the edges: where each strip begins, from the left and from the bottom.</p>
${p.sheets.map(s => `<h3>Strips of ${e(s.material.name)}</h3><table data-strip-list=""><tr><th>Done</th><th>Strip</th><th>Goes on</th><th class="n">Width × height</th><th class="n">Roll</th><th></th></tr>${stripRows(s).map(({ strip, roll }) => `<tr><td>☐</td><td><b>${strip.label}</b></td><td>${e(strip.face.name)}</td><td class="n">${say(strip.size[0], job)} × ${say(strip.size[1], job)}</td><td class="n">${roll}</td><td>${strip.cut ? 'cut to the drawing' : ''}</td></tr>`).join('')}</table>
<h3>How to cut the ${s.rolls.length > 1 ? 'rolls' : 'roll'}</h3>${s.rolls.map((r, i) => `<div class="cut"><b>Roll ${i + 1}</b>, ${formatRun(r.used, job.units)} of ${formatRun(s.roll[0], job.units)}${rollSvg(job, s, r, i + 1)}</div>`).join('')}`).join('')}
${p.coats.map(c => `<h3>${e(c.material.name)}</h3><table data-coat-list=""><tr><th>Goes on</th><th class="n">Area</th>${c.litres === null ? '' : `<th class="n">Each coat</th><th class="n">In all</th>`}<th>Coat 1</th><th>Coat 2</th></tr>${c.faces.map(f => `<tr><td>${e(f.face.name)}</td><td class="n">${formatArea(f.area, job.units)}</td>${f.litres === null ? '' : `<td class="n">${pailWords(f.litres / Math.max(1, c.rule.coats), job)}</td><td class="n">${pailWords(f.litres, job)}</td>`}<td>☐</td><td>☐</td></tr>`).join('')}</table>`).join('')}
${rows.length ? `<h3>Corners, edges and seams</h3><table data-run-list=""><tr><th>Done</th><th>No.</th><th>What</th><th>Where</th><th class="n">How many</th><th class="n">Length</th></tr>${rows.map(r => `<tr><td>☐</td><td><b>${r.label}</b></td><td>${runWords(r, job.units)}</td><td>${e(r.where)}</td><td class="n">${r.count}</td><td class="n">${formatRun(r.length, job.units)}</td></tr>`).join('')}</table>` : ''}
<h3>Water test</h3><table data-water-test=""><tr><th>Filled, date and time</th><th>Level at the start</th><th>Level at the end</th><th>Emptied, date and time</th><th>Tight?</th><th>Name</th></tr><tr>${'<td style="height:11mm"></td>'.repeat(6)}</tr></table></section>`;
}
/** As it is sold: 185 mm is the 7 1/4 in band. */
const bandWidth = (mm: number, units: Units) => formatLength(units === 'in' ? Math.round(mm / inches(0.25)) * inches(0.25) : mm, units);
export const runWords = (r: RunRow, units: Units) => `${r.entrance ? 'Joint at the entrance' : RUN_WORDS[r.kind]}${r.cove ? ', floor to wall' : ''}${r.wide ? `, ${bandWidth(r.wide, units)} band` : ''}${r.by === 'sealant' ? ' (sealant)' : ''}`;
