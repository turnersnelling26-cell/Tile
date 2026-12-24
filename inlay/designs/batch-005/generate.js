// Batch 5: line-first florals, revised from batch 4 ratings (attached leaves, gentle vine ends, no flower divots).
// Batch 4 notes: built from the floral style sheet (references/florals/style-sheet.md).
// Flowers: one silhouette divided by deliberate cuts. Vines: steady width, a branch and its scrolls fuse into one piece,
// vines end under flowers. Leaves: whole almond pieces floating beside the vine (no leaf/vine joints). Clearances keep ground pieces wide.
const F = require('./flowers2.js');
const r2 = v => Math.round(v * 100) / 100, PT = (x, y) => [r2(x), r2(y)], D2R = Math.PI / 180;
const rngOf = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
const lerp = (a, b, t) => a + (b - a) * t, rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const norm = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] };
function crSample(pts, step = .2) {
  const out = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) { const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)], m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]) } }
  out.push(pts[n - 1]); const L = [0]; for (let i = 1; i < out.length; i++) L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, L, len: L[L.length - 1] };
}
function at(s, t) { const target = t * s.len; let i = 1; while (i < s.L.length - 1 && s.L[i] < target) i++; const a = s.pts[i - 1], b = s.pts[i], f = (target - s.L[i - 1]) / ((s.L[i] - s.L[i - 1]) || 1); return { p: [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], u: norm([b[0] - a[0], b[1] - a[1]]) } }
function poisson(box, r, rng, tries = 6000) { const pts = []; for (let k = 0; k < tries; k++) { const p = [lerp(box[0], box[2], rng()), lerp(box[1], box[3], rng())]; if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= r)) pts.push(p) } return pts }
function mst(nodes) { const n = nodes.length, inT = Array(n).fill(false), best = Array(n).fill(Infinity), par = Array(n).fill(-1), E = []; best[0] = 0;
  for (let it = 0; it < n; it++) { let u = -1; for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i; inT[u] = true; if (par[u] >= 0) E.push([par[u], u]);
    for (let v = 0; v < n; v++) if (!inT[v]) { const d = Math.hypot(nodes[u][0] - nodes[v][0], nodes[u][1] - nodes[v][1]); if (d < best[v]) { best[v] = d; par[v] = u } } } return E }

/* occupancy: discs tagged with a group; elements must keep `gap` from every disc not in an allowed group */
class Occ {
  constructor(box) { this.d = []; this.box = box }
  inside(ds) { const [x0, y0, x1, y1] = this.box; return ds.every(([x, y, r]) => x - r >= x0 && x + r <= x1 && y - r >= y0 && y + r <= y1) }
  fits(ds, gap, allow = []) { if (!this.inside(ds)) return false; for (const a of ds) for (const b of this.d) { if (allow.includes(b[3])) continue; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + gap) return false } return true }
  add(ds, g) { for (const a of ds) this.d.push([a[0], a[1], a[2], g]) }
}
const pathDiscs = (s, r, from = 0, to = 1) => s.pts.filter((_, i) => i % 2 === 0 && s.L[i] >= from * s.len && s.L[i] <= to * s.len).map(z => [z[0], z[1], r]);
// a scroll: from p heading u, a short lead then a C-curl of radius R0 turning toward `side`
function scrollPts(p, u, side, lead, R0, sweep) {
  const out = [p]; const e = [p[0] + u[0] * lead, p[1] + u[1] * lead], sw = lead * .14; out.push([p[0] + u[0] * lead * .5 - u[1] * side * sw, p[1] + u[1] * lead * .5 + u[0] * side * sw], e); // lead bows away from the curl, an S like the references
  const n = [-u[1] * side, u[0] * side], c = [e[0] + n[0] * R0, e[1] + n[1] * R0], a0 = Math.atan2(e[1] - c[1], e[0] - c[0]);
  for (let k = 1; k <= 10; k++) { const t = k / 10, a = a0 + side * sweep * D2R * t, r = R0 * (1 - .2 * t); out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]) }
  return out;
}
function makeFlower(kind, c, R, a0, st, rng) {
  if (kind === 'mix') kind = ['gardenia', 'gardenia', 'camellia', 'five'][Math.floor(rng() * 4)];
  if (kind === 'gardenia') return F.gardenia(c, R, a0, st, 5, rng() < .5 ? 1 : -1);
  if (kind === 'camellia') return F.camellia(c, R * .92, a0, st);
  if (kind === 'rosette') return F.rosette(c, R * .9, a0, st, 7);
  return F.fivePetal(c, R * .95, a0, st);
}

function vineField(o) {
  const rng = rngOf(o.seed), st = o.st, W = o.W, H = o.H, vw = o.vineW || .36, GAP = .5;
  const m = .8, box = [-W / 2 + m, -H / 2 + m, W / 2 - m, H / 2 - m], occ = new Occ(box);
  const nodes = o.nodes || poisson([box[0] + o.R[1] + .3, box[1] + o.R[1] + .3, box[2] - o.R[1] - .3, box[3] - o.R[1] - .3], o.spacing, rng);
  const R = nodes.map(() => lerp(o.R[0], o.R[1], rng()));
  nodes.forEach((p, i) => occ.add([[p[0], p[1], R[i]]], 'n' + i));
  let edges = o.edges || mst(nodes);
  if (!o.edges) { // a few extra connections so the vine loops like the references, not a bare tree
    const extra = []; for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) { const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]); if (d < o.spacing * 1.45 && !edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) extra.push([i, j, d]) }
    extra.sort((a, b) => a[2] - b[2]); edges = [...edges, ...extra.slice(0, Math.round(nodes.length * .3)).map(([a, b]) => [a, b])];
  }
  const vines = [], scrolls = [], leaves = [], buds = [], flowers = [];
  // 1. main vines: S or C curves from flower to flower, ending under each flower
  const curves = [];
  edges.forEach(([a, b], k) => {
    const p = nodes[a], q = nodes[b], d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), u = norm(d), n = [-u[1], u[0]];
    for (let tr = 0; tr < 6; tr++) {
      const S = rng() < .35, amp = L * lerp(.1, .2, rng()) * (rng() < .5 ? 1 : -1);
      const ctrl = [p, [p[0] + u[0] * L / 3 + n[0] * amp, p[1] + u[1] * L / 3 + n[1] * amp], [p[0] + u[0] * 2 * L / 3 + n[0] * amp * (S ? -1 : 1), p[1] + u[1] * 2 * L / 3 + n[1] * amp * (S ? -1 : 1)], q];
      const s = crSample(ctrl), lo = (R[a] + .1) / s.len, hi = 1 - (R[b] + .1) / s.len; if (hi <= lo) return;
      const ds = pathDiscs(s, vw / 2, lo, hi);
      if (!occ.fits(ds, GAP, ['n' + a, 'n' + b])) continue;
      occ.add(ds, 'v' + k); curves.push({ s, k, lo, hi });
      vines.push({ t: 'rib', p: ctrl.map(z => PT(...z)), w: [vw, vw], s: st.v, merge: 'v' + k }); return;
    }
  });
  // 2a. attached leaves: the leaf base tucks under the vine, which is painted on top, so the joint is one clean curve along the vine edge
  const ll = o.leafLen || [2.3, 3.1];
  for (const c of curves) for (let t = c.lo + .08; t < c.hi - .05; t += lerp(.12, .2, rng())) {
    if (rng() > (o.leafRate ?? .9)) continue;
    const { p, u } = at(c.s, t);
    for (const side of rng() < .5 ? [1, -1] : [-1, 1]) {
      const len = lerp(ll[0], ll[1], rng()), w = len * lerp(.36, .42, rng()), n = [-u[1] * side, u[0] * side];
      const d2 = rot(u, side * lerp(32, 55, rng()) * D2R), base = [p[0] - d2[0] * vw * .15, p[1] - d2[1] * vw * .15];
      const ds = [.3, .5, .7, .88].map(f => [base[0] + d2[0] * len * f, base[1] + d2[1] * len * f, w * (f > .8 ? .22 : .42)]);
      if (!occ.fits(ds, GAP, ['v' + c.k])) continue; occ.add(ds, 'l' + c.k);
      leaves.push(F.leaf(base, Math.atan2(d2[1], d2[0]) / D2R, len, w, side * lerp(.03, .08, rng()), st.l1)); break;
    }
  }
  // 2. scrolls branching off each vine, fused into that vine (same merge key) and ending in a round bulb
  for (const c of curves) for (let t = c.lo + .2; t < c.hi - .15; t += lerp(.22, .34, rng())) {
    if (rng() > (o.scrollRate ?? .35)) continue;
    const { p, u } = at(c.s, t), side = rng() < .5 ? 1 : -1, dir = rot(u, side * lerp(28, 48, rng()) * D2R);
    const R0 = lerp(1.3, 1.9, rng()), pts = scrollPts(p, dir, side, lerp(1.4, 2.6, rng()), R0, lerp(95, 140, rng())), s = crSample(pts);
    const lead = pathDiscs(s, vw * .45, (vw + .2) / s.len, .3), curl = pathDiscs(s, vw * .45, .3, 1).concat([[pts[pts.length - 1][0], pts[pts.length - 1][1], vw * .45]]);
    if (!occ.fits(lead, GAP, ['v' + c.k, 'l' + c.k]) || !occ.fits(curl, GAP, [])) continue; occ.add([...lead, ...curl], 's' + c.k);
    scrolls.push({ t: 'rib', p: pts.map(z => PT(...z)), w: [r2(vw * .92), r2(Math.max(.31, vw * .85))], s: st.v, merge: 'v' + c.k });
  }
  // 3. free stems from flowers into open space, ending in a scroll or a bud
  nodes.forEach((p, i) => {
    for (let tr = 0, got = 0; tr < 14 && got < (o.stems ?? 2); tr++) {
      const a = rng() * 2 * Math.PI, u = [Math.cos(a), Math.sin(a)], start = [p[0] + u[0] * (R[i] * .5), p[1] + u[1] * (R[i] * .5)], side = rng() < .5 ? 1 : -1;
      if (rng() < (o.budRate ?? .4)) { // stem curving to a bud
        const L = lerp(2.4, 3.6, rng()), bend = rot(u, side * .5), mid = [start[0] + u[0] * (R[i] * .5 + L * .5), start[1] + u[1] * (R[i] * .5 + L * .5)], end = [mid[0] + bend[0] * L * .5, mid[1] + bend[1] * L * .5];
        const s = crSample([start, mid, end]), bl = lerp(2.1, 2.6, rng()), ang = Math.atan2(bend[1], bend[0]) / D2R, bc = [end[0] + bend[0] * bl * .5, end[1] + bend[1] * bl * .5];
        const ds = pathDiscs(s, vw / 2, (R[i] + .1) / s.len, 1).concat([[bc[0], bc[1], bl * .5]]);
        if (!occ.fits(ds, GAP, ['n' + i])) continue; occ.add(ds, 'b' + i);
        scrolls.push({ t: 'rib', p: [start, mid, end].map(z => PT(...z)), w: [vw, r2(Math.max(.31, vw * .85))], s: st.v, merge: 'st' + i + '-' + tr });
        buds.push(...F.bud([end[0] - bend[0] * .15, end[1] - bend[1] * .15], bl, ang, st)); got++;
      } else {
        const pts = scrollPts(start, u, side, R[i] * .5 + lerp(1.6, 2.8, rng()), lerp(1.3, 1.9, rng()), lerp(95, 140, rng())), s = crSample(pts);
        const ds = pathDiscs(s, vw * .45, (R[i] + .1) / s.len, 1).concat([[pts[pts.length - 1][0], pts[pts.length - 1][1], vw * .45]]);
        if (!occ.fits(ds, GAP, ['n' + i])) continue; occ.add(ds, 'f' + i);
        // finish the stem with a leaf continuing its direction when there is room (a stem should end in something)
        const e = pts[pts.length - 1], e0 = pts[pts.length - 2], ed = norm([e[0] - e0[0], e[1] - e0[1]]), tl = lerp(2.2, 2.8, rng()), tw = tl * .4;
        const lds = [.35, .6, .85].map(f => [e[0] + ed[0] * tl * f, e[1] + ed[1] * tl * f, tw * (f > .8 ? .22 : .42)]);
        if (occ.fits(lds, GAP, ['f' + i])) { occ.add(lds, 'f' + i); leaves.push(F.leaf([e[0] - ed[0] * vw * .3, e[1] - ed[1] * vw * .3], Math.atan2(ed[1], ed[0]) / D2R, tl, tw, side * .05, st.l1)) }
        scrolls.push({ t: 'rib', p: pts.map(z => PT(...z)), w: [vw, r2(Math.max(.31, vw * .85))], s: st.v, merge: 'st' + i + '-' + tr }); got++;
      }
    }
  });
  nodes.forEach((p, i) => flowers.push(...makeFlower(o.kind, p, R[i], Math.round(rng() * 360), st, rng)));
  // paint order: leaves, vines and scrolls, buds, flowers on top (vines end under flowers)
  return [...leaves, ...vines, ...scrolls, ...buds, ...flowers];
}
const frame = (W, H, t, s) => [
  { t: 'shape', p: [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, -H / 2 + t], [-W / 2, -H / 2 + t]], s }, { t: 'shape', p: [[-W / 2, H / 2 - t], [W / 2, H / 2 - t], [W / 2, H / 2], [-W / 2, H / 2]], s },
  { t: 'shape', p: [[-W / 2, -H / 2 + t], [-W / 2 + t, -H / 2 + t], [-W / 2 + t, H / 2 - t], [-W / 2, H / 2 - t]], s }, { t: 'shape', p: [[W / 2 - t, -H / 2 + t], [W / 2, -H / 2 + t], [W / 2, H / 2 - t], [W / 2 - t, H / 2 - t]], s }];

/* Palettes follow the style sheet: one calm stone per flower, vine and center share a warm stone, clear flower/ground contrast */
const PAL = {
  mist: { d: 'white Thassos flowers and leaves with Noce travertine vines on grey Bardiglio', s: { G: 'bardiglio', V: 'travertine', F: 'thassos', I: 'thassos', L: 'thassos', C: 'travertine' } },
  night: { d: 'Calacatta flowers, jade onyx leaves and honey onyx vines on Nero Marquina', s: { G: 'nero', V: 'onyx', F: 'calacatta', I: 'calacatta', L: 'jade', C: 'onyx' } },
  ink: { d: 'Rosso Levanto flowers, Bardiglio leaves and Nero Marquina vines on Carrara', s: { G: 'carrara', V: 'nero', F: 'rosso', I: 'rosso', L: 'bardiglio', C: 'onyx' } },
  slate: { d: 'Thassos flowers, Bardiglio leaves and Noce travertine vines on charcoal', s: { G: 'charcoal', V: 'travertine', F: 'thassos', I: 'thassos', L: 'bardiglio', C: 'travertine' } },
  garden: { d: 'Rosa Portogallo flowers, Verde Guatemala leaves and Emperador vines on Crema Marfil', s: { G: 'crema', V: 'emperador', F: 'rosa', I: 'rosa', L: 'verde', C: 'onyx' } },
  sage: { d: 'Thassos flowers, green onyx leaves and Noce travertine vines on grey Bardiglio', s: { G: 'bardiglio', V: 'travertine', F: 'thassos', I: 'thassos', L: 'sage', C: 'travertine' } }
};
const st = { v: 'V', l1: 'L', f1: 'F', f3: 'I', fc: 'C' };
const KIND = { gardenia: 'gardenias', camellia: 'camellias', five: 'five-petal flowers' };
const D = [];
const add = (id, request, W, H, pal, parts) => D.push({ id, request, canvas: { rect: [W, H] }, ground: 'G', seams: 'bisect', stones: { ...PAL[pal].s }, parts, batch: 5 });
[
  ['b5-gardenia-mist', 'gardenia', 'mist', 24, 24, 9, [2.6, 3.0], 1], ['b5-gardenia-mist-tall', 'gardenia', 'mist', 24, 36, 9, [2.5, 3.0], 2],
  ['b5-gardenia-night', 'gardenia', 'night', 36, 24, 9, [2.5, 3.0], 3], ['b5-gardenia-slate', 'gardenia', 'slate', 24, 24, 9, [2.6, 3.0], 4],
  ['b5-gardenia-sage', 'gardenia', 'sage', 36, 36, 9.5, [2.6, 3.1], 5], ['b5-gardenia-night-tall', 'gardenia', 'night', 24, 36, 9, [2.5, 3.0], 6],
  ['b5-gardenia-garden', 'gardenia', 'garden', 36, 24, 9, [2.5, 3.0], 7],
  ['b5-camellia-garden', 'camellia', 'garden', 24, 36, 8.5, [2.3, 2.8], 9], ['b5-camellia-night', 'camellia', 'night', 24, 24, 8.5, [2.3, 2.7], 10],
  ['b5-camellia-mist', 'camellia', 'mist', 36, 24, 8.5, [2.3, 2.8], 11], ['b5-camellia-slate', 'camellia', 'slate', 24, 36, 8.5, [2.3, 2.8], 12],
  ['b5-camellia-sage', 'camellia', 'sage', 36, 36, 9, [2.4, 2.9], 13], ['b5-camellia-ink', 'camellia', 'ink', 24, 24, 8.5, [2.3, 2.7], 14],
  ['b5-five-night', 'five', 'night', 24, 36, 8, [2.1, 2.6], 15], ['b5-five-ink', 'five', 'ink', 24, 24, 8, [2.1, 2.6], 16],
  ['b5-five-garden', 'five', 'garden', 36, 24, 8, [2.1, 2.6], 17], ['b5-five-mist', 'five', 'mist', 36, 36, 8.5, [2.2, 2.7], 18]
].forEach(([id, kind, pal, W, H, sp, R, seed]) => add(id, `Flowering vine with ${KIND[kind]}, ${PAL[pal].d}, all-over, ${W} x ${H} in panel`, W, H, pal,
  vineField({ W, H, spacing: sp, R, seed: 700 + seed, st, kind })));
[['b5-runner-gardenia-mist', 'gardenia', 'mist', 48, 14, 21], ['b5-runner-camellia-night', 'camellia', 'night', 48, 14, 22], ['b5-runner-five-garden', 'five', 'garden', 48, 14, 23]]
  .forEach(([id, kind, pal, W, H, seed]) => {
    const rng = rngOf(800 + seed), fw = .6, inner = H - 2 * fw, nodes = [], edges = []; let k = 0;
    for (let x = -W / 2 + 4.6; x <= W / 2 - 4.6; x += 7.8) { nodes.push([r2(x), r2((k % 2 ? 1 : -1) * (inner / 2 - 3.4) + (rng() - .5) * .5)]); if (k) edges.push([k - 1, k]); k++ }
    const field = vineField({ W: W - 2 * fw, H: inner, spacing: 7.8, R: [2.2, 2.5], seed: 800 + seed, st, kind, nodes, edges, stems: 1, leafLen: [2, 2.6] });
    add(id, `Flowering vine border runner with ${KIND[kind]}, ${PAL[pal].d}, framed, ${W} x ${H} in`, W, H, pal, [...field, ...frame(W, H, fw, 'V')]);
  });
function used(list, set) { for (const p of list) { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) set.add(p[k]); for (const k of ['items', 'half']) if (p[k]) used(p[k], set) } return set }
D.forEach((d, i) => { d.order = i; const u = used(d.parts, new Set([d.ground])); for (const k of Object.keys(d.stones)) if (!u.has(k)) delete d.stones[k] });
module.exports = { D, PAL };
if (require.main === module) { require('fs').writeFileSync(__dirname + '/candidates5.json', JSON.stringify(D)); console.log(D.length, 'designs', JSON.stringify(D).length, 'bytes') }
