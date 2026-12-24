// Every design in the newest batch must go through the shop rules cleanly.
// Run: node --test inlay/tests/engine.test.js
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm');
const at = p => path.join(__dirname, '..', p);
global.ClipperLib = require(at('engine/clipper-6.4.2.js'));
// The engine files are plain browser scripts that share one scope, so load them that way.
const src = ['engine/materials.js', 'engine/engine.js'].map(p => fs.readFileSync(at(p), 'utf8')).join('\n');
const { compose, MAT } = vm.runInThisContext(
  `(() => { const CL = ClipperLib, SC = 1000, KERF = .035, GI = .03125;\n${src}\nreturn { compose, MAT }; })()`);

const area = p => Math.abs(p.ps.reduce((s, q) => s + ClipperLib.Clipper.Area(q), 0)) / 1e6;
const batch = fs.readdirSync(at('designs')).filter(d => /^batch-/.test(d)).sort().pop();

for (const d of JSON.parse(fs.readFileSync(at(`designs/${batch}/candidates.json`), 'utf8'))) {
  test(`${batch} ${d.id}`, () => {
    for (const s of Object.values(d.stones)) assert.ok(MAT[s], `unknown stone ${s}`);
    const { pieces } = compose(d, .25, 12);
    assert.ok(pieces.length > 1, 'design produced no pieces');
    assert.ok(pieces.every(p => Number.isFinite(area(p)) && area(p) > 0), 'piece with no area');
    const total = pieces.reduce((s, p) => s + area(p), 0);
    const canvas = d.canvas.circle ? Math.PI * d.canvas.circle ** 2 : d.canvas.rect[0] * d.canvas.rect[1];
    // Pieces must fill the canvas apart from the joints, and never exceed it.
    assert.ok(total <= canvas * 1.001 && total > canvas * .85, `pieces cover ${(100 * total / canvas).toFixed(1)}%`);
  });
}
