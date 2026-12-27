// Which arrangement is named for which patterned tile (SUITS in core/motifs.ts): each has to work on that tile and to show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, WAYS } from '../src/core/compose.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { isMotif, motifOn, motifWords, SUITS, suitsOf, turnsAlike, turnsOf } from '../src/core/motifs.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import type { Point, Ring } from '../src/core/geometry.ts';

const FORMS = { square: { shape: 'rectangle', size: [100, 100] }, hexagon: { shape: 'hexagon', size: [100, 100] }, long: { shape: 'rectangle', size: [300, 100] } } as const;
const tile = (form: keyof typeof FORMS, kind: string) => ({ ...FORMS[form], size: [...FORMS[form].size] as [number, number], motif: { kind, colors: ['#ffffff', '#000000', '#888888'] } }) as unknown as Material;

test('every arrangement that is named for a tile has a name compose knows, fits that tile and changes what one sees', () => {
  for (const form of Object.keys(FORMS) as (keyof typeof FORMS)[]) for (const [kind, ways] of Object.entries(SUITS[form])) {
    const m = tile(form, kind), all = turnsOf(m), alike = turnsAlike(m, all); assert.ok(isMotif(kind) && ways.length, kind); assert.ok(alike.length < all.length, `${kind} on ${form} looks the same however it lies`);
    for (const [way] of ways) {
      assert.ok(Object.hasOwn(WAYS, way), way); if (way === 'one-way') continue;
      const steps = Array.from({ length: 36 }, (_, i) => WAYS[way].step({ c: i % 6, r: i / 6 | 0, n: all.length, key: `${i}`, seed: 0, m, type: form === 'hexagon' ? 'hexagon' : 'grid' }));
      assert.ok(steps.every(s => s !== null), `${way} works on ${form}`); assert.ok(steps.some(s => !alike.includes(all[s!])), `${way} shows on ${kind}, ${form}`);
    }
  }
});

test('the words of a tile count the looks it really has and name what suits it', () => {
  assert.match(motifWords(tile('square', 'half-moon')), /^half circle in .*4 ways to lie\. Laid in straight rows, with “turn” of compose: alternate \(full circles/);
  assert.match(motifWords(tile('long', 'leaf')), /looks the same however/); assert.match(motifWords(tile('square', 'plaid')), /Best as the pattern lays it$/);
  assert.match(motifWords(tile('hexagon', 'cube')), /With “turn” of compose: circles \(large cubes/); assert.deepEqual(suitsOf(tile('square', 'sun')), []);
});

test('hexagons in flowers face the one in their middle, also when the whole layer is turned', () => {
  for (const rotationDeg of [0, 30, 90]) {
    const job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: [newSurface('wall', 'Wall', 'wall', 1500, 1500)], layers: [] }, one = job.materials.find(m => m.id === 'sand-matte-12x12')!, m: Material = { ...one, ...tile('hexagon', 'half'), id: 'tile', name: 'Tile' };
    const full = { ...job, materials: [...job.materials, m] }, laid = cover(full, full.surfaces[0], m, { pattern: 'hexagon', joint: 0.5, grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
    const made = compose({ ...laid, layers: laid.layers.map(l => ({ ...l, edgeJoint: 0, rotationDeg }) as FieldLayer) }, { surfaces: ['wall'], unit: 1, paint: [], turn: [{ turn: 'flowers' }] }).job;
    const pieces = layoutSurface(made, 'wall').layers[0].pieces.filter(p => !p.cut), mid = (r: Ring): Point => { let a = 0, x = 0, y = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], k = p[0] * q[1] - q[0] * p[1]; a += k; x += (p[0] + q[0]) * k; y += (p[1] + q[1]) * k; }); return [x / a / 3, y / a / 3]; };
    // Of `half`, the dark half lies to one side of the middle: where the weight of the dark is, seen from the middle of the tile.
    const looks = pieces.map(p => { const dark = motifOn(m, p)!.find(x => x.color === '#000000')!, at = mid(p.whole), d = mid(dark.shape.outer); return { at, to: Math.atan2(d[1] - at[1], d[0] - at[0]) }; });
    // Round the middle of a flower all six lie alike as seen from it: turned by 60 degrees from one to the next.
    const turnedTo = looks.map(a => { const near = looks.filter(b => { const d = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]); return d > 50 && d < 120; }); return near.length < 6 ? null : near.map(b => { const v = (b.to - Math.atan2(b.at[1] - a.at[1], b.at[0] - a.at[0])) * 180 / Math.PI; return Math.round(((v % 360) + 360) % 360); }); }).filter(x => x !== null);
    const flowers = turnedTo.filter(x => x.every(v => Math.abs(v - x[0]) < 2)); assert.ok(turnedTo.length > 60, 'enough whole tiles'); assert.ok(flowers.length >= turnedTo.length / 7 - 6 && flowers.length > 4, `${rotationDeg}: ${flowers.length} of ${turnedTo.length}`);
    assert.ok(flowers.every(x => Math.abs(x[0] - 180) < 2), `${rotationDeg}: ${flowers.map(x => x[0])}`);
  }
});
