// Mosaics of real designs: every chip measured.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, type Point } from '../src/core/geometry.ts';
import { placeInlay } from '../src/core/inlay.ts';
import { type MosaicLayer } from '../src/core/job.ts';
import { contains } from '../src/core/layout.ts';
import { newInlay } from '../src/core/starter.ts';
import { chips, design, IN, sound, wall } from './mosaic.ts';

test('chips of real designs keep their joint, and lie where the drawing has their stone', () => {
  for (const [id, more] of [['b6-camellia-sage-corner', { rows: 2 }], ['b6-five-mist-pair', { rows: null, chip: 14, joint: 1.5 }], ['b3-lily-night', { rows: 0, rotationDeg: 30, scale: 1.4, chip: 12, minChip: 5 }]] as [string, Partial<MosaicLayer>][]) {
    const job = wall(design(id), more), layer = job.layers[0] as MosaicLayer, pieces = chips(job);
    sound(pieces, layer);
    // The same drawing as an inlay, made by the inlay engine with its own limits, says which stone belongs where.
    const { layer: inlay } = newInlay('i', 'i', 's', layer.design, layer.center, [2000, 2000], job.materials, 'grout-grey'), art = placeInlay({ ...inlay, scale: layer.scale, rotationDeg: layer.rotationDeg }).pieces.map(p => ({ ...p, b: bounds([p.shape.outer]) }));
    let right = 0;
    for (const p of pieces) {
      const r = p.shape.outer, c: Point = [r.reduce((s, q) => s + q[0], 0) / r.length, r.reduce((s, q) => s + q[1], 0) / r.length];
      const under = art.find(a => a.b.x0 <= c[0] && a.b.x1 >= c[0] && a.b.y0 <= c[1] && a.b.y1 >= c[1] && contains([a.shape.outer, ...a.shape.holes], c));
      if (!under || layer.stones.find(s => s.code === under.code)!.material === p.material.id) right++;
    }
    assert.ok(right / pieces.length > 0.97, `${id}: ${right} of ${pieces.length}`);
    // Every stone of the drawing is there, and most of the area is chips: 10 mm chips 2 apart can cover 69% at the very best.
    assert.equal(new Set(pieces.map(p => p.material.id)).size, new Set(layer.stones.map(s => s.material)).size);
    const best = (layer.chip / (layer.chip + layer.joint)) ** 2, [w, h] = 'rect' in layer.design.canvas ? layer.design.canvas.rect : [0, 0];
    assert.ok(pieces.reduce((s, p) => s + p.area, 0) / (w * h * (IN * layer.scale) ** 2) > best * 0.88, id);
  }
});
