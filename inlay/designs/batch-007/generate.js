// Batch 7: murals drawn at the size they are laid, 6 to 12 ft. Run: node inlay/designs/batch-007/generate.js   (rewrites candidates.json)
// The structure of each mural, its branches and where its flowers sit, is composed by hand; leaves are then grown along the branches where there is room.
const fs = require('fs'), path = require('path');
const { compose } = require('../../tools/load.js'), D = require('./draw.js'), F = require('./plants.js');
const { P, inter, off, area, box, apart, rngOf, lerp, dir, add, line, strip, leaf, branch } = D;

const st = { f1: 'A', f2: 'B', f3: 'C', blush: 'D', deep: 'E', gold: 'F', gold2: 'H', l1: 'I', l2: 'J', l3: 'K', under: 'M', v: 'V', b1: 'V', b2: 'W', pod: 'J', pod2: 'I', pod3: 'F' };
const PALETTES = {
  mist: ['white Thassos and blush onyx flowers, green leaves and brown stems on grey Bardiglio', { G: 'bardiglio', Z: 'carrara', A: 'thassos', B: 'calacatta', C: 'crema', D: 'blush', E: 'rosa', F: 'giallo', H: 'onyx', I: 'verde', J: 'sage', K: 'jade', M: 'jade', V: 'travertine', W: 'emperador' }],
  night: ['ivory flowers, jade and green onyx leaves and travertine stems on Nero Marquina', { G: 'nero', Z: 'charcoal', A: 'thassos', B: 'calacatta', C: 'crema', D: 'blush', E: 'rosa', F: 'giallo', H: 'onyx', I: 'verde', J: 'sage', K: 'jade', M: 'jade', V: 'travertine', W: 'emperador' }],
  garden: ['rose flowers, deep green leaves and Emperador stems on Crema Marfil', { G: 'crema', Z: 'calacatta', A: 'blush', B: 'rosa', C: 'rosa', D: 'terracotta', E: 'terracotta', F: 'giallo', H: 'onyx', I: 'verde', J: 'sage', K: 'jade', M: 'jade', V: 'travertine', W: 'emperador' }],
  ink: ['Rosso Levanto flowers with rose edges, Verde Guatemala leaves and Emperador stems on Carrara', { G: 'carrara', Z: 'calacatta', A: 'rosa', B: 'terracotta', C: 'rosso', D: 'rosa', E: 'rosso', F: 'giallo', H: 'onyx', I: 'verde', J: 'sage', K: 'jade', M: 'jade', V: 'travertine', W: 'emperador' }],
};

/** One mural: objects in layers, and what is taken, so that leaves keep clear of flowers, stems and each other. */
class Mural {
  constructor(W, H, seed, margin = 2.5) { Object.assign(this, { W, H, r: rngOf(seed), margin, taken: [], layers: { ground: [], back: [], stems: [], leaves: [], front: [] } }); }
  put(layer, o, keep = .6) { for (const x of [].concat(o)) { this.layers[layer].push(x); if (keep !== null) for (const p of x.sil ? [x.sil] : x.pieces.map(p => p.ps)) { const g = keep ? off(p, keep) : p; this.taken.push({ ps: g, b: box(g) }); } } return o; }
  inside(ps) { const b = box(ps).map(v => v / 1000), m = this.margin; return b[0] > m - this.W / 2 && b[1] > m - this.H / 2 && b[2] < this.W / 2 - m && b[3] < this.H / 2 - m; }
  /** The share of a shape that is on something already there. */
  clash(ps) { const b = box(ps), near = this.taken.filter(t => !apart(t.b, b)); let a = 0; for (const t of near) a = Math.max(a, area(inter(ps, t.ps).flat())); return a / area(ps); }
  /** Bands of a second, nearly equal stone that flow through the ground. */
  bands(list) { for (const [pts, w0, w1] of list) { const ln = line(pts, 1); this.put('ground', { pieces: [{ ps: [strip(ln, t => -lerp(w0, w1, t) / 2 * (1 + .3 * Math.sin(t * 7)), t => lerp(w0, w1, t) / 2 * (1 + .3 * Math.sin(t * 5 + 1)))], s: 'Z' }] }, null); } }
  /** Long lens-shaped streaks of a second stone, like mist or still water. */
  drift(list) { for (const [pts, w] of list) { const ln = line(pts, 1), h = t => w / 2 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** .75 + .16; this.put('ground', { pieces: [{ ps: [strip(ln, t => -h(t), t => h(t) * .7)], s: 'Z' }] }, null); } }
  /** Leaves along a stem, left and right in turn, each as big as there is room for. */
  leafy(b, { from = .1, to = .96, every = 5, size = [6, 10], fat = .36, angle = [38, 58], room = .02, tones = [st.l1, st.l2] } = {}) {
    const r = this.r, L = b.ln.length_; let side = r() < .5 ? 1 : -1, s = L * from;
    while (s < L * to) {
      const o = b.ln[Math.min(b.ln.length - 1, Math.round(s / L * (b.ln.length - 1)))], base = D.beside(o, side * b.w(o.t, o.s) * .3); let done = false;
      for (const k of [1, .86, .72, .6]) { for (const turn of [0, 12, -12]) {
        const len = lerp(size[1], size[0], r()) * k, a = o.th * 180 / Math.PI + side * (lerp(...angle, r()) + turn), light = Math.sin((a) * Math.PI / 180) < 0 === Math.cos(a * Math.PI / 180) > 0;
        const f = leaf(base, a, len, len * lerp(fat, fat + .07, r()), { bend: -side * lerp(.04, .12, r()), a: light ? tones[1] : tones[0], b: light ? tones[0] : tones[1] }), away = inter(f.sil, [P(circle(base, len * .3))]).flat(), rest = D.diff(f.sil, [P(circle(base, len * .3))]).flat();
        if (!this.inside(f.sil) || this.clash(rest) > room || away.length && this.clash(away) > .85 && b.w(o.t, o.s) < .8) continue;
        this.put('leaves', f, .45); done = true; break; } if (done) break; }
      if (done) { side = -side; s += every * lerp(.7, 1.2, r()); } else { side = -side; s += every * .3; }
    }
  }
  design(id, words, pal) {
    const l = this.layers, { parts, joined, lost } = D.resolve([...l.ground, ...l.back, ...l.leaves, ...l.stems, ...l.front], { least: 1.1, width: .5, canvas: [this.W, this.H], cut: parts => compose({ canvas: { rect: [this.W, this.H] }, ground: 'G', seams: 'clear', parts }, .25, 12).pieces });
    const used = new Set(['G', ...parts.map(p => p.s)]), stones = Object.fromEntries(Object.entries(PALETTES[pal][1]).filter(([k]) => used.has(k)));
    console.log(id.padEnd(28), parts.length, 'shapes,', joined, 'scraps joined,', lost, 'left out');
    return { id, request: `${words}, ${PALETTES[pal][0]}, ${this.W} x ${this.H} in mural`, canvas: { rect: [this.W, this.H] }, ground: 'G', seams: 'clear', stones, parts, batch: 7 };
  }
}
const circle = (c, r) => [...Array(32).keys()].map(k => [c[0] + r * Math.cos(k * Math.PI / 16), c[1] + r * Math.sin(k * Math.PI / 16)]);
const heading = pts => { const a = pts[pts.length - 2], b = pts[pts.length - 1]; return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };
const end = b => { const o = b.ln[b.ln.length - 1]; return [o.p, o.th * 180 / Math.PI]; };

/** A flowering branch. limbs: [points, width at its start, at its end, what it carries, size]. A later limb starts under the one it leaves. */
function flowering(m, limbs, { kind, leaves, every = 11 }) {
  const built = limbs.map(([pts, w0, w1, carries, size, turn = 0], i) => {
    const b = branch(pts, w0, w1, { a: st.b1, b: st.b2, seed: i + 3, every, flare: i ? .55 : 0, tip: !carries }), [e, th] = end(b), a = th + turn;
    return { b, carries, size, e, a, i };
  });
  for (const x of built.slice().reverse()) m.put('stems', x.b, .5);
  for (const { carries, size, e, a, i } of built) {
    if (carries === 'side') m.put('front', F.magnolia(add(e, dir(a), -.6), a, size, st, i * 7 + 2, lerp(.8, 1.05, m.r())), .5);
    if (carries === 'open') m.put('front', F.openMagnolia(add(e, dir(a), size * .1), size, st, i * 5 + 1, a), .5);
    if (carries === 'bud') m.put('front', F.bud(add(e, dir(a), -.4), a, size, st, m.r() < .5 ? .07 : -.07), .5);
    if (carries === 'peony') m.put('front', F.peony(add(e, dir(a), size * .22), size, st, i * 3 + 5, a), .3);
  }
  for (const x of built) if (leaves) m.leafy(x.b, x.i && !leaves.all ? leaves : { ...leaves, from: x.i ? leaves.from : .12 });
  return built;
}

const designs = [], add_ = d => designs.push(d);

{ // a branch that sweeps across from the lower left
  const m = new Mural(120, 60, 11);
  m.drift([[[[-56, -2], [-30, -5], [2, 0], [24, -3]], 3.2], [[[-8, -23], [16, -20], [40, -25], [70, -22]], 3], [[[-66, -21], [-46, -24], [-26, -21]], 2], [[[4, 15], [24, 18], [50, 13], [66, 16]], 3.4], [[[-34, 25], [-6, 23], [18, 26]], 2.4]]);
  flowering(m, [
    [[[-62, 23], [-44, 15], [-24, 13], [-4, 4], [14, 3], [32, -6], [44, -9]], 4.6, 1.1, 'open', 15],
    [[[-40, 14.5], [-37, 4], [-42, -7]], 1.9, .95, 'side', 14.5, 8],
    [[[-24, 13], [-16, 2], [-18, -10]], 1.9, .95, 'open', 16, -10],
    [[[-4, 4], [4, -6], [6, -12]], 1.7, .9, 'side', 13.5, -4],
    [[[12, 3], [22, 10], [31, 11]], 1.6, .9, 'side', 13, -14],
    [[[-19, 11], [-8, 17], [2, 18]], 1.5, .85, 'bud', 7.5, -20],
    [[[28, -4], [28, -14], [32, -20]], 1.3, .8, 'bud', 7],
    [[[-52, 19], [-54, 10], [-52, 3]], 1.4, .8, 'bud', 7.5],
    [[[-13, 7], [-6, -1], [-5, -17], [-3, -20]].slice(0, 0).concat([[24, 9.6], [28, 17], [38, 21]]), 1.2, .8, 'bud', 6.5, -8],
  ], { leaves: { from: .3, every: 6, size: [5, 8.5], fat: .38 } });
  add_(m.design('b7-magnolia-mist-branch', 'a magnolia branch sweeping across, large open and half-open blossoms, over soft bands of cloud', 'mist'));
}
{ // peonies from the lower right corner
  const m = new Mural(120, 72, 12);
  m.drift([[[[-66, -14], [-34, -20], [-4, -15], [18, -19]], 4], [[[-8, -28], [22, -25], [46, -30], [66, -27]], 3.2], [[[-54, 27], [-24, 30], [10, 27], [36, 30]], 3], [[[-66, 6], [-52, 4], [-34, 8], [-20, 5]], 2.6], [[[20, 12], [40, 15], [66, 11]], 3]]);
  flowering(m, [
    [[[62, 27], [42, 21], [22, 22], [2, 12], [-16, 10], [-30, 2]], 3.6, 1.2, 'peony', 19],
    [[[42, 21], [36, 10], [38, 0]], 1.9, 1.1, 'peony', 20],
    [[[20, 21.5], [12, 6], [12, -6]], 1.8, 1.1, 'peony', 17.5],
    [[[4, 13], [-4, 20], [-14, 24]], 1.6, 1, 'peony', 15, 10],
    [[[-10, 10.5], [-14, -4], [-12, -16]], 1.6, .9, 'bud', 7.5],
    [[[46, 21.5], [54, 6], [52, -10], [50, -21]], 1.5, .9, 'bud', 8],
    [[[-20, 8.5], [-34, 17], [-44, 18]], 1.4, .9, 'bud', 7.5],
    [[[12, 0], [22, -14], [23, -22]], 1.3, .9, 'bud', 7],
  ], { leaves: { from: .16, every: 4.6, size: [8, 13], fat: .33, all: true } });
  add_(m.design('b7-peony-night-drift', 'full peonies with turned petal edges drifting across from a corner', 'night'));
}
{ // a pale moon, low and off to one side, behind a branch that hangs in from the upper left
  const m = new Mural(96, 72, 13), c = [17, -4];
  m.put('ground', { pieces: [{ ps: [P([...Array(160).keys()].map(k => add(c, dir(k * 2.25), 22.5)))], s: 'H' }] }, null);
  m.layers.ground.push({ pieces: [[[[-20, 6], [8, 9], [30, 5], [52, 8]], 3], [[[-6, -13], [16, -10], [40, -15]], 2.2], [[[-52, 22], [-20, 25], [12, 21], [34, 25]], 3]].map(([pts, w]) => { const ln = line(pts, 1), h = t => w / 2 * Math.sin(Math.PI * t) ** .75 + .16; return { ps: [strip(ln, t => -h(t), t => h(t) * .7)], s: 'Z' }; }) });
  flowering(m, [
    [[[-50, -22], [-36, -18], [-24, -8], [-10, -4], [4, 4], [17, 5]], 4.2, 1.1, 'open', 15.5, 10],
    [[[-37, -18.5], [-38, -6], [-33, 2]], 1.8, .95, 'side', 14, -30],
    [[[-24, -8], [-17, -17], [-9, -21]], 1.8, .95, 'side', 14.5, -26],
    [[[-10, -4], [-8, 8], [-2, 15]], 1.7, .95, 'open', 15],
    [[[3, 3.6], [12, -8], [22, -13]], 1.6, .9, 'side', 13.5, -20],
    [[[-20, -7], [-22, 9], [-21, 17]], 1.4, .85, 'bud', 8],
    [[[-30, -13.5], [-29, -24], [-26, -27]], 1.3, .8, 'bud', 6.5, 8],
    [[[10, 5], [20, 15], [27, 17]], 1.3, .85, 'bud', 8, -18],
  ], { leaves: { from: .3, every: 6, size: [5, 8.5], fat: .38, all: true } });
  add_(m.design('b7-magnolia-night-moon', 'a magnolia branch in front of a low honey onyx moon', 'night'));
}
{ // an upright young tree, rose on cream
  const m = new Mural(72, 96, 14);
  m.drift([[[[-40, -26], [-16, -30], [10, -25]], 3], [[[2, 6], [22, 3], [44, 8]], 3.2], [[[-40, 30], [-12, 26], [16, 31], [40, 27]], 3.4]]);
  flowering(m, [
    [[[-14, 50], [-10, 30], [-1, 12], [-4, -8], [6, -24], [8, -29]], 4.6, 1.1, 'side', 15.5, 6],
    [[[-10.5, 31], [-20, 20], [-21, 12]], 1.9, .95, 'side', 14.5, -4],
    [[[-1.5, 14], [12, 8], [19, 5]], 1.9, .95, 'open', 15.5],
    [[[-4, -6], [-14, -14], [-17, -20]], 1.8, .95, 'open', 15],
    [[[-7, 24], [8, 26], [16, 23]], 1.7, .95, 'side', 13.5, 14],
    [[[-3, -11], [-6, -26], [-11, -36]], 1.4, .85, 'bud', 8, 10],
    [[[2, -18], [16, -19], [23, -24]], 1.4, .85, 'bud', 8, -10],
    [[[-12, 40], [-22, 36], [-26, 33]], 1.4, .85, 'bud', 7, 30],
  ], { leaves: { from: .3, every: 6, size: [5.5, 9], fat: .38, all: true } });
  add_(m.design('b7-magnolia-garden-rise', 'a young magnolia tree rising, large half-open blossoms', 'garden'));
}
{ // peonies that climb from the lower left corner
  const m = new Mural(96, 72, 15);
  m.drift([[[[-52, -20], [-26, -26], [2, -21]], 3.4], [[[4, 26], [26, 23], [52, 28]], 3.2]]);
  flowering(m, [
    [[[-50, 30], [-32, 24], [-18, 12], [-2, 8], [12, -2], [20, -6]], 3.6, 1.2, 'peony', 20],
    [[[-34, 25], [-36, 10], [-33, 0]], 1.9, 1.1, 'peony', 18.5],
    [[[-16, 11.5], [-15, 0], [-9, -8]], 1.8, 1.1, 'peony', 17],
    [[[-4, 8.6], [6, 18], [16, 19]], 1.7, 1.1, 'peony', 16, -8],
    [[[-26, 20], [-14, 26], [-5, 26]], 1.4, .9, 'bud', 7.5, -14],
    [[[8, .8], [12, -14], [10, -22]], 1.4, .9, 'bud', 8],
    [[[14, -3], [28, 6], [36, 6]], 1.4, .9, 'bud', 7.5, -16],
  ], { leaves: { from: .16, every: 4.6, size: [7.5, 12], fat: .33, all: true } });
  add_(m.design('b7-peony-garden-corner', 'full peonies climbing from a corner, petals with pale turned edges', 'garden'));
}
{ // tall, two stems from the bottom edge
  const m = new Mural(72, 96, 16);
  m.drift([[[[-40, -30], [-18, -34], [6, -29], [20, -32]], 3], [[[0, 34], [20, 30], [40, 35]], 3.4], [[[-40, 6], [-26, 3], [-10, 7]], 2.6]]);
  flowering(m, [
    [[[4, 50], [0, 34], [-9, 18], [-6, 0], [4, -14], [5, -20]], 3.6, 1.2, 'peony', 20.5, 6],
    [[[-9, 19], [-20, 8], [-21, -2]], 1.9, 1.1, 'peony', 18],
    [[[-6, 2], [8, 2], [17, -4]], 1.8, 1.1, 'peony', 17.5, -14],
    [[[-2, 30], [10, 24], [18, 22]], 1.8, 1.1, 'peony', 18],
    [[[1, 38], [-12, 34], [-21, 28]], 1.7, 1, 'bud', 8, 20],
    [[[-3, -6], [-12, -18], [-14, -30]], 1.4, .9, 'bud', 8, 8],
    [[[12, .4], [27, -14], [27, -26]], 1.4, .9, 'bud', 8],
  ], { leaves: { from: .16, every: 4.6, size: [7.5, 12], fat: .33, all: true } });
  add_(m.design('b7-peony-ink-rise', 'tall peonies on winding stems, dark petals with rose edges', 'ink'));
}

/** Lotus standing in still water. Everything is painted by the height where it stands: what is lower in the picture is nearer. */
function pond(m, items, stemStone) {
  const near = items.slice().sort((a, b) => a.y - b.y);
  near.forEach(({ pad, flower, leaf: up, pod, bud, stem }, i) => {
    const own = st;
    if (pad) m.put('front', F.pad(...pad, own, i * 7 + 3), .4);
    if (stem) { const [x, y] = stem[0]; // the ring in the water where a stem rises out of it
      m.put('front', { pieces: [{ ps: [P([...Array(48).keys()].map(k => [x + 3.4 * Math.cos(k * Math.PI / 24), y - .1 + .85 * Math.sin(k * Math.PI / 24)]))], s: 'Z' }] }, null);
      const b = branch(stem, 1.15, .95, { a: stemStone, every: 13, flare: 0, rough: .02, seed: i }); m.put('front', b, .4); const [e, th] = end(b);
      if (flower) m.put('front', F.lotus(add(e, dir(th), -.8), th + (flower[1] || 0), flower[0], own, i * 5 + 2), .4);
      if (bud) m.put('front', F.bud(add(e, dir(th), -.5), th, bud, own), .4);
      if (pod) m.put('front', F.pod(add(e, dir(th), -.5), th, pod, own), .4);
      if (up) m.put('front', F.pad([e[0], e[1] - up[1] * .2], up[0], up[1], up[2], own, i * 7 + 5, { lift: -.2 }), .4); }
  });
}
{
  const m = new Mural(144, 72, 17);
  m.drift([[[[-76, -4], [-50, -7], [-20, -3]], 2.6], [[[-10, 2], [20, -2], [46, 3], [76, -1]], 3], [[[-76, 14], [-52, 17], [-30, 13]], 2.8], [[[-24, 31], [4, 28], [34, 32]], 3], [[[30, 16], [54, 13], [76, 17]], 2.8], [[[-60, 32], [-44, 30], [-28, 32]], 2.2], [[[-30, -24], [0, -27], [30, -23]], 2.4], [[[-14, 12], [2, 10], [16, 13]], 2]]);
  pond(m, [
    { y: 2, pad: [[-6, 4], 10, 4, 3] }, { y: 4, pad: [[52, 5], 12, 4.6, -4] }, { y: 5, pad: [[-56, 6], 11, 4.4, 4] },
    { y: 20, pad: [[-40, 21], 17, 7.4, -5] }, { y: 24, pad: [[22, 21], 16, 7, 5] }, { y: 23, pad: [[58, 25], 12, 5.4, -3] }, { y: 28, pad: [[-8, 27], 12, 5.2, 2] },
    { y: 6, stem: [[-22, 9], [-24, -4], [-21, -14]], leaf: [14, 7, -9] },
    { y: 7, stem: [[33, 8], [36, -6], [34, -16]], leaf: [15, 7.4, 8] },
    { y: 14, stem: [[-46, 17], [-49, 0], [-46, -13]], flower: [17, -4] },
    { y: 22, stem: [[8, 24], [5, 8], [9, -8]], flower: [18.5, 3] },
    { y: 21, stem: [[50, 22], [54, 6], [52, -4]], flower: [16, 6] },
    { y: 12, stem: [[-34, 14], [-35, -8], [-33, -24]], bud: 9 },
    { y: 16, stem: [[-62, 14], [-64, -4], [-62, -14]], pod: 7 },
    { y: 15, stem: [[22, 15], [20, -6], [22, -22]], bud: 8.5 },
    { y: 15, stem: [[63, 18], [65, -8], [63, -22]], pod: 6.5 },
  ], 'I');
  add_(m.design('b7-lotus-mist-pond', 'lotus flowers, seed heads and wide floating leaves in still water', 'mist'));
}
{
  const m = new Mural(72, 96, 18);
  m.drift([[[[-40, 8], [-18, 5], [6, 9]], 2.8], [[[2, 22], [22, 19], [40, 23]], 3], [[[-40, 42], [-14, 39], [12, 43]], 3], [[[-6, -8], [16, -11], [40, -7]], 2.4], [[[-40, -34], [-20, -37], [0, -33]], 2.6]]);
  pond(m, [
    { y: 14, pad: [[20, 13], 12, 5, -4] }, { y: 30, pad: [[-19, 31], 15, 6.8, 5] }, { y: 37, pad: [[17, 36], 16, 7.4, -5] },
    { y: 15, stem: [[-10, 19], [-15, 2], [-14, -10]], leaf: [15, 7.6, -8] },
    { y: 17, stem: [[24, 16], [21, -2], [22, -13]], leaf: [12, 6.4, 9] },
    { y: 31, stem: [[-4, 34], [2, 10], [1, -14], [5, -23]], flower: [19, 2] },
    { y: 35, stem: [[12, 38], [16, 20], [12, 8]], flower: [17, 8] },
    { y: 26, stem: [[-21, 30], [-26, 18], [-25, 10]], bud: 9 },
    { y: 19, stem: [[-19, 20], [-24, -12], [-21, -29]], bud: 9 },
    { y: 20, stem: [[27, 18], [29, -14], [26, -31]], pod: 7 },
  ], 'K');
  add_(m.design('b7-lotus-night-rise', 'tall lotus rising from dark water', 'night'));
}

/** Large leaves, back to front: [kind, where, size, seed]. Monsteras stand on stalks. */
function foliage(m, list) {
  for (const [kind, ...a] of list) {
    if (kind === 'banana') { const [pts, w, seed, o] = a; m.put('front', F.banana(pts, w, st, seed, o), null); }
    if (kind === 'monstera') { const [stalk, ang, S, seed] = a; m.put('front', branch(stalk, 1.2, 1, { a: 'V', flare: 0, rough: 0, every: 13 }), null); m.put('front', F.monstera(add(stalk[stalk.length - 1], dir(ang), -S * .02), ang, S, st, seed), null); }
    if (kind === 'flower') { const [c, S, seed, tilt] = a; m.put('front', F.openMagnolia(c, S, st, seed, tilt), null); }
  }
}
{
  const m = new Mural(120, 60, 19);
  foliage(m, [
    ['banana', [[-58, 34], [-44, 4], [-20, -16], [10, -20]], 15, 3], ['banana', [[62, 34], [52, 4], [34, -14], [16, -17]], 13, 5],
    ['banana', [[-64, 10], [-56, -10], [-40, -23]], 11, 8],
    ['monstera', [[33, 33], [33, 22], [28, 12]], -112, 21, 4], ['monstera', [[-14, 33], [-6, 14], [-4, 6]], -66, 20, 6],
    ['banana', [[-52, 34], [-36, 18], [-12, 16], [10, 25]], 12, 12],
    ['monstera', [[-54, 33], [-51, 25]], -76, 20, 2], ['monstera', [[54, 34], [52, 24]], -104, 20, 5],
  ]);
  add_(m.design('b7-tropical-night-sweep', 'sweeping banana and monstera leaves', 'night'));
}
{
  const m = new Mural(72, 96, 20);
  foliage(m, [
    ['banana', [[-22, 52], [-25, 14], [-13, -20], [11, -39]], 15, 21], ['banana', [[27, 52], [30, 20], [27, -4], [14, -22]], 13, 22],
    ['banana', [[-40, 14], [-33, -12], [-22, -32]], 10, 24],
    ['monstera', [[4, 50], [7, 28], [3, 12]], -98, 25, 7], ['banana', [[12, 52], [4, 36], [-12, 27], [-30, 30]], 11, 25],
    ['monstera', [[25, 50], [24, 42]], -104, 20, 9],
  ]);
  add_(m.design('b7-tropical-garden-rise', 'tall banana and monstera leaves', 'garden'));
}
module.exports = { Mural, flowering, designs, st, PALETTES };
if (require.main === module) fs.writeFileSync(path.join(__dirname, 'candidates.json'), JSON.stringify(designs.map((d, order) => ({ ...d, order }))));
