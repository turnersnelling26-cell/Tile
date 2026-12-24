// Line-first flower library: every flower starts as one silhouette, then deliberate cut lines divide it.
// Pieces never overlap, so every joint is a line that was designed.
const CL = require('/home/claude/vendor/package/clipper.js');
const SC = 1000, r2 = v => Math.round(v * 100) / 100, D2R = Math.PI / 180;
const toP = pts => { const p = pts.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) })); if (!CL.Clipper.Orientation(p)) p.reverse(); return p };
const fromP = p => p.map(q => [r2(q.X / SC), r2(q.Y / SC)]);
function op(type, a, b) { const c = new CL.Clipper(); c.AddPaths(a, CL.PolyType.ptSubject, true); if (b && b.length) c.AddPaths(b, CL.PolyType.ptClip, true); const t = new CL.PolyTree(); c.Execute(type, t, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero); return CL.JS.PolyTreeToExPolygons(t) }
const inter = (a, b) => op(CL.ClipType.ctIntersection, a, b), diff = (a, b) => op(CL.ClipType.ctDifference, a, b);
const area = e => Math.abs(CL.Clipper.Area(e.outer)) / (SC * SC) - e.holes.reduce((s, h) => s + Math.abs(CL.Clipper.Area(h)), 0) / (SC * SC);
// a piece in the part format: a shape, with holes cut by later pieces if needed
const piece = (e, s) => ({ t: 'shape', p: fromP(CL.JS.Lighten([e.outer], 8)[0]), s, ...(e.holes.length ? { holes: e.holes.map(h => fromP(h)) } : {}) });
const polar = (c, r, a) => [c[0] + r * Math.cos(a * D2R), c[1] + r * Math.sin(a * D2R)];

// silhouette of an n-lobed flower. shape 'round' = rounded lobes, 'point' = pointed petal tip placed at fraction pk of the lobe (pinwheel when pk != .5)
function silhouette(c, R, n, rot, { depth = .35, shape = 'round', pk = .5, sh = .7, fall = 0, N = 480 } = {}) {
  const pts = []; for (let i = 0; i < N; i++) {
    const a = i * 360 / N, f = ((((a - rot) * n / 360) % 1) + 1) % 1; let g;
    if (shape === 'round') g = Math.pow(Math.sin(Math.PI * f), sh);
    else g = f < pk ? Math.pow(Math.sin(.4 * Math.PI * f / pk) / Math.sin(.4 * Math.PI), sh) : (fall ? 1 - Math.pow((f - pk) / (1 - pk), fall) : Math.pow(1 - (f - pk) / (1 - pk), .75)); // finite slopes on both sides of pk = a pointed tip
    pts.push(polar(c, R * (1 - depth + depth * g), a));
  } return toP(pts);
}
// region between two cut curves; each cut leaves the center as a spiral and lands exactly on its notch (angle a at radius rn)
function cutCurve(c, a, rn, twist, Rout) { const o = []; for (let k = 0; k <= 24; k++) { const r = rn * k / 24; o.push(polar(c, r, a - twist * Math.pow(Math.max(0, 1 - k / 24), 1.4))) } o.push(polar(c, Rout, a)); return o }
function wedge(c, a0, a1, rn, twist, Rout) {
  const A = cutCurve(c, a0, rn, twist, Rout), B = cutCurve(c, a1, rn, twist, Rout).reverse(), arc = [];
  for (let k = 1; k < 16; k++) arc.push(polar(c, Rout, a0 + (a1 - a0) * k / 16));
  return toP([...A, ...arc, ...B]);
}
const disc = (c, r) => { const p = []; for (let i = 0; i < 64; i++) p.push(polar(c, r, i * 360 / 64)); return toP(p) };
const exs = es => es.flatMap(e => [e.outer, ...e.holes]);
// divide a ring (silhouette minus inner) into n petals with spiral cuts at the notches
function petals(ring, c, n, rot, rn, twist, Rout, s, out) { for (let i = 0; i < n; i++) { const a0 = rot + i * 360 / n; inter(exs(ring), [wedge(c, a0, a0 + 360 / n, rn, twist, Rout)]).forEach(e => { if (area(e) > .3) out.push(piece(e, s)) }) } }

// 1. Rosette (Mughal): one silhouette piece and a center
function rosette(c, R, rot, st, n = 7) {
  const sil = silhouette(c, R, n, rot, { depth: .42, sh: .7 }), cen = disc(c, R * .22);
  return [...diff([sil], [cen]).map(e => piece(e, st.f1)), piece({ outer: cen, holes: [] }, st.fc)];
}
// 2. Five-petal (Florentine, stoneCIRCLE floor): rounded petals, cuts curve gently into each notch
function fivePetal(c, R, rot, st, n = 5) {
  const dep = .48, sil = silhouette(c, R, n, rot, { depth: dep, sh: .55 }), cen = disc(c, R * .2), out = [];
  petals(diff([sil], [cen]), c, n, rot, R * (1 - dep), 14, R * 1.5, st.f1, out);
  return [...out, piece({ outer: cen, holes: [] }, st.fc)];
}
// 3. Gardenia (pinwheel): 5 pointed outer petals + 5 offset inner petals, spiral cuts, small center. dir = +1/-1 spin
function gardenia(c, R, rot, st, n = 5, dir = 1) {
  // shallow notches (no divots): outer petals meet high on the flower, inner ring fills down to a rounded valley
  const pk = dir > 0 ? .7 : .3, tw = 40 * dir, out = [];
  const outer = silhouette(c, R, n, rot, { depth: .3, shape: 'point', pk, sh: .75, fall: 1.05 }), Ri = R * .64;
  const inner = silhouette(c, Ri, n, rot + 180 / n, { depth: .32, shape: 'point', pk, sh: .8, fall: 1.1 }), cen = disc(c, R * .17);
  petals(diff([outer], [inner]), c, n, rot, R * .7, tw, R * 1.5, st.f1, out);
  petals(diff([inner], [cen]), c, n, rot + 180 / n, Ri * .68, tw, R * 1.5, st.f3 || st.f1, out);
  return [...out, piece({ outer: cen, holes: [] }, st.fc)];
}
// 4. Camellia: two scalloped rings of rounded petals, plain center
function camellia(c, R, rot, st, n = 7) {
  const out = [], Ri = R * .62;
  const outer = silhouette(c, R, n, rot, { depth: .2, sh: .45 }), inner = silhouette(c, Ri, n - 2, rot + 18, { depth: .24, sh: .45 }), cen = disc(c, R * .24);
  petals(diff([outer], [inner]), c, n, rot, R * .8, 12, R * 1.5, st.f1, out);
  petals(diff([inner], [cen]), c, n - 2, rot + 18, Ri * .76, 12, R * 1.5, st.f3 || st.f1, out);
  return [...out, piece({ outer: cen, holes: [] }, st.fc)];
}
// 5. Side-view bud: a pointed petal held in a calyx with two sepal points (calyx in the vine/leaf stone)
function bud(c, len, ang, st) {
  const u = [Math.cos(ang * D2R), Math.sin(ang * D2R)], q = [-u[1], u[0]], at = ([s, t]) => [c[0] + u[0] * s * len + q[0] * t * len, c[1] + u[1] * s * len + q[1] * t * len];
  const petal = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; petal.push([.2 + .8 * t, .25 * Math.pow(Math.sin(Math.PI * (.08 + .92 * t)), .7) * (1 - .5 * t)]) }
  for (let i = 40; i >= 0; i--) { const t = i / 40; petal.push([.2 + .8 * t, -.25 * Math.pow(Math.sin(Math.PI * (.08 + .92 * t)), .7) * (1 - .5 * t)]) }
  const cup = [[0, .08], [.15, .2], [.32, .3], [.52, .34], [.66, .33], [.5, .16], [.36, 0], [.5, -.16], [.66, -.33], [.52, -.34], [.32, -.3], [.15, -.2], [0, -.08]];
  const P = toP(petal.map(at)), C = toP(cup.map(at));
  return [...diff([C], [P]).filter(e => area(e) > .1).map(e => piece(e, st.v || st.l1)), piece({ outer: P, holes: [] }, st.f1)];
}
// 5b. Closed bud: a pointed teardrop split by one S-curve into two furled petals (nothing wraps it)
function bud2(base, len, ang, st) {
  const u = [Math.cos(ang * D2R), Math.sin(ang * D2R)], q = [-u[1], u[0]], at = (x, y) => [base[0] + u[0] * x * len + q[0] * y * len, base[1] + u[1] * x * len + q[1] * y * len];
  const h = t => .3 * Math.pow(Math.sin(Math.PI * Math.pow(t, .62)), .85) * (1 - .25 * t), sk = t => .06 * Math.sin(Math.PI * t) ; // slight lean
  const outline = []; for (let i = 0; i <= 40; i++) { const t = i / 40; outline.push(at(t, sk(t) + h(t))) } for (let i = 39; i > 0; i--) { const t = i / 40; outline.push(at(t, sk(t) - h(t))) }
  const cutL = []; for (let i = 0; i <= 30; i++) { const t = i / 30; cutL.push(at(-.1 + 1.2 * t, sk(t) + .1 * Math.sin(Math.PI * 1.6 * t) - .05)) }
  const half = toP([...cutL, at(1.2, .8), at(-.2, .8)]), O = toP(outline);
  return [...inter([O], [half]).filter(e => area(e) > .12).map(e => piece(e, st.f1)), ...diff([O], [half]).filter(e => area(e) > .12).map(e => piece(e, st.f3 || st.f1))];
}
// 6. Leaf: one almond piece, slightly asymmetric and bent (single stone, grain along the leaf)
function leaf(b, ang, len, w, bend, s) {
  const u = [Math.cos(ang * D2R), Math.sin(ang * D2R)], q = [-u[1], u[0]], P = [];
  const side = (t, sg) => { const x = t * len, y = bend * len * Math.sin(Math.PI * t) + sg * w / 2 * Math.pow(Math.sin(Math.PI * Math.pow(t, sg > 0 ? .85 : .7)), sg > 0 ? 1 : 1.2); return [b[0] + u[0] * x + q[0] * y, b[1] + u[1] * x + q[1] * y] };
  for (let i = 0; i <= 40; i++) P.push(side(i / 40, 1)); for (let i = 39; i > 0; i--) P.push(side(i / 40, -1));
  return { t: 'shape', p: fromP(toP(P)), s };
}
module.exports = { rosette, fivePetal, gardenia, camellia, bud, bud2, leaf, silhouette, disc, toP, fromP, inter, diff, area };
