// Pictures drawn by rule from a size. Whether they can be cut is in pictureart-*.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { artList, artReport, library, putArt } from '../server/art.ts';
import { MADE_ART, madeArt, madeFits, madeKind, madeShelf, SHELVES } from '../src/core/artShelf.ts';
import { areaOf, type P } from '../src/core/geoArt.ts';
import { MAT } from '../src/core/inlay-engine.js';
import type { InlayDesign } from '../src/core/inlayDesign.ts';
import { PICTURE_ART } from '../src/core/pictureArt.ts';
import { Sheet } from '../src/core/pictureArtSheet.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const shapes = (d: InlayDesign) => d.parts.flatMap(p => p.t === 'shape' ? [{ stone: d.stones[p.s], p: p.p as P[] }] : []);

test('every picture has a name, words, a shelf that is not geometry, and only real stones', () => {
  assert.ok(PICTURE_ART.length >= 8); for (const key of ['id', 'name', 'words'] as const) assert.equal(new Set(MADE_ART.map(a => a[key])).size, MADE_ART.length);
  assert.ok(PICTURE_ART.filter(a => a.suits.includes('floor')).length >= 2);
  for (const shelf of ['water', 'animals', 'sky', 'leaves']) assert.ok(PICTURE_ART.some(a => a.shelf === shelf), shelf);
  for (const a of PICTURE_ART) { assert.match(a.id, /^[a-z]+(-[a-z]+)*$/); assert.ok(madeShelf(a) in SHELVES && madeShelf(a) !== 'geometric'); assert.equal(madeKind(a), 'Picture'); for (const s of shapes(madeArt(a.id, 48, 48))) assert.ok(s.stone in MAT, `${a.id}: ${s.stone}`); }
});
test('no picture has the name of a drawing in the library, or one of the two could not be placed', () => {
  const kept = new Set(library().map(k => k.design.id)); assert.ok(kept.size > 100); assert.deepEqual(MADE_ART.filter(a => kept.has(a.id)).map(a => a.id), []);
});
test('an LLM finds them by word and by surface, and lays one over a whole wall', () => {
  const job = newJob('wall', 'Wall', 'in'); job.surfaces = [newSurface('w', 'Wall', 'wall', inches(48.25), inches(36.25)), newSurface('f', 'Floor', 'floor', inches(60), inches(60))]; job.layers = [newField('field', 'Field', 'w', 'sand-matte-12x12', 'grout-grey')];
  assert.match(artList(job, null, 'birds', []), /heron-reeds \(Animals and birds/); const wall = artList(job, job.surfaces[0], '', []), floor = artList(job, job.surfaces[1], '', []);
  assert.match(wall, /cranes/); assert.doesNotMatch(wall, /heron-reeds/, 'too low for it'); assert.match(floor, /pebble-river/); assert.doesNotMatch(floor, /moonrise/, 'not for a floor');
  const { job: next, layers } = putArt(job, { surface: 'w', design: 'moonrise' }, []); assert.deepEqual(next.layers.filter(l => l.surface === 'w').map(l => [l.id, l.name]), [[layers[0], 'Moonrise']]); assert.match(artReport(next, layers[0]), /Every piece can be cut by these shop rules/);
});
test('a size that is too small is refused in words, and geometry still comes from the same place', () => {
  const heron = PICTURE_ART.find(a => a.id === 'heron-reeds')!;
  assert.throws(() => madeArt('heron-reeds', 48, 30), /Heron in the reeds needs at least 30 x 42 in, and this is 48 x 30 in/); assert.throws(() => madeArt('cranes', NaN, 60), /needs at least/); assert.throws(() => madeArt('nothing', 60, 60), /no geometric design "nothing"/);
  assert.equal(madeFits(heron, [48, 30]), false); assert.equal(madeFits(heron, [36, 80]), true); assert.equal(madeArt('eclipse', 60, 60).id, 'eclipse');
});
test('the board takes a splinter from a piece, splits one at a thin neck, and leaves a round thing its size', () => {
  const g = new Sheet(20, 10); g.piece('crema', [[-10, -5], [10, -5], [10, 5], [-10, 5]]); g.piece('nero', [[0, -4], [8, 3], [-8, 3]].map(([x, y]) => [x, y * 0.02 + 4.8] as P));
  assert.deepEqual(g.cut().map(p => p.s), ['crema']);
  const n = new Sheet(20, 10); n.piece('crema', [[-10, -5], [10, -5], [10, 5], [-10, 5]]); n.piece('nero', [[-8, -3], [-2, -3], [-2, -0.15], [2, -0.15], [2, -3], [8, -3], [8, 3], [2, 3], [2, 0.15], [-2, 0.15], [-2, 3], [-8, 3]]);
  assert.equal(n.cut().filter(p => p.s === 'nero').length, 2);
  const r = new Sheet(20, 10); r.piece('crema', [[-10, -5], [10, -5], [10, 5], [-10, 5]]); r.piece('nero', Array.from({ length: 60 }, (_, i): P => [2 * Math.cos(i / 30 * Math.PI), 2 * Math.sin(i / 30 * Math.PI)]));
  const disc = r.cut().find(p => p.s === 'nero')!; assert.ok(Math.abs(areaOf(disc.p) - 4 * Math.PI) < 0.25, `${areaOf(disc.p)}`); assert.ok(disc.p.every(([x, y]) => Math.abs(Math.hypot(x, y) - 2) < 0.08));
});
