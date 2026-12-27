// Cuts of patterned tile: which end is cut off decides what is left of the pattern, so mirror images do not share a number (make/cutlist.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose } from '../src/core/compose.ts';
import { area } from '../src/core/geometry.ts';
import type { FieldLayer, Job, Material } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface, type Piece } from '../src/core/layout.ts';
import { MOTIFS, motifOn, turnsAlike } from '../src/core/motifs.ts';
import { withOffcuts } from '../src/core/offcuts.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { cutSvg } from '../src/install/sheet.ts';
import { surfaceCuts } from '../src/make/cutlist.ts';

function wall(kind: string | null, shape: 'square' | 'long' | 'hexagon', turn = 'random', width = 1130): Job {
  const job: Job = { ...startedJob('t', 'T', 'mm'), surfaces: [newSurface('wall', 'Wall', 'wall', width, 770)], layers: [] }, one = job.materials.find(m => m.id === (shape === 'hexagon' ? 'white-hex-2' : 'sand-matte-12x12'))!;
  const tile = { ...one, id: 'tile', name: 'Tile', sheet: null, size: shape === 'long' ? [300, 100] : shape === 'square' ? [200, 200] : [200, 200], ...kind ? { motif: { kind, colors: ['#ffffff', '#204060', '#c06030'] } } : {} } as Material, full = { ...job, materials: [...job.materials, tile] };
  const laid = cover(full, full.surfaces[0], tile, { pattern: shape === 'hexagon' ? 'hexagon' : 'grid', joint: 2, grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
  return compose(laid, { surfaces: ['wall'], unit: 1, paint: [], turn: [{ turn }] }).job;
}
const parts = (m: Material, p: Pick<Piece, 'whole' | 'shape' | 'turn'>) => { const by: Record<string, number> = {}; for (const { color, shape } of motifOn(m, { ...p, cut: true }) ?? []) by[color] = (by[color] ?? 0) + area([shape]); return by; };

test('every piece on the wall shows the same part of the pattern as its card', () => {
  let looked = 0;
  for (const shape of ['square', 'long', 'hexagon'] as const) for (const kind of ['half', 'quarter', 'half-moon', 'leaf', 'crescent', 'star', 'slant', 'triangles'].filter(k => k in MOTIFS)) {
    const job = wall(kind, shape), laid = layoutSurface(job, 'wall'), { cuts } = surfaceCuts(job, job.surfaces[0], laid); assert.ok(cuts.length, `${kind} ${shape}`); assert.equal(cuts.reduce((n, c) => n + c.pieces.length, 0), laid.layers[0].pieces.filter(p => p.cut).length);
    for (const c of cuts) { const card = parts(c.material, { whole: c.tile, shape: c.shape }), all = area([c.shape]); for (const p of c.pieces) { const on = parts(p.material, p); for (const k of new Set([...Object.keys(card), ...Object.keys(on)])) assert.ok(Math.abs((card[k] ?? 0) - (on[k] ?? 0)) < Math.max(60, all * 0.035), `${kind} ${shape} cut ${c.number}: ${k} ${card[k]} on its card, ${on[k]} on the wall`); looked++; } }
  }
  assert.ok(looked > 400, String(looked));
});
test('half moons cut on the left and on the right have numbers of their own, and plain tile shares them as before', () => {
  const count = (kind: string | null) => { const job = wall(kind, 'long', 'rows'); return surfaceCuts(job, job.surfaces[0], layoutSurface(job, 'wall')).cuts; }, moon = count('half-moon'), plain = count(null);
  assert.ok(moon.length > plain.length, `${moon.length} against ${plain.length}`); assert.match(cutSvg(moon[0], 'mm'), /data-motif/); assert.doesNotMatch(cutSvg(plain[0], 'mm'), /data-motif/);
  assert.deepEqual(count('stripes').length, plain.length, 'stripes along a tile look the same turned half round');
  const tile = { shape: 'rectangle' as const, size: [200, 200] as [number, number] }, by = (kind: string) => turnsAlike({ ...tile, motif: { kind, colors: ['#ffffff', '#204060'] } }, [0, 90, 180, 270]);
  assert.deepEqual(by('circle'), [0, 90, 180, 270]); assert.deepEqual(by('stripes'), [0, 180]); assert.deepEqual(by('quarter'), [0]);
});
test('what is left of a patterned tile is not counted as another tile', () => {
  const job = wall('half', 'square'), layer = layoutSurface(job, 'wall').layers[0], m = job.materials.find(m => m.id === (layer.layer as FieldLayer).material)!; assert.equal(withOffcuts(m, layer.pieces), null); assert.ok(withOffcuts({ ...m, motif: undefined }, layer.pieces)! > 0);
});
