// Every design in the two newest batches must go through the shop rules cleanly.
// Run: node --test inlay/tests/engine.test.js
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs');
const { compose, MAT, SC, area, narrow, hasSpur, at, readDesigns } = require('../tools/load.js');

const batches = fs.readdirSync(at('designs')).filter(d => /^batch-/.test(d)).sort().slice(-2);
const designs = batches.flatMap(b => readDesigns(at(`designs/${b}/candidates.json`)));

// INLAY_SHARD=2/4 tests every fourth design starting at the second, so check.py can run the parts at the same time.
const [part, parts] = (process.env.INLAY_SHARD || '1/1').split('/').map(Number);
assert.ok(part >= 1 && part <= parts, 'INLAY_SHARD must look like 2/4');

for (const [i, d] of designs.entries()) {
  if (i % parts !== part - 1) continue;
  test(`batch ${d.batch} ${d.id}`, () => {
    for (const s of Object.values(d.stones)) assert.ok(MAT[s], `unknown stone ${s}`);
    const { pieces, gaps } = compose(d, .25, 12);
    assert.ok(pieces.length > 1, 'design produced no pieces');
    assert.ok(pieces.every(p => Number.isFinite(area(p)) && area(p) > 0), 'piece with no area');
    // Before slivers were shared out, half the pieces of some designs had a spur, the worst of them .4 sq in.
    const spurs = pieces.filter(p => hasSpur(p, .25));
    assert.deepEqual(spurs.map(p => p.id), [], 'pieces with a thin spur');
    assert.ok(gaps.every(g => area({ ps: [g] }) < .1), 'a big spot is left without stone');
    // Murals of batch 7 are drawn so that the shop rules leave no crumbs. A seam may cut off a corner of the ground.
    if (d.seams === 'clear') assert.deepEqual(pieces.filter(p => area(p) < .4).map(p => [p.id, p.s, area(p)]), [], 'crumbs');
    const total = pieces.reduce((s, p) => s + area(p), 0);
    const canvas = d.canvas.circle ? Math.PI * d.canvas.circle ** 2 : d.canvas.rect[0] * d.canvas.rect[1];
    // Pieces must fill the canvas apart from the joints, and never exceed it.
    assert.ok(total <= canvas * 1.001 && total > canvas * .85, `pieces cover ${(100 * total / canvas).toFixed(1)}%`);
  });
}

if (part === 1) {
  test('a wedge between two parts is filled only as far as no thin tongue is left', () => {
    // A 2 in disc lies on a 1 in band. Between them the ground runs out to nothing on both sides. Where the opening is narrower than
    // a piece may be, stone of the disc or the band takes it.
    const d = { id: 'wedge', canvas: { rect: [8, 6] }, ground: 'G', parts: [{ t: 'shape', p: [[-5, 0], [5, 0], [5, 1], [-5, 1]], s: 'B' }, { t: 'disc', c: [0, -1], r: 1, s: 'D' }] };
    const { pieces, gaps } = compose(d, .25, 12), of = s => pieces.filter(p => p.s === s);
    assert.deepEqual(['G', 'B', 'D'].map(s => of(s).length), [2, 1, 1]);
    for (const p of pieces) assert.deepEqual(narrow(p, .225).filter(a => a > .0005), [], `${p.s} has a thin part`);
    // The disc is 1 in high at the middle and the opening under it is 1 - sqrt(1 - x^2) high, .28 in at x = .69: up to there the ground is filled.
    const near = of('G').flatMap(p => p.ps.flat()).filter(q => q.Y < 0 && q.Y > -.1 * SC).map(q => Math.abs(q.X / SC));
    assert.ok(Math.min(...near) > .55 && Math.min(...near) < .8, `the ground starts at ${Math.min(...near)}`);
    // Little is left for grout, and what the disc and the band gained is what the ground lost.
    assert.ok(gaps.reduce((s, g) => s + area({ ps: [g] }), 0) < .03);
    const joints = 2 * (8 + 6) * .03125 / 2 + 2 * 8 * .03125 + Math.PI * 2 * .03125;
    assert.ok(Math.abs(pieces.reduce((s, p) => s + area(p), 0) + joints - 48) < .1);
  });

  test('a small motif as wide as the shop allows is kept', () => {
    // It once vanished: nothing is left of it when half its width is taken off all round.
    const d = { id: 'bud', canvas: { rect: [6, 6] }, ground: 'G', parts: [{ t: 'disc', c: [0, 0], r: .15, s: 'D' }, { t: 'rib', p: [[-2, 1], [2, 1]], w: .3, s: 'R' }] };
    const { pieces } = compose(d, .25, 12);
    assert.deepEqual(pieces.map(p => p.s).sort(), ['D', 'G', 'R']);
  });
}

if (part === 1) {
  test('a ribbon or dot drawn too thin is widened to the least width, not lost', () => {
    const d = { id: 'thin', canvas: { rect: [10, 6] }, ground: 'G', parts: [
      { t: 'rib', p: [[-4, -1], [0, -1.3], [4, -1]], w: [.05, .05], s: 'R' }, { t: 'disc', c: [0, 1], r: .05, s: 'D' }] };
    const { pieces } = compose(d, .25, 12), of = s => pieces.filter(p => p.s === s);
    assert.ok(of('R').length >= 1, 'the ribbon is there');
    assert.equal(of('D').length, 1);
    // The ribbon is 8.07 in long and .25 in wide after its joints; a dot .25 in across has .049 sq in.
    const ribbon = of('R').reduce((s, p) => s + area(p), 0);
    assert.ok(ribbon > .9 * 8.07 * .25 && ribbon < 1.1 * 8.07 * .25, `the ribbon has ${ribbon.toFixed(2)} sq in`);
    assert.ok(Math.abs(area(of('D')[0]) - .049) < .006, `the dot has ${area(of('D')[0]).toFixed(3)} sq in`);
  });
}
