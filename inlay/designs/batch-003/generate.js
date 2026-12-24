// Batch 3: vine fields and runners with detailed flowers, contrast-checked palettes and clean layout.
const F = require('./flowers.js');
const r2 = v => Math.round(v * 100) / 100, PT = (x, y) => [r2(x), r2(y)];
const rngOf = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
const lerp = (a, b, t) => a + (b - a) * t, rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const norm = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] };
function crSample(pts, step = .25) {
  const out = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) { const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)], m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]) } }
  out.push(pts[n - 1]); const L = [0]; for (let i = 1; i < out.length; i++)L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, L, len: L[L.length - 1] };
}
function at(s, t) { const target = t * s.len; let i = 1; while (i < s.L.length - 1 && s.L[i] < target) i++; const a = s.pts[i - 1], b = s.pts[i], f = (target - s.L[i - 1]) / ((s.L[i] - s.L[i - 1]) || 1); return { p: [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], u: norm([b[0] - a[0], b[1] - a[1]]) } }
function poisson(x0, y0, x1, y1, r, rng, tries = 5000) { const pts = []; for (let k = 0; k < tries; k++) { const p = [lerp(x0, x1, rng()), lerp(y0, y1, rng())]; if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= r)) pts.push(p) } return pts }
function mst(nodes) { const n = nodes.length, inT = Array(n).fill(false), best = Array(n).fill(Infinity), par = Array(n).fill(-1), E = []; best[0] = 0;
  for (let it = 0; it < n; it++) { let u = -1; for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i; inT[u] = true; if (par[u] >= 0) E.push([par[u], u]);
    for (let v = 0; v < n; v++) if (!inT[v]) { const d = Math.hypot(nodes[u][0] - nodes[v][0], nodes[u][1] - nodes[v][1]); if (d < best[v]) { best[v] = d; par[v] = u } } } return E }

/* occupancy with extra clearance around flowers */
class Occ {
  constructor(box) { this.d = []; this.box = box }
  inside(ds) { const [x0, y0, x1, y1] = this.box; return ds.every(([x, y, r]) => x - r >= x0 && x + r <= x1 && y - r >= y0 && y + r <= y1) }
  fits(ds, pad = .3, ignore) { if (!this.inside(ds)) return false; for (const a of ds) for (const b of this.d) { if (ignore !== undefined && b[3] === ignore) continue; const extra = b[3][0] === 'n' ? .35 : 0; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + pad + extra) return false } return true }
  add(ds, g) { for (const a of ds) this.d.push([a[0], a[1], a[2], g]) }
}

function makeFlower(kind, c, R, a0, st, rng) {
  if (kind === 'mix') kind = ['gardenia', 'camellia', 'gardenia', 'lily'][Math.floor(rng() * 4)];
  if (kind === 'gardenia') return F.gardenia(c, R, a0, st, rng() < .5 ? 1 : -1);
  if (kind === 'camellia') return F.camellia(c, R, a0, st);
  return F.lily(c, R, a0, st);
}

function vineField(o) {
  const rng = rngOf(o.seed), st = o.st, W = o.W, H = o.H, vw = o.vineW || .55, Rmax = o.flowerR[1];
  const m = .6, box = [-W / 2 + m, -H / 2 + m, W / 2 - m, H / 2 - m], occ = new Occ(box);
  const nm = Rmax + .7, nodes = o.nodes || poisson(-W / 2 + nm, -H / 2 + nm, W / 2 - nm, H / 2 - nm, o.spacing, rng);
  const edges = o.edges || mst(nodes);
  const vines = [], tendr = [], leaves = [], buds = [], flowers = [];
  const role = nodes.map(() => rng() < (o.flowerRate ?? .75) ? 'flower' : 'bud');
  const fR = nodes.map(() => lerp(o.flowerR[0], o.flowerR[1], rng()));
  nodes.forEach((p, i) => occ.add([[p[0], p[1], role[i] === 'flower' ? fR[i] : 1.6]], 'n' + i));
  const curves = edges.map(([a, b], k) => {
    const p = nodes[a], q = nodes[b], d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), u = norm(d), n = [-u[1], u[0]];
    const S = rng() < .6, amp = L * lerp(.08, .17, rng()) * (rng() < .5 ? 1 : -1);
    let ctrl = [p, [p[0] + u[0] * L / 3 + n[0] * amp, p[1] + u[1] * L / 3 + n[1] * amp], [p[0] + u[0] * 2 * L / 3 + n[0] * amp * (S ? -1 : 1), p[1] + u[1] * 2 * L / 3 + n[1] * amp * (S ? -1 : 1)], q];
    ctrl = ctrl.map(([x, y]) => [Math.max(box[0] + vw, Math.min(box[2] - vw, x)), Math.max(box[1] + vw, Math.min(box[3] - vw, y))]);
    const s = crSample(ctrl); occ.add(s.pts.filter((_, i) => i % 2 === 0).map(z => [z[0], z[1], vw / 2]), 'v' + k);
    vines.push({ t: 'rib', p: ctrl.map(z => PT(...z)), w: [r2(vw), r2(vw * .85)], s: st.v });
    return { s, k };
  });
  for (const c of curves) { // leaves
    let side = rng() < .5 ? 1 : -1;
    for (let t = .16 + rng() * .1; t < .86; t += (o.leafGap || 2.1) / c.s.len * lerp(.8, 1.25, rng())) {
      const { p, u } = at(c.s, t), len0 = o.leafLen * lerp(.85, 1.2, rng()), wf = lerp(.4, .5, rng()), a0 = lerp(.55, .95, rng());
      let placed = false;
      for (const [sd, sc] of [[side, 1], [-side, 1], [side, .72], [-side, .72], [side, .55]]) {
        const dir = rot(u, sd * a0), len = len0 * sc, w = len * wf, tip = [p[0] + dir[0] * len, p[1] + dir[1] * len];
        const disks = [.3, .55, .8, .97].map(f => [p[0] + dir[0] * len * f, p[1] + dir[1] * len * f, w * (f > .9 ? .2 : .42)]);
        if (occ.fits(disks, .22, 'v' + c.k)) { occ.add(disks, 'l'); leaves.push({ t: 'leaf', b: PT(...p), e: PT(...tip), w: r2(w), bend: r2(sd * lerp(.05, .16, rng())), ...(o.lobes ? { lobes: o.lobes, deep: .28 } : {}), s: st.l1, s2: st.l2 }); placed = true; side = -sd; break }
      }
      if (!placed) side = -side;
    }
  }
  for (const c of curves) for (const t of [.32, .58, .8]) { // scroll tendrils
    if (rng() > (o.tendrilRate ?? .65)) continue;
    const { p, u } = at(c.s, t), side = rng() < .5 ? 1 : -1, dir = rot(u, side * lerp(.5, .85, rng())), L = lerp(1.6, 2.6, rng()), R0 = lerp(.9, 1.3, rng());
    const mid = [p[0] + dir[0] * L * .55 + u[0] * .3, p[1] + dir[1] * L * .55 + u[1] * .3], end = [p[0] + dir[0] * L, p[1] + dir[1] * L], dn = [-dir[1] * side, dir[0] * side], cen = [end[0] + dn[0] * R0, end[1] + dn[1] * R0];
    const disks = [[mid[0], mid[1], .35], [cen[0], cen[1], R0 + vw * .55]];
    if (!occ.fits(disks, .25, 'v' + c.k)) continue; occ.add(disks, 't');
    tendr.push({ t: 'rib', p: [PT(...p), PT(...mid), PT(...end), { sp: [PT(...cen), .3, Math.round(lerp(300, 400, rng()))] }], w: [r2(vw * .8), r2(vw * .62)], bead: r2(Math.max(.3, vw * .6)), s: st.v });
  }
  nodes.forEach((p, i) => {
    const a0 = Math.round(rng() * 360);
    if (role[i] === 'flower') flowers.push(...makeFlower(o.kind, p, fR[i], a0, st, rng));
    else buds.push(...F.bud([p[0], p[1] + .4], -90 + (rng() - .5) * 80, 2.6, st));
  });
  // sprigs into open space: a short stem with a bud or a small flower
  const samples = curves.flatMap(c => c.s.pts.filter((_, i) => i % 3 === 0).map(z => ({ z, k: c.k })));
  for (let it = 0; it < (o.sprigTries ?? 600); it++) {
    const g = [lerp(box[0], box[2], rng()), lerp(box[1], box[3], rng())], small = rng() < .5, rad = small ? 1.9 : 1.45;
    if (!occ.fits([[g[0], g[1], rad]], .3)) continue;
    let best = null, bd = 1e9; for (const s of samples) { const d = Math.hypot(s.z[0] - g[0], s.z[1] - g[1]); if (d < bd) { bd = d; best = s } }
    if (!best || bd > 6 || bd < 2.2) continue;
    const a = best.z, dir = norm([g[0] - a[0], g[1] - a[1]]), q = [-dir[1], dir[0]], bend = lerp(-.25, .25, rng()) * bd, mid = [(a[0] + g[0]) / 2 + q[0] * bend, (a[1] + g[1]) / 2 + q[1] * bend];
    const disks = [[mid[0], mid[1], .3], [g[0], g[1], rad]];
    if (!occ.fits(disks, .25, 'v' + best.k)) continue; occ.add(disks, 'n-s' + it);
    tendr.push({ t: 'rib', p: [PT(...a), PT(...mid), PT(...g)], w: [r2(vw * .75), r2(vw * .6)], s: st.v });
    if (small) flowers.push(...F.camellia(g, lerp(1.7, 2.0, rng()), Math.round(rng() * 360), st));
    else buds.push(...F.bud(g, Math.atan2(dir[1], dir[0]) * 180 / Math.PI, 2.3, st));
  }
  return [...vines, ...tendr, ...leaves, ...buds, ...flowers];
}
const frame = (W, H, t, s) => [
  { t: 'shape', p: [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, -H / 2 + t], [-W / 2, -H / 2 + t]], s }, { t: 'shape', p: [[-W / 2, H / 2 - t], [W / 2, H / 2 - t], [W / 2, H / 2], [-W / 2, H / 2]], s },
  { t: 'shape', p: [[-W / 2, -H / 2], [-W / 2 + t, -H / 2], [-W / 2 + t, H / 2], [-W / 2, H / 2]], s }, { t: 'shape', p: [[W / 2 - t, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [W / 2 - t, H / 2]], s }];

/* Palettes: G ground, V vine, L/M leaf (two tones), F/E flower (two tones), C center, Y stamens. All roles use different stones. */
const PAL = {
  pearl: { d: 'white and blush flowers, tan vines and pale leaves on grey Bardiglio', s: { G: 'bardiglio', V: 'travertine', L: 'carrara', M: 'jade', F: 'thassos', E: 'blush', C: 'onyx', Y: 'giallo' } },
  ink: { d: 'red Rosso Levanto flowers on black vines with grey leaves over white Carrara', s: { G: 'carrara', V: 'nero', L: 'charcoal', M: 'bardiglio', F: 'rosso', E: 'rosa', C: 'onyx', Y: 'giallo' } },
  night: { d: 'white flowers, honey onyx vines and pale green leaves on Nero Marquina', s: { G: 'nero', V: 'onyx', L: 'sage', M: 'jade', F: 'thassos', E: 'calacatta', C: 'giallo', Y: 'rosa' } },
  garden: { d: 'rose and terracotta flowers, Emperador vines and green leaves on cream Crema Marfil', s: { G: 'crema', V: 'emperador', L: 'verde', M: 'sage', F: 'rosa', E: 'terracotta', C: 'onyx', Y: 'giallo' } },
  slate: { d: 'white and blush flowers, grey vines and green onyx leaves on charcoal', s: { G: 'charcoal', V: 'bardiglio', L: 'sage', M: 'jade', F: 'thassos', E: 'blush', C: 'onyx', Y: 'giallo' } },
  earth: { d: 'cream flowers, honey onyx vines and green leaves on Emperador', s: { G: 'emperador', V: 'onyx', L: 'sage', M: 'jade', F: 'crema', E: 'calacatta', C: 'giallo', Y: 'thassos' } }
};
const st = { v: 'V', l1: 'L', l2: 'M', f1: 'F', f2: 'E', fc: 'C', fs: 'Y' };
const KIND = { gardenia: 'gardenias', camellia: 'camellias', lily: 'lilies', mix: 'gardenias, camellias and lilies' };
const D = [];
const add = (id, request, W, H, pal, parts) => D.push({ id, request, canvas: { rect: [W, H] }, ground: 'G', seams: 'bisect', stones: { ...PAL[pal].s }, parts, batch: 3 });
[
  ['b3-gardenia-pearl', 'gardenia', 'pearl', 24, 36, 8.5, [2.8, 3.6], 1], ['b3-gardenia-night', 'gardenia', 'night', 36, 24, 8.5, [2.8, 3.6], 2],
  ['b3-gardenia-slate', 'gardenia', 'slate', 24, 24, 8.0, [2.7, 3.4], 3], ['b3-gardenia-ink', 'gardenia', 'ink', 24, 36, 8.5, [2.8, 3.6], 4],
  ['b3-camellia-pearl', 'camellia', 'pearl', 36, 36, 9.0, [3.0, 3.8], 5], ['b3-camellia-garden', 'camellia', 'garden', 24, 36, 8.5, [2.8, 3.6], 6],
  ['b3-camellia-earth', 'camellia', 'earth', 24, 24, 8.0, [2.7, 3.4], 7], ['b3-camellia-ink', 'camellia', 'ink', 36, 24, 8.5, [2.8, 3.5], 8],
  ['b3-lily-night', 'lily', 'night', 24, 36, 8.5, [2.9, 3.7], 9], ['b3-lily-pearl', 'lily', 'pearl', 36, 24, 8.5, [2.9, 3.7], 10],
  ['b3-mix-pearl', 'mix', 'pearl', 24, 36, 8.0, [2.7, 3.6], 11], ['b3-mix-garden', 'mix', 'garden', 36, 36, 8.5, [2.8, 3.7], 12],
  ['b3-mix-slate', 'mix', 'slate', 24, 36, 8.0, [2.7, 3.5], 13], ['b3-mix-night', 'mix', 'night', 36, 24, 8.0, [2.7, 3.5], 14],
  ['b3-gardenia-pearl-lobed', 'gardenia', 'pearl', 24, 36, 8.5, [2.8, 3.6], 15], ['b3-camellia-slate', 'camellia', 'slate', 36, 24, 8.5, [2.8, 3.6], 16]
].forEach(([id, kind, pal, W, H, sp, fr, seed]) => add(id, `Flowering vine with ${KIND[kind]}, ${PAL[pal].d}, all-over, ${W} x ${H} in panel`, W, H, pal,
  vineField({ W, H, spacing: sp, flowerR: fr, leafLen: 2.6, seed: 300 + seed, st, kind, lobes: id.endsWith('lobed') ? 3 : 0 })));
[['b3-runner-gardenia-pearl', 'gardenia', 'pearl', 48, 14, 21], ['b3-runner-camellia-night', 'camellia', 'night', 48, 14, 22], ['b3-runner-mix-garden', 'mix', 'garden', 60, 14, 23], ['b3-runner-lily-ink', 'lily', 'ink', 48, 14, 24]]
  .forEach(([id, kind, pal, W, H, seed]) => {
    const rng = rngOf(400 + seed), inner = H - 2 * 1.1, nodes = [], edges = []; let k = 0;
    for (let x = -W / 2 + 4.2; x <= W / 2 - 4.2; x += 7.4) { nodes.push([r2(x), r2((k % 2 ? 1 : -1) * (inner / 2 - 3.6) + (rng() - .5) * .6)]); if (k) edges.push([k - 1, k]); k++ }
    const field = vineField({ W: W - 2.2, H: inner, spacing: 7, flowerR: [2.4, 2.9], leafLen: 2.1, seed: 400 + seed, st, kind, nodes, edges, flowerRate: .7, sprigTries: 300, vineW: .5 });
    add(id, `Flowering vine border runner with ${KIND[kind]}, ${PAL[pal].d}, ${W} x ${H} in`, W, H, pal, [...field, ...frame(W, H, .6, 'V')]);
  });
function used(list, set) { for (const p of list) { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) set.add(p[k]); for (const k of ['items', 'half']) if (p[k]) used(p[k], set) } return set }
D.forEach((d, i) => { d.order = i; const u = used(d.parts, new Set([d.ground])); for (const k of Object.keys(d.stones)) if (!u.has(k)) delete d.stones[k] });
module.exports = { D, PAL };
if (require.main === module) { require('fs').writeFileSync(__dirname + '/candidates.json', JSON.stringify(D)); console.log(D.length, 'designs', JSON.stringify(D).length, 'bytes') }
