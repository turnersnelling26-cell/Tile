// Batch 6: botanical growth. Plants grow from the panel edge: a main stem sweeps across in long S-curves and tapers,
// branches leave it alternately left and right and end in flowers, buds or tendrils, leaves hang on short stalks.
// Each plant's stems fuse into one stone network (seams later split long runs); flowers sit on stem ends.
const F = require('./flowers2.js');
const r2 = v => Math.round(v * 100) / 100, PT = (x, y) => [r2(x), r2(y)], D2R = Math.PI / 180;
const rngOf = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
const lerp = (a, b, t) => a + (b - a) * t;
class Occ {
  constructor(box) { this.d = []; this.box = box }
  inside(ds) { const [x0, y0, x1, y1] = this.box; return ds.every(([x, y, r]) => x - r >= x0 && x + r <= x1 && y - r >= y0 && y + r <= y1) }
  fits(ds, gap, allow = []) { if (!this.inside(ds)) return false; for (const a of ds) for (const b of this.d) { if (allow.includes(b[3])) continue; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2] + gap) return false } return true }
  add(ds, g) { for (const a of ds) this.d.push([a[0], a[1], a[2], g]) }
}
const GAP = .5, DS = .25, MINW = .32;

function makeFlower(kind, c, R, a0, st, rng) {
  if (kind === 'gardenia') return F.gardenia(c, R, a0, st, 5, rng() < .5 ? 1 : -1);
  if (kind === 'camellia') return F.camellia(c, R * .92, a0, st);
  return F.fivePetal(c, R * .95, a0, st);
}

function plantField(o) {
  const rng = rngOf(o.seed), st = o.st, W = o.W, H = o.H, m = .8, box = [-W / 2 + m, -H / 2 + m, W / 2 - m, H / 2 - m], occ = new Occ(box);
  const stems = [], leaves = [], buds = [], flowers = []; let sid = 0;
  const inBox = (p, r) => p[0] - r >= box[0] && p[0] + r <= box[2] && p[1] - r >= box[1] && p[1] + r <= box[3];

  // grow one stem: heading follows a slowly varying curvature (long S-curves), stops when blocked
  function growPath(p0, th0, L, w0, w1, allow, bendSign, goal) {
    const k0 = bendSign * lerp(.03, .07, rng()), A = lerp(.06, .12, rng()), lam = lerp(9, 15, rng()), ph = rng() * 6.28;
    const pts = [p0]; let p = p0, th = th0;
    for (let s = DS; s <= L; s += DS) {
      let steer = 0; if (goal) { const ga = Math.atan2(goal[1] - p[1], goal[0] - p[0]); let d = ga - th; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; steer = .09 * d }
      th += ((goal ? 0 : k0) + A * Math.sin(2 * Math.PI * s / lam + ph) + steer) * DS;
      const q = [p[0] + Math.cos(th) * DS, p[1] + Math.sin(th) * DS], w = lerp(w0, w1, s / L);
      if (!inBox(q, w / 2 + .1)) break;
      if (s > .9 && !occ.fits([[q[0], q[1], w / 2]], GAP, s < 1.8 ? allow : [])) break;
      pts.push(q); p = q;
    }
    return { pts, th };
  }
  const len = pts => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l };
  const heading = (pts, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)]; return Math.atan2(b[1] - a[1], b[0] - a[0]) };

  // terminal: try a flower, else a bud, else a tendril hook, else nothing (path is trimmed back until something fits)
  function finish(pts, depth, gid, plant) {
    for (let cut = 0; cut < pts.length - 6; cut += 2) {
      const P = pts.slice(0, pts.length - cut), e = P[P.length - 1], th = heading(P, P.length - 1), u = [Math.cos(th), Math.sin(th)];
      const wantFlower = depth === 0 || (depth === 1 && rng() < .85) || (depth === 2 && rng() < .4);
      if (wantFlower) {
        const R0 = depth === 0 ? lerp(o.R[0] + .2, o.R[1], rng()) : lerp(o.R[0] - .2, o.R[0] + .2, rng());
        for (const R of [R0, R0 * .88, R0 * .78].filter(r => r >= 1.85)) { // try smaller blooms before settling for a bud
          const c = [e[0] + u[0] * R * .55, e[1] + u[1] * R * .55];
          if (occ.fits([[c[0], c[1], R]], GAP, [gid])) { occ.add([[c[0], c[1], R]], 'fl' + gid); flowers.push(...makeFlower(o.kind, c, R, Math.round(rng() * 360), st, rng)); return P }
        }
      }
      const bl = depth === 0 ? 2.8 : lerp(2.2, 2.6, rng()), bc = [e[0] + u[0] * bl * .5, e[1] + u[1] * bl * .5];
      if (occ.fits([[bc[0], bc[1], bl * .42]], GAP, [gid])) { occ.add([[bc[0], bc[1], bl * .42]], 'bd' + gid); buds.push(...F.bud2([e[0] - u[0] * .15, e[1] - u[1] * .15], bl, th / D2R + lerp(-10, 10, rng()), st)); return P }
    }
    return null;
  }

  // leaf on a short stalk: stalk leaves the stem at ~55 degrees, leaf continues at ~35 degrees
  function addLeaf(p, th, side, w, size, gid, plant) {
    const sa = th + side * lerp(48, 62, rng()) * D2R, stalk = lerp(.45, .7, rng()), sd = [Math.cos(sa), Math.sin(sa)];
    const lb = [p[0] + sd[0] * (w / 2 + stalk), p[1] + sd[1] * (w / 2 + stalk)], la = th + side * lerp(30, 42, rng()) * D2R, ld = [Math.cos(la), Math.sin(la)];
    const L = size * lerp(.9, 1.1, rng()), lw = L * lerp(.36, .42, rng());
    const ds = [.2, .45, .7, .9].map(f => [lb[0] + ld[0] * L * f, lb[1] + ld[1] * L * f, lw * (f > .85 ? .2 : .44)]).concat([[p[0] + sd[0] * (w / 2 + stalk * .6), p[1] + sd[1] * (w / 2 + stalk * .6), .2]]);
    if (!occ.fits(ds, GAP, [gid])) return false; occ.add(ds, 'lf' + gid);
    stems.push({ t: 'rib', p: [PT(p[0] - sd[0] * w * .2, p[1] - sd[1] * w * .2), PT(lb[0] + ld[0] * .2, lb[1] + ld[1] * .2)], w: [MINW, MINW], s: st.v, merge: plant });
    leaves.push(F.leaf(lb, la / D2R, L, lw, side * lerp(.03, .07, rng()), st.l1)); return true;
  }

  function stem(p0, th0, L, w0, depth, plant, parentG, bendSign, goal) {
    const gid = 's' + (sid++), w1 = Math.max(MINW, w0 * .62);
    const { pts } = growPath(p0, th0, L, w0, w1, [parentG, gid].filter(Boolean), bendSign, goal);
    if (len(pts) < (depth ? 2.2 : 5)) return false;
    const P = finish(pts, depth, gid, plant); if (!P) return false;
    const Lr = len(P), wEnd = lerp(w0, w1, Lr / L);
    occ.add(P.filter((_, i) => i % 2 === 0 && i > (parentG ? 3 : 0)).map(z => [z[0], z[1], w0 / 2]), gid);
    stems.push({ t: 'rib', p: P.filter((_, i) => i % 2 === 0 || i === P.length - 1).map(z => PT(...z)), w: [r2(w0), r2(Math.max(MINW, wEnd))], s: st.v, merge: plant });
    // walk the stem: alternate sides; branches early, leaves between, tendrils near the tips
    let side = rng() < .5 ? 1 : -1, s = 0, next = lerp(1.4, 2.2, rng());
    for (let i = 1; i < P.length - 3; i++) {
      s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s < next) continue;
      const th = heading(P, i), w = lerp(w0, wEnd, s / Lr), roll = rng();
      if (depth < 2 && s < Lr - 2.5 && roll < (depth === 0 ? .65 : .35)) {
        const bw = Math.max(MINW, w * .78), ok = stem([P[i][0] + Math.cos(th + side * 1.57) * w * .2, P[i][1] + Math.sin(th + side * 1.57) * w * .2], th + side * lerp(34, 52, rng()) * D2R, (Lr - s) * lerp(.45, .7, rng()) + 2.5, bw, depth + 1, plant, gid, side);
        if (ok) { side = -side; next = s + lerp(2.2, 3.4, rng()); continue }
      }
      if (addLeaf(P[i], th, side, w, lerp(2.6, 1.9, s / Lr) * (depth ? .9 : 1), gid, plant)) { side = -side; next = s + lerp(1.3, 2.1, rng()) } else next = s + .5;
    }
    return true;
  }

  // plants start at the panel edge (or a corner) and grow inward
  const starts = o.starts.map(([ex, ey, ang, gx, gy]) => [[ex * (W / 2 - m - .3), ey * (H / 2 - m - .3)], ang, [gx * W / 2, gy * H / 2]]);
  starts.forEach(([p, ang, goal], k) => stem(p, (ang + lerp(-12, 12, rng())) * D2R, o.mainLen[k] || o.mainLen[0], o.stemW || .55, 0, 'plant' + k, null, rng() < .5 ? 1 : -1, goal));
  // paint order: stems, leaves over their stalks, buds and flowers on top
  return [...stems, ...leaves, ...buds, ...flowers];
}
const frame = (W, H, t, s) => [
  { t: 'shape', p: [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, -H / 2 + t], [-W / 2, -H / 2 + t]], s }, { t: 'shape', p: [[-W / 2, H / 2 - t], [W / 2, H / 2 - t], [W / 2, H / 2], [-W / 2, H / 2]], s },
  { t: 'shape', p: [[-W / 2, -H / 2 + t], [-W / 2 + t, -H / 2 + t], [-W / 2 + t, H / 2 - t], [-W / 2, H / 2 - t]], s }, { t: 'shape', p: [[W / 2 - t, -H / 2 + t], [W / 2, -H / 2 + t], [W / 2, H / 2 - t], [W / 2 - t, H / 2 - t]], s }];

const PAL = {
  mist: { d: 'white Thassos flowers and leaves with Noce travertine stems on grey Bardiglio', s: { G: 'bardiglio', V: 'travertine', F: 'thassos', I: 'thassos', L: 'thassos', C: 'travertine' } },
  night: { d: 'Calacatta flowers, jade onyx leaves and honey onyx stems on Nero Marquina', s: { G: 'nero', V: 'onyx', F: 'calacatta', I: 'calacatta', L: 'jade', C: 'onyx' } },
  ink: { d: 'Rosso Levanto flowers, Bardiglio leaves and Nero Marquina stems on Carrara', s: { G: 'carrara', V: 'nero', F: 'rosso', I: 'rosso', L: 'bardiglio', C: 'onyx' } },
  slate: { d: 'Thassos flowers, Bardiglio leaves and Noce travertine stems on charcoal', s: { G: 'charcoal', V: 'travertine', F: 'thassos', I: 'thassos', L: 'bardiglio', C: 'travertine' } },
  garden: { d: 'Rosa Portogallo flowers, Verde Guatemala leaves and Emperador stems on Crema Marfil', s: { G: 'crema', V: 'emperador', F: 'rosa', I: 'rosa', L: 'verde', C: 'onyx' } },
  sage: { d: 'Thassos flowers, green onyx leaves and Noce travertine stems on grey Bardiglio', s: { G: 'bardiglio', V: 'travertine', F: 'thassos', I: 'thassos', L: 'sage', C: 'travertine' } }
};
const st = { v: 'V', l1: 'L', f1: 'F', f3: 'I', fc: 'C' };
const KIND = { gardenia: 'gardenias', camellia: 'camellias', five: 'five-petal flowers' };
// starts: [x edge fraction, y edge fraction, heading degrees]; y down
const LAYOUT = {
  corner: { starts: [[-1, 1, -50, .55, -.75]], len: [44] },                       // one plant sweeping up from the bottom-left corner
  rise: { starts: [[-.2, 1, -80, .35, -.85]], len: [40] },                         // one plant rising from the bottom edge
  pair: { starts: [[-1, 1, -45, .45, -.2], [1, -1, 135, -.45, .2]], len: [32, 32] },       // two plants from opposite corners, meeting
  side: { starts: [[-1, .3, -15, .7, -.55], [1, -.2, 170, -.7, .5]], len: [32, 28] }       // two plants from the side edges
};
const D = [];
const add = (id, request, W, H, pal, parts) => D.push({ id, request, canvas: { rect: [W, H] }, ground: 'G', seams: 'bisect', stones: { ...PAL[pal].s }, parts, batch: 6 });
[
  ['b6-gardenia-mist-corner', 'gardenia', 'mist', 24, 36, 'corner', 1], ['b6-gardenia-night-pair', 'gardenia', 'night', 36, 36, 'pair', 2],
  ['b6-gardenia-sage-rise', 'gardenia', 'sage', 24, 36, 'rise', 3], ['b6-gardenia-slate-side', 'gardenia', 'slate', 36, 24, 'side', 4],
  ['b6-gardenia-garden-corner', 'gardenia', 'garden', 24, 24, 'corner', 5], ['b6-gardenia-mist-pair', 'gardenia', 'mist', 36, 36, 'pair', 6],
  ['b6-gardenia-night-rise', 'gardenia', 'night', 24, 36, 'rise', 7],
  ['b6-camellia-garden-rise', 'camellia', 'garden', 24, 36, 'rise', 8], ['b6-camellia-night-corner', 'camellia', 'night', 24, 24, 'corner', 9],
  ['b6-camellia-mist-side', 'camellia', 'mist', 36, 24, 'side', 10], ['b6-camellia-ink-pair', 'camellia', 'ink', 36, 36, 'pair', 11],
  ['b6-camellia-sage-corner', 'camellia', 'sage', 24, 36, 'corner', 12], ['b6-camellia-slate-rise', 'camellia', 'slate', 24, 36, 'rise', 13],
  ['b6-five-night-corner', 'five', 'night', 24, 36, 'corner', 14], ['b6-five-ink-rise', 'five', 'ink', 24, 36, 'rise', 15],
  ['b6-five-garden-side', 'five', 'garden', 36, 24, 'side', 16], ['b6-five-mist-pair', 'five', 'mist', 36, 36, 'pair', 17],
  ['b6-five-sage-corner', 'five', 'sage', 24, 24, 'corner', 18]
].forEach(([id, kind, pal, W, H, lay, seed]) => {
  const L = LAYOUT[lay]; let best = null;
  for (let t = 0; t < 16; t++) { // grow several seeds and keep the fullest plant
    const parts = plantField({ W, H, R: kind === 'five' ? [2.1, 2.6] : [2.4, 2.9], seed: 900 + seed * 31 + t, st, kind, starts: L.starts, mainLen: L.len });
    const fl = parts.filter(p => p.s === 'C').length, bd = parts.filter(p => p.s === 'F').length - fl * 9; const n = fl * 3 - Math.max(0, bd / 2 - fl * 2); if (!best || n > best.n) best = { parts, n };
  }
  add(id, `${KIND[kind]} growing on a branching plant, ${PAL[pal].d}, ${W} x ${H} in panel`, W, H, pal, best.parts);
});
[['b6-runner-gardenia-mist', 'gardenia', 'mist', 48, 16, 21], ['b6-runner-camellia-night', 'camellia', 'night', 48, 16, 22]].forEach(([id, kind, pal, W, H, seed]) => {
  const fw = .6; let best = null;
  for (let t = 0; t < 8; t++) { const parts = plantField({ W: W - 2 * fw, H: H - 2 * fw, R: [2.1, 2.5], seed: 950 + seed * 31 + t, st, kind, starts: [[-1, .4, -10, 1.1, -.1]], mainLen: [60], stemW: .5 }); const n = parts.filter(p => p.s === 'C').length; if (!best || n > best.n) best = { parts, n } }
  add(id, `${KIND[kind]} on one long branching stem, border runner, ${PAL[pal].d}, framed, ${W} x ${H} in`, W, H, pal, [...best.parts, ...frame(W, H, fw, 'V')]);
});
function used(list, set) { for (const p of list) { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) set.add(p[k]); for (const k of ['items', 'half']) if (p[k]) used(p[k], set) } return set }
D.forEach((d, i) => { d.order = i; const u = used(d.parts, new Set([d.ground])); for (const k of Object.keys(d.stones)) if (!u.has(k)) delete d.stones[k] });
module.exports = { D, PAL };
if (require.main === module) { require('fs').writeFileSync(__dirname + '/candidates6.json', JSON.stringify(D)); console.log(D.length, 'designs', JSON.stringify(D).length, 'bytes', D.map(d => d.parts.filter(p => p.s === 'C').length).join(' ')) }
