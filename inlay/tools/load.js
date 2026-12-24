// Loads the inlay engine for Node. Its files are plain browser scripts that share one scope, so they run together here.
const fs = require('fs'), path = require('path'), vm = require('vm');
const at = p => path.join(__dirname, '..', p);
global.ClipperLib = require(at('engine/clipper-6.4.2.js'));
const src = ['engine/materials.js', 'engine/engine.js'].map(p => fs.readFileSync(at(p), 'utf8')).join('\n');
const SC = 1000; // engine units per inch
const { compose, MAT } = vm.runInThisContext(
  `(() => { const CL = ClipperLib, SC = ${SC}, KERF = .035, GI = .03125;\n${src}\nreturn { compose, MAT }; })()`);
/** Area of a piece in square inches. */
const area = p => Math.abs(p.ps.reduce((s, q) => s + ClipperLib.Clipper.Area(q), 0)) / SC ** 2;
const paths = (type, a, b = []) => {
  const c = new ClipperLib.Clipper(), tree = new ClipperLib.PolyTree(), fill = ClipperLib.PolyFillType.pftNonZero;
  c.AddPaths(a, ClipperLib.PolyType.ptSubject, true);
  if (b.length) c.AddPaths(b, ClipperLib.PolyType.ptClip, true);
  c.Execute(type, tree, fill, fill);
  return ClipperLib.JS.PolyTreeToExPolygons(tree).map(e => [e.outer, ...e.holes]);
};
const offset = (ps, d) => {
  const co = new ClipperLib.ClipperOffset(4, 2.5), out = new ClipperLib.Paths();
  co.AddPaths(ps, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
  co.Execute(out, d * SC);
  return out;
};
const tidy = p => { const c = ClipperLib.Clipper.CleanPolygon(p, 3); return ClipperLib.Clipper.Area(c) / ClipperLib.Clipper.Area(p) > .9 ? c : p; };
/** The parts of a piece narrower than `width` inches, such as spurs, in square inches. Shrinks it, takes out the tiny edges that
 *  leaves, and grows it back a hair further, so rounding does not count. A strip no wider than that hair is rounding too. */
const narrow = (p, width) => paths(ClipperLib.ClipType.ctDifference, p.ps,
  offset(offset(p.ps, -width / 2).map(tidy), width / 2 + .002)).filter(ps => offset(ps, -.002).length).map(ps => area({ ps }));
/** A spur that would snap when cut: over .0031 sq in (2 mm²) narrower than nine tenths of the shop's limit, as in the app. */
const hasSpur = (p, minW) => narrow(p, minW * .9).some(a => a > .0031);
const readDesigns = file => JSON.parse(fs.readFileSync(file, 'utf8'));
module.exports = { compose, MAT, SC, area, narrow, hasSpur, at, readDesigns };
