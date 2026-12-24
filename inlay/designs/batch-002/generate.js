// Batch 2: procedural growers that write designs in the tile-part format.
const r2 = v => Math.round(v * 100) / 100;
const PT = (x, y) => [r2(x), r2(y)];
const rngOf = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
const lerp = (a, b, t) => a + (b - a) * t;
const rot = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const norm = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] };

/* Catmull-Rom sample used for placing things along a vine */
function crSample(pts, step = .25) {
  const out = [], n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
    const m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]) }
  }
  out.push(pts[n - 1]);
  const L = [0]; for (let i = 1; i < out.length; i++)L.push(L[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, L, len: L[L.length - 1] };
}
function at(s, t) { // point and unit tangent at fraction t of a sampled curve
  const target = t * s.len; let i = 1; while (i < s.L.length - 1 && s.L[i] < target) i++;
  const a = s.pts[i - 1], b = s.pts[i], f = (target - s.L[i - 1]) / ((s.L[i] - s.L[i - 1]) || 1);
  return { p: [lerp(a[0], b[0], f), lerp(a[1], b[1], f)], u: norm([b[0] - a[0], b[1] - a[1]]) };
}

/* Occupancy: discs (x, y, r, group). Mirror mode also blocks the reflected copy. */
class Occ {
  constructor(mirror) { this.d = []; this.mirror = mirror }
  fits(ds, pad = .3, ignore) { for (const a of ds) for (const b of this.d) { if (ignore !== undefined && b[3] === ignore) continue; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + pad) return false } return true }
  add(ds, g) { for (const a of ds) { this.d.push([a[0], a[1], a[2], g]); if (this.mirror && Math.abs(a[0]) > .05) this.d.push([-a[0], a[1], a[2], g]) } }
}

/* Poisson-disc nodes in a box */
function poisson(x0, y0, x1, y1, r, rng, tries = 4000) {
  const pts = []; for (let k = 0; k < tries; k++) { const p = [lerp(x0, x1, rng()), lerp(y0, y1, rng())]; if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= r)) pts.push(p) } return pts;
}
function mst(nodes) { // Prim
  const n = nodes.length, inT = new Array(n).fill(false), best = new Array(n).fill(Infinity), par = new Array(n).fill(-1), E = []; best[0] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1; for (let i = 0; i < n; i++) if (!inT[i] && (u < 0 || best[i] < best[u])) u = i; inT[u] = true; if (par[u] >= 0) E.push([par[u], u]);
    for (let v = 0; v < n; v++) if (!inT[v]) { const d = Math.hypot(nodes[u][0] - nodes[v][0], nodes[u][1] - nodes[v][1]); if (d < best[v]) { best[v] = d; par[v] = u } }
  }
  return E;
}

/* Flower: two layered rings, two-tone petals, center */
function flowerParts(c, R, rng, st, n) {
  n = n || (rng() < .5 ? 5 : 6); const rt = Math.round(rng() * 360 / n);
  return [
    { t: 'flower', pet: 'round', c: PT(...c), n, r: r2(R), w: r2(R * (n === 5 ? 1.05 : .9)), rot: rt, s: st.f1, s2: st.f2, inner: st.f2, cr: r2(R * .22) },
    { t: 'flower', pet: 'round', c: PT(...c), n, r: r2(R * .52), w: r2(Math.max(.7, R * .5)), rot: r2(rt + 180 / n), s: st.f1, center: st.fc, cr: r2(Math.max(.28, R * .17)) }];
}
function budParts(base, dir, len, st) {
  const tip = [base[0] + dir[0] * len, base[1] + dir[1] * len], q = [-dir[1], dir[0]];
  return [
    { t: 'leaf', b: PT(base[0] + dir[0] * len * .15, base[1] + dir[1] * len * .15), e: PT(...tip), w: r2(len * .55), s: st.f1, s2: st.f2 },
    { t: 'leaf', b: PT(...base), e: PT(base[0] + dir[0] * len * .55 + q[0] * len * .3, base[1] + dir[1] * len * .55 + q[1] * len * .3), w: r2(len * .22), bend: .15, s: st.l1 },
    { t: 'leaf', b: PT(...base), e: PT(base[0] + dir[0] * len * .55 - q[0] * len * .3, base[1] + dir[1] * len * .55 - q[1] * len * .3), w: r2(len * .22), bend: -.15, s: st.l1 }];
}

/* The vine grower: flowers on a branching vine with leaves, scrolls, buds and sprigs */
function vineField(o) {
  const rng = rngOf(o.seed), st = o.st, W = o.W, H = o.H, mir = !!o.mirror, vw = o.vineW || .55;
  const occ = new Occ(mir);
  const x0 = mir ? 0 : -W / 2 - 2.5, x1 = W / 2 + 2.5, y0 = -H / 2 - 2.5, y1 = H / 2 + 2.5;
  let nodes = o.nodes || poisson(x0, y0, x1, y1, o.spacing, rng);
  if (mir) nodes = nodes.map(p => p[0] < o.spacing * .35 ? [0, p[1]] : p);
  const edges = o.edges || mst(nodes);
  const vines = [], tendr = [], leaves = [], buds = [], flowers = [], axisItems = [];
  const inField = p => Math.abs(p[0]) < W / 2 + 1.5 && Math.abs(p[1]) < H / 2 + 1.5;
  const onAxis = p => mir && Math.abs(p[0]) < .05;
  // node roles and flower discs first (they get priority)
  const role = nodes.map((p, i) => { const r = rng(); return r < (o.flowerRate ?? .72) ? 'flower' : r < .86 ? 'bud' : 'leafy' });
  const fR = nodes.map(() => lerp(o.flowerR[0], o.flowerR[1], rng()));
  nodes.forEach((p, i) => { if (role[i] === 'flower') occ.add([[p[0], p[1], fR[i] * 1.02]], 'n' + i); else occ.add([[p[0], p[1], 1.0]], 'n' + i) });
  // vines
  const curves = edges.map(([a, b], k) => {
    const p = nodes[a], q = nodes[b], d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(...d), u = norm(d), n = [-u[1], u[0]];
    const S = rng() < .6, amp = L * lerp(.1, .2, rng()) * (rng() < .5 ? 1 : -1);
    const ctrl = [p, [p[0] + u[0] * L / 3 + n[0] * amp, p[1] + u[1] * L / 3 + n[1] * amp], [p[0] + u[0] * 2 * L / 3 + n[0] * amp * (S ? -1 : 1), p[1] + u[1] * 2 * L / 3 + n[1] * amp * (S ? -1 : 1)], q];
    const s = crSample(ctrl); occ.add(s.pts.filter((_, i) => i % 2 === 0).map(z => [z[0], z[1], vw / 2]), 'v' + k);
    const part = { t: 'rib', p: ctrl.map(z => PT(...z)), w: [r2(vw), r2(vw * .85)], s: st.v };
    (onAxis(p) && onAxis(q) ? axisItems : vines).push(part);
    return { s, k, a, b };
  });
  // leaves along vines, alternating sides
  for (const c of curves) {
    const gap = o.leafGap || 2.4; let side = rng() < .5 ? 1 : -1;
    for (let t = .14 + rng() * .1; t < .88; t += gap / c.s.len * lerp(.8, 1.2, rng())) {
      const { p, u } = at(c.s, t); if (!inField(p)) continue;
      const ang = side * lerp(.6, .95, rng()), dir = rot(u, ang), len = o.leafLen * lerp(.75, 1.2, rng()), w = len * lerp(.42, .52, rng());
      const tip = [p[0] + dir[0] * len, p[1] + dir[1] * len];
      const disks = [.35, .6, .85].map(f => [p[0] + dir[0] * len * f, p[1] + dir[1] * len * f, w * .42]);
      if (occ.fits(disks, .22, 'v' + c.k)) {
        occ.add(disks, 'l');
        const two = rng() < (o.twoTone ?? .6);
        leaves.push({ t: 'leaf', b: PT(...p), e: PT(...tip), w: r2(w), bend: r2(side * lerp(.05, .18, rng())), ...(o.lobes ? { lobes: o.lobes, deep: .3 } : {}), s: st.l1, ...(two ? { s2: st.l2 } : {}) });
      }
      side = -side;
    }
  }
  // scroll tendrils
  for (const c of curves) {
    for (const t of [.3, .55, .75]) {
      if (rng() > (o.tendrilRate ?? .7)) continue;
      const { p, u } = at(c.s, t); if (!inField(p)) continue;
      const side = rng() < .5 ? 1 : -1, dir = rot(u, side * lerp(.5, .85, rng())), L = lerp(1.6, 2.6, rng()), R0 = lerp(.9, 1.35, rng());
      const mid = [p[0] + dir[0] * L * .55 + u[0] * .3, p[1] + dir[1] * L * .55 + u[1] * .3], end = [p[0] + dir[0] * L, p[1] + dir[1] * L];
      const dn = [-dir[1] * side, dir[0] * side], cen = [end[0] + dn[0] * R0, end[1] + dn[1] * R0];
      const disks = [[mid[0], mid[1], .35], [cen[0], cen[1], R0 + vw * .5]];
      if (!occ.fits(disks, .2, 'v' + c.k)) continue;
      occ.add(disks, 't');
      tendr.push({ t: 'rib', p: [PT(...p), PT(...mid), PT(...end), { sp: [PT(...cen), .3, Math.round(lerp(300, 400, rng()))] }], w: [r2(vw * .8), r2(vw * .62)], bead: r2(Math.max(.3, vw * .6)), s: st.v });
    }
  }
  // nodes: flowers, buds, leafy rosettes
  nodes.forEach((p, i) => {
    if (!inField(p)) return;
    const tgt = onAxis(p) ? axisItems : (role[i] === 'flower' ? flowers : buds);
    if (role[i] === 'flower') tgt.push(...flowerParts(p, fR[i], rng, st, onAxis(p) ? 5 : 0).map(f => onAxis(p) ? { ...f, rot: -90 } : f));
    else if (role[i] === 'bud') { const a = onAxis(p) ? -Math.PI / 2 : rng() * Math.PI * 2; tgt.push(...budParts(p, [Math.cos(a), Math.sin(a)], 2.2, st)) }
    else { const k = 3 + Math.floor(rng() * 2), a0 = rng() * 6.28; for (let j = 0; j < k; j++) { const a = a0 + j * 6.28 / k, d = [Math.cos(a), Math.sin(a)]; tgt.push({ t: 'leaf', b: PT(...p), e: PT(p[0] + d[0] * 2.6, p[1] + d[1] * 2.6), w: 1.2, bend: .1, s: st.l1, s2: st.l2 }) } tgt.push({ t: 'disc', c: PT(...p), r: .45, s: st.fc }) }
  });
  // sprigs: fill open space with short stems carrying a small flower or bud
  const samples = curves.flatMap(c => c.s.pts.filter((_, i) => i % 3 === 0).map(z => ({ z, k: c.k })));
  for (let it = 0; it < (o.sprigTries ?? 500); it++) {
    const g = [lerp(mir ? .5 : -W / 2, W / 2, rng()), lerp(-H / 2, H / 2, rng())];
    if (!occ.fits([[g[0], g[1], 1.25]], .3)) continue;
    let best = null, bd = 1e9; for (const s of samples) { const d = Math.hypot(s.z[0] - g[0], s.z[1] - g[1]); if (d < bd) { bd = d; best = s } }
    if (!best || bd > 6 || bd < 2) continue;
    const a = best.z, dir = norm([g[0] - a[0], g[1] - a[1]]), q = [-dir[1], dir[0]], bend = lerp(-.25, .25, rng()) * bd;
    const mid = [(a[0] + g[0]) / 2 + q[0] * bend, (a[1] + g[1]) / 2 + q[1] * bend];
    const disks = [[mid[0], mid[1], .3], [g[0], g[1], 1.15]];
    if (!occ.fits(disks, .2, 'v' + best.k)) continue;
    occ.add(disks, 's');
    tendr.push({ t: 'rib', p: [PT(...a), PT(...mid), PT(...g)], w: [r2(vw * .75), r2(vw * .6)], s: st.v });
    if (rng() < .55) flowers.push(...flowerParts(g, lerp(.95, 1.25, rng()), rng, st));
    else buds.push(...budParts(g, dir, 1.9, st));
  }
  const body = [...vines, ...tendr, ...leaves, ...buds, ...flowers];
  const parts = mir ? [{ t: 'mirror', axis: 'x', items: body }, ...axisItems] : body;
  return parts;
}

/* Ogee lattice with flowers at crossings and motifs in the cells */
function ogee(o) {
  const rng = rngOf(o.seed), st = o.st, W = o.W, H = o.H, P = o.pitch, lam = o.lam, A = P / 2 * .92, parts = [], top = [];
  for (let k = -Math.ceil(W / P) - 1; k <= Math.ceil(W / P) + 1; k++) for (const sg of [1, -1]) {
    const pts = []; for (let y = -H / 2 - lam; y <= H / 2 + lam; y += lam / 8) pts.push(PT(k * P + sg * A * Math.sin(2 * Math.PI * y / lam), y));
    parts.push({ t: 'rib', p: pts, w: o.lineW, s: st.v });
  }
  for (let k = -Math.ceil(W / P) - 1; k <= Math.ceil(W / P) + 1; k++) for (let j = -Math.ceil(H / lam) - 1; j <= Math.ceil(H / lam) + 1; j++) {
    const cx = k * P, cy = j * lam / 2; if (Math.abs(cx) > W / 2 + 2 || Math.abs(cy) > H / 2 + 2) continue;
    top.push({ t: 'disc', c: PT(cx, cy), r: r2(o.lineW * 1.3), s: st.fc });
    const mx = k * P + P / 2, my = j * lam / 2; if (Math.abs(mx) > W / 2 + 3 || Math.abs(my) > H / 2 + 3) continue;
    const R = o.motifR, up = [0, -1];
    top.push({ t: 'rib', p: [PT(mx, my + R * 1.7), PT(mx, my + R * .4)], w: r2(o.lineW * .8), s: st.v });
    top.push({ t: 'leaf', b: PT(mx, my + R * 1.2), e: PT(mx - R * 1.1, my + R * .5), w: r2(R * .5), bend: .15, s: st.l1, s2: st.l2 });
    top.push({ t: 'leaf', b: PT(mx, my + R * 1.2), e: PT(mx + R * 1.1, my + R * .5), w: r2(R * .5), bend: -.15, s: st.l1, s2: st.l2 });
    top.push(...flowerParts([mx, my - R * .1], R * .75, rng, st, 5).map(f => ({ ...f, rot: -90 })));
    const lx = k * P, ly = j * lam / 2 + lam / 4;
    if (Math.abs(lx) < W / 2 + 2 && Math.abs(ly) < H / 2 + 2) top.push(...budParts([lx, ly + 1.1], [0, -1], 2.0, st));
  }
  return [...parts, ...top];
}

/* Scallop fans (fish-scale), art deco */
function scallops(o) {
  const st = o.st, W = o.W, H = o.H, R = o.R, parts = [];
  for (let j = -Math.ceil(H / (R * .7)) - 1; j <= Math.ceil(H / (R * .7)) + 2; j++) for (let i = -Math.ceil(W / (2 * R)) - 1; i <= Math.ceil(W / (2 * R)) + 1; i++) {
    const cx = r2(i * 2 * R + (j % 2 ? R : 0)), cy = r2(j * R * .7); if (Math.abs(cx) > W / 2 + R || Math.abs(cy) > H / 2 + R) continue;
    parts.push({ t: 'group', at: [cx, cy], items: [
      { t: 'disc', c: [0, 0], r: r2(R), s: st.a },
      { t: 'radial', n: o.rays, items: [{ t: 'leaf', polar: 1, b: [r2(R * .22), -90], e: [r2(R * .9), -90], w: r2(R * 2 * Math.PI / o.rays * .55), s: st.b }] },
      { t: 'ring', c: [0, 0], r0: r2(R * .9), r1: r2(R), s: st.c },
      { t: 'disc', c: [0, 0], r: r2(R * .2), s: st.c }] });
  }
  return parts;
}

/* Zellige: interlaced eight-point stars with crosses */
function zellige(o) {
  const st = o.st, W = o.W, H = o.H, P = o.pitch, parts = [];
  const starP = (n, ro, ri, rt, cx, cy) => { const p = []; for (let i = 0; i < 2 * n; i++) { const a = (rt + i * 180 / n) * Math.PI / 180, r = i % 2 ? ri : ro; p.push(PT(cx + r * Math.cos(a), cy + r * Math.sin(a))) } return p };
  for (let i = -Math.ceil(W / P) - 1; i <= Math.ceil(W / P) + 1; i++) for (let j = -Math.ceil(H / P) - 1; j <= Math.ceil(H / P) + 1; j++) {
    const x = i * P, y = j * P; if (Math.abs(x) > W / 2 + P || Math.abs(y) > H / 2 + P) continue;
    parts.push({ t: 'shape', p: starP(8, P * .5, P * .39, 0, x, y), s: st.band });
    parts.push({ t: 'shape', p: starP(8, P * .44, P * .34, 0, x, y), s: st.a });
    parts.push({ t: 'shape', p: starP(8, P * .3, P * .23, 22.5, x, y), s: st.b });
    parts.push({ t: 'flower', c: PT(x, y), n: 8, r: r2(P * .17), w: r2(P * .08), rot: 22.5, s: st.c, center: st.band, cr: r2(P * .05) });
    const cx = x + P / 2, cy = y + P / 2;
    parts.push({ t: 'shape', p: starP(4, P * .3, P * .12, 45, cx, cy), s: st.band });
    parts.push({ t: 'shape', p: starP(4, P * .24, P * .08, 45, cx, cy), s: st.c });
    parts.push({ t: 'disc', c: PT(cx, cy), r: r2(P * .045), s: st.a });
  }
  return parts;
}

const frame = (W, H, t, s) => [
  { t: 'shape', p: [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, -H / 2 + t], [-W / 2, -H / 2 + t]], s }, { t: 'shape', p: [[-W / 2, H / 2 - t], [W / 2, H / 2 - t], [W / 2, H / 2], [-W / 2, H / 2]], s },
  { t: 'shape', p: [[-W / 2, -H / 2], [-W / 2 + t, -H / 2], [-W / 2 + t, H / 2], [-W / 2, H / 2]], s }, { t: 'shape', p: [[W / 2 - t, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [W / 2 - t, H / 2]], s }];

/* Natural stone palettes: codes G ground, V vine, L/M leaves, F/E flowers, C flower center */
const PAL = {
  pearl: { name: 'white and blush flowers on tan vines over grey Bardiglio', stones: { G: 'bardiglio', V: 'travertine', L: 'thassos', M: 'carrara', F: 'thassos', E: 'blush', C: 'onyx' } },
  garden: { name: 'white flowers with green onyx leaves on cream Crema Marfil', stones: { G: 'crema', V: 'emperador', L: 'verde', M: 'sage', F: 'thassos', E: 'calacatta', C: 'onyx' } },
  ink: { name: 'white and grey flowers on black vines over Carrara', stones: { G: 'carrara', V: 'nero', L: 'bardiglio', M: 'charcoal', F: 'thassos', E: 'calacatta', C: 'nero' } },
  rose: { name: 'rose onyx flowers and jade leaves on cream', stones: { G: 'crema', V: 'rosa', L: 'jade', M: 'sage', F: 'blush', E: 'rosa', C: 'onyx' } },
  night: { name: 'white flowers and honey onyx vines on Nero Marquina', stones: { G: 'nero', V: 'onyx', L: 'verde', M: 'jade', F: 'thassos', E: 'calacatta', C: 'onyx' } },
  mist: { name: 'white flowers on white vines over Azul Macaubas', stones: { G: 'macaubas', V: 'thassos', L: 'bardiglio', M: 'carrara', F: 'thassos', E: 'blush', C: 'travertine' } },
  earth: { name: 'cream flowers and travertine leaves on Emperador', stones: { G: 'emperador', V: 'crema', L: 'travertine', M: 'crema', F: 'crema', E: 'calacatta', C: 'onyx' } }
};
const stOf = () => ({ v: 'V', l1: 'L', l2: 'M', f1: 'F', f2: 'E', fc: 'C' });
const sizeTxt = (W, H) => `${W} x ${H} in panel`;
const D = [];
const add = (id, request, W, H, pal, parts) => D.push({ id, request, canvas: { rect: [W, H] }, ground: 'G', seams: 'bisect', stones: { ...PAL[pal].stones }, parts, batch: 2 });

// free-flowing vine fields
[
  ['vine-pearl-a', 'pearl', 24, 36, 8, [1.9, 2.6], 101], ['vine-pearl-b', 'pearl', 36, 36, 7, [1.6, 2.2], 102],
  ['vine-garden-a', 'garden', 24, 36, 8.5, [2.0, 2.8], 103], ['vine-garden-b', 'garden', 36, 24, 7.5, [1.7, 2.4], 104],
  ['vine-ink-a', 'ink', 24, 24, 7, [1.6, 2.2], 105], ['vine-rose-a', 'rose', 24, 36, 8, [1.9, 2.7], 106],
  ['vine-night-a', 'night', 36, 24, 8, [1.8, 2.5], 107], ['vine-mist-a', 'mist', 24, 36, 7.5, [1.7, 2.4], 108],
  ['vine-earth-a', 'earth', 24, 24, 8, [1.9, 2.6], 109], ['vine-rose-b', 'rose', 36, 36, 9, [2.2, 3.0], 110],
  ['vine-pearl-dense', 'pearl', 24, 24, 6, [1.3, 1.8], 111], ['vine-garden-lobed', 'garden', 24, 36, 8, [1.9, 2.6], 112]
].forEach(([id, pal, W, H, sp, fr, seed], i) => {
  const parts = vineField({ W, H, spacing: sp, flowerR: fr, leafLen: sp > 7.9 ? 2.8 : 2.3, seed, st: stOf(), lobes: id.includes('lobed') ? 3 : 0, vineW: sp < 6.5 ? .45 : .55 });
  add(id, `All-over flowering vine, ${PAL[pal].name}, edge to edge, ${sizeTxt(W, H)}`, W, H, pal, parts);
});
// mirrored damask panels
[['damask-pearl', 'pearl', 24, 36, 7.5, [1.8, 2.5], 201], ['damask-ink', 'ink', 24, 36, 7.5, [1.7, 2.4], 202], ['damask-garden', 'garden', 30, 30, 8, [1.9, 2.6], 203]]
  .forEach(([id, pal, W, H, sp, fr, seed]) => add(id, `Symmetrical damask of mirrored flowering vines, ${PAL[pal].name}, ${sizeTxt(W, H)}`, W, H, pal,
    vineField({ W, H, spacing: sp, flowerR: fr, leafLen: 2.5, seed, st: stOf(), mirror: true })));
// runners
[['runner-pearl', 'pearl', 48, 12, 301], ['runner-night', 'night', 48, 12, 302], ['runner-rose', 'rose', 48, 10, 303]].forEach(([id, pal, W, H, seed]) => {
  const rng = rngOf(seed), nodes = [], edges = []; let k = 0;
  for (let x = -W / 2 - 3; x <= W / 2 + 3; x += 6.2) { nodes.push([r2(x), r2((k % 2 ? 1 : -1) * H * .16 + (rng() - .5))]); if (k) edges.push([k - 1, k]); k++ }
  const parts = vineField({ W, H: H - 1.6, spacing: 6, flowerR: [1.5, 1.9], leafLen: 2.0, seed, st: stOf(), nodes, edges, flowerRate: .65, sprigTries: 200, vineW: .5 });
  add(id, `Flowering vine border runner, ${PAL[pal].name}, ${W} x ${H} in`, W, H, pal, [...parts, ...frame(W, H, .5, 'V')]);
});
// ogee lattices
[['ogee-garden', 'garden', 24, 36, 8, 12, 401], ['ogee-ink', 'ink', 30, 30, 7.5, 11, 402]].forEach(([id, pal, W, H, P, lam, seed]) =>
  add(id, `Ogee lattice of flowing stems with a flower in every cell, ${PAL[pal].name}, ${sizeTxt(W, H)}`, W, H, pal, ogee({ W, H, pitch: P, lam, lineW: .5, motifR: 1.9, seed, st: stOf() })));
// scallop fans
add('scallop-deco', 'Art deco scallop fans in a fish-scale pattern, Calacatta rays on Nero with honey onyx rims, 24 x 24 in', 24, 24, 'night', []);
D[D.length - 1].stones = { G: 'nero', A: 'nero', B: 'calacatta', C: 'onyx' }; D[D.length - 1].parts = scallops({ W: 24, H: 24, R: 3, rays: 14, st: { a: 'A', b: 'B', c: 'C' } });
add('scallop-cream', 'Scallop fans in a fish-scale pattern, cream and travertine with Emperador rims, 24 x 36 in panel', 24, 36, 'earth', []);
D[D.length - 1].stones = { G: 'emperador', A: 'travertine', B: 'crema', C: 'emperador' }; D[D.length - 1].parts = scallops({ W: 24, H: 36, R: 3.6, rays: 16, st: { a: 'A', b: 'B', c: 'C' } });
// zellige fields
add('zellige-field-green', 'Zellige field of eight-point stars and crosses in green, white and honey onyx, 24 x 24 in', 24, 24, 'garden', []);
D[D.length - 1].stones = { G: 'thassos', S: 'verde', A: 'thassos', B: 'sage', C: 'onyx' }; D[D.length - 1].parts = zellige({ W: 24, H: 24, pitch: 8, st: { band: 'S', a: 'A', b: 'B', c: 'C' } });
add('zellige-field-grey', 'Zellige field of eight-point stars and crosses in grey, white and black, 36 x 24 in panel', 36, 24, 'ink', []);
D[D.length - 1].stones = { G: 'carrara', S: 'charcoal', A: 'thassos', B: 'bardiglio', C: 'nero' }; D[D.length - 1].parts = zellige({ W: 36, H: 24, pitch: 9, st: { band: 'S', a: 'A', b: 'B', c: 'C' } });

function used(list, set) { for (const p of list) { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) set.add(p[k]); for (const k of ['items', 'half']) if (p[k]) used(p[k], set) } return set }
D.forEach((d, i) => { d.order = i; const u = used(d.parts, new Set([d.ground])); for (const k of Object.keys(d.stones)) if (!u.has(k)) delete d.stones[k] });
module.exports = D;
if (require.main === module) { require('fs').writeFileSync(__dirname + '/candidates.json', JSON.stringify(D)); console.log(D.length, 'designs', JSON.stringify(D).length, 'bytes'); }
