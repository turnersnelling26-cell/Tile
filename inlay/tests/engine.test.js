// Every design in the newest batch must go through the shop rules cleanly.
// Run: node --test inlay/tests/engine.test.js
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs');
const { compose, MAT, area, at, readDesigns } = require('../tools/load.js');

const batch = fs.readdirSync(at('designs')).filter(d => /^batch-/.test(d)).sort().pop();

// INLAY_SHARD=2/4 tests every fourth design starting at the second, so check.py can run the parts at the same time.
const [part, parts] = (process.env.INLAY_SHARD || '1/1').split('/').map(Number);
assert.ok(part >= 1 && part <= parts, 'INLAY_SHARD must look like 2/4');

for (const [i, d] of readDesigns(at(`designs/${batch}/candidates.json`)).entries()) {
  if (i % parts !== part - 1) continue;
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
