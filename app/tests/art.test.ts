// Stone art through the tool an LLM uses: listed for a surface, placed by name, drawn piece by piece, and told what cannot be cut and where.
import test from 'node:test';
import assert from 'node:assert/strict';
import { artList, artReport, library, putArt } from '../server/art.ts';
import { drawingFits, fillOf, shelfOf } from '../src/core/artShelf.ts';
import { CENTER_ART, centerArt, centerFloor } from '../src/core/centerArt.ts';
import { area, bounds } from '../src/core/geometry.ts';
import { isCut, keepCuts, placeInlay, recordCuts } from '../src/core/inlay.ts';
import { readJob, writeJob, type InlayLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const wall = (): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('wall', 'Wall', 'wall', inches(60), inches(84))]; job.layers = [newField('field', 'Field', 'wall', 'sand-matte-12x12', 'grout-grey')]; return job; };
const shower = (): Job => { const job = newJob('s', 'S', 'in'); job.surfaces = buildShower({ ...newShower('in', 2), width: inches(48), depth: inches(36), drain: { type: 'linear', along: 'back', length: inches(48), width: inches(2.5) } }).surfaces; return job; };
/** A dot of 3 in and one of 1/8 in, which no shop can hold. */
const dots = { ground: 'W', stones: { W: 'crema', N: 'nero' }, parts: [{ t: 'disc', c: [0, 0], r: 3, s: 'N' }, { t: 'shape', p: [[6, -5], [6.4, -5], [6.4, -4.4], [6, -4.4]], s: 'N' }] };

test('the list leaves out what the owner rejected and what does not fit, and finds by word', () => {
  const job = wall(), kept = library(), all = artList(job, job.surfaces[0], '', kept);
  assert.ok(kept.length >= 144);
  for (const { design, rating } of kept) { const there = new RegExp(`^- ${design.id}, `, 'm').test(all); assert.equal(there, rating?.verdict !== 'reject' && drawingFits(design, fillOf(job.surfaces[0])), design.id); }
  assert.match(all, /^- twelve-star-court \(Islamic/m);
  assert.doesNotMatch(all, /^- forum-squares/m, 'only for floors');
  const waves = artList(job, null, 'peony', kept); assert.match(waves, /b7-peony-night-drift/); assert.doesNotMatch(waves, /gardenia/);
  // Ratings given in the app count before those in the folder.
  const one = kept.find(k => !k.rating)!; assert.doesNotMatch(artList(job, null, '', library({ [one.batch]: { overall: '', ratings: { [one.design.id]: { verdict: 'reject', reasons: [], note: '' } as never } } })), new RegExp(`^- ${one.design.id},`, 'm'));
  assert.deepEqual(['b7-tropical-night-sweep', 'b5-runner-five-garden', 'b6-camellia-mist-side', 'koi-pond', 'zellige-stars', 'mountain-lake'].map(shelfOf), ['leaves', 'borders', 'flowers', 'animals', 'field', 'sky']);
});

test('a design from the library keeps its proportions, at the size and place asked for', () => {
  const { job, layers: [layer] } = putArt(wall(), { surface: 'wall', design: 'b6-camellia-mist-side', width: inches(45), at: [inches(30), inches(50)] }, library()), l = job.layers.find(x => x.id === layer) as InlayLayer;
  assert.equal(l.scale, 1.25); assert.deepEqual(l.center, [inches(30), inches(50)]); // drawn 36 x 24 in
  assert.equal(job.layers[0].id, 'field', 'the tile behind stays');
  assert.deepEqual(readJob(writeJob(job)).layers, job.layers);
  // In a box of 45 x 24 in the height decides: 36 x 24.
  assert.ok(Math.abs((putArt(wall(), { surface: 'wall', design: 'b6-camellia-mist-side', width: inches(45), height: inches(24) }, library()).job.layers[1] as InlayLayer).scale - 1) < 1e-9);
});

test('a drawing of one’s own is laid, says which piece is too small and where, and is replaced by a better one', () => {
  const first = putArt(wall(), { surface: 'wall', draw: { ...dots, canvas: { rect: [20, 16] } }, at: [inches(30), inches(40)] }, []), said = artReport(first.job, first.layers[0]);
  // By hand: 30 + 6.2 in from the left, and 40 + 4.7 in up, since a drawing counts down.
  assert.match(said, /Very small, under 0\.3 sq in.*\n- P\d+ \(Nero Marquina, .*\) at 36 (3\/16|13\/64|7\/32) in from the left, 44 (11\/16|45\/64|23\/32) in up/, said);
  const better = putArt(first.job, { surface: 'wall', draw: { ...dots, canvas: { rect: [20, 16] }, parts: dots.parts.slice(0, 1) }, at: [inches(30), inches(40)], replace: first.layers[0], longest: inches(24) }, []);
  assert.equal(better.layers[0], first.layers[0]); assert.equal(better.job.layers.length, 2);
  // The ground and one dot: 20 in is under the longest piece allowed, so there is no seam.
  assert.match(artReport(better.job, better.layers[0]), /: 2 pieces/); assert.match(artReport(better.job, better.layers[0]), /Every piece can be cut/);
});

test('without a size a drawing fills the surface, and on a shower floor the part above its drain', () => {
  const floor = shower(), s = floor.surfaces.find(x => x.type === 'floor')!, { job, layers: [layer] } = putArt(floor, { surface: s.id, draw: dots }, []), b = bounds(layoutSurface(job, s.id).layers.find(l => l.layer.id === layer)!.pieces.map(p => p.shape.outer));
  // By hand: 48 x 36 in less 1/8 in all round, and less the drain of 2.5 in at the low side, with half a joint of 1/32 in at the rim.
  const near = (a: number, i: number) => assert.ok(Math.abs(a - inches(i)) < 0.6, `${a / 25.4}, not ${i}`);
  near(b.x0, 0.14); near(b.x1, 47.86); near(b.y0, 2.64);
  const river = putArt(job, { surface: s.id, design: 'river-stones' }, []); assert.equal(river.job.layers.filter(l => l.surface === s.id).length, 1, 'in place of what was there'); assert.match(river.said[0], /Taken off/);
  assert.throws(() => putArt(floor, { surface: s.id, design: 'river-stones', width: 500 }, []), /takes no size/);
});

test('what is wrong is said so that it can be put right', () => {
  const put = (a: object) => () => putArt(wall(), { surface: 'wall', ...a }, library());
  assert.throws(put({}), /either “design”.*or “draw”/);
  assert.throws(put({ design: 'no-such' }), /no design “no-such”/);
  assert.throws(put({ design: 'river-stones' }), /wet floor that falls one way/);
  assert.throws(put({ surface: 'roof', design: 'koi-pond' }), /surfaces are wall/);
  assert.throws(put({ design: 'forum-squares', width: inches(10), height: inches(10) }), /needs at least 30 x 30 in/);
  assert.throws(put({ draw: { ...dots, stones: { W: 'cheese', N: 'nero' } } }), /no stone called cheese.*crema/);
  assert.throws(put({ draw: { ...dots, parts: [{ t: 'disc', c: [0, 0], s: 'N' }] } }), /r/);
  assert.throws(put({ design: 'koi-pond', replace: 'field' }), /not an inlay or mosaic/);
});

test('what was cut beside the screen is handed over and not cut again', () => {
  const { job, layers: [layer] } = putArt(wall(), { surface: 'wall', draw: { ...dots, request: 'handed over' } }, []), l = job.layers.find(x => x.id === layer) as InlayLayer, other = { ...l, scale: 0.93 };
  assert.equal(isCut(other.design, other.scale, other), false);
  const cuts = recordCuts(() => { placeInlay(other); });
  assert.equal(cuts.length, 1); assert.equal(isCut(other.design, other.scale, other), true);
  // The same drawing read again from a file is another object, and known all the same. As it is sent between programs:
  const again = readJob(writeJob({ ...job, layers: [{ ...other, scale: 0.94 }] })).layers[0] as InlayLayer;
  assert.equal(isCut(again.design, again.scale, again), false);
  keepCuts(structuredClone(recordCuts(() => { placeInlay(other); })).map(([k, c]) => [k.replace(/^0\.93/, '0.94'), c]));
  assert.equal(isCut(again.design, again.scale, again), true);
});

test('a design that takes the whole surface takes the place of the tile, and a smaller one lies in it', () => {
  const all = putArt(wall(), { surface: 'wall', design: 'deco-fans' }, []); assert.deepEqual(all.job.layers.map(l => l.type), ['inlay']); assert.match(all.said[0], /Taken off Wall: Field/);
  assert.deepEqual(putArt(wall(), { surface: 'wall', design: 'deco-fans', width: inches(40), height: inches(40) }, []).job.layers.map(l => l.type), ['field', 'inlay']);
});

test('a floor for a drain in the middle is laid on all four slopes, and its rows meet at the valleys', () => {
  for (const [w, d] of [[36, 36], [48, 36], [42, 51], [60, 32]]) {
    const job = newJob('c', 'C', 'in'); job.surfaces = buildShower({ ...newShower('in', 2), width: inches(w), depth: inches(d), drain: { type: 'point', fromLeft: inches(w / 2), fromBack: inches(d / 2), size: inches(4) } }).surfaces;
    const s = job.surfaces.find(x => x.type === 'floor')!, faces = centerFloor(job, s)!; assert.equal(new Set(faces.map(f => f.surface.id)).size, 4);
    for (const rule of CENTER_ART) {
      const put = putArt(job, { surface: s.id, design: rule.id }, []); assert.equal(put.layers.length, 4);
      assert.deepEqual(readJob(writeJob(put.job)).layers, put.job.layers);
      // Where a row ends at a valley, seen from above, a row of the slope beside it ends too.
      const ends = centerArt(rule, faces).map(({ surface, design, center }) => { const f = faces.find(f => f.surface === surface)!.ring, line = (a: number[], b: number[]) => design.parts.flatMap(p => p.t === 'shape' ? p.p : []).map(([x, y]) => [center[0] + x * 25.4, center[1] - y * 25.4]).filter(p => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.05).map(p => Math.round(Math.hypot(p[0] - a[0], p[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]) * 500)); return [line(f[1], f[2]), line(f[0], f[3])].map(l => [...new Set(l)].sort((a, b) => a - b)); });
      ends.forEach(([right], i) => { const left = ends[(i + 1) % 4][1]; assert.ok(right.length >= 7, `${right}`); assert.ok(right.every(n => left.some(m => Math.abs(m - n) <= 1)), `${rule.id} ${w} x ${d}: ${right} and ${left}`); });
      let stone = 0; const long: number[] = [];
      for (const id of put.layers) { const l = put.job.layers.find(x => x.id === id)!, { pieces } = layoutSurface(put.job, l.surface).layers[0]; assert.equal(pieces.filter(p => p.weak || p.thin).length, 0, `${rule.id} ${w} x ${d}: weak`); for (const p of pieces) { stone += area([p.shape]); const b = bounds([p.shape.outer]); long.push(Math.max(b.x1 - b.x0, b.y1 - b.y0)); } }
      const share = stone / (inches(w) * inches(d)); assert.ok(share > 0.89 && share < 0.96, `${rule.id} ${w} x ${d}: ${share}`); assert.ok(Math.max(...long) < inches(5.5));
    }
  }
  assert.throws(() => putArt(wall(), { surface: 'wall', design: 'agate' }, []), /four slopes/);
  const one = shower(); assert.equal(centerFloor(one, one.surfaces.find(x => x.type === 'floor')!), null);
});
