// Batch 1 candidate designs, written in the tile-part format.
const r2 = v => Math.round(v * 100) / 100;
const pp = (r, d) => [r2(r * Math.cos(d * Math.PI / 180)), r2(r * Math.sin(d * Math.PI / 180))];
const D = [];
function add(id, request, canvas, stones, ground, parts, seams) {
  D.push({ id, request, canvas, ground, seams: seams || (canvas.circle ? 'radial' : 'bisect'), stones, parts });
}
const star = (n, ro, ri, rot = 0, cx = 0, cy = 0) => { const p = []; for (let i = 0; i < 2 * n; i++) { const [x, y] = pp(i % 2 ? ri : ro, rot + i * 180 / n); p.push([r2(cx + x), r2(cy + y)]) } return p };
const poly = (n, r, rot = 0, cx = 0, cy = 0) => { const p = []; for (let i = 0; i < n; i++) { const [x, y] = pp(r, rot + i * 360 / n); p.push([r2(cx + x), r2(cy + y)]) } return p };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const arc = (cx, cy, r, a0, a1, n = 6) => { const o = []; for (let i = 0; i <= n; i++)o.push([r2(cx + r * Math.cos((a0 + (a1 - a0) * i / n) * Math.PI / 180)), r2(cy + r * Math.sin((a0 + (a1 - a0) * i / n) * Math.PI / 180))]); return o };
const frame = (w, h, t, s) => [
  { t: 'shape', p: rect(-w / 2, -h / 2, w / 2, -h / 2 + t), s }, { t: 'shape', p: rect(-w / 2, h / 2 - t, w / 2, h / 2), s },
  { t: 'shape', p: rect(-w / 2, -h / 2, -w / 2 + t, h / 2), s }, { t: 'shape', p: rect(w / 2 - t, -h / 2, w / 2, h / 2), s }];

/* 1 Koi pond */
const koi = [
  { t: 'leaf', b: [-4.6, 0], e: [-8, -1.8], w: 1.7, bend: .15, s: 'W' },
  { t: 'leaf', b: [-4.6, 0], e: [-8, 1.8], w: 1.7, bend: -.15, s: 'W' },
  { t: 'leaf', b: [1.4, 1.1], e: [-.6, 3.1], w: 1, bend: .2, s: 'W' },
  { t: 'leaf', b: [1.4, -1.1], e: [-.6, -3.1], w: 1, bend: -.2, s: 'W' },
  { t: 'leaf', b: [-5.2, 0], e: [4.6, 0], w: 3.3, s: 'W' },
  { t: 'blob', c: [3.5, 0], rx: 1.9, ry: 1.55, s: 'W' },
  { t: 'blob', c: [.4, -.6], rx: 1.2, ry: .75, rot: 20, s: 'C' },
  { t: 'blob', c: [-2.3, .5], rx: .95, ry: .55, rot: -10, s: 'C' },
  { t: 'blob', c: [3.3, .25], rx: .75, ry: .95, s: 'C' },
  { t: 'disc', c: [4.5, -.75], r: .2, s: 'N' }, { t: 'disc', c: [4.5, .75], r: .2, s: 'N' }];
add('koi-pond', 'Two koi circling each other in a pond with lily pads and a pink lotus, 30 in round', { circle: 15 },
  { G: 'ocean', W: 'thassos', C: 'coral', N: 'nero', V: 'verde', L: 'sage', B: 'blush', Y: 'giallo', M: 'macaubas' }, 'G', [
  { t: 'rib', p: arc(0, 0, 11.5, 200, 250), w: .3, s: 'M' }, { t: 'rib', p: arc(0, 0, 11.5, 20, 70), w: .3, s: 'M' },
  { t: 'rib', p: arc(0, 0, 9.8, 215, 240), w: .25, s: 'M' }, { t: 'rib', p: arc(0, 0, 9.8, 35, 60), w: .25, s: 'M' },
  { t: 'blob', c: [-9, 8], rx: 2.7, ry: 2.4, s: 'V' }, { t: 'shape', p: [[-9, 8], [-6.1, 6.9], [-6.1, 9.1]], s: 'G' },
  { t: 'blob', c: [9.4, -8.3], rx: 2.2, ry: 2, rot: 20, s: 'L' }, { t: 'shape', p: [[9.4, -8.3], [7.2, -10.2], [6.8, -8.6]], s: 'G' },
  { t: 'flower', c: [-9.8, 8.6], n: 6, r: 1.5, w: 1, rot: -90, s: 'B', inner: 'W', center: 'Y', cr: .35 },
  { t: 'group', at: [0, -5.4], rot: 180, items: koi }, { t: 'group', at: [0, 5.4], items: koi },
  { t: 'ring', c: [0, 0], r0: 14.2, r1: 15, s: 'W' }]);

/* 2 Art deco fan */
add('deco-fan', 'Art deco sunburst fan in gold and black marble with corner fans, 36 x 24 in panel', { rect: [36, 24] },
  { K: 'nero', Y: 'giallo', C: 'calacatta', A: 'onyx' }, 'K', [
  { t: 'group', at: [0, 12], items: [
    { t: 'radial', n: 24, items: [{ t: 'leaf', polar: 1, b: [3.4, 0], e: [16.2, 0], w: 2.1, s: 'Y' }, { t: 'leaf', polar: 1, b: [3.8, 7.5], e: [12.6, 7.5], w: 1.2, s: 'C' }] },
    { t: 'ring', c: [0, 0], r0: 16.7, r1: 17.3, s: 'A' }, { t: 'ring', c: [0, 0], r0: 18.3, r1: 18.7, s: 'C' },
    { t: 'ring', c: [0, 0], r0: 2.4, r1: 3.0, s: 'A' }, { t: 'disc', c: [0, 0], r: 2.0, s: 'Y' }]},
  ...[[-18, -12], [18, -12]].map(([x, y]) => ({ t: 'group', at: [x, y], items: [{ t: 'radial', n: 16, items: [{ t: 'leaf', polar: 1, b: [1.2, 0], e: [6.4, 0], w: 1.1, s: 'C' }] }, { t: 'ring', c: [0, 0], r0: 7, r1: 7.4, s: 'Y' }, { t: 'disc', c: [0, 0], r: 1, s: 'Y' }] })),
  ...frame(36, 24, .6, 'Y')]);

/* 3 Moroccan stars */
const zel = []; for (const x of [-12, 0, 12]) for (const y of [-12, 0, 12]) {
  zel.push({ t: 'shape', p: star(8, 5.6, 4.4, 0, x, y), s: 'B' }, { t: 'shape', p: star(8, 4.6, 3.6, 0, x, y), s: 'W' }, { t: 'shape', p: star(8, 2.9, 2.2, 22.5, x, y), s: 'V' }, { t: 'disc', c: [x, y], r: .8, s: 'Y' })
}
for (const x of [-6, 6]) for (const y of [-6, 6]) zel.push({ t: 'shape', p: star(4, 2.4, .95, 45, x, y), s: 'T' });
add('zellige-stars', 'Moroccan zellige eight-point stars in cobalt, green and white, 24 in square tile', { rect: [24, 24] },
  { W: 'thassos', B: 'sodalite', V: 'verde', Y: 'giallo', T: 'terracotta' }, 'W', zel);

/* 4 Sea turtle */
add('sea-turtle', 'Sea turtle swimming over a sandy border with seaweed and bubbles, 24 in round', { circle: 12 },
  { G: 'macaubas', E: 'emperador', A: 'onyx', L: 'sage', V: 'verde', W: 'thassos', S: 'travertine' }, 'G', [
  { t: 'rib', p: [[-9, 9], [-8.2, 5], [-9.2, 2], [-8.4, -1]], w: [.6, .3], s: 'V' }, { t: 'rib', p: [[-7.2, 10], [-6.6, 7], [-7.4, 4.5]], w: [.5, .3], s: 'V' },
  { t: 'rib', p: [[8.6, 9.4], [7.8, 6.4], [8.8, 3.8]], w: [.55, .3], s: 'V' },
  { t: 'mirror', axis: 'x', items: [{ t: 'leaf', b: [3, -2.4], e: [8.2, -5.8], w: 2.3, bend: -.15, s: 'L' }, { t: 'leaf', b: [2.8, 3.4], e: [5.8, 6.4], w: 1.4, bend: .1, s: 'L' }] },
  { t: 'leaf', b: [0, 5.2], e: [0, 7.2], w: .7, s: 'L' },
  { t: 'blob', c: [0, -6.6], rx: 1.45, ry: 1.85, s: 'L' }, { t: 'disc', c: [-.6, -7.3], r: .2, s: 'E' }, { t: 'disc', c: [.6, -7.3], r: .2, s: 'E' },
  { t: 'blob', c: [0, 0], rx: 4.5, ry: 5.5, s: 'E' },
  { t: 'blob', c: [0, -2.1], rx: 1.35, ry: 1.2, s: 'A' }, { t: 'blob', c: [0, .6], rx: 1.45, ry: 1.3, s: 'A' }, { t: 'blob', c: [0, 3.2], rx: 1.2, ry: 1.1, s: 'A' },
  { t: 'mirror', axis: 'x', items: [{ t: 'blob', c: [2.5, -1.4], rx: .95, ry: 1.25, rot: 10, s: 'A' }, { t: 'blob', c: [2.5, 1.7], rx: .95, ry: 1.25, rot: -10, s: 'A' }] },
  { t: 'disc', c: [5.5, -8.4], r: .45, s: 'W' }, { t: 'disc', c: [6.4, -9.4], r: .3, s: 'W' }, { t: 'disc', c: [4.9, -9.6], r: .25, s: 'W' },
  { t: 'ring', c: [0, 0], r0: 11.1, r1: 12, s: 'S' }]);

/* 5 Nautilus */
add('nautilus', 'Nautilus shell with striped chambers on deep blue, beaded border, 24 in round', { circle: 12 },
  { B: 'sodalite', C: 'crema', T: 'terracotta', E: 'emperador', W: 'thassos', A: 'onyx' }, 'B', [
  { t: 'blob', c: [.6, .2], rx: 7.4, ry: 6.9, s: 'C' },
  ...[0, 1, 2, 3, 4, 5, 6].map(i => { const a = -20 + i * 32; const [x1, y1] = pp(7.1, a), [x2, y2] = pp(3.6, a + 30); return { t: 'rib', p: [[r2(x1 + .6), r2(y1 + .2)], [r2((x1 + x2) / 2 + .9), r2((y1 + y2) / 2 + .4)], [r2(x2 + .6), r2(y2 + .2)]], w: [.9, .35], s: 'T' } }),
  { t: 'rib', p: [[-4.6, 4.8], [-6.3, 1.2], [-5, -3], [-1, -5.2], [3.2, -3.8], { sp: [[1.2, -.6], .25, 560] }], w: [.5, .3], bead: .3, s: 'E' },
  { t: 'blob', c: [-5.7, 2.6], rx: 1.4, ry: 2.6, rot: 20, s: 'E' },
  { t: 'ring', c: [0, 0], r0: 10.9, r1: 12, s: 'A' }, { t: 'radial', n: 28, items: [{ t: 'disc', polar: 1, c: [11.45, 0], r: .25, s: 'W' }] }]);

/* 6 Monstera */
add('monstera', 'Three monstera leaves in two greens on white marble, 24 x 36 in panel', { rect: [24, 36] },
  { W: 'thassos', V: 'verde', L: 'sage', J: 'jade' }, 'W', [
  { t: 'rib', p: [[-1, 18], [-2, 12], [-3.4, 7]], w: .45, s: 'L' }, { t: 'rib', p: [[1, 18], [2.6, 12], [4.2, 6.6]], w: .45, s: 'L' }, { t: 'rib', p: [[0, 18], [.3, 8], [.5, -2]], w: .45, s: 'L' },
  { t: 'leaf', b: [-3.4, 7], e: [-8.4, -6.5], w: 11, bend: .1, lobes: 5, deep: .5, s: 'V', s2: 'L' },
  { t: 'leaf', b: [4.2, 6.6], e: [9.2, -3.4], w: 9.4, bend: -.12, lobes: 4, deep: .5, s: 'L', s2: 'V' },
  { t: 'leaf', b: [.5, -2], e: [.2, -16], w: 7.2, bend: .06, lobes: 4, deep: .45, s: 'V', s2: 'L' },
  { t: 'rib', p: [[-3.4, 7], [-6.4, .4], [-8, -5]], w: .3, s: 'J' }, { t: 'rib', p: [[4.2, 6.6], [7, 1.2], [8.8, -2.8]], w: .3, s: 'J' }, { t: 'rib', p: [[.5, -2], [.3, -9], [.2, -14.6]], w: .3, s: 'J' }]);

/* 7 Hummingbird */
add('hummingbird', 'Hummingbird sipping from coral trumpet flowers on a vine, 30 in round', { circle: 15 },
  { C: 'crema', V: 'verde', O: 'ocean', M: 'macaubas', R: 'coral', N: 'nero', L: 'sage', Y: 'giallo' }, 'C', [
  { t: 'rib', p: [[13, -9], [10, -10.5], [7, -12.4], [3, -12.4], [-1, -10.8]], w: [.5, .3], s: 'L' },
  { t: 'leaf', b: [7.6, -12.2], e: [5.4, -9.4], w: 1.4, bend: .2, s: 'L' }, { t: 'leaf', b: [3.4, -12.4], e: [2.2, -14], w: 1.1, s: 'L' }, { t: 'leaf', b: [10.8, -10.2], e: [12.4, -12.6], w: 1.2, s: 'L' },
  { t: 'leaf', b: [10, -10.4], e: [8.1, -4.6], w: 2.5, bend: .05, lobes: 1, deep: .15, s: 'R', s2: 'Y' }, { t: 'leaf', b: [5.4, -12.2], e: [4.9, -6.8], w: 2.2, lobes: 1, deep: .15, s: 'R', s2: 'Y' },
  { t: 'leaf', b: [-3.6, 2.4], e: [-7.4, 5.4], w: .9, bend: .1, s: 'O' }, { t: 'leaf', b: [-3.6, 2.2], e: [-6.8, 6.4], w: .9, bend: -.1, s: 'M' },
  { t: 'leaf', b: [.6, -1], e: [-3.8, -7.6], w: 2.8, bend: .15, lobes: 3, deep: .2, s: 'O', s2: 'M' },
  { t: 'leaf', b: [2.2, -1.4], e: [-4.4, 3.2], w: 2.6, s: 'V' },
  { t: 'disc', c: [2.6, -1.7], r: 1.3, s: 'V' }, { t: 'blob', c: [2.3, -.5], rx: .95, ry: .65, rot: 20, s: 'R' },
  { t: 'rib', p: [[3.7, -2.3], [7.5, -4.2]], w: .28, s: 'N' }, { t: 'disc', c: [3, -2.1], r: .22, s: 'N' },
  { t: 'leaf', b: [1.2, -1.2], e: [2.4, -7.2], w: 2, bend: -.12, lobes: 2, deep: .2, s: 'M' },
  { t: 'ring', c: [0, 0], r0: 14.1, r1: 15, s: 'V' }]);

/* 8 Interlaced rings */
add('interlaced-rings', 'Six interlaced cobalt rings around a gold flower, double border, 24 in round', { circle: 12 },
  { W: 'thassos', B: 'sodalite', Y: 'giallo', R: 'rosso', G: 'bardiglio' }, 'W', [
  { t: 'radial', n: 6, items: [{ t: 'rib', p: [...arc(4.2, 0, 4.2, 0, 360, 24)], w: .55, s: 'B' }, { t: 'disc', polar: 1, c: [6.6, 30], r: .55, s: 'R' }, { t: 'leaf', polar: 1, b: [2.4, 30], e: [4.6, 30], w: 1, s: 'G' }] },
  { t: 'flower', c: [0, 0], n: 6, r: 1.7, w: 1.1, rot: 0, s: 'Y', center: 'R', cr: .4 },
  { t: 'ring', c: [0, 0], r0: 9.6, r1: 10.1, s: 'B' }, { t: 'ring', c: [0, 0], r0: 11, r1: 12, s: 'B' },
  { t: 'radial', n: 24, items: [{ t: 'disc', polar: 1, c: [10.55, 0], r: .22, s: 'Y' }] }]);

/* 9 Ocean waves */
const wave = [
  { t: 'rib', p: [[-8, 7], [-6.5, 2], [-3.6, -2.2], [.6, -4.2], [4, -3], { sp: [[2.5, -1.2], .35, 320] }], w: [2.6, .7], bead: .5, s: 'O' },
  { t: 'rib', p: [[-6.8, 5.6], [-5.6, 1.8], [-3, -1.8], [.6, -3.4], [3.4, -2.6]], w: .4, s: 'W' },
  { t: 'leaf', b: [3.6, -3.6], e: [5.6, -5], w: .8, bend: .2, s: 'W' }, { t: 'leaf', b: [2.4, -4.2], e: [4, -6], w: .7, bend: .2, s: 'W' }, { t: 'leaf', b: [1.2, -4.4], e: [2, -6.4], w: .6, bend: .2, s: 'W' }];
add('ocean-waves', 'Three curling ocean waves with white foam under a small sun, 36 x 18 in panel', { rect: [36, 18] },
  { S: 'macaubas', O: 'ocean', B: 'sodalite', W: 'thassos', Y: 'giallo', C: 'crema' }, 'S', [
  { t: 'disc', c: [13, -5], r: 2.2, s: 'Y' },
  { t: 'group', at: [10, 3], items: wave }, { t: 'group', at: [-2, 3.4], items: wave }, { t: 'group', at: [-14, 3], items: wave },
  { t: 'shape', smooth: 1, p: [[-19, 6.4], [-9, 5.6], [0, 6.6], [9, 5.8], [19, 6.4], [19, 10], [-19, 10]], s: 'B' },
  ...frame(36, 18, .5, 'C')]);

/* 10 Lotus mandala */
add('lotus-mandala', 'Layered lotus mandala in pinks and white on teal, gold dot border, 30 in round', { circle: 15 },
  { O: 'ocean', R: 'rosa', B: 'blush', C: 'coral', W: 'thassos', Y: 'giallo', A: 'onyx', S: 'sodalite' }, 'O', [
  { t: 'radial', n: 16, items: [{ t: 'leaf', polar: 1, b: [7.6, 0], e: [13.2, 0], w: 2.5, s: 'R', s2: 'B' }] },
  { t: 'radial', n: 16, items: [{ t: 'leaf', polar: 1, b: [5.6, 11.25], e: [11, 11.25], w: 2.4, s: 'C', s2: 'R' }] },
  { t: 'radial', n: 8, items: [{ t: 'leaf', polar: 1, b: [2.6, 0], e: [8.6, 0], w: 2.9, s: 'W', s2: 'B' }] },
  { t: 'flower', c: [0, 0], n: 8, r: 3, w: 1.4, rot: 22.5, s: 'Y', center: 'A', cr: .9 },
  { t: 'ring', c: [0, 0], r0: 14.2, r1: 15, s: 'S' }, { t: 'radial', n: 32, items: [{ t: 'disc', polar: 1, c: [13.75, 0], r: .22, s: 'Y' }] }]);

/* 11 Mountain lake */
add('mountain-lake', 'Sunrise over snowy mountains and a still lake with pines, 30 in round', { circle: 15 },
  { S: 'macaubas', Y: 'giallo', G: 'bardiglio', W: 'thassos', L: 'sage', V: 'verde', B: 'sodalite', E: 'emperador', A: 'onyx' }, 'S', [
  { t: 'disc', c: [0, -2.6], r: 3.1, s: 'Y' },
  { t: 'shape', p: [[-17, 3], [-10, -4.6], [-6.4, -1.4], [-1.2, -7.4], [4, -2.2], [8.2, -5.6], [17, 2], [17, 5], [-17, 5]], s: 'G' },
  { t: 'shape', p: [[-1.2, -7.4], [-2.6, -5.5], [-1.5, -5.9], [-.6, -5.2], [.5, -6.1], [1.1, -5.6]], s: 'W' },
  { t: 'shape', p: [[-10, -4.6], [-11.4, -3.1], [-10.4, -3.4], [-9.6, -2.9], [-8.8, -3.4]], s: 'W' },
  { t: 'shape', p: [[8.2, -5.6], [7, -4.4], [7.9, -4.6], [8.6, -4.1], [9.6, -4.6]], s: 'W' },
  { t: 'shape', smooth: 1, p: [[-17, 6.2], [-8, 1.6], [0, 4.6], [8, 2], [17, 5.6], [17, 8], [-17, 8]], s: 'L' },
  ...[[-9.6, 4.6, 3.6], [-7.6, 4.2, 4.6], [-5.6, 4.8, 3.2], [7, 4.6, 4], [9.2, 4.9, 3.2]].map(([x, y, h]) => ({ t: 'leaf', b: [x, y], e: [x, r2(y - h)], w: r2(h * .42), s: 'V' })),
  { t: 'shape', smooth: 1, p: [[-17, 6.6], [0, 6.0], [17, 6.6], [17, 17], [-17, 17]], s: 'B' },
  { t: 'blob', c: [0, 8.2], rx: 2.2, ry: .32, s: 'Y' }, { t: 'blob', c: [0, 9.6], rx: 1.4, ry: .26, s: 'Y' },
  { t: 'rib', p: [[-7, 10], [-3.4, 10]], w: .26, s: 'S' }, { t: 'rib', p: [[3, 11.6], [7.6, 11.6]], w: .26, s: 'S' }, { t: 'rib', p: [[-3, 12.8], [1.4, 12.8]], w: .26, s: 'S' },
  { t: 'ring', c: [0, 0], r0: 14.1, r1: 15, s: 'E' }]);

/* 12 Agave */
add('agave', 'Agave succulent rosette seen from above in blue-greens on travertine, 24 in round', { circle: 12 },
  { T: 'travertine', L: 'sage', V: 'verde', J: 'jade', R: 'terracotta' }, 'T', [
  { t: 'radial', n: 10, items: [{ t: 'leaf', polar: 1, b: [.8, 0], e: [10.6, 0], w: 2.7, bend: .06, s: 'L', s2: 'V' }] },
  { t: 'radial', n: 10, items: [{ t: 'leaf', polar: 1, b: [.8, 18], e: [7.8, 18], w: 2.3, bend: .06, s: 'V', s2: 'J' }] },
  { t: 'radial', n: 7, items: [{ t: 'leaf', polar: 1, b: [.4, 0], e: [4.4, 0], w: 1.7, s: 'J', s2: 'L' }] },
  { t: 'disc', c: [0, 0], r: .7, s: 'J' }, { t: 'ring', c: [0, 0], r0: 11.2, r1: 12, s: 'R' }]);

/* 13 Art nouveau tulips */
const tul = (x, y, h) => [{ t: 'leaf', b: [x, y], e: [x, r2(y - h)], w: r2(h * .85), lobes: 3, deep: .3, s: 'R', s2: 'K' }];
add('nouveau-tulips', 'Art nouveau tulips with whiplash stems in coral and green, 18 x 36 in panel', { rect: [18, 36] },
  { C: 'crema', V: 'verde', L: 'sage', R: 'coral', K: 'rosso', A: 'onyx' }, 'C', [
  { t: 'rib', p: [[0, 18], [1.2, 11], [-.8, 4], [.6, -4], [0, -9.4]], w: [.55, .4], s: 'V' },
  { t: 'mirror', axis: 'x', items: [
    { t: 'rib', p: [[.8, 18], [3.6, 11], [5.4, 4], [4.8, -1.6]], w: [.5, .35], s: 'V' },
    { t: 'leaf', b: [1, 12], e: [6.4, 6], w: 2, bend: -.25, s: 'L', s2: 'V' },
    { t: 'rib', p: [[2, 16], [6, 12.6], [7.4, 8], { sp: [[6.2, 6.4], .3, 300] }], w: [.35, .25], bead: .3, s: 'A' },
    ...tul(4.8, -1.4, 3.6)] },
  { t: 'leaf', b: [.4, 8], e: [-3.8, 1], w: 1.8, bend: .25, s: 'L', s2: 'V' },
  ...tul(0, -9, 4.2),
  { t: 'rib', p: [[-6.6, -14.6], [-3, -16], [0, -14.4], [3, -16], [6.6, -14.6]], w: .35, s: 'A' },
  ...frame(18, 36, .6, 'A')]);

/* 14 Fleur-de-lis */
add('fleur-de-lis', 'Gold fleur-de-lis on cobalt with a gold border, 18 in round', { circle: 9 },
  { B: 'sodalite', Y: 'giallo', A: 'onyx' }, 'B', [
  { t: 'mirror', axis: 'x', items: [{ t: 'leaf', b: [.4, .4], e: [5.6, -3.6], w: 2.4, bend: -.35, s: 'Y', s2: 'A' }, { t: 'leaf', b: [.3, 2.1], e: [3.4, 5.4], w: 1.2, bend: .25, s: 'Y', s2: 'A' }] },
  { t: 'leaf', b: [0, 1], e: [0, -7.2], w: 3, s: 'Y', s2: 'A' }, { t: 'leaf', b: [0, 1.8], e: [0, 6.2], w: 1.6, s: 'Y', s2: 'A' },
  { t: 'blob', c: [0, 1.4], rx: 3.2, ry: .75, s: 'Y' },
  { t: 'ring', c: [0, 0], r0: 8.2, r1: 9, s: 'Y' }]);

/* 15 Nautical compass */
add('nautical-compass', 'Nautical compass rose with sixteen points in navy, white and gold, 30 in round', { circle: 15 },
  { C: 'crema', O: 'ocean', W: 'thassos', B: 'sodalite', M: 'macaubas', A: 'onyx', Y: 'giallo', R: 'rosso' }, 'C', [
  { t: 'ring', c: [0, 0], r0: 9.6, r1: 10, s: 'O' },
  { t: 'radial', n: 8, items: [{ t: 'leaf', polar: 1, b: [0, 22.5], e: [6.6, 22.5], w: 1.7, s: 'A', s2: 'Y' }] },
  { t: 'radial', n: 4, items: [{ t: 'leaf', polar: 1, b: [0, 45], e: [9.4, 45], w: 2.9, s: 'B', s2: 'M' }] },
  { t: 'radial', n: 4, items: [{ t: 'leaf', polar: 1, b: [0, 0], e: [13, 0], w: 3.7, s: 'O', s2: 'W' }] },
  { t: 'disc', c: [0, 0], r: .9, s: 'R' },
  { t: 'ring', c: [0, 0], r0: 13.8, r1: 15, s: 'O' }, { t: 'radial', n: 32, items: [{ t: 'disc', polar: 1, c: [14.4, 0], r: .2, s: 'W' }] }]);

/* 16 Honeycomb */
const hex = []; const hr = 2.0, sp = 2.25;
for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = r2(i * sp * 1.5), y = r2(j * sp * Math.sqrt(3) + (i % 2 ? sp * Math.sqrt(3) / 2 : 0)); if (Math.abs(x) > 13 || Math.abs(y) > 13) continue; if (y < -x * .7 - 1) continue; hex.push({ t: 'shape', p: poly(6, hr, 0, x, y), s: (i * 7 + j * 3) % 5 === 0 ? 'A' : 'Y' }) }
const bee = [
  { t: 'leaf', b: [0, -.5], e: [-.9, -2.6], w: 1.2, s: 'W' }, { t: 'leaf', b: [.3, -.5], e: [1, -2.3], w: .95, s: 'W' },
  { t: 'blob', c: [0, 0], rx: 1.6, ry: 1, s: 'Y' }, { t: 'rib', p: [[-.4, -.95], [-.4, .95]], w: .36, s: 'N' }, { t: 'rib', p: [[.5, -.9], [.5, .9]], w: .36, s: 'N' },
  { t: 'disc', c: [1.75, 0], r: .62, s: 'N' }];
add('honeycomb-bees', 'Honeycomb in gold and honey onyx with two bees in flight, 24 in square', { rect: [24, 24] },
  { K: 'charcoal', Y: 'giallo', A: 'onyx', W: 'thassos', N: 'nero' }, 'K', [
  ...hex, { t: 'group', at: [-6.2, -7], rot: -20, sc: 1.3, items: bee }, { t: 'group', at: [3, -9.2], rot: 15, sc: 1.1, items: bee },
  ...[[-3.6, -5.4], [-2.4, -4.8], [-1.1, -5], [.2, -5.8], [1.4, -6.9]].map(c => ({ t: 'disc', c, r: .16, s: 'W' }))]);

/* 17 Starfish & shells */
const scal = []; for (const a of [-60, -36, -12, 12, 36, 60]) scal.push({ t: 'leaf', b: [0, 0], e: [r2(5.2 * Math.sin(a * Math.PI / 180)), r2(-5.2 * Math.cos(a * Math.PI / 180))], w: 2.1, s: 'B', s2: 'R' });
add('starfish-shells', 'Coral starfish, a scallop and a spiral shell on sand with a blue border, 24 in round', { circle: 12 },
  { T: 'travertine', C: 'coral', A: 'onyx', B: 'blush', R: 'rosa', W: 'crema', E: 'emperador', M: 'macaubas' }, 'T', [
  { t: 'group', at: [-3.4, -2.6], rot: 10, items: [{ t: 'radial', n: 5, items: [{ t: 'leaf', polar: 1, b: [0, -90], e: [4.8, -90], w: 2.3, s: 'C' }, { t: 'disc', polar: 1, c: [2.2, -90], r: .22, s: 'A' }] }, { t: 'disc', c: [0, 0], r: 1.1, s: 'C' }] },
  { t: 'group', at: [4.2, 3.8], rot: -25, items: [...scal, { t: 'blob', c: [0, .4], rx: 1.3, ry: .6, s: 'R' }] },
  { t: 'group', at: [-4, 5.4], rot: 30, items: [{ t: 'blob', c: [0, 0], rx: 2.4, ry: 1.5, s: 'W' }, { t: 'rib', p: [[-2, .3], [0, -.7], { sp: [[1.2, .1], .2, 420] }], w: [.4, .25], s: 'E' }, { t: 'leaf', b: [-1.8, .2], e: [-4, .8], w: 1, s: 'W' }] },
  { t: 'disc', c: [5.2, -5.4], r: .3, s: 'W' }, { t: 'disc', c: [6.2, -4.6], r: .22, s: 'W' }, { t: 'disc', c: [-7.6, 1.2], r: .26, s: 'W' },
  { t: 'ring', c: [0, 0], r0: 11.1, r1: 12, s: 'M' }]);

/* 18 Pine forest & moon */
const pine = (x, y, h, s) => [0, 1, 2].map(k => ({ t: 'shape', p: [[r2(x), r2(y - h + k * h * .28)], [r2(x - h * (.22 + k * .08)), r2(y - h * .45 + k * h * .28)], [r2(x + h * (.22 + k * .08)), r2(y - h * .45 + k * h * .28)]], s }));
add('pine-moon', 'Crescent moon and stars over a pine forest at night, 30 in round', { circle: 15 },
  { N: 'sodalite', W: 'thassos', Y: 'giallo', O: 'ocean', V: 'verde', K: 'nero', E: 'emperador' }, 'N', [
  { t: 'disc', c: [5, -7], r: 2.7, s: 'W' }, { t: 'disc', c: [6.3, -7.9], r: 2.35, s: 'N' },
  ...[[-8, -8], [-4, -10.6], [-1.6, -6.4], [-10, -3.6], [9.6, -2.6], [1.8, -11.4], [10.4, -7.8]].map(c => ({ t: 'disc', c, r: .22, s: 'Y' })),
  { t: 'shape', smooth: 1, p: [[-17, 3], [-8, -.6], [0, 2.2], [9, -1], [17, 2.4], [17, 17], [-17, 17]], s: 'O' },
  ...pine(-9, 4.4, 6, 'V'), ...pine(-5.4, 3.6, 7.4, 'V'), ...pine(6.4, 3.4, 6.6, 'V'), ...pine(10, 4.4, 5, 'V'),
  { t: 'shape', smooth: 1, p: [[-17, 8], [-6, 6.2], [5, 8], [17, 6.6], [17, 17], [-17, 17]], s: 'K' },
  ...pine(-11.4, 10.6, 7.6, 'K'), ...pine(-1, 9.6, 9.4, 'K'), ...pine(3.6, 10.4, 6.8, 'K'), ...pine(11.6, 9.6, 6, 'K'),
  { t: 'ring', c: [0, 0], r0: 14.2, r1: 15, s: 'E' }]);

/* 19 Butterfly */
add('butterfly', 'Monarch-style butterfly in orange and black with white spots, 24 in round', { circle: 12 },
  { W: 'thassos', K: 'nero', C: 'coral', Y: 'giallo', L: 'sage' }, 'W', [
  { t: 'mirror', axis: 'x', items: [
    { t: 'blob', c: [4.7, -3.6], rx: 4.7, ry: 3.4, rot: -25, s: 'K' }, { t: 'blob', c: [4.3, -3.3], rx: 3.4, ry: 2.3, rot: -25, s: 'C' },
    { t: 'blob', c: [3.7, 3.2], rx: 3.3, ry: 2.8, rot: 30, s: 'K' }, { t: 'blob', c: [3.5, 3], rx: 2.3, ry: 1.9, rot: 30, s: 'Y' },
    ...[[8.2, -6], [8.9, -3.9], [7.4, -7.3], [6, 5.4], [4.2, 6.2]].map(c => ({ t: 'disc', c, r: .26, s: 'W' })),
    { t: 'rib', p: [[.2, -4.4], [1.4, -7], [2.4, -8.4], { sp: [[2.9, -8.7], .1, 240] }], w: .26, bead: .3, s: 'K' }] },
  { t: 'leaf', b: [0, 5.2], e: [0, -4.6], w: 1.2, s: 'K' },
  { t: 'ring', c: [0, 0], r0: 11.2, r1: 12, s: 'L' }]);

/* 20 Peacock fan */
add('peacock-fan', 'Fan of peacock feathers with blue and gold eyes on dark brown, 30 x 20 in panel', { rect: [30, 20] },
  { E: 'emperador', V: 'verde', L: 'sage', O: 'ocean', Y: 'giallo', B: 'sodalite', A: 'onyx' }, 'E', [
  { t: 'group', at: [0, 10.6], items: [{ t: 'radial', n: 16, items: [
    { t: 'leaf', polar: 1, b: [1.2, 0], e: [13.4, 0], w: 2.2, lobes: 6, deep: .25, s: 'V', s2: 'L' },
    { t: 'blob', polar: 1, c: [11.3, 0], rx: 1.7, ry: 1.25, s: 'Y' }, { t: 'blob', polar: 1, c: [11.5, 0], rx: 1.15, ry: .85, s: 'O' }, { t: 'disc', polar: 1, c: [11.7, 0], r: .45, s: 'B' }] },
    { t: 'disc', c: [0, 0], r: 1.4, s: 'A' }] },
  ...frame(30, 20, .5, 'A')]);

/* 21 Lemon slice */
add('lemon-slice', 'Lemon slice with ten segments and seeds, 24 in round', { circle: 12 },
  { W: 'thassos', Y: 'giallo', L: 'lemon', C: 'crema', V: 'verde' }, 'W', [
  { t: 'radial', n: 10, items: [{ t: 'leaf', polar: 1, b: [1.4, 0], e: [9.7, 0], w: 3.0, s: 'L' }, { t: 'leaf', polar: 1, b: [4.4, 7], e: [5.6, 7], w: .55, s: 'C' }] },
  { t: 'ring', c: [0, 0], r0: 10.6, r1: 12, s: 'Y' }]);

/* 22 Dragonfly */
add('dragonfly', 'Dragonfly over reeds with jade wings and a teal body, 24 in round', { circle: 12 },
  { M: 'macaubas', W: 'thassos', J: 'jade', O: 'ocean', Y: 'giallo', V: 'verde', L: 'sage' }, 'M', [
  { t: 'rib', p: [[-9, 11], [-8.4, 5], [-9, -2]], w: [.5, .3], s: 'V' }, { t: 'rib', p: [[-7.4, 11], [-6.6, 6], [-5.8, 2.4]], w: [.45, .28], s: 'L' },
  { t: 'rib', p: [[8.6, 11], [8, 4.6], [8.8, -1.6]], w: [.5, .3], s: 'V' }, { t: 'leaf', b: [-8.9, -2], e: [-9.1, -5], w: .7, s: 'E' },
  { t: 'mirror', axis: 'x', items: [{ t: 'leaf', b: [.3, -1.6], e: [8.8, -4.2], w: 2.5, bend: .05, s: 'W', s2: 'J' }, { t: 'leaf', b: [.3, -.4], e: [7.8, 1.8], w: 2.1, bend: -.05, s: 'J', s2: 'W' }] },
  { t: 'rib', p: [[0, -2.6], [0, 9.2]], w: [1, .42], s: 'O' }, { t: 'disc', c: [0, -3.3], r: .85, s: 'O' },
  { t: 'disc', c: [-.55, -3.7], r: .36, s: 'Y' }, { t: 'disc', c: [.55, -3.7], r: .36, s: 'Y' },
  { t: 'ring', c: [0, 0], r0: 11.2, r1: 12, s: 'V' }], 'radial');
D[D.length - 1].stones.E = 'emperador';

/* 23 Palm beach */
const frond = (bx, by, a, L, s) => ({ t: 'leaf', b: [bx, by], e: [r2(bx + L * Math.cos(a * Math.PI / 180)), r2(by + L * Math.sin(a * Math.PI / 180))], w: 1.6, bend: a > -90 ? .22 : -.22, lobes: 6, deep: .45, s });
add('palm-beach', 'Palm trees on a beach at sunset over the ocean, 30 in round', { circle: 15 },
  { S: 'onyx', C: 'coral', Y: 'giallo', O: 'ocean', T: 'travertine', E: 'emperador', V: 'verde', L: 'sage', R: 'terracotta', W: 'thassos' }, 'S', [
  { t: 'shape', smooth: 1, p: [[-17, -16], [17, -16], [17, -6], [0, -7.4], [-17, -6]], s: 'C' },
  { t: 'disc', c: [3.4, 2.4], r: 3.6, s: 'Y' },
  { t: 'shape', p: [[-17, 2.6], [17, 2.6], [17, 9], [-17, 9]], s: 'O' },
  { t: 'rib', p: [[-1, 4.2], [6.4, 4.2]], w: .26, s: 'Y' }, { t: 'rib', p: [[.4, 5.6], [5.4, 5.6]], w: .26, s: 'Y' },
  { t: 'shape', smooth: 1, p: [[-17, 8], [-6, 6.4], [6, 7.6], [17, 6.6], [17, 17], [-17, 17]], s: 'T' },
  { t: 'rib', p: [[-5.4, 13], [-5.8, 6], [-5, 0], [-2.8, -6]], w: [1.5, .9], s: 'E' },
  ...[-160, -125, -95, -60, -25, 10, 35].map(a => frond(-2.8, -6, a, 5.6, a % 2 ? 'V' : 'L')),
  { t: 'disc', c: [-3.4, -5.2], r: .5, s: 'E' }, { t: 'disc', c: [-2.3, -5.2], r: .5, s: 'E' },
  { t: 'rib', p: [[8.6, 12.4], [9, 7], [8.2, 2.6]], w: [1, .7], s: 'E' },
  ...[-150, -110, -70, -30, 10].map(a => frond(8.2, 2.6, a, 3.6, a % 20 ? 'L' : 'V')),
  { t: 'ring', c: [0, 0], r0: 14.1, r1: 15, s: 'R' }]);

/* 24 Greek key runner */
const gk = []; const bar = (x0, y0, x1, y1, w) => ({ t: 'shape', p: rect(r2(Math.min(x0, x1) - w / 2), r2(Math.min(y0, y1) - w / 2), r2(Math.max(x0, x1) + w / 2), r2(Math.max(y0, y1) + w / 2)), s: 'B' });
for (let x0 = -24; x0 < 24; x0 += 8) {
  const pts = [[x0, 3.4], [x0, -3.4], [x0 + 6.4, -3.4], [x0 + 6.4, 1.8], [x0 + 2.2, 1.8], [x0 + 2.2, -1.2], [x0 + 4.2, -1.2]];
  for (let i = 0; i < pts.length - 1; i++)gk.push(bar(...pts[i], ...pts[i + 1], .8)); gk.push(bar(x0, 3.4, x0 + 8, 3.4, .8))
}
add('greek-key', 'Greek key meander border in cobalt on white, 48 x 12 in runner', { rect: [48, 12] },
  { W: 'thassos', B: 'sodalite', K: 'nero' }, 'W', [...gk, { t: 'shape', p: rect(-24, -6, 24, -5.2), s: 'K' }, { t: 'shape', p: rect(-24, 5.2, 24, 6), s: 'K' }]);

/* 25 Bamboo */
const stalk = (x, top, w) => { const o = [{ t: 'rib', p: [[x, 18], [x, top]], w, s: 'L' }]; for (let y = 15; y > top + 1; y -= 4.2)o.push({ t: 'rib', p: [[r2(x - w / 2 - .1), r2(y)], [r2(x + w / 2 + .1), r2(y)]], w: .32, s: 'V' }); return o };
const bleaf = (x, y, a, L) => ({ t: 'leaf', b: [x, y], e: [r2(x + L * Math.cos(a * Math.PI / 180)), r2(y + L * Math.sin(a * Math.PI / 180))], w: .95, bend: .12, s: 'V' });
add('bamboo', 'Three bamboo stalks with leaf sprays on cream, 18 x 36 in panel', { rect: [18, 36] },
  { C: 'crema', L: 'sage', V: 'verde', A: 'onyx' }, 'C', [
  ...stalk(-4.6, -18, 1.7), ...stalk(.6, -12, 1.5), ...stalk(5.2, -18, 1.8),
  ...[[-4.6, -6, -150, 4.6], [-4.6, -6, -120, 4], [-4.6, -6, 170, 3.6], [.6, -8, -40, 4.4], [.6, -8, -70, 3.8], [.6, -8, 10, 3.4], [5.2, 2, -30, 4.2], [5.2, 2, 0, 3.6], [5.2, 2, -60, 3.4], [-4.6, 7.6, 160, 3.8], [-4.6, 7.6, -170, 3.2]].map(a => bleaf(...a)),
  ...frame(18, 36, .5, 'A')]);

/* 26 Ginkgo */
const gink = [{ t: 'rib', p: [[0, 0], [0, 3.2]], w: .3, s: 'E' }, { t: 'shape', smooth: 1, p: [[0, .3], pp(4, -152), pp(4.7, -122), pp(4.4, -98), pp(3.1, -90), pp(4.4, -82), pp(4.7, -58), pp(4, -28)] }];
const gl = (at, rot, s) => ({ t: 'group', at, rot, items: gink.map(p => p.t === 'shape' ? { ...p, s } : p) });
add('ginkgo', 'Scattered ginkgo leaves in autumn gold and green on white, 24 in round', { circle: 12 },
  { W: 'thassos', Y: 'giallo', A: 'onyx', L: 'sage', E: 'emperador' }, 'W', [
  gl([-3.6, -3.4], -20, 'Y'), gl([4, -5.6], 35, 'A'), gl([5.2, 3.6], 120, 'L'), gl([-4.6, 5], -150, 'A'), gl([.4, 1.8], 70, 'Y'), gl([-8.2, .4], -80, 'L'), gl([.2, -9], 10, 'Y'),
  { t: 'ring', c: [0, 0], r0: 11.3, r1: 12, s: 'A' }]);

/* 27 Sunflower */
const seeds = []; for (let i = 1; i < 70; i++) { const r = Math.sqrt(i) * .44, a = i * 137.5; if (r > 3.6) break; seeds.push({ t: 'disc', polar: 1, c: [r2(r), r2(a % 360)], r: .22, s: 'K' }) }
add('sunflower', 'Sunflower with two rows of petals and a seed spiral on sky blue, 24 in round', { circle: 12 },
  { M: 'macaubas', Y: 'giallo', A: 'onyx', E: 'emperador', K: 'nero', V: 'verde', L: 'sage' }, 'M', [
  { t: 'leaf', b: [2, 7], e: [9, 9.8], w: 3, bend: .1, s: 'V', s2: 'L' }, { t: 'leaf', b: [-2, 7.4], e: [-8.6, 9.6], w: 2.6, bend: -.1, s: 'L', s2: 'V' },
  { t: 'flower', c: [0, 0], n: 18, r: 9.6, w: 1.7, rot: 0, s: 'Y', s2: 'A', inner: 'A', center: 'E', cr: 4 }, ...seeds,
  { t: 'ring', c: [0, 0], r0: 11.3, r1: 12, s: 'E' }]);

/* 28 Rose */
add('rose', 'Open red rose from above with green leaves, 24 in round', { circle: 12 },
  { W: 'thassos', R: 'rosso', C: 'coral', B: 'blush', V: 'verde', L: 'sage' }, 'W', [
  { t: 'radial', n: 3, items: [{ t: 'leaf', polar: 1, b: [8, 60], e: [11.4, 80], w: 2.4, bend: .1, s: 'V', s2: 'L' }] },
  { t: 'radial', n: 6, items: [{ t: 'leaf', polar: 1, b: [1, 0], e: [9.2, 0], w: 6.2, s: 'R', s2: 'C' }] },
  { t: 'radial', n: 6, items: [{ t: 'leaf', polar: 1, b: [1, 30], e: [6.6, 30], w: 4.6, s: 'C', s2: 'R' }] },
  { t: 'radial', n: 5, items: [{ t: 'leaf', polar: 1, b: [.5, 10], e: [4.2, 10], w: 3.2, s: 'R', s2: 'B' }] },
  { t: 'rib', p: [[1.7, 0], { sp: [[0, 0], .2, 560] }], w: .32, s: 'B' },
  { t: 'ring', c: [0, 0], r0: 11.3, r1: 12, s: 'V' }]);

/* 29 Snowflake */
add('snowflake', 'Six-armed snowflake in white and pale blue on cobalt, 24 in round', { circle: 12 },
  { B: 'sodalite', W: 'thassos', M: 'macaubas' }, 'B', [
  { t: 'radial', n: 6, items: [{ t: 'rib', p: [[0, 0], [10, 0]], w: .8, s: 'W' }, { t: 'leaf', b: [9.3, 0], e: [11, 0], w: 1.1, s: 'M' }],
    half: [{ t: 'rib', p: [[3.8, 0], [5.6, 1.8]], w: .5, s: 'W' }, { t: 'rib', p: [[6.6, 0], [8, 1.4]], w: .42, s: 'W' }, { t: 'rib', p: [[2, 0], [2.9, .9]], w: .38, s: 'W' }] },
  { t: 'shape', p: poly(6, 1.8, 30), s: 'M' }, { t: 'disc', c: [0, 0], r: .7, s: 'W' },
  { t: 'ring', c: [0, 0], r0: 11.2, r1: 12, s: 'W' }]);

/* 30 Wheat sheaf */
const ear = (x0, y0, x1, y1) => { const o = [{ t: 'rib', p: [[x0, y0], [x1, y1]], w: .32, s: 'Y' }]; for (let k = 0; k < 5; k++) { const t = .55 + k * .1, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); for (const sg of [-1, 1]) o.push({ t: 'leaf', b: [r2(x), r2(y)], e: [r2(x + dx / l * 1.4 - sg * dy / l * .7), r2(y + dy / l * 1.4 + sg * dx / l * .7)], w: .6, s: 'A' }) } return o };
add('wheat-sheaf', 'Wheat sheaf tied with a red band, gold on deep teal, 18 x 30 in panel', { rect: [18, 30] },
  { O: 'ocean', Y: 'giallo', A: 'onyx', R: 'rosso' }, 'O', [
  ...ear(0, 13, 0, -12),
  { t: 'mirror', axis: 'x', items: [...ear(0, 13, 3.4, -10.6), ...ear(0, 13, 6.2, -7.4)] },
  { t: 'blob', c: [0, 3], rx: 2.2, ry: .6, s: 'R' },
  ...frame(18, 30, .5, 'Y')]);

function used(list, set) { for (const p of list) { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) set.add(p[k]); for (const k of ['items', 'half']) if (p[k]) used(p[k], set) } return set }
for (const d of D) { const u = used(d.parts, new Set([d.ground])); for (const k of Object.keys(d.stones)) if (!u.has(k)) delete d.stones[k]; d.batch = 1 }
module.exports = D;
if (require.main === module) { require('fs').writeFileSync(__dirname + '/candidates.json', JSON.stringify(D)); console.log(D.length, 'designs') }
