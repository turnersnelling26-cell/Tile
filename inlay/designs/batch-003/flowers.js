// Detailed flower library for the growers. Each returns parts in the tile-part format.
const r2 = v => Math.round(v * 100) / 100, PT = (x, y) => [r2(x), r2(y)];
const D2R = Math.PI / 180, dirA = a => [Math.cos(a * D2R), Math.sin(a * D2R)];
const off = (c, a, r) => { const d = dirA(a); return [c[0] + d[0] * r, c[1] + d[1] * r] };

// Gardenia: three layers of twisted pointed petals, each folded into a light and a shaded half, with a tight spiral heart
function gardenia(c, R, a0, st, twist = 1) {
  const P = [], layer = (n, len, w, bend, rot, s, s2, b0) => { for (let i = 0; i < n; i++) { const a = a0 + rot + i * 360 / n; P.push({ t: 'leaf', b: PT(...off(c, a - 18 * twist, R * b0)), e: PT(...off(c, a, len)), w: r2(w), bend: r2(bend * twist), s, s2 }) } };
  layer(6, R, R * .66, .2, 0, st.f1, st.f2, .1);
  layer(5, R * .72, R * .56, .24, 30, st.f1, st.f2, .08);
  if (R >= 3.2) layer(4, R * .46, R * .44, .28, 12, st.f2, st.f1, .05);
  P.push({ t: 'disc', c: PT(...c), r: r2(Math.max(.3, R * .13)), s: st.fc });
  return P;
}
// Camellia: three rings of rounded petals, alternating stones, ring of stamens around a center
function camellia(c, R, a0, st) {
  const P = [];
  P.push({ t: 'flower', pet: 'round', c: PT(...c), n: 7, r: r2(R), w: r2(R * .82), rot: r2(a0), s: st.f1, s2: st.f2, cr: r2(R * .2) });
  P.push({ t: 'flower', pet: 'round', c: PT(...c), n: 6, r: r2(R * .76), w: r2(R * .7), rot: r2(a0 + 25), s: st.f2, s2: st.f1, cr: r2(R * .18) });
  if (R >= 3) P.push({ t: 'flower', pet: 'round', c: PT(...c), n: 5, r: r2(R * .5), w: r2(R * .52), rot: r2(a0 + 50), s: st.f1, s2: st.f2, cr: r2(R * .16) });
  P.push({ t: 'disc', c: PT(...c), r: r2(R * .22), s: st.fc });
  if (R >= 3) { const ns = Math.round(R * 3); for (let i = 0; i < ns; i++) P.push({ t: 'disc', c: PT(...off(c, a0 + i * 360 / ns, R * .3)), r: .15, s: st.fs || st.fc }) }
  return P;
}
// Lily: six long recurved petals in two rings, with stamens
function lily(c, R, a0, st) {
  const P = [];
  for (let i = 0; i < 3; i++) { const a = a0 + i * 120; P.push({ t: 'leaf', b: PT(...off(c, a, R * .05)), e: PT(...off(c, a, R)), w: r2(R * .42), bend: .12, s: st.f1, s2: st.f2 }) }
  for (let i = 0; i < 3; i++) { const a = a0 + 60 + i * 120; P.push({ t: 'leaf', b: PT(...off(c, a, R * .05)), e: PT(...off(c, a, R * .9)), w: r2(R * .36), bend: -.12, s: st.f2, s2: st.f1 }) }
  for (let i = 0; i < 6; i++) { const a = a0 + 30 + i * 60; P.push({ t: 'rib', p: [PT(...c), PT(...off(c, a + 6, R * .28)), PT(...off(c, a, R * .48))], w: .26, bead: .22, s: st.fs || st.fc }) }
  P.push({ t: 'disc', c: PT(...c), r: r2(Math.max(.3, R * .12)), s: st.fc });
  return P;
}
// Bud: three wrapped petals and two sepals on a short neck
function bud(base, a, len, st) {
  const tip = off(base, a, len), mid = off(base, a, len * .35);
  return [
    { t: 'leaf', b: PT(...off(base, a, len * .1)), e: PT(...off(tip, a + 90, len * .12)), w: r2(len * .5), bend: .12, s: st.f2, s2: st.f1 },
    { t: 'leaf', b: PT(...off(base, a, len * .1)), e: PT(...off(tip, a - 90, len * .12)), w: r2(len * .5), bend: -.12, s: st.f1, s2: st.f2 },
    { t: 'leaf', b: PT(...off(base, a, len * .15)), e: PT(...tip), w: r2(len * .38), s: st.f1, s2: st.f2 },
    { t: 'leaf', b: PT(...base), e: PT(...off(mid, a + 90, len * .32)), w: r2(len * .2), bend: .2, s: st.l1, s2: st.l2 },
    { t: 'leaf', b: PT(...base), e: PT(...off(mid, a - 90, len * .32)), w: r2(len * .2), bend: -.2, s: st.l1, s2: st.l2 }];
}
module.exports = { gardenia, camellia, lily, bud };
