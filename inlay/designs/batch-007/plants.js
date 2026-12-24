// Flowers and leaves of batch 7, each a list of objects from the back to the front. Lengths in inches at the size laid.
const { P, inter, diff, area, lerp, dir, add, line, strip, spine, petal, leaf, branch, rngOf } = require('./draw.js');

/** Magnolia seen from the side, opening along `ang`: tepals behind, two that fall open, three in front, each with a blush flame from its base. */
function magnolia(base, ang, S, st, seed, open = 1) {
  const r = rngOf(seed), j = d => (r() - .5) * d, one = [], push = o => one.push(...o.pieces);
  const B = d => add(base, dir(ang), S * d), f = { shape: 'point', foot: .3 };
  // behind
  for (const [a, l, w] of [[-24, .94, .4], [25, .92, .4], [2, 1.03, .42]]) push(petal(B(.05), ang + a * open + j(5), S * l, S * w, { ...f, bend: a * .003, a: st.f3, at: .56 }));
  // falling open to both sides
  for (const s of [-1, 1]) push(petal(B(.03), ang + s * (52 * open + 8 + j(8)), S * lerp(.86, .98, r()), S * .36, { ...f, bend: s * -.1, curl: s * .2 * open, a: s < 0 ? st.f1 : st.f2, b: s < 0 ? st.f2 : st.f1, at: .6 }));
  // in front
  push(petal(B(0), ang - 17 * open + j(4), S * .83, S * .43, { ...f, bend: .06, a: st.f1, b: st.f2, flame: st.blush, flameLen: .52, flameWid: .46, at: .55 }));
  push(petal(B(0), ang + 19 * open + j(4), S * .78, S * .42, { ...f, bend: -.06, a: st.f1, b: st.f2, flame: st.blush, flameLen: .5, flameWid: .46, at: .55 }));
  push(petal(B(-.02), ang + 1 + j(6), S * .62, S * .36, { ...f, bend: j(.08), a: st.f1, flame: st.blush, flameLen: .6, flameWid: .56, at: .52 }));
  return { pieces: one };
}
/** Magnolia seen from the front: nine tepals in rings of three and six, leaning towards `tilt`, round a cone. */
function openMagnolia(c, S, st, seed, tilt = -60) {
  const r = rngOf(seed), rot = r() * 60, one = [], t = dir(tilt), mid = add(c, t, S * .1);
  const squash = a => 1 - .24 * Math.cos((a - tilt) * Math.PI / 180); // petals that point at us look shorter
  const ring = (n, off, l, w, o) => { for (let k = 0; k < n; k++) { const a = rot + off + 360 * k / n + (r() - .5) * 12; one.push(...petal(add(mid, dir(a), S * .02), a, S * l * squash(a), S * w, { shape: 'point', foot: .34, at: .58, bend: (r() - .5) * .14, curl: (r() - .5) * .12, ...o(k) }).pieces); } };
  ring(5, 0, .62, .37, k => ({ a: k % 5 < 2 ? st.f3 : st.f2, b: st.f3, flame: st.blush, flameLen: .62, flameWid: .3 }));
  ring(4, 33, .47, .32, () => ({ a: st.f1, b: st.f2, flame: st.blush, flameLen: .55, flameWid: .36 }));
  const cone = petal(add(mid, t, -S * .085), tilt, S * .21, S * .13, { shape: 'point', foot: .7, at: .4, a: st.gold, b: st.gold2 });
  return { pieces: [...one, ...cone.pieces] };
}
/** A bud of furled tepals, three pieces. */
function bud(base, ang, S, st, bend = .06) {
  const o = petal(base, ang, S, S * .42, { shape: 'point', foot: .32, at: .42, bend, a: st.f1 }), all = o.sil;
  const ln = spine(add(base, dir(ang), -S * .05), ang, S * 1.1, bend), h = S * .3, cut = (k, d) => strip(ln, t => S * (k + d * Math.sin(Math.PI * t * 1.15)), () => h);
  const right = cut(.02, .07), left = strip(ln, () => -h, t => S * (-.2 + .16 * t + .06 * Math.sin(Math.PI * t)));
  return { pieces: [{ ps: all, s: st.f1 }, ...inter(all, [right]).map(ps => ({ ps, s: st.f2 })), ...inter(all, [left]).map(ps => ({ ps, s: st.blush }))] };
}
/** A broad petal that fans out from the middle of a flower, with a soft wavy rim that can turn over. */
function fan(c, ang, R, half, { a, lip, lipBy = .13, fold, seed, notch = .05 }) {
  const r = rngOf(seed), ph = r() * 6, n2 = r() * 6, rim = [], N = 44;
  for (let k = 0; k <= N; k++) { const u = 2 * k / N - 1, e = 1 - .36 * Math.abs(u) ** 3.2, w = 1 + notch * Math.sin(u * 5.2 + ph) + notch * .5 * Math.sin(u * 10.5 + n2); const [x, y] = dir(ang + u * half); rim.push([c[0] + x * R * e * w, c[1] + y * R * e * w]); }
  const all = [P([add(c, dir(ang), -R * .04), ...rim])], out = [{ ps: all, s: a }], u = dir(ang + (r() - .5) * 46);
  if (fold) { const q = spine(c, ang + (r() - .5) * half * .5, R * 1.2, (r() - .5) * .2); for (const ps of inter(all, [strip(q, () => 0, () => R)])) out.push({ ps, s: fold }); }
  if (lip) { const d = R * lipBy, back = all.map(q => q.map(v => ({ X: v.X - u[0] * d * 1000, Y: v.Y - u[1] * d * 1000 }))); for (const ps of diff(all, back)) if (area(ps) > .7) out.push({ ps, s: lip }); }
  return out;
}
/** Peony, leaning towards `tilt`: three rings of broad petals with turned edges, cupped petals round the heart. */
function peony(c, S, st, seed, tilt = -70) {
  const r = rngOf(seed), t = dir(tilt), R = S / 2, one = [], near = a => Math.cos((a - tilt) * Math.PI / 180);
  const ring = (n, l, half, shift, o) => {
    const rot = r() * 360, list = []; for (let k = 0; k < n; k++) list.push(rot + 360 * k / n + (r() - .5) * 150 / n);
    // petals on the far side first, so that the near ones lie over them
    list.sort((a, b) => near(b) - near(a)).forEach((a, k) => one.push(...fan(add(c, t, R * shift), a, R * l * (1 - .13 * near(a)) * lerp(.93, 1.07, r()), half * lerp(.92, 1.1, r()), { seed: seed * 97 + one.length, ...o(k, near(a)) })));
  };
  ring(8, 1, 33, 0, (k, n) => ({ a: n > .2 ? st.f3 : st.f2, lip: st.f1, lipBy: .12, fold: k % 3 === 1 ? st.f2 : undefined }));
  ring(7, .76, 36, .07, (k, n) => ({ a: n > .3 ? st.f3 : st.f2, lip: st.f1, lipBy: .15 }));
  ring(5, .53, 44, .13, (k, n) => ({ a: n > 0 ? st.deep : st.f3, lip: st.f1, lipBy: .2 }));
  // the heart: gold, half hidden by cupped petals on the near side
  const h = add(c, t, R * .17), side = [-t[1], t[0]], disc = []; for (let k = 0; k < 40; k++) { const u = 2 * Math.PI * k / 40, w = 1 + .05 * Math.sin(5 * u + seed); disc.push([h[0] + (side[0] * Math.cos(u) * .27 + t[0] * Math.sin(u) * .2) * R * w, h[1] + (side[1] * Math.cos(u) * .27 + t[1] * Math.sin(u) * .2) * R * w]); }
  one.push({ ps: [P(disc)], s: st.gold });
  for (const [k, l] of [[-1, .37], [1, .37], [0, .33]]) { const b = add(add(h, side, R * .23 * k), t, -R * (k ? .27 : .34)); one.push(...fan(b, tilt + k * 16, R * l, k ? 48 : 56, { a: k ? st.f2 : st.f3, lip: st.f1, lipBy: .24, seed: seed + 11 * k + 40, notch: .04 })); }
  return { pieces: one };
}
/** A peony leaf: a stalk with a long middle lobe and two to four at the sides, each halved along its midrib. Returns objects. */
function peonyLeaf(base, ang, L, st, seed, lobes = 3) {
  const r = rngOf(seed), out = [], u = dir(ang), bend = (r() - .5) * .12;
  const stalk = spine(base, ang, L * .52, bend), e = stalk[stalk.length - 1], m = stalk[Math.floor(stalk.length * .55)], at = Math.atan2(Math.sin(e.th), Math.cos(e.th)) * 180 / Math.PI;
  const tone = k => k ? { a: st.l1, b: st.l2 } : { a: st.l2, b: st.l1 }, flip = Math.cos(ang * Math.PI / 180) >= 0;
  out.push({ pieces: [{ ps: [strip(stalk, t => -.33 + .06 * t, t => .33 - .06 * t)], s: st.v }] });
  if (lobes > 3) for (const s of [-1, 1]) out.push(leaf(m.p, at + s * 62, L * .4, L * .15, { ...tone(flip), bend: -s * .1, cuts: L * .4 > 9 ? 1 : 0 }));
  for (const s of [-1, 1]) out.push(leaf(e.p, at + s * lerp(36, 46, r()), L * lerp(.48, .56, r()), L * .18, { ...tone(flip), bend: -s * .1 }));
  out.push(leaf(add(e.p, dir(at), -L * .02), at + (r() - .5) * 8, L * .62, L * .21, { ...tone(flip), bend: (r() - .5) * .16 }));
  return out;
}
/** Lotus flower from the side, opening along `ang`: pointed petals in three rows, their tips in blush. */
function lotus(base, ang, S, st, seed) {
  const r = rngOf(seed), one = [];
  const put = (a, l, w, o = {}) => {
    const deg = ang + a + (r() - .5) * 4, bend = -a * .0021, len = S * l, p = petal(add(base, dir(ang + a), S * .02), deg, len, S * w, { shape: 'point', foot: .34, at: .5, bend, curl: a * .0013, ...o });
    const ln = spine(add(base, dir(ang + a), S * .02), deg, len, bend, a * .0013), far = ln.filter(q => q.t > .66), cut = strip(far, () => -S * w, () => S * w);
    // the blush tip meets the petal in a V that follows its shape
    const v = petal(add(base, dir(ang + a), S * .02), deg, len * .84, S * w * .72, { shape: 'point', foot: .5, at: .45, bend, curl: a * .0013, a: 'x' }).sil;
    one.push(...p.pieces, ...diff(inter(p.sil, [cut]).flat(), v).sort((x, y) => area(y) - area(x)).slice(0, 1).filter(ps => area(ps) > 1).map(ps => ({ ps, s: o.far ? st.deep : st.blush })));
  };
  for (const a of [-38, 38, -14, 13]) put(a, .96, .27, { a: st.f3, far: 1 });
  for (const a of [-72, 72]) put(a, .92, .24, { a: a < 0 ? st.f1 : st.f2, b: a < 0 ? st.f2 : st.f1 });
  for (const a of [-52, 53]) put(a, .86, .27, { a: a < 0 ? st.f1 : st.f2, b: a < 0 ? st.f2 : st.f1 });
  for (const a of [-27, 28]) put(a, .84, .3, { a: st.f1, b: st.f2 });
  put(1, .8, .33, { a: st.f1, b: st.f2 });
  for (const a of [-98, 97]) put(a, .5, .2, { a: st.f2 });
  return { pieces: one };
}
/** A lotus leaf on the water, seen at an angle: sectors between its veins, light on one side, with a rim that turns up. */
function pad(c, rx, ry, turn, st, seed, { notch = true, n = 13, lift = .25 } = {}) {
  const r = rngOf(seed), ph = r() * 6, ca = Math.cos(turn * Math.PI / 180), sa = Math.sin(turn * Math.PI / 180), at = (x, y) => [c[0] + x * ca - y * sa, c[1] + x * sa + y * ca];
  const rim = u => { const w = 1 + .045 * Math.sin(3 * u + ph) + .035 * Math.sin(5 * u + 2 * ph) + .015 * Math.sin(11 * u + ph); return [rx * Math.cos(u) * w, ry * Math.sin(u) * w]; };
  const all = [P([...Array(120).keys()].map(k => at(...rim(k * Math.PI / 60))))], hub = [rx * (r() - .5) * .24, -ry * lift], out = [], a0 = r() * .4;
  const veins = [...Array(n).keys()].map(k => a0 + (k + (r() - .5) * .3) * 2 * Math.PI / n), sweep = .16 * (r() < .5 ? -1 : 1);
  const vein = u => [0, .2, .4, .6, .8, 1, 1.5].map(k => { const [x, y] = rim(u + sweep * (k * k - k)); return at(lerp(hub[0], x, k), lerp(hub[1], y, k)); });
  for (let k = 0; k < n; k++) {
    const u0 = veins[k], u1 = k + 1 < n ? veins[k + 1] : veins[0] + 2 * Math.PI, m = (u0 + u1) / 2, light = Math.cos(m - 3.7), far = rim(m).map(v => v * 1.8);
    const s = light > .3 ? st.l3 : light > -.62 ? st.l2 : st.l1;
    for (const ps of inter(all, [P([...vein(u0), at(...far), ...vein(u1).reverse()])])) {
      const ring = [P([...Array(80).keys()].map(q => { const [x, y] = rim(q * Math.PI / 40); return at(lerp(hub[0], x, .56), lerp(hub[1], y, .56)); }))]; // long sectors get a second cut, nearer the hub on every other one
      const big = Math.max(rx, ry) > 13 && k % 2 === 0;
      if (big) out.push(...diff(ps, ring).map(ps => ({ ps, s })), ...inter(ps, ring).map(ps => ({ ps, s }))); else out.push({ ps, s });
    }
  }
  const hubR = Math.max(.7, rx * .07), H = at(...hub); out.push({ ps: [P([...Array(40).keys()].map(k => [H[0] + hubR * 1.2 * Math.cos(k * Math.PI / 20), H[1] + hubR * .8 * Math.sin(k * Math.PI / 20)]))], s: st.l3 });
  // the near rim turns up and shows the paler underside
  const up = dir(turn + 90 + (r() - .5) * 70), d = ry * .24, back = all.map(q => q.map(v => ({ X: v.X - up[0] * d * 1000, Y: v.Y - up[1] * d * 1000 })));
  for (const ps of diff(all, back)) { const parts = ps, b = [], len = rx * .75; for (let x = -3; x < 3; x++) b.push(P([at(x * len + len * .1, -99), at((x + 1) * len + len * .1, -99), at((x + 1) * len, 99), at(x * len, 99)])); for (const cell of b) out.push(...inter(parts, [cell]).map(ps => ({ ps, s: st.under }))); }
  return { pieces: out };
}
/** A seed head of the lotus: a cone with a flat top and a few wells. */
function pod(base, ang, S, st) {
  const u = dir(ang), q = [-u[1], u[0]], at = (x, y) => add(add(base, u, x * S), q, y * S), top = []; for (let k = 0; k < 40; k++) { const a = k * Math.PI / 20; top.push(at(.86 + .13 * Math.sin(a), .5 * Math.cos(a))); }
  const body = line([at(0, .09), at(.35, .2), at(.7, .44), at(.88, .5)], .3).map(o => o.p), other = line([at(.88, -.5), at(.7, -.44), at(.35, -.2), at(0, -.09)], .3).map(o => o.p), cut = line([at(-.1, 0), at(.4, .03), at(1, .12)], .3).map(o => o.p);
  const all = P([...body, ...other]);
  return { pieces: [{ ps: [all], s: st.pod }, ...inter([all], [P([...cut, at(1, 1), at(-.1, 1)])]).map(ps => ({ ps, s: st.pod2 })), { ps: [P(top)], s: st.pod3 }] };
}
/** A banana leaf: a stout midrib, and blades torn in places between slanting side veins. */
function banana(pts, W, st, seed, { gaps = .3, ribW = 1.1, seg = 5 } = {}) {
  const r = rngOf(seed), ln = line(pts, .4), L = ln.length_, h = t => W / 2 * (t < .3 ? .32 + .68 * Math.sin(Math.PI / 2 * t / .3) : Math.sqrt(Math.max(0, 1 - ((t - .3) / .7) ** 2.6))), out = [];
  const at = (t, d) => { const i = Math.max(0, Math.min(1, t)) * (ln.length - 1), o = ln[Math.round(i)], ex = (t < 0 ? t : t > 1 ? t - 1 : 0) * L; return add(add(o.p, [Math.cos(o.th), Math.sin(o.th)], ex), [-Math.sin(o.th), Math.cos(o.th)], d); };
  const all = strip(ln, t => -h(t), t => h(t));
  for (const side of [-1, 1]) {
    const n = Math.max(3, Math.round(L / seg)), ts = [...Array(n + 1).keys()].map(k => k === 0 ? -.2 : k === n ? 1.4 : k / n * .93 + (r() - .5) * .25 / n + (side > 0 ? .3 / n : 0));
    const vein = (t, tear = 0) => [0, .3, .6, 1, 1.3].map(u => at(t + .2 * u * u * W / L + .1 * u * W / L + tear * u ** 2.2 / L, side * u * W / 2));
    for (let k = 0; k < n; k++) {
      const torn = k + 1 < n && r() < gaps ? lerp(1.2, 2.6, r()) : 0, a = vein(ts[k]), b = vein(ts[k + 1], -torn), mid = []; for (let j = 0; j <= 10; j++) mid.push(at(lerp(ts[k], ts[k + 1], j / 10), 0));
      const s = side < 0 ? (k % 4 === 2 ? st.l2 : st.l3) : (k % 4 === 1 ? st.l2 : st.l1);
      out.push(...inter([all], [P([...mid, ...b, ...a.reverse()])]).map(ps => ({ ps, s })));
    }
  }
  const nr = Math.max(1, Math.round(L / 13)), rib = strip(ln.filter(o => o.t < .94), t => -ribW / 2 * (1 - .55 * t), t => ribW / 2 * (1 - .55 * t));
  for (let k = 0; k < nr; k++) { const a = k ? k / nr : -.1, b = k + 1 < nr ? (k + 1) / nr : 1.1; out.push(...inter([rib], [P([at(a, -2), at((a + b) / 2, -2), at(b, -2), at(b, 2), at((a + b) / 2, 2), at(a, 2)])]).map(ps => ({ ps, s: st.v }))); }
  return { pieces: out };
}
/** A monstera leaf: a heart outline cut in from the rim between its veins, halves in two tones. */
function monstera(c, ang, S, st, seed) {
  const r = rngOf(seed), u = dir(ang), q = [-u[1], u[0]], at = (x, y) => add(add(c, u, x * S), q, y * S), out = [];
  const edge = line([[-.02, 0], [-.2, .2], [-.12, .43], [.14, .5], [.45, .42], [.75, .22], [1, 0]], .02), pt = t => edge[Math.round(Math.max(0, Math.min(1, t)) * (edge.length - 1))].p;
  const outline = [...edge.map(o => o.p), ...edge.slice(1, -1).reverse().map(o => [o.p[0], -o.p[1]])], all = [P(outline.map(p => at(...p)))];
  const ribs = [.0, .3, .43, .56, .69, .82, 1], from = [-.01, .03, .13, .27, .42, .58, 1];
  for (const side of [-1, 1]) for (let k = 0; k + 1 < ribs.length; k++) {
    const v = (f, t) => [0, .35, .7, 1.25].map(w => { const e = pt(t); return at(lerp(f, e[0], w) + .05 * Math.sin(Math.PI * Math.min(1, w)), side * lerp(0, e[1], w)); });
    const cell = [P([at(from[k] - (k ? 0 : .02), 0), ...v(from[k], ribs[k]), at(...[pt((ribs[k] + ribs[k + 1]) / 2)].map(p => [p[0] * 1.35 - .05, side * p[1] * 1.5])[0]), ...v(from[k + 1], ribs[k + 1]).reverse()])];
    const s = side < 0 ? (k % 3 === 1 ? st.l2 : st.l3) : (k % 3 === 2 ? st.l2 : st.l1); let ps = inter(all, cell).flat();
    if (k > 0 && k < 5) { // the slot, open at the rim
      const e = pt(ribs[k + 1] - .012), f = from[k + 1], deep = lerp(.42, .52, r()), sl = [deep, .7, 1.2].map(w => [lerp(f, e[0], w) + .05 * Math.sin(Math.PI * Math.min(1, w)), lerp(0, e[1], w)]), w = .034;
      const ln = line(sl.map(p => at(p[0], side * p[1])), .3); ps = diff(ps, [strip(ln, t => -S * w * (.35 + .9 * t), t => S * w * (.35 + .9 * t)), P([...Array(24).keys()].map(i => add(ln[0].p, dir(i * 15), S * .017)))]).flat();
    }
    if (ps.length) out.push({ ps, s });
  }
  const mid = line([at(-.03, 0), at(.4, .012), at(.86, 0)], .4); out.push({ ps: [strip(mid, t => -S * .021 * (1 - .45 * t), t => S * .021 * (1 - .45 * t))], s: st.v });
  return { pieces: out };
}
module.exports = { magnolia, openMagnolia, bud, peony, peonyLeaf, lotus, pad, pod, banana, monstera };
