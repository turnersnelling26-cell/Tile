// Shapes for batch 7, drawn at the size they are laid (inches, y down). Everything here is an "object": a flower, a leaf, a branch.
// An object is a list of pieces { ps, s } painted in order. resolve() works out what stays visible and gives every scrap that an overlap
// leaves to its neighbour in the same object, so that no accidental fragments reach the shop rules.
require('../../tools/load.js');
const CL = global.ClipperLib, SC = 1000, D2R = Math.PI / 180;
const P = pts => { const p = pts.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) })); if (!CL.Clipper.Orientation(p)) p.reverse(); return p; };
const op = (type, a, b) => {
  const c = new CL.Clipper(), t = new CL.PolyTree(), nz = CL.PolyFillType.pftNonZero;
  c.AddPaths(a, CL.PolyType.ptSubject, true); if (b.length) c.AddPaths(b, CL.PolyType.ptClip, true);
  c.Execute(type, t, nz, nz);
  return CL.JS.PolyTreeToExPolygons(t).map(e => [e.outer, ...e.holes]);
};
const inter = (a, b) => op(CL.ClipType.ctIntersection, a, b), diff = (a, b) => op(CL.ClipType.ctDifference, a, b), uni = a => op(CL.ClipType.ctUnion, a, []);
const off = (ps, d) => { const co = new CL.ClipperOffset(2, 8), out = new CL.Paths(); co.AddPaths(ps, CL.JoinType.jtRound, CL.EndType.etClosedPolygon); co.Execute(out, d * SC); return out; };
const area = ps => Math.abs(ps.reduce((s, p) => s + CL.Clipper.Area(p), 0)) / SC ** 2;
const box = ps => { let a = 1e18, b = 1e18, c = -1e18, d = -1e18; for (const p of ps) for (const q of p) { a = Math.min(a, q.X); b = Math.min(b, q.Y); c = Math.max(c, q.X); d = Math.max(d, q.Y); } return [a, b, c, d]; };
const apart = (a, b, m = 0) => a[0] > b[2] + m || a[2] < b[0] - m || a[1] > b[3] + m || a[3] < b[1] - m;

const rngOf = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const lerp = (a, b, t) => a + (b - a) * t, rad = a => a * D2R, dir = a => [Math.cos(rad(a)), Math.sin(rad(a))];
const add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];

/** A smooth line through points, in even steps, each { p, th (radians), t (0 to 1), s (inches) }. */
function line(pts, step = .5) {
  const raw = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]];
    // centripetal, so uneven spacing makes no loops
    const g = (u, v) => Math.max(1e-6, Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1]))), t1 = g(a, b), t2 = g(b, c), t3 = g(c, d);
    const m1 = [0, 1].map(k => i ? t2 * ((b[k] - a[k]) / t1 - (c[k] - a[k]) / (t1 + t2) + (c[k] - b[k]) / t2) : c[k] - b[k]);
    const m2 = [0, 1].map(k => i < n - 2 ? t2 * ((c[k] - b[k]) / t2 - (d[k] - b[k]) / (t2 + t3) + (d[k] - c[k]) / t3) : c[k] - b[k]);
    for (let j = 0; j < 40; j++) { const t = j / 40, x = t * t, y = x * t; raw.push([0, 1].map(k => (2 * y - 3 * x + 1) * b[k] + (y - 2 * x + t) * m1[k] + (3 * x - 2 * y) * c[k] + (y - x) * m2[k])); }
  }
  raw.push(pts[n - 1]);
  const L = [0]; for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = L[L.length - 1], m = Math.max(4, Math.round(total / step)), out = [];
  for (let k = 0, i = 0; k <= m; k++) { const s = total * k / m; while (i < L.length - 2 && L[i + 1] < s) i++; const f = Math.min(1, (s - L[i]) / (L[i + 1] - L[i] || 1)); out.push({ p: [lerp(raw[i][0], raw[i + 1][0], f), lerp(raw[i][1], raw[i + 1][1], f)], s, t: k / m }); }
  out.forEach((o, i) => { const a = out[Math.max(0, i - 1)].p, b = out[Math.min(m, i + 1)].p; o.th = Math.atan2(b[1] - a[1], b[0] - a[0]); });
  out.length_ = total; return out;
}
const beside = (o, h) => [o.p[0] - Math.sin(o.th) * h, o.p[1] + Math.cos(o.th) * h]; // h > 0: to the right when going along, seen with y down
/** The strip between two distances from a line: from(t, s) and to(t, s). */
const strip = (ln, from, to) => P([...ln.map(o => beside(o, from(o.t, o.s))), ...ln.slice().reverse().map(o => beside(o, to(o.t, o.s)))]);
/** A bent spine from a base: bend is how far it bows, as a share of its length. */
const spine = (base, ang, len, bend = 0, curl = 0) => { const u = dir(ang), q = [-u[1], u[0]]; return line([0, .25, .5, .75, 1].map(t => add(add(base, u, len * t), q, len * (bend * 4 * t * (1 - t) + curl * t * t * t))), Math.max(.12, len / 44)); };

// how wide a petal or leaf is along its length, 0 to 1
const WIDTH = {
  round: (t, m = .62, b = .3) => t < m ? b + (1 - b) * Math.sin(Math.PI / 2 * t / m) ** 1.1 : Math.sqrt(Math.max(0, 1 - ((t - m) / (1 - m)) ** 2.3)),
  point: (t, m = .52, b = .28) => { if (t < m) return b + (1 - b) * Math.sin(Math.PI / 2 * t / m) ** 1.1; const u = (t - m) / (1 - m); return Math.max(0, (1 - u ** 1.9) * (1 - .16 * u)); },
  leaf: (t, m = .4) => { const u = t < m ? t / m : (t - m) / (1 - m); return t < m ? Math.sin(Math.PI / 2 * u) ** .85 : Math.max(0, (1 - u ** 1.75)) ** 1.08; },
};
/** One side of a line that halves a petal or leaf. Near the tip it runs out to one edge, so that one half keeps the whole point: two halves of a point are too thin to cut. */
const halfOf = (ln, side, h, from = .74) => {
  const d = t => { const u = Math.max(0, (t - from) / (1 - from)); return u * u * 1.5 * h(from + (1 - from) * u * .6) + (u > .7 ? (u - .7) * 2 : 0); };
  return side < 0 ? strip(ln, t => -h(t) - 3, d) : strip(ln, d, t => h(t) + 3 + d(t));
};
/** A petal: its outline, halved along its spine if two stones are given, with a flame of another stone rising from its base. */
function petal(base, ang, len, wid, { shape = 'round', bend = 0, curl = 0, at, foot, a, b, flame, flameLen = .5, flameWid = .42, lip, lipBy = .1, lipSide = 0, wave = 0, phase = 0 }) {
  const ln = spine(base, ang, len, bend, curl), f = WIDTH[shape], h = (t, k = 0) => wid / 2 * f(t, at, foot) * (1 + wave * Math.sin(t * 9 + phase + k));
  const all = strip(ln, t => -h(t), t => h(t, 2)), out = [];
  const pointed = shape === 'point', L = pointed ? halfOf(ln, -1, h) : strip(ln, t => -h(t) - .01, () => 0), R = pointed ? halfOf(ln, 1, h) : strip(ln, () => 0, t => h(t, 2) + .01);
  if (b) out.push(...inter([all], [L]).map(ps => ({ ps, s: a })), ...inter([all], [R]).map(ps => ({ ps, s: b })));
  else out.push({ ps: [all], s: a });
  if (lip) { // the edge that turns over: what is left of the petal when it is drawn back
    const u = dir(ang + lipSide), back = all.map(q => ({ X: q.X - u[0] * lipBy * len * SC, Y: q.Y - u[1] * lipBy * len * SC }));
    out.push(...diff([all], [back]).map(ps => ({ ps, s: lip })).filter(p => area(p.ps) > .5));
  }
  if (flame) { const fl = ln.filter(o => o.t <= flameLen), g = t => { const u = t / flameLen; return Math.min(h(t) * .86, wid / 2 * flameWid * Math.max(0, (1 - u ** 2.2)) * (.75 + .5 * Math.sin(Math.PI * u))); }; out.push(...inter([all], [strip(fl, t => -g(t), t => g(t))]).map(ps => ({ ps, s: flame }))); }
  return { pieces: out, sil: [all] };
}
/** A leaf halved along its midrib, each half cut along side veins into pieces that can be handled. The two halves are two stones. */
function leaf(base, ang, len, wid, { bend = .08, curl = 0, a, b, cuts = Math.max(0, Math.round(len / 5) - 1), at = .4, sweep = .16, wave = 0, foot = .34 }) {
  // the foot is wide enough to be cut, so the leaf really meets its stem
  const ln = spine(base, ang, len, bend, curl), h = t => Math.max(t < at ? Math.min(foot, wid / 2) : 0, wid / 2 * WIDTH.leaf(t, at) * (1 + wave * Math.sin(t * 22))), all = strip(ln, t => -h(t), t => h(t)), out = [];
  for (const [side, s] of [[-1, a], [1, b]]) {
    const half = inter([all], [halfOf(ln, side, h)]).flat(), veins = []; for (let k = 1; k <= cuts; k++) veins.push((k - (side > 0 ? .28 : 0)) / (cuts + 1) * .86);
    const edges = [-.3, ...veins, 1.3], at_ = (t, d) => { // a point beside the spine; a side vein sweeps forward as it goes out
      const i = Math.min(ln.length - 1, Math.max(0, t * (ln.length - 1))), o = ln[Math.floor(i)], n = ln[Math.min(ln.length - 1, Math.floor(i) + 1)], f = i - Math.floor(i), p = [lerp(o.p[0], n.p[0], f), lerp(o.p[1], n.p[1], f)], ex = t < 0 ? t : t > 1 ? t - 1 : 0;
      return add(add(p, [Math.cos(o.th), Math.sin(o.th)], ex * len), [-Math.sin(o.th), Math.cos(o.th)], side * d); };
    const vein = t => [0, .25, .5, .75, 1].map(u => at_(t < 0 || t > 1 ? t : Math.min(1.2, t + sweep * (u + .5 * u * u)), u * wid * .62));
    for (let k = 0; k + 1 < edges.length; k++) {
      const v0 = vein(edges[k]), v1 = vein(edges[k + 1]), along = [], rim = [];
      for (let j = 0; j <= 12; j++) { const t = lerp(edges[k], edges[k + 1], j / 12); along.push(at_(t, -wid * .62)); rim.push(at_(t + sweep * 1.5 * (t > 0 && t < 1 ? 1 : 0), wid * .62)); }
      out.push(...inter(half, [P([...along, ...v1, ...rim.slice(1, -1).reverse(), ...v0.slice().reverse()])]).map(ps => ({ ps, s })));
    }
  }
  return { pieces: out, sil: [all] };
}
/** A branch: a tapering ribbon with a shaded underside, cut across at a slant about every `every` inches. */
function branch(pts, w0, w1, { a, b, every = 11, flare = .7, rough = .05, seed = 1, shade = .36, side = 0, tip = false }) {
  const rng = rngOf(seed), ph = rng() * 6, ln = line(pts, .4), total = ln.length_, out = [];
  const w = (t, s) => lerp(w0, w1, t ** .9) * (1 + flare * Math.exp(-s / (w0 * .9))) * (1 + rough * (Math.sin(s / 2.3 + ph) + .7 * Math.sin(s / 1.13 + 2 * ph))) * (tip ? Math.sqrt(Math.max(.05, 1 - Math.max(0, (s - total + w1) / w1) ** 2)) : 1);
  const all = strip(ln, (t, s) => -w(t, s) / 2, (t, s) => w(t, s) / 2), n = Math.max(1, Math.round(total / every));
  const cutAt = k => { if (k <= 0) return -2; if (k >= n) return total + 2; return total * k / n + (rng() - .5) * every * .3; };
  const marks = []; for (let k = 0; k <= n; k++) marks.push(cutAt(k));
  const point = s => { const c = Math.max(0, Math.min(total, s)), o = ln[Math.min(ln.length - 1, Math.round(c / total * (ln.length - 1)))]; return { o, ex: s - c }; };
  const cross = (s, sl) => [-1, 1].map(k => { const { o, ex } = point(s), W = w0 * 1.6; return add(add(o.p, [Math.cos(o.th), Math.sin(o.th)], ex + sl * k * W * .35), [-Math.sin(o.th), Math.cos(o.th)], k * W); });
  // the dark side is the one that looks down
  const down = side || (ln.reduce((v, o) => v + Math.cos(o.th), 0) >= 0 ? 1 : -1), dark = [];
  if (b) { let run = ln.filter(o => w(o.t, o.s) > 1.5); if (w0 >= 2.2 && run.length > 8) dark.push(strip(run, (t, s) => down * w(t, s) / 2 * 1.02, (t, s) => { const u = (s - run[0].s) / (run[run.length - 1].s - run[0].s); return down * w(t, s) / 2 * (1 - 2 * shade * Math.min(1, (1 - u) * 5) * (1 + .22 * Math.sin(s / 5 + ph))); })); }
  for (let k = 0; k < n; k++) {
    const A = cross(marks[k], k ? .5 : 0), B = cross(marks[k + 1], k + 1 < n ? .5 : 0), mid = ln.filter(o => o.s > marks[k] && o.s < marks[k + 1]);
    const cell = P([...A, ...mid.map(o => beside(o, w0 * 1.6)), B[1], B[0], ...mid.slice().reverse().map(o => beside(o, -w0 * 1.6))]);
    for (const ps of inter([all], [cell])) { if (!dark.length) { out.push({ ps, s: a }); continue; } out.push(...diff(ps, dark).map(ps => ({ ps, s: a })), ...inter(ps, dark).map(ps => ({ ps, s: b }))); }
  }
  return { pieces: out, sil: [all], ln, w };
}

const sound = (ps, w, least) => { if (area(ps) < least) return false; const o = off(off(ps, -w / 2), w / 2); return o.length > 0 && area(o) > .55 * area(ps); };
/**
 * Paints objects bottom to top and returns plain shapes that do not overlap. A visible scrap smaller than `least` square inches, or mostly
 * narrower than `width`, joins the piece of its own object it touches most; one that touches none is left to what lies around it. So is an
 * end that hangs on by a neck the shop could not cut. Specks of ground shut in between objects join what they touch most.
 * `cut` runs the real shop rules on the result; whatever still comes out as a crumb is handed over the same way, with a rim round it.
 */
const joinTo = (list, ps, { not, like, hold } = {}) => {
  const halo = off(ps, .05), hb = box(halo); let best = null, most = .004;
  for (const p of list) if (p !== not && p.ps !== ps && !apart(p.b, hb)) { let a = area(inter(halo, p.ps).flat()) * (p.s === like ? 1.3 : 1); if (hold && a > .004) { // how much of it stays on when points and necks are rounded off
    const one = off(off([...inter(p.ps, off(ps, 1.2)).flat(), ...ps], .02), -.02); a = Math.max(.0041, area(inter(ps, off(off(one, -.145), .145)).flat())); } if (a > most) { most = a; best = p; } }
  if (best) { best.ps = uni(off(off([...best.ps, ...ps], .02), -.02)).sort((a, b) => area(b) - area(a))[0]; best.b = box(best.ps); }
  return best;
};
function resolve(objects, { least = 1, width = .5, canvas, cut } = {}) {
  const flat = objects.flatMap((o, i) => o.pieces.map(p => ({ ...p, o: i, b: box(p.ps) }))), above = [], seen = objects.map(() => []);
  for (let k = flat.length - 1; k >= 0; k--) {
    const f = flat[k], near = above.filter(c => !apart(c.b, f.b)).flatMap(c => c.ps);
    for (const ps of near.length ? diff(f.ps, near) : uni(f.ps)) if (area(ps) > .02) seen[f.o].push({ ps, s: f.s, b: box(ps) });
    const grown = off(f.ps, .004); // so that no two shapes share an edge
    above.push({ ps: grown, b: box(grown) });
  }
  const out = []; let joined = 0, lost = 0;
  for (const list of seen.map(l => l.reverse())) {
    for (const p of list.slice()) { // ends that hang on by a neck narrower than a third of an inch
      const cores = uni(off(p.ps, -.165)).sort((a, b) => area(b) - area(a)); if (cores.length < 2) continue;
      for (const c of cores.slice(1)) { const end = inter(p.ps, off(c, .17)).flat(); if (area(end) > least) continue; const rest = diff(p.ps, off(end, .004)).sort((a, b) => area(b) - area(a))[0]; if (!rest) continue; p.ps = rest; p.b = box(rest); list.push({ ps: end, s: p.s, b: box(end), from: p }); }
    }
    const tried = new Set();
    for (;;) {
      const bad = list.filter(p => !tried.has(p) && !sound(p.ps, width, least)).sort((a, b) => area(a.ps) - area(b.ps))[0];
      if (!bad) break;
      if (joinTo(list, bad.ps, { not: bad.from, like: bad.s })) { list.splice(list.indexOf(bad), 1); joined++; continue; }
      tried.add(bad); if (area(bad.ps) < least) { list.splice(list.indexOf(bad), 1); lost++; }
    }
    out.push(...list);
  }
  if (canvas) {
    // As the shop rules will do it: points and necks narrower than a piece may be are rounded off. Small ends that come loose, and the specks of
    // ground that show then, join what they touch most.
    const [w, h] = canvas, all = [P([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])];
    for (let k = 0; k < 8; k++) {
      const cover = []; let n = 0;
      for (const p of out) {
        const [main, ...ends] = uni(off(off(p.ps, -.14), .14)).sort((a, b) => area(b) - area(a)); if (!main) continue;
        cover.push(...off(main, .004)); for (const e of ends) if (area(e) >= least) cover.push(...off(e, .004)); else { const rest = diff(p.ps, off(e, .02)).sort((a, b) => area(b) - area(a))[0]; if (rest) { p.ps = rest; p.b = box(rest); } }
      }
      for (const g of diff(all, cover)) for (const c of uni(off(g, -.09))) { const e = inter(g, off(c, .1)).flat(); if (area(e) < .06) continue; if (area(e) >= least) continue;
        // one that nobody can hold is taken with a rim of what lies around it, so that its neck gets wide enough
        const wide = k > 2 ? inter(all, off(e, .17)).flat() : e, taker = joinTo(out, wide, { hold: true }); if (!taker) continue; n++;
        if (k > 2) for (const q of out) if (q !== taker && !apart(q.b, box(wide))) { const rest = diff(q.ps, off(wide, .004)).sort((a, b) => area(b) - area(a))[0]; if (rest) { q.ps = rest; q.b = box(rest); } }
      }
      joined += n; if (!n) break;
    }
  }
  const r2 = v => Math.round(v * 100) / 100, ring = p => CL.JS.Lighten([p], 9)[0].map(q => [r2(q.X / SC), r2(q.Y / SC)]);
  const write = () => out.map(p => { const rings = p.ps.map(ring).filter(r => r.length > 2); return { t: 'shape', p: rings[0], s: p.s, ...(rings.length > 1 ? { holes: rings.slice(1) } : {}) }; }).filter(p => p.p);
  let parts = write();
  for (let k = 0; cut && k < 5; k++) {
    const crumbs = cut(parts).filter(p => area(p.ps) < .4); if (!crumbs.length) break;
    for (const c of crumbs) {
      const wide = off(c.ps, .19), wb = box(wide), own = out.find(p => !apart(p.b, wb) && area(inter(c.ps, p.ps).flat()) > .5 * area(c.ps)), taker = joinTo(out, wide, { not: own, hold: true });
      if (!taker) continue; joined++;
      for (const q of out) if (q !== taker && !apart(q.b, wb)) { const rest = diff(q.ps, off(wide, .004)).sort((a, b) => area(b) - area(a))[0]; if (rest) { q.ps = rest; q.b = box(rest); } }
    }
    parts = write();
  }
  return { parts, joined, lost };
}
module.exports = { P, inter, diff, uni, off, area, box, apart, rngOf, lerp, rad, dir, add, line, beside, strip, spine, petal, leaf, branch, resolve, WIDTH };
