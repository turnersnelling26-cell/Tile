// Cuts at the edges of field tile, and starts chosen by them, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { narrowPieces } from '../src/core/checks.ts';
import { alsoOn } from '../src/core/courses.ts';
import { bounds, rect } from '../src/core/geometry.ts';
import { newId, readJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { cutToArea, layoutSurface, type LayerPieces } from '../src/core/layout.ts';
import { balanceOf, canRunOn, cutAt, cutsLine, cutWords, edgeCuts, pulled, repeatOf, roomBox, runOn, startBeside, startFor, startForCut, toMeet, type EdgeCut, type End } from '../src/core/place.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { formatCut, inches } from '../src/core/units.ts';

/** A wall of 1000 x 700 with tile of 198 x 98, joints of 2 and an edge gap of 5: an area of 990 x 690 from 5, 5. */
function wall(more: Partial<FieldLayer> = {}): Job {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  job.surfaces = [newSurface('w', 'Wall', 'wall', 1000, 700)];
  job.layers = [{ ...newField('f', 'Field', 'w', 't'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 5, origin: [105, 5], ...more }];
  return job;
}
const measured = (job: Job, id = 'w') => { const { layer, room, pieces } = layoutSurface(job, id).layers[0]; return edgeCuts(job, layer as FieldLayer, room, pieces); };
const by = (job: Job, id = 'w') => Object.fromEntries(measured(job, id).filter(c => !c.opening).map(c => [c.end, c.full ? 'full' : c.sizes.map(s => Math.round(s * 10) / 10)]));
const box = { x0: 5, y0: 5, x1: 995, y1: 695 }, ends = ['left', 'right', 'bottom', 'top'] as End[];

test('the cut at each edge is the size that is left there', () => {
  // Across: a joint from 103 to 105, so 98 is left; the last tile starts at 905 and 90 of it fits. Up: seven rows from 5, the last from 605 with 90.
  assert.deepEqual(by(wall()), { left: [98], right: [90], bottom: 'full', top: [90] });
  const job = wall(), r = repeatOf(job, job.layers[0] as FieldLayer)!;
  assert.deepEqual(ends.map(e => cutAt(r, box, e)).map(n => Math.round(n * 1000) / 1000), [98, 90, 98, 90]);
});

test('what is worked out for a row agrees with what is laid, whichever way the tile is turned', () => {
  for (const rotationDeg of [0, 90, 180, 270, -90]) for (const origin of [[17, 33], [-250, 611], [640, -90]] as [number, number][]) {
    const job = wall({ rotationDeg, origin }), r = repeatOf(job, job.layers[0] as FieldLayer)!;
    for (const c of measured(job)) assert.ok(Math.abs(c.sizes[0] - cutAt(r, box, c.end)) < 0.01, `${rotationDeg} ${origin} ${c.end}: ${c.sizes} is not ${cutAt(r, box, c.end)}`);
  }
});

test('rows in running bond show both sizes, and an edge out of square a range', () => {
  const half = wall({ pattern: { type: 'running-bond', offset: 0.5 } }), left = measured(half).find(c => c.end === 'left')!;
  // The other rows start 100 further: their joint falls at 3 to 5, so they begin with a whole tile.
  assert.deepEqual(left.sizes.map(Math.round).sort((a, b) => a - b), [98, 198]); assert.equal(left.full, false);
  assert.match(cutWords(left, 'mm'), /^(98, 198|198, 98) mm$/);
  const out = wall(); out.surfaces[0].outline = [[0, 0], [1000, 0], [970, 700], [0, 700]];
  const right = measured(out).find(c => c.end === 'right')!;
  assert.ok(right.sizes.length > 3); assert.match(cutWords(right, 'mm'), /^\d+ to \d+ mm$/);
  // Herringbone and tile on the diagonal have many sizes along an edge; pebbles have none, as they are left out or turned.
  for (const l of [{ pattern: { type: 'herringbone' as const } }, { rotationDeg: 45 }]) assert.equal(measured(wall(l)).length, 4);
  { const job = wall(), { layer, room, pieces } = layoutSurface(job, 'w').layers[0]; assert.deepEqual(edgeCuts(job, { ...layer as FieldLayer, pattern: { type: 'pebble' } }, room, pieces), []); }
});

test('a small cut is marked, and an opening beside the edge does not hide the real one', () => {
  const job = wall({ origin: [15, 5] }); job.rules = { ...job.rules, minPiece: 40 };
  const left = () => measured(job).find(c => c.end === 'left')!;
  assert.deepEqual([left().sizes.map(Math.round), left().small], [[8], true]); assert.match(cutsLine(job, measured(job)), /left 8 mm \(narrow\)/);
  job.layers[0] = { ...job.layers[0], origin: [105, 5] } as FieldLayer; job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 60, 200, 70, 115)];
  assert.deepEqual([left().sizes.map(Math.round), left().small], [[98], false]);
});

test('a wanted cut, and a balanced start, are met exactly by moving less than half a tile', () => {
  for (const rotationDeg of [0, 90, 180, 270]) for (const end of ends) {
    const job = wall({ rotationDeg, origin: [333, 222] }), l = job.layers[0] as FieldLayer, r = repeatOf(job, l)!, origin = startForCut(l, r, box, end, 61), next = { ...l, origin };
    assert.ok(Math.abs(cutAt(repeatOf(job, next)!, box, end) - 61) < 1e-6);
    assert.ok(origin.every((n, i) => Math.abs(n - l.origin[i]) <= r.step[i] / 2 + 1e-6));
  }
  const job = wall(), l = job.layers[0] as FieldLayer, r = repeatOf(job, l)!, at = (how: Parameters<typeof startFor>[4], axis: 0 | 1 = 0) => { const next = { ...job, layers: [{ ...l, origin: startFor(l, r, box, axis, how) }] }; assert.ok(balanceOf(repeatOf(next, next.layers[0])!, box, axis).includes(how)); return by(next); };
  // 990 across: a tile in the middle leaves 396, one tile, two joints and 194 on each side; a joint there leaves 494: two tiles, their joints and 94... (495 - 1 - 400 = 94)
  assert.deepEqual([at('tile').left, at('tile').right], [[194], [194]]); assert.deepEqual([at('joint').left, at('joint').right], [[94], [94]]);
  assert.equal(at('first').left, 'full'); assert.equal(at('last').right, 'full'); assert.equal(at('last', 1).top, 'full');
});

test('whole tile is put beside a niche, and the cuts round it are told', () => {
  const job = wall(); job.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', 300, 200, 350, 260), newOpening('o', 'Outlet', 'outlet', 800, 200, 70, 115)];
  const l = job.layers[0] as FieldLayer, r = repeatOf(job, l)!, { room } = layoutSurface(job, 'w').layers[0], all = toMeet(job.surfaces[0], l, room), [niche] = all; assert.equal(all.length, 1);
  const at = (...sides: End[]) => { let x = l; for (const s of sides) x = { ...x, origin: startBeside(x, r, niche, s) }; const next = { ...job, layers: [x] }; return Object.fromEntries(measured(next).filter(c => c.opening).map(c => [c.end, c.full ? 'full' : Math.round(c.sizes[0])])); };
  // Below the niche whole tile ends 5 under it, at 195, and a joint of 2 follows: rows from 197 on. Above it, from 465, the row from 397 to 495 has 30 left.
  assert.deepEqual(at('bottom').top, 'full'); assert.equal(at('bottom').bottom, 30); assert.equal(at('top').bottom, 'full');
  // Left of it tile ends at 295 and the columns run on from 297: the one from 497 to 695 has 40 left past 655.
  assert.deepEqual([at('left').right, at('left').left], ['full', 40]); assert.deepEqual(at('right', 'top').left, 'full'); assert.deepEqual(at('right', 'top').bottom, 'full');
  // A niche of 180 with its gaps, from 300 to 480, inside the width of one tile from 290 to 488.
  const slim = wall(); slim.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', 305, 200, 170, 260)];
  const from = { ...l, origin: [290, 40] as [number, number] }, [one] = toMeet(slim.surfaces[0], from, layoutSurface(slim, 'w').layers[0].room), under = { ...slim, layers: [{ ...from, origin: startBeside(from, repeatOf(slim, from)!, one, 'bottom') }] };
  assert.ok(measured(under).some(c => c.opening && c.end === 'top' && c.full), 'a whole tile wider than the niche counts too');
  assert.match(cutsLine(job, measured(job)), /^left 98 mm, right 90 mm, bottom full tile, top 90 mm; round openings: right of it 48 mm, left of it 190 mm, above it 38 mm, below it 90 mm$/);
  const start = startBeside(l, r, niche, 'left'); assert.equal(pulled(job, { ...l, origin: [start[0] + 1, 40] }, room, 4)[0], start[0], 'dragging finds it too');
});

test('dragged tile is pulled to a balanced start close by, one direction at a time', () => {
  const job = wall(), l = job.layers[0] as FieldLayer, r = repeatOf(job, l)!, { room } = layoutSurface(job, 'w').layers[0], middle = startFor(l, r, box, 0, 'joint'); // at 101; the other balanced starts are 95 and more away
  assert.deepEqual(pulled(job, { ...l, origin: [middle[0] + 3, 40] }, room, 4), [middle[0], 40]);
  assert.deepEqual(pulled(job, { ...l, origin: [middle[0] + 6, 40] }, room, 4), [middle[0] + 6, 40]);
  const uneven = { ...l, pattern: { type: 'random-bond', least: 0.2, most: 0.5, seed: 1 }, origin: [middle[0] + 1, 6] } as FieldLayer;
  assert.deepEqual(pulled({ ...job, layers: [uneven] }, uneven, room, 4), [middle[0] + 1, 5], 'uneven rows have no middle, but their heights do');
});

test('tile runs on round the corner with the rest of the tile that was cut there', () => {
  const job = wall({ origin: [105, 15], pattern: { type: 'running-bond', offset: 0.5 } }), right = newSurface('r', 'Right', 'wall', 800, 770);
  right.place = { ...right.place, x: 1000, z: -70, turnDeg: -90 };
  job.surfaces.push(right);
  const f = job.layers[0] as FieldLayer;
  assert.equal(canRunOn(job, f), false);
  job.layers.push(...alsoOn(job, f, [right], taken => newId('f', taken)));
  assert.equal(canRunOn(job, f), true);
  const next = { ...job, layers: runOn(job, f) }, [here, there] = next.layers as FieldLayer[], b = roomBox(layoutSurface(next, 'r').layers[0].room)!, end = cutAt(repeatOf(next, here)!, roomBox(layoutSurface(next, 'w').layers[0].room)!, 'right');
  assert.equal(here, f); assert.equal(there.origin[1], 85, 'the same height, on a wall that starts 70 lower');
  assert.ok(Math.abs(cutAt(repeatOf(next, there)!, b, 'left') + end + 2 - 198) < 1e-6, 'both cuts and the blade make one tile');
  // Asked from the other wall, this one follows.
  const back = runOn(next, there); assert.ok(Math.abs((back[0] as FieldLayer).origin[0] - here.origin[0]) < 1e-6); assert.deepEqual(runOn(next, here), next.layers);
  // Other tile, or only part of a wall, does not follow.
  assert.equal(canRunOn({ ...job, layers: [f, { ...job.layers[1], joint: 3 } as FieldLayer] }, f), false); assert.equal(canRunOn({ ...job, layers: [f, { ...job.layers[1], region: rect(0, 0, 100, 100) } as FieldLayer] }, f), false);
});

test('moving the start needs only the new pieces, not the whole surface', () => {
  const job = wall(), { room } = layoutSurface(job, 'w').layers[0], l = { ...job.layers[0], origin: [41, 63] } as FieldLayer, whole = layoutSurface({ ...job, layers: [l] }, 'w').layers[0];
  assert.deepEqual(cutToArea(l, job.materials.at(-1)!, room, false, job).pieces, whole.pieces);
});

test('cuts are told to 1/16 in or 1 mm', () => {
  const job = wall({ origin: [47, 5] }); job.rules = { ...job.rules, minPiece: 40 }; // just 40 left at the left end
  assert.equal(measured(job).find(c => c.end === 'left')!.small, false); assert.equal(narrowPieces(job, layoutSurface(job, 'w')).length, 0, 'a cut of just the limit is not under it');
  assert.equal(formatCut(inches(4.53), 'in'), '4 1/2 in'); assert.equal(formatCut(inches(4.57), 'in'), '4 9/16 in'); assert.equal(formatCut(61.4, 'mm'), '61 mm');
});

test('beside a niche with trim round it, whole tile ends at every side', () => {
  const shower = readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8'));
  let tried = 0;
  for (const s of shower.surfaces) for (const { layer, room } of layoutSurface(shower, s.id).layers) {
    const r = layer.type === 'field' ? repeatOf(shower, layer) : null; if (layer.type !== 'field' || !r) continue;
    for (const m of toMeet(s, layer, room)) for (const side of ['left', 'right', 'bottom', 'top'] as const) {
      const next: FieldLayer = { ...layer, origin: startBeside(layer, r, m, side) }, job: Job = { ...shower, layers: shower.layers.map(x => x.id === next.id ? next : x) }, laid: LayerPieces = layoutSurface(job, s.id).layers.find(x => x.layer.id === layer.id)!;
      const to = { left: 'right', right: 'left', bottom: 'top', top: 'bottom' }[side], cut: EdgeCut | undefined = edgeCuts(job, next, laid.room, laid.pieces).find(c => c.opening && c.end === to);
      assert.ok(cut);
      if (side === 'bottom' || side === 'top') assert.ok(cut.full, `${s.name}, ${side}: ${cut.sizes}`);
      // Rows of a running bond take turns, and the last tile may be cut by the wall too: some tile before it was cut ends at the niche.
      // To 1/16 in: the sample's rows are set off by 33.3%, not by a third.
      else assert.ok(laid.pieces.some(p => { const b = bounds([p.whole]), x = side === 'left' ? b.x1 : b.x0, y = (cut.from[1] + cut.to[1]) / 2; return Math.abs(x - cut.from[0]) < 1.6 && Math.abs((b.y0 + b.y1) / 2 - y) < r.step[1]; }), `${s.name}, ${side}`);
      tried++;
    }
  }
  assert.ok(tried >= 4);
});
