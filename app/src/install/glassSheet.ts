// The glass sheet: every opening of a shower, and the front rim of a tub, that a glass shop makes glass for, drawn from outside with its sizes, and beside each size whether it was taped, is
// only drawn, or has to be filled in. The shop says a price from it, and measures again before it makes anything.
import { GLASS_WOOD } from '../core/framing.ts';
import { madeGlass, PICTURE, type End, type EndName, type GlassOpening, type How, type Size } from '../core/glassOrder.ts';
import type { Point } from '../core/geometry.ts';
import type { Job } from '../core/job.ts';
import { faceOf } from '../core/things.ts';
import { formatCut } from '../core/units.ts';
import { escape as e, fixed as n, path } from '../make/cutfile.ts';
import { scaleFrom, scaleNote } from '../make/scale.ts';

export const GLASS_FIRST = 'These sizes are for a price. The glass shop measures the finished tile itself before it makes anything.';
export const GLASS_LAST = 'Nothing here says how thick the glass has to be, which hinges carry it or what gaps it needs: the glass shop decides that, by its maker’s instructions and the local code.';
export const RIM_ASK = 'Ask the glass shop and the maker of the tub whether its rim carries this glass.';
export const HOW_WORDS: Record<How, string> = { taped: 'taped on site', typed: 'typed in', 'worked out': 'worked out from those', drawn: 'from the drawing', unknown: 'not known' };
export const USE_WORDS = { door: 'Hinged door', slider: 'Sliding door', fixed: 'Fixed glass', none: 'No glass here' } as const;
export const TOP_WORDS = { open: 'Open at the top', transom: 'Transom that opens, over the door', closed: 'Closed up to the ceiling' } as const;
export const HEAD_WORDS = { left: 'at the left end', right: 'at the right end', back: 'on the wall behind the tub' } as const;
const SIDES = { left: 'Left', right: 'Right' } as const, both = ['left', 'right'] as const;

export type GlassRow = { what: string; /** Empty where it has to be filled in. */ size: string; how: How | '' };
/** How far a wall is out of plumb, in words. */
export function leanWords(x: End, len: (mm: number) => string): string {
  const { mm, over } = x.lean; return mm === null ? '' : Math.abs(mm) < 0.4 ? 'upright' : `top leans ${len(Math.abs(mm))} ${mm > 0 ? 'over the opening' : 'away from the opening'}, on ${len(over)} of height`;
}
/** Every size of an opening, for the sheet, the screen and an LLM alike. */
export function glassRows(job: Job, o: GlassOpening): GlassRow[] {
  const len = (mm: number) => formatCut(mm, job.units), size = (what: string, s: Size): GlassRow => ({ what, size: s.mm === null ? '' : len(s.mm), how: s.how }), said = (what: string, words: string, how: GlassRow['how'] = ''): GlassRow => ({ what, size: words, how }), out: GlassRow[] = [];
  out.push(size('Width at the bottom', o.width.bottom), size('Width at half the height', o.width.middle), size('Width at the top', o.width.top), size('Height of the glass', o.height));
  if (o.ceiling !== null) out.push(said('Up to the finished ceiling', len(o.ceiling), 'drawn'));
  for (const s of both) { const x = o.ends[s].notch; if (x) out.push(said(`${SIDES[s]}: cut out round ${x.name}`, `${len(x.wide)} wide, ${len(x.high)} high`, 'drawn')); }
  if (o.all > o.width.bottom.mm! + 1) out.push(said('Width above that', len(o.all), o.width.bottom.how === 'drawn' ? 'drawn' : 'worked out'));
  for (const s of both) { const x = o.ends[s]; out.push(x.kind === 'wall' ? said(`${SIDES[s]}: ${x.name}, out of plumb`, leanWords(x, len), x.lean.how) : said(`${SIDES[s]} end`, x.kind === 'corner' ? `glass meets glass at the corner: ${x.name}` : 'open, no wall')); if (x.angle !== null && Math.abs(x.angle - 90) > 0.6) out.push(said(`${SIDES[s]}: angle between the two panes, inside the shower`, `${x.angle}°`, 'drawn')); }
  // How far the wall behind the tile is: the screws of hinges and channels go through that.
  if (o.tub) for (const s of both) { const w = o.ends[s].wall, thick = w ? faceOf(job, w) : 0; if (w) out.push(said(`${SIDES[s]}: tile and mortar on the wall`, thick ? len(thick) : '', thick ? 'drawn' : 'unknown')); }
  const { along, across, deep, how } = o.slope, on = o.tub ? 'Rim of the tub' : o.curb ? 'Curb' : 'Floor';
  if (o.tub) out.push(size('Width of the front rim of the tub', o.tub.rim));
  out.push(said(`${on}, from left to right`, how.along === 'unknown' ? '' : Math.abs(along) < 0.8 ? 'level' : `${len(Math.abs(along))} higher at the ${along > 0 ? 'right' : 'left'}`, how.along),
    said(`${on}, across`, how.across === 'unknown' ? '' : Math.abs(across) < 0.4 ? 'level' : `falls ${len(Math.abs(across))} ${across > 0 ? o.tub ? 'into the tub' : 'into the shower' : 'towards the room'}${deep ? ` on ${len(deep)}` : ''}`, how.across));
  if (o.tub) out.push(said('Shower head', o.tub.head.at ? HEAD_WORDS[o.tub.head.at] : '', o.tub.head.how));
  out.push(said('What stands here', o.use ? USE_WORDS[o.use] : '', o.use ? o.useDrawn ? 'drawn' : '' : 'unknown'));
  if (o.use === 'door') out.push(said('Hinges, seen from outside', o.hinge ?? '', o.hinge ? '' : 'unknown'));
  if (o.pane || o.use === 'door') out.push(size(o.use === 'fixed' ? 'Width of the glass' : 'Width of the door', o.pane?.width ?? { mm: null, how: 'unknown' }));
  if (o.pane && o.pane.from !== null) for (const [s, v] of [['left', o.pane.left], ['right', o.pane.right]] as const) if (v > 10) out.push(said(o.use === 'fixed' ? `Open at the ${s}` : `Fixed glass at the ${s}`, len(v), o.pane.width.how === 'drawn' && o.width.bottom.how === 'drawn' ? 'drawn' : 'worked out'));
  out.push(said('Top', o.top ? TOP_WORDS[o.top] : '', o.top ? '' : 'unknown'));
  if (o.around.trim()) out.push(said('Goes round', o.around.trim()));
  out.push(said('Metal', o.metal, o.metal ? '' : 'unknown'));
  return out;
}
/** Where solid wood has to stand before the wall is closed. */
export const woodWords = (job: Job, o: GlassOpening): string[] => both.flatMap(s => {
  const { wood, name, wall } = o.ends[s], len = (mm: number) => formatCut(mm, job.units); if (!wood || !wall) return [];
  const why = { hinges: 'carries the hinges', edge: 'holds the edge of the glass', maybe: 'may carry the hinges, as their side is not decided' }[wood.why];
  return [`${name}: it ${why}. Solid wood over the whole height of the glass, ${o.tub ? `over the front rim of the tub${o.tub.rim.mm === null || wood.at === null ? '' : `, with its middle about ${len(wood.at)} from the ${wood.from} end of the wall, seen from inside the tub`}` : wood.at === null ? 'at the edge of the shower floor' : `with its middle about ${len(wood.at)} from the ${wood.from} end of the wall, seen from inside the shower`}.`];
});
export const WOOD_NOTE = (job: Job): string => `Put this wood in before the wall is closed. ${formatCut(GLASS_WOOD, job.units)} wide is our own starting value: ask the glass shop where its screws go.`;

// ---- The drawing ----
const INK = '#1d2224', GLASS_LINE = '#2f7f8f';
const scaleOf = (o: GlassOpening, job: Job) => scaleFrom(Math.max((o.all + 300) / 105, ((o.height.mm ?? Math.max(o.shown, o.tub ? 0 : PICTURE)) + 300) / 120, 5), job.units);
/** One opening, seen from outside. */
export function glassSvg(job: Job, o: GlassOpening): string {
  const k = scaleOf(o, job), W = o.all, H = o.shown, wall = 7 * k, out: string[] = [], say = (mm: number) => formatCut(mm, job.units), { left: L, right: R } = o.ends;
  const text = (x: number, y: number, words: string, more = '', size = 2.6) => `<text x="${n(x)}" y="${n(-y)}" font-size="${n(size * k)}" text-anchor="middle" dominant-baseline="central" ${more}>${e(words)}</text>`;
  const line = (p: Point[], color = INK, wide = 0.25, more = '') => `<path fill="none" stroke="${color}" stroke-width="${n(wide * k)}" ${more} d="${path(p, false)}"/>`;
  /** A size between two points on a level line, with ticks; a gap to fill in where it is not known. */
  const size = (x0: number, x1: number, y: number, words: string | null) => { const t = 1.1 * k, m = (x0 + x1) / 2, long = (words ?? '').length * 1.45 * k + 2 * k, small = long > x1 - x0; return line([[x0, y], [x1, y]]) + line([[x0, y - t], [x0, y + t]]) + line([[x1, y - t], [x1, y + t]]) + text(m, small ? y - 2.6 * k : y, words ?? '?', small ? '' : `stroke="#fff" stroke-width="${n(1.4 * k)}" paint-order="stroke"`); };
  const tall = (x: number, y0: number, y1: number, words: string | null) => { const t = 1.1 * k, m = (y0 + y1) / 2; return line([[x, y0], [x, y1]]) + line([[x - t, y0], [x + t, y0]]) + line([[x - t, y1], [x + t, y1]]) + `<g transform="rotate(-90 ${n(x)} ${n(-m)})">${text(x, m, words ?? '?', `stroke="#fff" stroke-width="${n(1.4 * k)}" paint-order="stroke"`)}</g>`; };
  // How far each side stands in at this height. What is a few millimetres in a wall is drawn five times as much, or nobody would see it.
  const lean = (s: EndName, y: number) => { const { mm, over } = o.ends[s].lean; return mm === null || o.ends[s].kind !== 'wall' ? 0 : Math.max(-5 * k, Math.min(5 * k, 5 * mm * y / over)); };
  const side = (s: EndName): Point[] => { const x = o.ends[s].notch, at = (d: number, y: number): Point => s === 'left' ? [d + lean(s, y), y] : [W - d - lean(s, y), y]; return x && x.high < H ? [at(x.wide, 0), at(x.wide, x.high), at(0, x.high), at(0, H)] : [at(0, 0), at(0, H)]; };
  const [l, r] = [side('left'), side('right')], shape: Point[] = [...l, ...r.toReversed()], slope = Math.abs(o.slope.along) < 0.8 ? 0 : o.slope.along;
  const stone = (p: Point[], name: string) => `<path data-stands="${e(name)}" fill="#dfe3e2" stroke="${INK}" stroke-width="${n(0.25 * k)}" d="${path(p)}"/>`, up = H + (o.ceiling !== null && o.ceiling <= H + 8 * k ? o.ceiling - H : 6 * k);
  out.push(stone([[-wall, -6 * k - slope / 2], [W + wall, -6 * k + slope / 2], [W + wall, slope / 2], [-wall, -slope / 2]], 'below'));
  if (L.kind === 'wall') { const high = L.stops ?? up; out.push(stone(L.stops === null ? [[-wall, 0], ...l, [lean('left', H), up], [-wall, up]] : [[-wall, 0], [0, 0], [0, high], [-wall, high]], L.name)); }
  if (R.kind === 'wall') { const high = R.stops ?? up; out.push(stone(R.stops === null ? [[W + wall, 0], ...r, [W - lean('right', H), up], [W + wall, up]] : [[W + wall, 0], [W, 0], [W, high], [W + wall, high]], R.name)); }
  if (o.ceiling !== null && o.ceiling <= H + 8 * k) out.push(stone([[-wall, o.ceiling], [W + wall, o.ceiling], [W + wall, o.ceiling + 4 * k], [-wall, o.ceiling + 4 * k]], 'ceiling'));
  // The opening, and the glass in it.
  const P = o.pane?.from != null ? { x0: o.pane.from, x1: o.pane.from + o.pane.width.mm! } : null, dash = `stroke-dasharray="${n(1.6 * k)} ${n(1.1 * k)}"`;
  const inside = (y: number): Point => { const at = (s: Point[]) => { let x = s[0][0]; for (let i = 0; i + 1 < s.length; i++) if (y >= Math.min(s[i][1], s[i + 1][1]) - 1e-6 && s[i + 1][1] > s[i][1]) x = s[i][0] + (s[i + 1][0] - s[i][0]) * Math.min(1, (y - s[i][1]) / (s[i + 1][1] - s[i][1])); return x; }; return [at(l), at(r)]; };
  const clear = o.use === 'fixed' && P !== null && (o.pane!.left > 10 || o.pane!.right > 10);
  out.push(`<path data-opening="" fill="${clear || o.use === 'none' ? '#fff' : '#d8ebee'}" d="${path(shape)}"/>`);
  if (P) {
    // Cut to the opening: a pane beside a bench has the bench out of it, and one at a wall follows that wall.
    const steps = [...new Set([0, H, ...l.map(p => p[1]), ...r.map(p => p[1])])].sort((a, b) => a - b).flatMap(y => y > 0 && y < H ? [y - 0.01, y + 0.01] : [y]), on = (y: number): Point => { const [a, b] = inside(y); return [o.pane!.left > 10 ? Math.max(a, P.x0) : a, o.pane!.right > 10 ? Math.min(b, P.x1) : b]; }, ring: Point[] = [...steps.map((y): Point => [on(y)[0], y]), ...steps.toReversed().map((y): Point => [on(y)[1], y])];
    out.push(`<path data-pane="${o.use ?? ''}" fill="${o.use === 'fixed' ? '#d8ebee' : '#b9dce2'}" stroke="${GLASS_LINE}" stroke-width="${n(0.6 * k)}" d="${path(ring)}"/>`);
    const [x0, x1] = on(H * 0.5), m = (x0 + x1) / 2;
    if (o.hinge) { // the usual sign: the lines meet at the side the door turns on
      const [t, u] = o.hinge === 'left' ? [x0, x1] : [x1, x0], d = Math.sign(u - t), [a, b] = [on(0), on(H)].map(p => o.hinge === 'left' ? p[1] : p[0]);
      out.push(line([[a, 0], [t, H / 2], [b, H]], GLASS_LINE, 0.25, `data-hinge="${o.hinge}" ${dash}`)); for (const y of [H * 0.14, H * 0.86]) { const h = on(y)[o.hinge === 'left' ? 0 : 1]; out.push(`<path fill="${INK}" d="${path([[h, y - 2 * k], [h + d * 2.2 * k, y - 2 * k], [h + d * 2.2 * k, y + 2 * k], [h, y + 2 * k]])}"/>`); }
      out.push(line([[u - d * 3 * k, H * 0.37], [u - d * 3 * k, H * 0.45]], INK, 0.9));
    }
    if (o.use === 'slider') out.push(line([[m - 7 * k, H * 0.6], [m + 7 * k, H * 0.6]], GLASS_LINE, 0.4), line([[m - 5 * k, H * 0.6 + 1.4 * k], [m - 7 * k, H * 0.6], [m - 5 * k, H * 0.6 - 1.4 * k]], GLASS_LINE, 0.4), line([[m + 5 * k, H * 0.6 + 1.4 * k], [m + 7 * k, H * 0.6], [m + 5 * k, H * 0.6 - 1.4 * k]], GLASS_LINE, 0.4));
    if (x1 - x0 > 16 * k) out.push(text(m, H * 0.27, o.use === 'fixed' ? 'Fixed glass' : 'Door', 'font-weight="700"', 3));
    if (o.use !== 'fixed') for (const [a, b] of [[inside(H / 2)[0], P.x0], [P.x1, inside(H / 2)[1]]]) if (b - a > 14 * k) out.push(text((a + b) / 2, H * 0.27, 'Fixed glass'));
    if (o.pane!.left > 10 || o.pane!.right > 10) { if (o.pane!.left > 10) out.push(size(0, P.x0, -11 * k, say(o.pane!.left))); out.push(size(P.x0, P.x1, -11 * k, say(P.x1 - P.x0))); if (o.pane!.right > 10) out.push(size(P.x1, W, -11 * k, say(o.pane!.right))); }
  } else out.push(text(W / 2, H * 0.27, o.use === 'door' ? 'Door: place and width not decided' : 'Door or fixed glass: not decided', 'fill="#a3341f"'));
  out.push(`<path fill="none" stroke="${GLASS_LINE}" stroke-width="${n(0.45 * k)}" ${o.height.mm === null || clear ? dash : ''} d="${path(shape)}"/>`);
  if (o.top === 'transom') out.push(line([[inside(H * 0.88)[0], H * 0.88], [inside(H * 0.88)[1], H * 0.88]], GLASS_LINE, 0.6), text(W / 2, H * 0.94, 'Transom'));
  for (const s of both) { const x = o.ends[s].notch; if (x && x.high < H) { const a = s === 'left' ? 0 : W - x.wide; if (x.wide > 12 * k) out.push(text(a + x.wide / 2, x.high / 2, say(x.wide))); out.push(text(a + x.wide / 2, x.high / 2 - 3.6 * k, `${say(x.high)} high`, '', 2.3)); } }
  // Sizes: the three widths, and the height.
  const { bottom, middle, top } = o.width, low = -11 * k - (o.pane?.from != null && (o.pane.left > 10 || o.pane.right > 10) ? 6 * k : 0), lean3 = middle.mm === null || Math.abs(middle.mm - bottom.mm!) > 0.8 || Math.abs(top.mm! - bottom.mm!) > 0.8 || [middle, top].some(s => s.how === 'taped');
  out.push(size(L.notch?.wide ?? 0, W - (R.notch?.wide ?? 0), low, say(bottom.mm!)));
  if (lean3) { const y = H * 0.5, [a, b] = inside(y), [c, d] = inside(H); if (o.height.mm !== null || middle.mm !== null) out.push(size(a, b, y, middle.mm === null ? null : say(middle.mm))); out.push(size(c, d, H - 5 * k, top.mm === null ? null : say(top.mm))); }
  out.push(tall(W + wall + 6 * k, 0, H, o.height.mm === null ? null : say(o.height.mm)));
  const name = (s: EndName) => { const x = o.ends[s], at = s === 'left' ? -wall / 2 : W + wall / 2; const head = o.tub?.head.at === s; return x.kind === 'wall' && !head ? '' : `<g transform="rotate(-90 ${n(at)} ${n(-H / 2)})">${text(at, H / 2, head ? 'Shower head' : x.kind === 'corner' ? 'Corner: glass meets glass' : 'Open, no wall')}</g>`; };
  out.push(name('left'), name('right'));
  const x0 = -wall - 3 * k, y1 = up + 6 * k, w = W + 2 * wall + 14 * k, h = y1 - low + 6 * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="surface" style="max-width: none" data-glass-opening="${e(o.id)}" role="img" aria-label="${e(o.name)} from outside" width="${n(w / k)}mm" height="${n(h / k)}mm" viewBox="${n(x0)} ${n(-y1)} ${n(w)} ${n(h)}" font-family="Arial, sans-serif">${out.join('')}</svg>`;
}

const blank = '<span class="write"></span>';
/** Two short lists side by side. */
const halves = (a: string, b: string) => a && b ? `<div class="columns" style="break-inside: avoid"><div>${a}</div><div>${b}</div></div>` : a + b;
/** All openings a shop makes glass for. Nothing where a ready door was chosen, or nobody wants glass. */
export function glassSection(job: Job, list = madeGlass(job)): string {
  if (!list.length) return '';
  /** Of all openings together, each with its name in front where there are several. */
  const all = (title: string, of: (o: GlassOpening) => string[], bad: boolean, last = '') => { const items = list.flatMap(o => of(o).map(t => `<li>${list.length > 1 ? `<b>${e(o.name)}</b>: ` : ''}${e(t)}</li>`)); return items.length ? `<h3>${title}</h3><ul${bad ? ' class="bad"' : ''}>${items.join('')}${last && `<li>${e(last)}</li>`}</ul>` : ''; };
  return `<section data-glass-sheet=""><h2>Glass made to measure</h2><p><b>${GLASS_FIRST}</b> Every drawing is seen from the room, standing outside the ${list.every(o => o.tub) ? 'tub' : list.some(o => o.tub) ? 'shower or tub' : 'shower'}. Left and right are meant that way. Widths go from finished tile to finished tile.${list.some(o => both.some(s => o.ends[s].kind === 'corner')) ? ' Where glass meets glass at a corner, they go to the middle of its thickness.' : ''}</p>
${list.map(o => `<div class="glass-opening"><h3>${e(o.name)}</h3><div class="columns" style="grid-template-columns: max-content 1fr; break-inside: avoid"><div style="width: min-content; min-width: 82mm">${glassSvg(job, o)}${scaleNote(scaleOf(o, job), job.units)}${both.some(s => Math.abs(o.ends[s].lean.mm ?? 0) >= 0.4) ? '<p class="soft">Walls out of plumb are drawn five times as much as they are.</p>' : ''}${o.height.mm === null ? '<p class="soft">The height is not decided, so the top is only a sketch.</p>' : ''}</div>
<div><table data-glass-sizes="" style="font-size: 9pt; line-height: 1.2"><tr><th style="width: 40%">What</th><th class="n">Size</th><th style="white-space: nowrap; padding-left: 3mm">Where it comes from</th></tr>${glassRows(job, o).map(r => `<tr><td>${e(r.what)}</td><td class="n" style="white-space: normal">${r.size ? r.how === 'taped' || r.how === 'typed' ? `<b>${e(r.size)}</b>` : e(r.size) : blank}</td><td class="${r.how === 'unknown' ? 'bad' : 'soft'}" style="padding-left: 3mm">${r.how ? HOW_WORDS[r.how] : ''}</td></tr>`).join('')}</table></div></div></div>`).join('\n')}
${halves(all('To settle or measure', o => o.points, true), all('Wood in the wall', o => woodWords(job, o), false, WOOD_NOTE(job)))}
<h3>From the glass shop</h3><table><tr><td>Kind and thickness of the glass</td><td>${blank}</td><td>Measured on the finished tile, on</td><td>${blank}</td></tr><tr><td>Hinges, clamps, handle and seals</td><td>${blank}</td><td>Price, with fitting</td><td>${blank}</td></tr></table><p class="soft">${GLASS_LAST}${list.some(o => o.tub) ? ` ${RIM_ASK}` : ''}</p></section>`;
}
