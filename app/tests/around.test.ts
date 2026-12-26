// Every niche lined up with the joints in one press: sizes worked out by hand, and in the samples no side of a niche is cut afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { aroundWords, wholeAround } from '../src/core/around.ts';
import { readInside, resize, setReady } from '../src/core/fitted.ts';
import { bounds, intersect, poly, rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { readyChoices, readyIn } from '../src/core/niches.ts';
import { courseProblems } from '../src/core/courses.ts';
import { inches } from '../src/core/units.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';

const read = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
/** The marble bathroom has its niche at the joints by now: here it is 24 x 13 in again, as it was asked for. */
const sample = (name: string): Job => name === 'marble-bathroom' ? resize(read(name), 'shower-back-wall', 'niche', { x0: inches(18), y0: inches(46.72), x1: inches(42), y1: inches(59.72) }).job : read(name);
/** For every tile that touches a side of the niche, whether it has there the edge it was made with. Worked out from the pieces, not from the joints. */
const edges = (job: Job, wall: string) => {
  const o = job.surfaces.find(s => s.id === wall)!.openings.find(o => o.type === 'niche')!, b = bounds([o.outline]), out: { side: string; made: boolean }[] = [];
  for (const x of layoutSurface(job, wall).layers) if (x.layer.type === 'field') for (const p of x.pieces) {
    // A piece may go round a corner of the niche, so each side is looked at only where it runs, clear of the corners.
    const all = bounds([p.whole]), gap = 14 /* tile runs over the edge of the tile that lines the niche */, clear = 20, part = (box: [number, number, number, number]) => { const parts = intersect([p.shape], [poly(rect(...box))]).map(q => q.outer); return parts.length ? bounds(parts) : null; };
    const w = b.x1 - b.x0 - 2 * clear, h = b.y1 - b.y0 - 2 * clear, up = part([b.x0 + clear, b.y1 - gap - 5, w, 60]), low = part([b.x0 + clear, b.y0 + gap + 5 - 60, w, 60]), left = part([b.x0 + gap + 5 - 60, b.y0 + clear, 60, h]), right = part([b.x1 - gap - 5, b.y0 + clear, 60, h]);
    if (up && Math.abs(up.y0 - b.y1) < gap) out.push({ side: 'above', made: Math.abs(up.y0 - all.y0) < 0.5 }); if (low && Math.abs(low.y1 - b.y0) < gap) out.push({ side: 'below', made: Math.abs(low.y1 - all.y1) < 0.5 });
    if (left && Math.abs(left.x1 - b.x0) < gap) out.push({ side: 'left', made: Math.abs(left.x1 - all.x1) < 0.5 }); if (right && Math.abs(right.x0 - b.x1) < gap) out.push({ side: 'right', made: Math.abs(right.x0 - all.x0) < 0.5 });
  }
  return out;
};
const good = (job: Job, wall: string) => { const all = edges(job, wall); return ['above', 'below', 'left', 'right'].filter(s => all.some(e => e.side === s) && all.every(e => e.side !== s || e.made)); };

test('by hand: a side that would change by more than a third stays, the others go to the joints', () => {
  const job = newJob('j', 'J', 'mm'); job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] });
  job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 1200, 700), openings: [newOpening('n', 'Niche', 'niche', 300, 200, 350, 260)] }];
  const l: FieldLayer = { ...newField('f', 'Field', 'w', 't'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 5, origin: [105, 5] }; job.layers = [l];
  // The tile stops 5 before the hole. Rows end at 203 and begin at 505: from 208 to 500 up. Across it would have to go from 350 to 192, so that side stays.
  const a = wholeAround(job)!; assert.deepEqual(a.niches.map(n => [n.to, n.sides]), [[{ x0: 300, x1: 650, y0: 208, y1: 500 }, ['above', 'below']]]); assert.equal(aroundWords(a.niches[0], 'mm'), 'Niche: 350 x 292 mm instead of 350 x 260 mm, its middle 24 mm up, at the joints above and below');
  assert.deepEqual(good(job, 'w'), []); assert.deepEqual(good(a.job, 'w'), ['above', 'below']); assert.equal(wholeAround(a.job), null, 'once is enough');
  // With tile of 98 x 98 columns end at 103, 203 and 303 and begin at 605 and 705: so from 308 to 600.
  const small: Job = { ...job, materials: job.materials.map(m => m.id === 't' ? { ...m, size: [98, 98] } as typeof m : m) }, b = wholeAround(small)!; assert.deepEqual(b.niches.map(n => [n.to, n.sides.length]), [[{ x0: 308, x1: 600, y0: 208, y1: 500 }, 4]]); assert.equal(good(b.job, 'w').length, 4);
  assert.equal(wholeAround(job, ['other']), null); assert.equal(wholeAround({ ...job, layers: [{ ...l, rotationDeg: 45 }] }), null, 'tile on the diagonal has no such joints');
});

test('in the samples the inside follows, the rows still meet, and nothing round the niche is cut', () => {
  for (const name of ['walk-in-shower', 'marble-bathroom']) {
    const job = { ...sample(name) }, a = wholeAround(job)!; assert.ok(a, name); assert.deepEqual(a.niches.map(n => n.sides), [['above', 'below']], `${name}: at its sides the next joints are more than 4 in away`);
    const { wall, id, to } = a.niches[0], s = a.job.surfaces.find(s => s.id === wall)!, o = s.openings.find(o => o.id === id)!, is = readInside(a.job, s, o); assert.ok(is && is !== 'other'); assert.deepEqual(bounds([o.outline]), to);
    assert.deepEqual(good(job, wall), [], name); assert.deepEqual(good(a.job, wall), ['above', 'below'], name);
    for (const f of a.job.surfaces) assert.deepEqual(courseProblems(a.job, f), courseProblems(job, job.surfaces.find(x => x.id === f.id)!), `${name}: ${f.name}`);
    assert.deepEqual(readJob(writeJob(a.job)), a.job);
  }
});

test('the marble bathroom was built with its niche at the joints', () => { const job = read('marble-bathroom'); assert.equal(wholeAround(job), null); assert.deepEqual(good(job, 'shower-back-wall'), ['above', 'below']); });

test('a ready-made niche keeps its size and goes to the joints it can reach', () => {
  const start = sample('marble-bathroom'), at = start.surfaces.flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => ({ s, o })))[0], pick = readyChoices(catalog()).find(x => x.ready.item === 'KB 12 SN 305 508 A1')!;
  const job = setReady(start, catalog(), at.s.id, at.o.id, pick), a = wholeAround(job)!; assert.ok(a); const [n] = a.niches; assert.ok(n.ready); assert.ok(n.sides.length >= 1); assert.deepEqual(good(a.job, n.wall).sort(), [...n.sides].sort()); assert.match(aroundWords(n, 'in'), /^Niche 1 \(ready-made\): .*(up|down|left|right).*at the joints/);
  const size = (b: typeof n.to) => [b.x1 - b.x0, b.y1 - b.y0]; size(n.to).forEach((v, i) => assert.ok(Math.abs(v - size(n.from)[i]) < 0.1)); assert.equal(readyIn(a.job).length, 1, 'still the one that is bought'); assert.equal(a.job.parts.length, job.parts.length);
});

test('in an offset pattern the joints of the rows beside the niche count, also with tile stood up', () => {
  for (const turned of [0, 90, 180, 270]) for (const offset of [0.5, 1 / 3]) {
    const job = newJob('j', 'J', 'mm'), up = turned % 180 !== 0; job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [298, 98] });
    // As high (or as wide, with tile stood up) as one row, and then as three; at places all along one tile.
    for (const [long, rows] of [[95, 1], [290, 3]]) {
      const words = `${turned}, ${offset}, ${rows}`; let most = 0, turns = 0;
      for (let spot = 700; spot < 1000; spot += 23) {
        job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', 2000, 2000), openings: [newOpening('n', 'Niche', 'niche', spot, spot, up ? long : 340, up ? 340 : long)] }]; job.layers = [{ ...newField('f', 'Field', 'w', 't'), pattern: { type: 'running-bond', offset }, joint: 2, edgeJoint: 2, origin: [31, 47], rotationDeg: turned }];
        const a = wholeAround(job); if (!a) continue; const [n] = a.niches; assert.deepEqual(good(a.job, 'w').sort(), [...n.sides].sort(), words); most = Math.max(most, n.sides.length); turns = Math.max(turns, n.turns.length);
        for (const [lo, hi, far] of [['x0', 'x1', 4], ['y0', 'y1', 6.25]] as const) { assert.ok(Math.abs(n.to[lo] + n.to[hi] - n.from[lo] - n.from[hi]) / 2 <= inches(far) + 0.01, `${words}: not further than ${far} in`); assert.ok(Math.abs(n.to[hi] - n.to[lo] - n.from[hi] + n.from[lo]) <= (n.from[hi] - n.from[lo]) / 3 + 0.01); }
        // Where rows take turns, one of them ends there and the others do not.
        for (const s of n.turns) { const at: { side: string; made: boolean }[] = edges(a.job, 'w').filter(e => e.side === s); assert.ok(at.some(e => e.made) && at.some(e => !e.made), words); }
      }
      assert.equal(most, rows === 1 ? 4 : 2, words); if (rows === 1) assert.equal(turns, 0, words); else if (offset === 0.5) assert.equal(turns, 2, words);
    }
  }
});
