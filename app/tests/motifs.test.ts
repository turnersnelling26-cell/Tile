// Patterns on the face of tile: our own drawings, which product gets one, and where they lie on a piece (core/motifs.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { area, intersect, poly, rect, type Ring } from '../src/core/geometry.ts';
import { tileLookOf } from '../src/core/looks.ts';
import { averageOf, cellsOf, kindNamed, lightOf, MOTIFS, motifFills, motifOn, motifWords, turnsOf, type MotifKind } from '../src/core/motifs.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';

const catalog = joinCatalog(['daltile', 'marazzi', 'msi'].map(f => readCatalog(JSON.parse(readFileSync(new URL(`../src/catalog/${f}.json`, import.meta.url), 'utf8')))));
const kinds = Object.keys(MOTIFS) as MotifKind[], colors = ['#ffffff', '#204060', '#c06030'], square = { shape: 'rectangle' as const, size: [200, 200] as [number, number] };
const inside = (all: { color: string; shape: { outer: Ring; holes: Ring[] } }[], x: number, y: number) => all.find(a => area(intersect([a.shape], [poly(rect(x - 0.5, y - 0.5, 1, 1))])) > 0.9)?.color ?? 'ground';

test('there are at least ten kinds, and each fills square, long and hexagonal tile without one color over another', () => {
  assert.ok(kinds.length >= 10);
  for (const k of kinds) for (const [shape, w, h] of [['rectangle', 200, 200], ['rectangle', 300, 100], ['hexagon', 200, 200 * Math.sqrt(3) / 2]] as const) {
    const { cells, shares } = cellsOf(k, shape, w, h), all = shape === 'hexagon' ? 3 * Math.sqrt(3) / 2 * (w / 2) ** 2 : w * h, sum = cells.reduce((t, c) => t + area([c.shape]), 0);
    assert.ok(cells.length && sum < all * 1.001, `${k} on ${shape}`); assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 1) < 1e-6);
    cells.forEach((a, i) => cells.slice(i + 1).forEach(b => assert.ok(area(intersect([a.shape], [b.shape])) < 0.5, `${k} on ${shape}: two of its shapes overlap`)));
  }
});
test('a turn moves the pattern counterclockwise, and only turns that fit the tile are offered', () => {
  const whole = rect(1000, 500, 200, 200), m = { ...square, motif: { kind: 'quarter', colors } }, at = (turn: number) => { const all = motifOn(m, { whole, shape: poly(whole), cut: false, turn })!; return [[1010, 510], [1190, 510], [1190, 690], [1010, 690]].map(([x, y]) => inside(all, x, y) !== 'ground'); };
  // The quarter circle is as wide as the tile, so only the corner across from its middle stays bare.
  assert.deepEqual([0, 90, 180, 270].map(t => at(t).indexOf(false)), [2, 3, 0, 1]); assert.ok([0, 90, 180, 270].every(t => at(t).filter(x => !x).length === 1));
  assert.deepEqual(turnsOf(square), [0, 90, 180, 270]); assert.deepEqual(turnsOf({ shape: 'rectangle', size: [300, 100] }), [0, 180]); assert.equal(turnsOf({ shape: 'hexagon', size: [200, 200] }).length, 6);
  const half = motifOn({ ...square, motif: { kind: 'half', colors } }, { whole, shape: poly(whole), cut: false })!; assert.equal(inside(half, 1180, 520), colors[1]); assert.equal(inside(half, 1020, 680), 'ground');
});
test('a cut tile shows the part of the pattern that is left, and a long tile standing up has its pattern along its length', () => {
  const whole = rect(0, 0, 200, 200), part = rect(100, 0, 100, 200), m = { ...square, motif: { kind: 'circle', colors } }, full = motifOn(m, { whole, shape: poly(whole), cut: false })!, cut = motifOn(m, { whole, shape: poly(part), cut: true })!;
  assert.ok(Math.abs(area(cut.map(c => c.shape)) - area(full.map(c => c.shape)) / 2) < 5); for (const c of cut) assert.ok(c.shape.outer.every(([x]) => x > 99.9));
  const long = { shape: 'rectangle' as const, motif: { kind: 'stripes', colors } }, up = rect(0, 0, 100, 300), stripes = motifOn(long, { whole: up, shape: poly(up), cut: false })!;
  for (const s of stripes) { const ys = s.shape.outer.map(p => p[1]); assert.ok(Math.max(...ys) - Math.min(...ys) > 299); }
  assert.equal(motifFills(m, [{ whole, shape: poly(whole) }])![0][0], colors[0]); assert.equal(motifFills({ shape: 'rectangle' }, [{ whole, shape: poly(whole) }]), null);
});
test('patterned products get a motif of the kind their name says, said to be ours, and the word leads to the same kind each time', () => {
  const items = catalog.products.filter(p => p.kind === 'tile').flatMap(p => p.items.map(i => ({ p, i, look: tileLookOf(p, i)! }))), drawn = items.filter(x => x.look.motif);
  assert.ok(drawn.length >= 130 && new Set(drawn.map(x => x.look.motif!.kind)).size >= 10, `${drawn.length}`);
  for (const { p, i, look } of drawn) { assert.ok(look.standIn && look.from.some(f => /our own drawing.*not its maker’s/.test(f.gave)), i.name); const m = asMaterial(catalog, p, i, 'x'); assert.deepEqual(m.motif, look.motif); assert.equal(m.color, averageOf(m.motif!, m)); assert.match(motifWords(m), /same however|ways to lie/); }
  const of = (id: string, name: string) => drawn.find(x => x.p.id === id && x.i.name.startsWith(name))!.look.motif!;
  assert.equal(of('daltile-stencil-half-moon-matte', 'Berry').kind, 'half-moon'); assert.equal(of('marazzi-scenario-crescent-matte', 'Nero').kind, 'crescent'); assert.equal(of('daltile-bee-hive-medley-sun-green-blue-matte-hexagon', 'Sun').kind, 'sun');
  assert.ok(lightOf(of('marazzi-scenario-triangle-matte', 'Nero').colors[1]) < 25); assert.equal(kindNamed('Aziza')?.kind, undefined);
  // Tile without a pattern stays as it was.
  for (const id of ['marazzi-scenario-matte', 'daltile-stencil-matte', 'marazzi-d-segni-matte']) for (const x of items.filter(x => x.p.id === id)) assert.equal(x.look.motif, undefined, x.i.name);
});
