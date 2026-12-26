// The files a print shop, a decal printer or a silk screener asks for: one file for every different tile, one film for every color, a key to judge how much color to buy, and a test tile. No browser is needed here.
import { zlibSync } from 'fflate';
import { bounds, type Box, type Point } from '../core/geometry.ts';
import type { Artwork, Job, Print, StoneSource } from '../core/job.ts';
import { patternOf } from '../core/patternLay.ts';
import { artOf, layersOf, tileFace, together, type Laid } from '../core/prints.ts';
import { formatLength, MM_PER_IN, SQFT_MM2 } from '../core/units.ts';
import { plural } from '../core/words.ts';
import { escape as e, fixed as n } from './cutfile.ts';
import { bleedOf, madeFor, printMap, sparesOf, UNPROVEN_PRINT, type Made, type Spares } from './printFiles.ts';
import { paint } from './stonePaint.ts';
import { crc32 } from './zip.ts';

// ---- A drawing read as plain shapes ----
type Sub = { from: Point; to: ([Point] | [Point, Point, Point])[]; closed: boolean };
/** One area of one color, in the units of the drawing with y down. `polys` is the same as straight lines, to measure; a stroke has its outline there. */
export type Shape = { color: string; d: Sub[]; polys: Point[][]; rule: 'nonzero' | 'evenodd'; stroke: { width: number; cap: string; join: string; limit: number; /** Drawn alike each way, so that a stroke of one width gives it. */ even: boolean } | null; box: Box };
export type Drawing = { view: [number, number, number, number]; shapes: Shape[] };
class Odd extends Error {}
const NAMED: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000', navy: '#000080', teal: '#008080', olive: '#808000', lime: '#00ff00', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', brown: '#a52a2a', pink: '#ffc0cb', gold: '#ffd700', beige: '#f5f5dc', ivory: '#fffff0', tan: '#d2b48c' };
function colorOf(text: string, now: string): string | null {
  const t = text.trim().toLowerCase(); if (t === 'none' || t === 'transparent') return null; if (t === 'currentcolor') return now;
  if (/^#[0-9a-f]{6}$/.test(t)) return t; if (/^#[0-9a-f]{3}$/.test(t)) return `#${[...t.slice(1)].map(c => c + c).join('')}`;
  const rgb = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(t); if (rgb) return `#${rgb.slice(1).map(v => Math.min(255, +v).toString(16).padStart(2, '0')).join('')}`;
  if (NAMED[t]) return NAMED[t];
  throw new Odd(t.startsWith('url(') ? 'a color that runs into another (a gradient or a pattern fill)' : `the color “${text.trim()}”`);
}
const size = (text: string | undefined, or = 0): number => { if (text === undefined) return or; const m = /^\s*(-?[\d.]+(?:e[-+]?\d+)?)(px)?\s*$/i.exec(text); if (!m) throw new Odd(`the length “${text}”`); return +m[1]; };
const on = ([a, b, c, d, e, f]: Laid, [x, y]: Point): Point => [a * x + c * y + e, b * x + d * y + f], times = (m: Laid, q: Laid): Laid => { const [x, y] = on(m, [q[4], q[5]]); return [m[0] * q[0] + m[2] * q[1], m[1] * q[0] + m[3] * q[1], m[0] * q[2] + m[2] * q[3], m[1] * q[2] + m[3] * q[3], x, y]; };
function moved(text: string): Laid {
  let m: Laid = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of text.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const v = args.trim().split(/[\s,]+/).map(Number), t = (v[0] || 0) * Math.PI / 180; if (v.some(x => !Number.isFinite(x))) throw new Odd(`the move “${name}(${args})”`);
    if (name === 'matrix' && v.length === 6) m = times(m, v as unknown as Laid); else if (name === 'translate') m = times(m, [1, 0, 0, 1, v[0], v[1] ?? 0]); else if (name === 'scale') m = times(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
    else if (name === 'rotate') { const [x, y] = [v[1] ?? 0, v[2] ?? 0], c = Math.cos(t), s = Math.sin(t); m = times(m, [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]); }
    else if (name === 'skewX') m = times(m, [1, 0, Math.tan(t), 1, 0, 0]); else if (name === 'skewY') m = times(m, [1, Math.tan(t), 0, 1, 0, 0]); else throw new Odd(`the move “${name}”`);
  }
  return m;
}
/** Part of an ellipse as curves, as the SVG standard works it out (appendix B.2.4). */
function arc([x1, y1]: Point, rx: number, ry: number, deg: number, large: boolean, sweep: boolean, [x2, y2]: Point): Sub['to'] {
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) return [[[x2, y2]]]; if (x1 === x2 && y1 === y2) return [];
  const f = deg * Math.PI / 180, c = Math.cos(f), s = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x = c * dx + s * dy, y = c * dy - s * dx, over = Math.sqrt(x * x / (rx * rx) + y * y / (ry * ry)); if (over > 1) { rx *= over; ry *= over; }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y * y - ry * ry * x * x) / (rx * rx * y * y + ry * ry * x * x))), px = k * rx * y / ry, py = -k * ry * x / rx, mx = c * px - s * py + (x1 + x2) / 2, my = s * px + c * py + (y1 + y2) / 2;
  const from = Math.atan2((y - py) / ry, (x - px) / rx); let by = Math.atan2((-y - py) / ry, (-x - px) / rx) - from; if (sweep && by < 0) by += 2 * Math.PI; if (!sweep && by > 0) by -= 2 * Math.PI;
  const parts = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-9)), step = by / parts, h = 4 / 3 * Math.tan(step / 4), at = (u: number, v: number): Point => [mx + rx * u * c - ry * v * s, my + rx * u * s + ry * v * c];
  return Array.from({ length: parts }, (_, i) => { const a = from + i * step, b = a + step, [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; return [at(ca - h * sa, sa + h * ca), at(cb + h * sb, sb - h * cb), i === parts - 1 ? [x2, y2] : at(cb, sb)] as [Point, Point, Point]; });
}
function pathOf(d: string): Sub[] {
  const out: Sub[] = []; let at: Point = [0, 0], begin: Point = [0, 0], last: Point | null = null, was = '', cur: Sub | null = null;
  const open = (): Sub => { if (!cur) { cur = { from: at, to: [], closed: false }; out.push(cur); } return cur; }, half = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  for (const [, cmd, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*(?:e[-+]?\d[^a-zA-Z]*)*)/g)) {
    const C = cmd.toUpperCase(), rel = cmd !== C, need = ({ M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 } as Record<string, number>)[C]; if (need === undefined) throw new Odd(`the path command “${cmd}”`);
    // The two flags of an arc may stand together without a space.
    const v = C === 'A' ? [...rest.matchAll(/\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)].flatMap(m => m.slice(1).map(Number)) : (rest.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    if (C === 'Z') { if (cur) (cur as Sub).closed = true; cur = null; at = begin; last = null; was = 'Z'; continue; }
    if (!v.length || v.length % need) throw new Odd('a path that is broken');
    for (let i = 0; i < v.length; i += need) {
      const p = (k: number): Point => rel ? [at[0] + v[i + k], at[1] + v[i + k + 1]] : [v[i + k], v[i + k + 1]]; let to: Point, ctl: Point | null = null;
      if (C === 'M' && i === 0) { at = begin = p(0); cur = null; last = null; was = 'M'; continue; }
      const sub = open();
      if (C === 'M' || C === 'L') { to = p(0); sub.to.push([to]); } else if (C === 'H') { to = [rel ? at[0] + v[i] : v[i], at[1]]; sub.to.push([to]); } else if (C === 'V') { to = [at[0], rel ? at[1] + v[i] : v[i]]; sub.to.push([to]); }
      else if (C === 'C') { to = p(4); ctl = p(2); sub.to.push([p(0), ctl, to]); } else if (C === 'S') { to = p(2); ctl = p(0); sub.to.push([last && 'CS'.includes(was) ? [2 * at[0] - last[0], 2 * at[1] - last[1]] : at, ctl, to]); }
      else if (C === 'Q' || C === 'T') { to = p(C === 'Q' ? 2 : 0); ctl = C === 'Q' ? p(0) : last && 'QT'.includes(was) ? [2 * at[0] - last[0], 2 * at[1] - last[1]] : at; sub.to.push([half(at, ctl, 2 / 3), half(to, ctl, 2 / 3), to]); }
      else { to = p(5); sub.to.push(...arc(at, v[i], v[i + 1], v[i + 2], !!v[i + 3], !!v[i + 4], to)); }
      at = to; last = ctl; was = C;
    }
  }
  return out;
}
/** A path as straight lines, no farther off than `off`. */
const flat = (s: Sub, off: number): Point[] => { const out: Point[] = [s.from]; let a = s.from; for (const c of s.to) { if (c.length === 1) out.push(c[0]); else { const [p, q, b] = c, far = Math.max(Math.hypot(a[0] - 2 * p[0] + q[0], a[1] - 2 * p[1] + q[1]), Math.hypot(p[0] - 2 * q[0] + b[0], p[1] - 2 * q[1] + b[1])), k = Math.min(200, Math.max(1, Math.ceil(Math.sqrt(0.75 * far / off)))); for (let i = 1; i <= k; i++) { const t = i / k, u = 1 - t; out.push(i === k ? b : [0, 1].map(j => u * u * u * a[j] + 3 * u * u * t * p[j] + 3 * u * t * t * q[j] + t * t * t * b[j]) as Point); } } a = c.at(-1)!; } return out; };
const signed = (r: Point[]) => r.reduce((t, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return t + x * v - u * y; }, 0) / 2, oneWay = (r: Point[]) => signed(r) < 0 ? r.toReversed() : r;
/** What a brush of that width covers along a line, as pieces that may lie over each other. */
function broad(line: Point[], closed: boolean, { width, cap, join, limit }: NonNullable<Shape['stroke']>): Point[][] {
  const r = width / 2, p = line.filter((q, i) => !i || Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]) > 1e-9), out: Point[][] = [], round = ([x, y]: Point) => out.push(Array.from({ length: 24 }, (_, i): Point => [x + r * Math.cos(i * Math.PI / 12), y + r * Math.sin(i * Math.PI / 12)]));
  if (closed && p.length > 2 && Math.hypot(p[0][0] - p.at(-1)![0], p[0][1] - p.at(-1)![1]) < 1e-9) p.pop(); if (p.length < 2) { if (p.length && cap === 'round') round(p[0]); return out; }
  const count = closed ? p.length : p.length - 1, dir = Array.from({ length: count }, (_, i): Point => { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  dir.forEach(([x, y], i) => { let a = p[i], b = p[(i + 1) % p.length]; if (!closed && cap === 'square') { if (!i) a = [a[0] - x * r, a[1] - y * r]; if (i === count - 1) b = [b[0] + x * r, b[1] + y * r]; } out.push([[a[0] + y * r, a[1] - x * r], [b[0] + y * r, b[1] - x * r], [b[0] - y * r, b[1] + x * r], [a[0] - y * r, a[1] + x * r]]); });
  for (let i = closed ? 0 : 1; i < count; i++) {
    const [ax, ay] = dir[(i + count - 1) % count], [bx, by] = dir[i], turn = ax * by - ay * bx, dot = ax * bx + ay * by, q = p[i]; if (Math.abs(turn) < 1e-9 && dot > 0) continue; if (join === 'round') { round(q); continue; }
    const s = turn > 0 ? 1 : -1, one: Point = [q[0] + s * ay * r, q[1] - s * ax * r], two: Point = [q[0] + s * by * r, q[1] - s * bx * r], half = Math.sqrt((1 + dot) / 2), tip: Point[] = join === 'miter' && half > 1e-6 && 1 / half <= limit ? [[q[0] + s * (ay + by) * r / (1 + dot), q[1] - s * (ax + bx) * r / (1 + dot)]] : []; out.push([q, one, ...tip, two]);
  }
  if (!closed && cap === 'round') { round(p[0]); round(p.at(-1)!); }
  return out;
}
const INHERIT = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'fill-rule', 'fill-opacity', 'stroke-opacity', 'color', 'visibility', 'paint-order'], SKIP = new Set(['defs', 'metadata', 'title', 'desc', 'clippath', 'mask', 'symbol', 'marker', 'lineargradient', 'radialgradient', 'pattern', 'filter', 'script', 'sodipodi:namedview']);
const rules = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').flatMap(r => { const [who, what] = r.split('{'); if (!who.trim()) return []; return who.split(',').map(s => { if (!/^([\w-]+|\.[\w-]+|#[\w-]+|\*)$/.test(s.trim())) throw new Odd(`the style rule “${s.trim()}”`); return { who: s.trim(), set: styles(what ?? '') }; }); });
const styles = (text: string): Record<string, string> => Object.fromEntries(text.split(';').flatMap(t => { const i = t.indexOf(':'); return i < 0 ? [] : [[t.slice(0, i).trim(), t.slice(i + 1).replace(/!important/, '').trim()]]; }));
function parse(a: Artwork): Drawing {
  const root = /<svg\b[^>]*>/.exec(a.data)![0], view = (/\sviewBox\s*=\s*["']([^"']*)/.exec(root)?.[1].trim().split(/[\s,]+/).map(Number) ?? [0, 0, ...a.size]) as Drawing['view'], off = Math.max(view[2], view[3]) / 12000, shapes: Shape[] = [];
  const text = a.data.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, ''), css = [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].flatMap(m => rules(m[1].replace(/<!\[CDATA\[|\]\]>/g, '')));
  type State = { set: Record<string, string>; m: Laid }; const stack: (State & { tag: string; skip: boolean })[] = [];
  for (const [, end, name, inside, self] of text.matchAll(/<(\/?)([\w:-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) {
    const tag = name.toLowerCase(); if (end) { while (stack.length && stack.pop()!.tag !== tag); continue; }
    const up = stack.at(-1), attr = Object.fromEntries([...inside.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1], m[2] ?? m[3]])), skip = !!up?.skip || SKIP.has(tag) || tag === 'style' || /^(sodipodi|inkscape|rdf|cc|dc):/.test(tag);
    if (skip) { if (!self) stack.push({ tag, skip: true, set: {}, m: [1, 0, 0, 1, 0, 0] }); continue; }
    const by = (test: (who: string) => boolean) => Object.assign({}, ...css.filter(r => test(r.who)).map(r => r.set)) as Record<string, string>, own = { ...attr, ...by(w => w === '*' || w === name), ...by(w => w[0] === '.' && (attr.class ?? '').split(/\s+/).includes(w.slice(1))), ...by(w => w[0] === '#' && w.slice(1) === attr.id), ...styles(attr.style ?? '') };
    const set = Object.fromEntries(INHERIT.flatMap(k => { const v = own[k] !== undefined && own[k] !== 'inherit' ? own[k] : up?.set[k]; return v === undefined ? [] : [[k, v]]; })), m = own.transform && tag !== 'svg' ? times(up?.m ?? [1, 0, 0, 1, 0, 0], moved(own.transform)) : up?.m ?? [1, 0, 0, 1, 0, 0] as Laid, hidden = own.display === 'none' || +(own.opacity ?? 1) === 0;
    if (!self) stack.push({ tag, skip: hidden, set, m }); if (hidden) continue;
    if (+(own.opacity ?? 1) < 1) throw new Odd('a color one can see through'); for (const [k, says] of [['clip-path', 'a part that is clipped'], ['mask', 'a mask'], ['filter', 'a filter, such as a shadow or a blur']]) if (own[k] && own[k] !== 'none') throw new Odd(says); if (own['mix-blend-mode'] && own['mix-blend-mode'] !== 'normal') throw new Odd('colors that mix');
    const v = (k: string, or = 0) => size(own[k], or), at = (k: string) => { const x = own[k]?.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []; return x.length > 3 ? `M${x.join(' ')}` : ''; }; let d: string;
    if (tag === 'svg' || tag === 'g' || tag === 'a') { if (tag === 'svg' && up) throw new Odd('a drawing inside the drawing'); continue; }
    else if (tag === 'path') d = own.d ?? ''; else if (tag === 'rect') { const x = v('x'), y = v('y'), w = v('width'), h = v('height'), rx = Math.min(w / 2, own.rx !== undefined ? v('rx') : v('ry')), ry = Math.min(h / 2, own.ry !== undefined ? v('ry') : v('rx')); d = w > 0 && h > 0 ? rx > 0 && ry > 0 ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : `M${x} ${y}h${w}v${h}h${-w}Z` : ''; }
    else if (tag === 'circle' || tag === 'ellipse') { const x = v('cx'), y = v('cy'), rx = v(tag === 'circle' ? 'r' : 'rx'), ry = tag === 'circle' ? rx : v('ry'); d = rx > 0 && ry > 0 ? `M${x + rx} ${y}A${rx} ${ry} 0 0 1 ${x - rx} ${y}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z` : ''; }
    else if (tag === 'line') d = `M${v('x1')} ${v('y1')}L${v('x2')} ${v('y2')}`; else if (tag === 'polyline') d = at('points'); else if (tag === 'polygon') { d = at('points'); if (d) d += 'Z'; }
    else throw new Odd(tag === 'text' || tag === 'tspan' ? 'lettering that is still text' : tag === 'image' ? 'a photo inside the drawing' : tag === 'use' ? 'copies of a part (“use”)' : `a part called “${name}”`);
    if (set.visibility === 'hidden' || !d) continue; const now = colorOf(set.color ?? '#000000', '#000000') ?? '#000000', fill = colorOf(set.fill ?? '#000000', now), stroke = colorOf(set.stroke ?? 'none', now), width = size(set['stroke-width'], 1), local = pathOf(d), scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); if (!scale) continue;
    const seen = (k: string) => { const o = +(set[k] ?? 1); if (o > 0 && o < 1) throw new Odd('a color one can see through'); return o > 0; }, put = (q: Point) => on(m, q), subs = local.map((s): Sub => ({ from: put(s.from), to: s.to.map(c => c.map(put) as Sub['to'][number]), closed: s.closed })), add = (s: Omit<Shape, 'box'>) => { if (s.polys.length) shapes.push({ ...s, box: bounds(s.polys) }); };
    if (fill && seen('fill-opacity') && tag !== 'line') add({ color: fill, d: subs, polys: subs.map(s => flat(s, off)).filter(r => r.length > 2), rule: set['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero', stroke: null });
    if (stroke && width > 0 && seen('stroke-opacity')) {
      if (set['stroke-dasharray'] && !/^(none|0)$/.test(set['stroke-dasharray'])) throw new Odd('a dashed line'); if (own['vector-effect'] && own['vector-effect'] !== 'none' || set['paint-order'] && set['paint-order'] !== 'normal') throw new Odd('a line that is drawn in a special way');
      const s = { width, cap: set['stroke-linecap'] ?? 'butt', join: set['stroke-linejoin'] ?? 'miter', limit: +(set['stroke-miterlimit'] ?? 4), even: Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-6 * scale * scale && Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 1e-6 * scale };
      add({ color: stroke, d: subs, polys: local.flatMap(x => broad(flat(x, off / scale), x.closed, s)).map(r => oneWay(r.map(put))), rule: 'nonzero', stroke: { ...s, width: width * scale } });
    }
  }
  return { view, shapes };
}
const read = new WeakMap<Artwork, Drawing | string>();
/** The drawing as plain shapes, or in words what stands in the way. */
export function drawingOf(a: Artwork): Drawing | string {
  if (a.kind !== 'svg') return 'it is a photo or a scanned picture, not a drawing with plain colors';
  const had = read.get(a); if (had) return had; let out: Drawing | string; try { out = parse(a); } catch (x) { if (!(x instanceof Odd)) throw x; out = `the drawing has ${x.message}`; } read.set(a, out); return out;
}

// ---- What is made ----
export type Films = { /** Every color on bare tile, or running on under the colors that are printed after it. */ way: 'knock-out' | 'overprint'; /** mm each color grows over the ones drawn under it. */ trap: number; /** The first is printed first. */ order: 'drawn' | 'light' };
export type ShopAsk = { bleed: number; mirror: boolean; svg: boolean; /** Dots per inch, or none. */ png: number | null; films: Films | null; spares: Spares; /** mm² that one jar covers, as the user knows it. */ jar: number | null };
export const DPIS = [150, 200, 300, 600] as const, FILMS_START: Films = { way: 'knock-out', trap: 0, order: 'drawn' };
export const shopStart = (job: Job, p: Print): ShopAsk => ({ bleed: job.units === 'in' ? MM_PER_IN / 8 : 3, mirror: false, svg: canSvg(job, p) === null, png: null, films: null, spares: {}, jar: null });
export type Item = { p: Print; m: Made };
/** Every different tile of a picture; of a pattern with its border and corners, all of them. */
export const itemsOf = (job: Job, p: Print): Item[] => together(job, p).flatMap(q => madeFor(job, q).map(m => ({ p: q, m })));
const stoneOf = (job: Job, p: Print) => artOf(job, p).from?.look === 'stone' ? artOf(job, p).from! : null;
/** Why there is no SVG of its tiles, or null. */
export const canSvg = (job: Job, p: Print): string | null => stoneOf(job, p) ? 'The veins of the stone are a picture, not a drawing. Take PNG, or print the design in plain colors.' : artOf(job, p).kind !== 'svg' ? 'This is a photo or a scan, so there is no drawing to give. Take PNG.' : null;
/** Why there are no films and no color key, with what to do instead, or null. */
export function noColors(job: Job, p: Print): string | null {
  if (stoneOf(job, p)) return 'Stone with its veins has no plain colors to take apart. Print the design in plain colors instead (“plain” in place of “stone”), or give the shop PNG files: it makes the halftones for its own mesh and inks.';
  for (const q of together(job, p)) { const d = drawingOf(artOf(job, q)); if (typeof d === 'string') return artOf(job, q).kind === 'svg' ? `The colors cannot be taken apart, because ${d}. In the drawing program turn text and effects into plain filled shapes, save it as SVG and bring it in again; or give the shop PNG files.` : 'A photo has no plain colors to take apart. Give the shop PNG files: it makes the halftones for its own mesh and inks. For films without halftones, have it redrawn with a few plain colors.'; }
  return null;
}

/** The box of the file: the tile with its bleed (mm, y up). */
const boxOf = (m: Made, bleed: number): { face: ReturnType<typeof tileFace>; box: Box } => { const face = tileFace(m.one), { x0, y0, x1, y1 } = face.box; return { face, box: { x0: x0 - bleed, y0: y0 - bleed, x1: x1 + bleed, y1: y1 + bleed } }; };
/** From the drawing to the file: mm from its upper left corner, y down. */
function toFile(d: Drawing, crop: Print['crop'], art: Laid, box: Box, mirror: boolean): Laid {
  const [vx, vy, vw, vh] = d.view, [cx, cy, cw, ch] = crop, unit: Laid = [1 / vw / cw, 0, 0, -1 / vh / ch, (-vx / vw - cx) / cw, 1 - (-vy / vh - cy) / ch], file: Laid = mirror ? [-1, 0, 0, -1, box.x1, box.y1] : [1, 0, 0, -1, -box.x0, box.y1]; return times(file, times(art, unit));
}
const cornersOf = (d: Drawing, [cx, cy, cw, ch]: Print['crop'], m: Laid): Point[] => { const [vx, vy, vw, vh] = d.view; return ([[cx, cy], [cx + cw, cy], [cx + cw, cy + ch], [cx, cy + ch]] as Point[]).map(([x, y]) => on(m, [vx + x * vw, vy + y * vh])); };
const reach = (m: Laid, b: Box): Box => bounds([([[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] as Point[]).map(q => on(m, q))]), meets = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const pt = ([x, y]: Point) => `${n(x)} ${n(y)}`, lines = (r: Point[]) => `M${r.map(pt).join('L')}Z`;
/** One shape in the file. `grow` makes it larger by so much all round. */
function drawnShape(s: Shape, m: Laid, color: string, grow = 0): string {
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), even = Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-4 * scale * scale && Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 5e-3 * scale;
  const d = () => s.d.map(x => `M${pt(on(m, x.from))}${x.to.map(c => c.length === 1 ? `L${pt(on(m, c[0]))}` : `C${c.map(q => pt(on(m, q))).join(' ')}`).join('')}${x.closed ? 'Z' : ''}`).join('');
  if (s.stroke?.even && even) return `<path d="${d()}" fill="none" stroke="${color}" stroke-width="${n(s.stroke.width * scale + 2 * grow)}" stroke-linecap="${s.stroke.cap}" stroke-linejoin="${s.stroke.join}" stroke-miterlimit="${s.stroke.limit}"/>`;
  return `<path d="${s.stroke ? s.polys.map(r => lines(oneWay(r.map(q => on(m, q))))).join('') : d()}" fill="${color}"${s.rule === 'evenodd' ? ' fill-rule="evenodd"' : ''}${grow ? ` stroke="${color}" stroke-width="${n(2 * grow)}" stroke-linejoin="round"` : ''}/>`;
}
/** Every copy of the drawing on a tile, each kept to its own edge. `paint` gives a shape its color, or leaves it out. */
function shapesOn(d: Drawing, { p, m }: Item, ask: { bleed: number; mirror: boolean }, paint: (s: Shape) => { color: string; grow?: number } | null): string {
  const { face, box } = boxOf(m, ask.bleed), w = box.x1 - box.x0, h = box.y1 - box.y0, all: Box = { x0: 0, y0: 0, x1: w, y1: h };
  return bleedOf(p, face.arts, face.box, ask.bleed).map((art, i) => {
    const to = toFile(d, p.crop, art, box, ask.mirror), edge = cornersOf(d, p.crop, to), near = bounds([edge]), body = d.shapes.flatMap(s => { const b = reach(to, s.box), how = meets(b, all) && meets(b, near) ? paint(s) : null; return how ? [drawnShape(s, to, how.color, how.grow)] : []; }).join('');
    return body && `<clipPath id="c${i}"><path d="${lines(edge)}"/></clipPath><g clip-path="url(#c${i})">${body}</g>`;
  }).join('');
}
/** One tile as a drawing at true size with nothing else in it. `dpi` gives it a size in pixels instead, to be turned into a picture. */
export function tileSvg(job: Job, { p, m }: Item, ask: { bleed: number; mirror: boolean }, dpi?: number): string {
  const a = artOf(job, p), d = drawingOf(a), { face, box } = boxOf(m, ask.bleed), w = box.x1 - box.x0, h = box.y1 - box.y0, g = dpi ? gridOf(m, ask.bleed, dpi) : null; let body: string;
  if (typeof d !== 'string') body = shapesOn(d, { p, m }, ask, s => ({ color: s.color }));
  else { // What this app cannot take apart goes along as it came.
    const [, tag, inside] = /<svg\b([^>]*)>([\s\S]*)<\/svg>/.exec(a.data)!, view = (/\sviewBox\s*=\s*["']([^"']*)/.exec(tag)?.[1].trim().split(/[\s,]+/).map(Number) ?? [0, 0, ...a.size]), [cx, cy, cw, ch] = p.crop, rest = tag.replace(/\s(xmlns|viewBox|width|height|x|y|preserveAspectRatio)\s*=\s*(["'])[^"']*\2/g, '');
    const one = `<svg x="0" y="-1" width="1" height="1" preserveAspectRatio="none" viewBox="${[view[0] + cx * view[2], view[1] + cy * view[3], cw * view[2], ch * view[3]].map(v => +v.toFixed(6)).join(' ')}"${rest}>${inside}</svg>`;
    body = `<g${ask.mirror ? ` transform="translate(${n(w)} 0) scale(-1 1)"` : ''}>${bleedOf(p, face.arts, face.box, ask.bleed).map(([q, b, c, g, x, y]) => `<g transform="matrix(${[q, -b, -c, g, x - box.x0, box.y1 - y].map(v => +v.toFixed(6)).join(' ')})">${one}</g>`).join('')}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg"${body.includes('xlink:') ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} width="${g ? g.px[0] : `${n(w)}mm`}" height="${g ? g.px[1] : `${n(h)}mm`}" viewBox="${g ? [ask.bleed - g.edge / g.k[0], ask.bleed - g.edge / g.k[1], g.px[0] / g.k[0], g.px[1] / g.k[1]].map(v => +v.toFixed(6)).join(' ') : `0 0 ${n(w)} ${n(h)}`}"${g ? ' preserveAspectRatio="none"' : ''}>${g ? '' : `<title>${e(`Tile ${m.no}, ${p.name}`)}</title>`}${body}</svg>\n`;
}

// ---- Colors ----
export type Hue = { no: number; hex: string; name: string; /** mm² on the faces of all tiles that are needed, joints and bleed not counted. */ area: number; /** Of all of that tile. */ share: number };
export type Key = { colors: Hue[]; /** mm² of tile, and what stays bare of it. */ tile: number; bare: number; /** With the spares: how many times as much. */ withSpares: number; /** Colors of the drawing nobody can tell apart, each with the one it is made with. */ same: Map<string, string> };
/** So little (of 255, in each of red, green and blue) two colors may differ to be printed as one. Our own choice: a border and its field are drawn apart, and a screen or jar for each would be waste. */
const ALIKE = 4;
const alike = (a: string, b: string) => [1, 3, 5].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= ALIKE);
/** mm between the lines an area is measured along. Along a line it is exact. Our own choice. */
const LINE = 0.4;
/** What each color covers of one tile (mm²), what lies on top hiding what is under it. Found along level lines, so that shapes that share their edges do no harm. */
export function areasOf(d: Drawing, { p, m }: Item): Map<string, number> {
  const { face, box } = boxOf(m, 0), w = box.x1 - box.x0, h = box.y1 - box.y0, rows = Math.min(1500, Math.max(200, Math.ceil(h / LINE))), step = h / rows, out = new Map<string, number>(), all: Box = { x0: 0, y0: 0, x1: w, y1: h };
  /** Where a line runs through a shape: pairs of from and to. */
  const spans = (polys: Point[][], even: boolean): Map<number, number[]> => {
    const hits = new Map<number, [number, number][]>();
    for (const r of polys) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], down = b[1] > a[1], [top, low] = down ? [a, b] : [b, a], from = Math.max(0, Math.ceil(top[1] / step - 0.5)), to = Math.min(rows - 1, Math.ceil(low[1] / step - 0.5) - 1); for (let k = from; k <= to; k++) { const y = (k + 0.5) * step, x = top[0] + (low[0] - top[0]) * (y - top[1]) / (low[1] - top[1]), had = hits.get(k); if (had) had.push([x, down ? 1 : -1]); else hits.set(k, [[x, down ? 1 : -1]]); } }
    const got = new Map<number, number[]>(); for (const [k, list] of hits) { list.sort((a, b) => a[0] - b[0]); const line: number[] = []; let turns = 0; for (const [x, by] of list) { const was = even ? turns % 2 !== 0 : turns !== 0; turns += by; const now = even ? turns % 2 !== 0 : turns !== 0; if (was !== now) line.push(x); } got.set(k, line); } return got;
  };
  const free = spans([face.ring.map(([x, y]): Point => [x - box.x0, box.y1 - y])], false);
  for (const art of bleedOf(p, face.arts, face.box, 0).toReversed()) {
    const to = toFile(d, p.crop, art, box, false), edge = cornersOf(d, p.crop, to), near = bounds([edge]), inside = spans([edge], false); if (!meets(near, all)) continue;
    for (const s of d.shapes.toReversed()) {
      const b = reach(to, s.box); if (!meets(b, all) || !meets(b, near)) continue; let sum = 0;
      for (const [k, line] of spans(s.polys.map(r => r.map(q => on(to, q))), s.rule === 'evenodd')) {
        const own = free.get(k), lim = inside.get(k); if (!own?.length || !lim?.length) continue; let left = own;
        for (let i = 0; i < line.length; i += 2) { const a = Math.max(line[i], lim[0]), z = Math.min(line[i + 1], lim[lim.length - 1]); if (z <= a) continue; const next: number[] = []; for (let j = 0; j < left.length; j += 2) { const u = Math.max(left[j], a), v = Math.min(left[j + 1], z); if (v <= u) { next.push(left[j], left[j + 1]); continue; } sum += v - u; if (left[j] < u) next.push(left[j], u); if (v < left[j + 1]) next.push(v, left[j + 1]); } left = next; }
        free.set(k, left);
      }
      if (sum) out.set(s.color, (out.get(s.color) ?? 0) + sum * step);
    }
  }
  let bare = 0; for (const line of free.values()) for (let j = 0; j < line.length; j += 2) bare += line[j + 1] - line[j]; out.set('', bare * step); return out;
}
const light = (hex: string): number => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** A plain word for a color that has no name of its own. */
export function wordFor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, s = hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l - 1)), t = hi === lo ? 0 : 60 * (hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4);
  if (l > 0.96) return 'white'; if (l < 0.07) return 'black'; if (s < 0.1) return `${l > 0.7 ? 'light ' : l < 0.35 ? 'dark ' : ''}gray`; if (l > 0.82 && t > 15 && t < 75) return 'cream';
  if (t > 12 && t < 45 && l < 0.45) return `${l < 0.25 ? 'dark ' : ''}brown`; return `${l > 0.7 ? 'light ' : l < 0.3 ? 'dark ' : ''}${t < 12 || t >= 345 ? 'red' : t < 45 ? 'orange' : t < 68 ? 'yellow' : t < 165 ? 'green' : t < 195 ? 'teal' : t < 255 ? 'blue' : t < 290 ? 'purple' : 'pink'}`;
}
/** The colors of a drawing with what each covers, numbered in the order they are printed. Null for a photo or stone (`noColors` says why). */
export function colorKey(job: Job, p: Print, order: Films['order'] = 'drawn', spares: Spares = {}): Key | null {
  if (noColors(job, p)) return null; const items = itemsOf(job, p), names = new Map<string, string>(), sum = new Map<string, number>(), same = new Map<string, string>(); let tile = 0, bare = 0, more = 0;
  for (const q of together(job, p)) { const a = artOf(job, q), d = drawingOf(a) as Drawing; for (const { color } of d.shapes) if (!same.has(color)) { const near = [...sum.keys()].find(c => alike(c, color)) ?? color; same.set(color, near); if (near === color) sum.set(color, 0); } if (a.pattern) for (const c of patternOf(a.pattern.id)?.colors ?? []) { const hex = (a.pattern.colors[c.key] ?? c.hex).toLowerCase(); if (!names.has(hex)) names.set(hex, a.pattern.colors[c.key] ? wordFor(hex) : c.name.toLowerCase()); } }
  for (const it of items) { const one = areasOf(drawingOf(artOf(job, it.p)) as Drawing, it), count = it.m.tiles.length, whole = [...one.values()].reduce((t, v) => t + v, 0); tile += whole * count; more += whole * (count + sparesOf(it.m, spares)); for (const [c, v] of one) if (c) sum.set(same.get(c)!, sum.get(same.get(c)!)! + v * count); else bare += v * count; }
  const own = [...sum].filter(([, v]) => v > 0); if (order === 'light') own.sort((a, b) => light(b[0]) - light(a[0]));
  return { colors: own.map(([hex, area], i) => ({ no: i + 1, hex, name: names.get(hex) ?? wordFor(hex), area, share: area / tile })), tile, bare, withSpares: tile ? more / tile : 1, same };
}
export const areaSaid = (mm2: number, units: Job['units']): string => units === 'in' ? `${mm2 / 645.16 < 10 ? (mm2 / 645.16).toFixed(1) : Math.round(mm2 / 645.16)} sq in${mm2 >= SQFT_MM2 ? ` (${(mm2 / SQFT_MM2).toFixed(1)} sq ft)` : ''}` : `${mm2 < 1000 ? (mm2 / 100).toFixed(1) : Math.round(mm2 / 100)} cm²${mm2 >= 1e5 ? ` (${(mm2 / 1e6).toFixed(2)} m²)` : ''}`;
const share = (v: number) => v < 0.001 ? 'under 0.1%' : `${(v * 100).toFixed(1)}%`;
export const jarsSaid = (area: number, jar: number): string => { const v = area / jar; return `${v < 0.01 ? 'under 0.01' : v < 10 ? v.toFixed(2) : v.toFixed(1)} of a jar`.replace(/^([\d.]+) of a jar$/, (all, x: string) => +x >= 1 ? `${x} jars` : all); };
export const KEY_SAYS = 'What each color covers of the faces of all tiles, one coat, cut tiles counted whole. The bleed, what stays in the screen or brush, and further coats come on top.';
/** The key as the inside of a drawing `w` wide (mm), and how high it is. `from` and `most` divide a long one. */
export function keyBody(key: Key, units: Job['units'], w: number, jar: number | null, from = 0, most = Infinity): { body: string; height: number } {
  const own = key.colors.slice(from, from + most), row = 9, text = (x: number, y: number, s: string, big = 3, more = '') => `<text x="${n(x)}" y="${n(y)}" font-size="${big}"${more}>${e(s)}</text>`, spare = key.withSpares > 1.0005;
  const tail = [...jar ? [`Jars: from your own number of ${areaSaid(jar, units)} to a jar${spare ? ', with the spares' : ''}.`] : [], KEY_SAYS, `Bare tile: ${share(key.bare / (key.tile || 1))}.${spare ? ` The spares make it ${key.withSpares.toFixed(2)} times as much.` : ''} Colors on a screen or paper are not the fired colors.`], fits = Math.max(30, Math.floor(w / 1.25)), said = tail.flatMap(t => t.split(' ').reduce<string[]>((all, word) => { const last = all.at(-1); if (last !== undefined && last.length + word.length < fits) all[all.length - 1] = `${last} ${word}`; else all.push(word); return all; }, []));
  return { body: own.map((c, i) => `<rect x="0" y="${n(i * row)}" width="14" height="7" fill="${c.hex}" stroke="#000" stroke-width=".15"/>${text(16, i * row + 3, `${c.no}  ${c.name}`, 3.2, ' font-weight="700"')}${text(16, i * row + 6.4, `${c.hex}   ${share(c.share)} of the tile   ${areaSaid(c.area, units)}${jar ? `   ${jarsSaid(c.area * key.withSpares, jar)}` : ''}`, 2.6)}`).join('') + said.map((t, i) => text(0, own.length * row + 3 + i * 3.4, t, 2.4)).join(''), height: own.length * row + 3 + said.length * 3.4 };
}
/** Every color as a patch with its number, on one tile of that size: to be fired first. The inside of a drawing. */
export function patches(key: Key, w: number, h: number): string {
  const k = key.colors.length, across = Math.max(1, Math.min(k, Math.round(Math.sqrt(k * w / h)))), down = Math.ceil(k / across), cw = w / across, ch = h / down, gap = Math.min(cw, ch) * 0.08, word = Math.min(4, ch * 0.2, cw * 0.3);
  return key.colors.map((c, i) => { const x = i % across * cw + gap, y = Math.floor(i / across) * ch + gap; return `<rect x="${n(x)}" y="${n(y)}" width="${n(cw - 2 * gap)}" height="${n(ch - 2 * gap - word * 1.2)}" fill="${c.hex}"/><text x="${n(x)}" y="${n(y + ch - 2 * gap)}" font-size="${n(word)}" font-weight="700" fill="#000">${c.no}</text>`; }).join('');
}
const FONT = 'font-family="Arial, Helvetica, sans-serif"', leafOf = (w: number, h: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}" ${FONT}>${body}</svg>\n`;
export const keySvg = (job: Job, key: Key, jar: number | null): string => { const { body, height } = keyBody(key, job.units, 170, jar); return leafOf(190, height + 20, `<rect width="190" height="${n(height + 20)}" fill="#fff"/><g transform="translate(10 10)">${body}</g>`); };
export const testSvg = (key: Key, [w, h]: [number, number]): string => leafOf(w, h, patches(key, w, h));

// ---- Films ----
/** mm round the tile for the marks, and below for the words. */
const ROOM = 12, FOOT = 6;
/** One color of one tile in black: what the screen lets through. White covers what another color takes. */
export function filmSvg(job: Job, it: Item, c: Hue, key: Key, ask: ShopAsk & { films: Films }): string {
  const d = drawingOf(artOf(job, it.p)) as Drawing, { films } = ask, later = new Set(films.way === 'overprint' ? key.colors.filter(x => x.no > c.no).map(x => x.hex) : []), { box } = boxOf(it.m, ask.bleed), w = box.x1 - box.x0, h = box.y1 - box.y0, W = w + 2 * ROOM, H = h + 2 * ROOM + FOOT, b = ask.bleed;
  const mark = (x: number, y: number) => `<circle cx="${n(x)}" cy="${n(y)}" r="2" fill="none"/><path d="M${n(x - 3.5)} ${n(y)}h7M${n(x)} ${n(y - 3.5)}v7"/>`, tick = ([x, sx]: [number, number], [y, sy]: [number, number]) => `M${n(x + sx * (b + 1))} ${n(y)}h${sx * 3}M${n(x)} ${n(y + sy * (b + 1))}v${sy * 3}`, xs: [number, number][] = [[ROOM + b, -1], [ROOM + w - b, 1]], ys: [number, number][] = [[ROOM + b, -1], [ROOM + h - b, 1]];
  return leafOf(W, H, `<rect width="${n(W)}" height="${n(H)}" fill="#fff"/><svg x="${ROOM}" y="${ROOM}" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${shapesOn(d, it, ask, s => key.same.get(s.color) === c.hex ? { color: '#000000', grow: films.trap } : later.has(key.same.get(s.color)!) ? null : { color: '#ffffff' })}</svg><g stroke="#000" stroke-width=".15">${mark(W / 2, ROOM / 2)}${mark(W / 2, h + ROOM * 1.5)}${mark(ROOM / 2, ROOM + h / 2)}${mark(W - ROOM / 2, ROOM + h / 2)}<path d="${xs.flatMap(x => ys.map(y => tick(x, y))).join('')}"/></g><text x="${ROOM}" y="${n(H - 2.5)}" font-size="2.6">${e(`Tile ${it.m.no}   color ${c.no} of ${key.colors.length}: ${c.name} ${c.hex}${ask.mirror ? '   mirrored' : ''}`)}</text>`);
}
/** The colors that reach into one file, so that no empty film is made. */
function colorsOn(job: Job, key: Key, it: Item, ask: { bleed: number; mirror: boolean }): Set<string> { const on = new Set<string>(); shapesOn(drawingOf(artOf(job, it.p)) as Drawing, it, ask, s => { on.add(key.same.get(s.color)!); return null; }); return on; }
/** The films there are: for every color the tiles that carry it. */
const filmsOf = (job: Job, items: Item[], key: Key, ask: ShopAsk): { c: Hue; it: Item }[] => { const on = items.map(it => colorsOn(job, key, it, ask)); return key.colors.flatMap(c => items.flatMap((it, i) => on[i].has(c.hex) ? [{ c, it }] : [])); };
/** What the choices for films do, in words for the user. */
export const FILMS_SAY = {
  'knock-out': 'Knock-out: every color has bare tile under it. Nothing mixes, but a screen that sits a little off leaves a thin line of bare tile. Usual practice, ask your shop.',
  overprint: 'Overprint: a color runs on under those printed after it. It forgives a screen that sits a little off, but needs colors that cover what is under them. Usual practice, ask your shop.',
  trap: 'Overlap: each color grows by this much over the ones it is drawn on, and over bare tile beside it. 0 means none. How much is right depends on the shop’s screens: ask for its number.',
  order: 'The order the colors are printed in is our proposal: as the drawing lays one on the other, or the light ones first. The shop decides.',
};

// ---- Pictures ----
const chunk = (type: string, data: Uint8Array): Uint8Array => { const out = new Uint8Array(12 + data.length), v = new DataView(out.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8); v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out; };
const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => { const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const marks = (dpi: number): Uint8Array[] => { const at = new Uint8Array(9), v = new DataView(at.buffer), perMetre = Math.round(dpi / 0.0254); v.setUint32(0, perMetre); v.setUint32(4, perMetre); at[8] = 1; return [chunk('sRGB', new Uint8Array([0])), chunk('pHYs', at)]; };
/** A PNG as a canvas gives it, told how large it is to be printed and that its colors are sRGB. */
export function tagPng(png: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength), kept: Uint8Array[] = []; for (let at = 8; at + 12 <= png.length;) { const long = v.getUint32(at) + 12, type = String.fromCharCode(...png.subarray(at + 4, at + 8)); if (/^(IHDR|PLTE|tRNS|IDAT|IEND)$/.test(type)) kept.push(png.subarray(at, at + long)); at += long; }
  return join([png.subarray(0, 8), kept[0], ...marks(dpi), ...kept.slice(1)]);
}
/** Plain pixels (red, green, blue) as a PNG. */
export function pngOf(rgb: Uint8Array, w: number, h: number, dpi: number): Uint8Array<ArrayBuffer> {
  const head = new Uint8Array(13), v = new DataView(head.buffer), row = 3 * w, raw = new Uint8Array((row + 1) * h); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 2;
  for (let y = 0; y < h; y++) { const to = y * (row + 1), from = y * row; raw[to] = y ? 2 : 0; for (let i = 0; i < row; i++) raw[to + 1 + i] = y ? rgb[from + i] - rgb[from + i - row] : rgb[from + i]; }
  return join([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), ...marks(dpi), chunk('IDAT', zlibSync(raw, { level: 6 })), chunk('IEND', new Uint8Array())]);
}
/** Pixels a browser still paints at once: 16000 to a side and 120 million in all. Our own limit. */
const SIDE = 16000, MOST = 1.2e8;
/** One tile to be painted as a picture: from its drawing, from a photo put on `at` (from 1 by 1 with y down to pixels), or of stone. */
export type Raster = { name: string; px: [number, number]; svg: string | null; at: Laid[]; crop: Print['crop']; art: Artwork; stone: { from: StoneSource; to: Laid } | null };
/** How a tile lies on its pixels: its sides fall between two of them, so that the picture and its bleed meet without a line. `edge` is the bleed in pixels, `k` pixels to the mm (off by half a pixel in a whole tile at most). */
export function gridOf(m: Made, bleed: number, dpi: number): { px: [number, number]; edge: number; k: [number, number] } { const edge = Math.round(bleed / MM_PER_IN * dpi + 1e-6), own = m.size.map(v => Math.max(1, Math.round(v / MM_PER_IN * dpi + 1e-6))); return { px: [own[0] + 2 * edge, own[1] + 2 * edge], edge, k: [own[0] / m.size[0], own[1] / m.size[1]] }; }
/** Every picture to paint, one by one so that a mural does not fill the memory. */
export function rasters(job: Job, p: Print, ask: ShopAsk): Raster[] {
  const dpi = ask.png!, items = itemsOf(job, p), big = items.map(i => gridOf(i.m, ask.bleed, dpi).px).find(([w, h]) => w > SIDE || h > SIDE || w * h > MOST); if (big) throw new Error(`One tile is ${big[0]} x ${big[1]} dots at ${dpi} dots per inch, more than can be painted at once. Take fewer dots per inch.`);
  return items.map(it => {
    const { p: q, m } = it, a = artOf(job, q), { face } = boxOf(m, 0), t = face.box, { px, edge, k: [kx, ky] } = gridOf(m, ask.bleed, dpi), file: Laid = [ask.mirror ? -kx : kx, 0, 0, -ky, edge + kx * (ask.mirror ? t.x1 : -t.x0), edge + ky * t.y1], from = stoneOf(job, q); let stone: Raster['stone'] = null;
    if (from) { const [x0, y0, x1, y1] = from.box, [cx, cy, cw, ch] = q.crop; stone = { from, to: times(file, times(face.arts[0], [1 / (x1 - x0) / cw, 0, 0, 1 / (y1 - y0) / ch, (-x0 / (x1 - x0) - cx) / cw, 1 - (y1 / (y1 - y0) - cy) / ch])) }; }
    return { name: `png-${dpi}/${m.no}.png`, px, svg: a.kind === 'svg' && !from ? tileSvg(job, it, ask, dpi) : null, at: bleedOf(q, face.arts, face.box, ask.bleed).map(art => times(times(file, art), [1, 0, 0, -1, 0, 0])), crop: q.crop, art: a, stone };
  });
}
export const paintStone = (r: Pick<Raster, 'stone' | 'px'>, dpi: number): Uint8Array<ArrayBuffer> => pngOf(paint(r.stone!.from, r.stone!.to, r.px).rgb, ...r.px, dpi);

// ---- All of it ----
export type ShopFile = { name: string; data: string | Uint8Array };
/** So many files are made at most. Our own limit. */
const FILES = 6000;
export const askTrouble = (job: Job, p: Print, ask: ShopAsk): string | null => { const items = itemsOf(job, p); if (!items.length) return 'No tile carries this picture yet, so there is nothing to make.'; if (!ask.svg && ask.png === null && !ask.films) return 'Choose what to make: SVG, PNG or films.'; if (ask.svg) { const no = canSvg(job, p); if (no) return no; } if (ask.films) { const no = noColors(job, p); if (no) return no; const count = filmsOf(job, items, colorKey(job, p)!, ask).length; if (count > FILES) return `That would be ${count} films. Use fewer colors or a drawing that repeats.`; } return null; };
/** Everything but the PNG pictures, which `rasters` tells how to paint. The same job gives the same files. */
export function shopFiles(job: Job, p: Print, ask: ShopAsk): ShopFile[] {
  const no = askTrouble(job, p, ask); if (no) throw new Error(no); const items = itemsOf(job, p), key = colorKey(job, p, ask.films?.order, ask.spares), group = together(job, p), out: ShopFile[] = [{ name: 'list.txt', data: listText(job, p, ask, items, key) }];
  for (const l of [...new Set(group.flatMap(q => layersOf(job, q)))]) { const map = printMap(job, p, l, items.map(i => i.m)); if (map) out.push({ name: `map-${l.id}.svg`, data: `${map}\n` }); }
  if (key) out.push({ name: 'color-key.svg', data: keySvg(job, key, ask.jar) }, { name: 'test-tile.svg', data: testSvg(key, items[0].m.size) });
  if (ask.svg) for (const it of items) out.push({ name: `svg/${it.m.no}.svg`, data: tileSvg(job, it, ask) });
  if (ask.films) for (const { c, it } of filmsOf(job, items, key!, ask)) out.push({ name: `films/color-${String(c.no).padStart(String(key!.colors.length).length, '0')}-${c.hex.slice(1)}/${it.m.no}.svg`, data: filmSvg(job, it, c, key!, ask as ShopAsk & { films: Films }) });
  return out;
}
/** The paper that goes with the files, as plain text. */
export function listText(job: Job, p: Print, ask: ShopAsk, items = itemsOf(job, p), key = colorKey(job, p, ask.films?.order, ask.spares)): string {
  const len = (mm: number) => formatLength(mm, job.units), need = items.reduce((t, i) => t + i.m.tiles.length, 0), more = items.reduce((t, i) => t + sparesOf(i.m, ask.spares), 0), mm = (v: number) => (Math.round(v * 10) / 10).toString(), vary = items.some(i => together(job, p).length > 1 && i.p !== p);
  const row = ({ p: q, m }: Item) => { const by = Map.groupBy(m.tiles, t => t.layer), extra = sparesOf(m, ask.spares); return `${m.no}   ${len(m.size[0])} x ${len(m.size[1])} (${mm(m.size[0])} x ${mm(m.size[1])} mm)   make ${m.tiles.length + extra}${extra ? ` (${m.tiles.length} and ${plural(extra, 'spare')})` : ''}   ${vary ? `${q.name}; ` : ''}${[...by].map(([l, t]) => `${job.surfaces.find(s => s.id === l.surface)!.name}: ${t.length}${t.some(x => x.d.piece.cut) ? `, ${t.filter(x => x.d.piece.cut).length} cut later` : ''}`).join('; ')}`; };
  const f = ask.films;
  return [`${job.name}: ${p.name}`, `${plural(items.length, 'different tile')}, ${need} needed${more ? ` and ${plural(more, 'spare')}` : ''}.`, '', UNPROVEN_PRINT, '',
    `Size of a file: the tile and ${ask.bleed ? `${len(ask.bleed)} (${mm(ask.bleed)} mm) more on every side, the bleed. Cut it back to the tile.` : 'nothing more, no bleed.'} Print at 100%.${ask.mirror ? ' All tiles are mirrored, for transfers laid on face down.' : ''}`,
    ...ask.svg ? ['SVG (folder svg): drawings at true size, in millimetres. Colors are sRGB.'] : [], ...ask.png ? [`PNG (folder png-${ask.png}): ${ask.png} dots per inch, marked as sRGB. ${stoneOf(job, p) ? 'White' : 'Clear'} where nothing is printed.`] : [],
    'No CMYK conversion was made and no profile of a ceramic printer is in the files. The shop’s own ceramic profile and its test tile decide the fired color.',
    ...f ? ['', `FILMS (folder films): one for every color on every tile that has it, black where the color is printed, with marks to lay them over each other.`, FILMS_SAY[f.way], f.trap ? `Each color grows ${+f.trap.toFixed(3)} mm over the ones it is drawn on, and over bare tile beside it.` : 'No overlap (trap) was added.', `Printed in the order of the numbers, ${f.order === 'light' ? 'light colors first' : 'as the drawing lays one on the other'}. This is our proposal; the shop decides.`, 'White on a film is clear. A color as light as the tile may need no screen: leave its film out if the bare tile does.'] : [],
    '', 'TILES', ...items.map(row), 'Where each goes is on the map.',
    ...key ? ['', `COLORS${f ? ', in the order they are printed' : ''}`, ...key.colors.map(c => `${c.no}   ${c.hex}   ${c.name}   ${share(c.share)} of the tile   ${areaSaid(c.area, job.units)}${ask.jar ? `   ${jarsSaid(c.area * key.withSpares, ask.jar)}` : ''}`), `Bare tile: ${share(key.bare / (key.tile || 1))}`, KEY_SAYS, ...[...key.same].some(([a, b]) => a !== b) ? ['Colors nobody can tell apart are counted and printed as one: ' + [...key.same].filter(([a, b]) => a !== b).map(([a, b]) => `${a} as ${b}`).join(', ') + '.'] : [], ...key.withSpares > 1.0005 ? [`With the spares it is ${key.withSpares.toFixed(2)} times as much.`] : [], ...ask.jar ? [`Jars are worked out from your own number, ${areaSaid(ask.jar, job.units)} to a jar${key.withSpares > 1.0005 ? ', with the spares' : ''}.`] : [], 'test-tile.svg has every color as a patch with its number. Fire it first, on the same tile with the same firing.'] : ['', 'This picture has no plain colors, so there is no color key.'], ''].join('\n');
}
/** What is made, in a line. */
export function shopLine(job: Job, p: Print, ask: ShopAsk): string {
  const no = askTrouble(job, p, ask); if (no) return no; const items = itemsOf(job, p), px = ask.png ? gridOf(items[0].m, ask.bleed, ask.png).px : null, key = ask.films ? colorKey(job, p)! : null, films = key ? filmsOf(job, items, key, ask).length : 0, more = items.reduce((t, i) => t + sparesOf(i.m, ask.spares), 0), need = items.reduce((t, i) => t + i.m.tiles.length, 0);
  return `${plural(items.length, 'different tile')} for ${need}${more ? ` and ${plural(more, 'spare')}` : ''}: ${[...ask.svg ? [`${plural(items.length, 'SVG drawing')}`] : [], ...px ? [`${plural(items.length, 'PNG picture')} of ${px[0]} x ${px[1]} dots${items.length > 1 ? ' (the first)' : ''}`] : [], ...key ? [`${plural(films, 'film')} for ${plural(key.colors.length, 'color')}`] : []].join(', ')}, with a list, a map${noColors(job, p) ? '' : ', the color key and a test tile'}. Colors are sRGB; no CMYK conversion is made.`;
}
