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
const readDesigns = file => JSON.parse(fs.readFileSync(file, 'utf8'));
module.exports = { compose, MAT, SC, area, at, readDesigns };
