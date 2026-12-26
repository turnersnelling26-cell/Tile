// The tile under a cap stops below it, so it is cut and counted that much shorter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { findings } from '../src/core/findings.ts';
import type { Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { asMaterial } from '../src/core/products.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import { setBehind } from '../server/tools.ts';

test('the tile ends below the cap, by its gap at the edges, and nothing else is found wrong for it', () => {
  const c = catalog(), p = c.products.find(p => p.id === 'daltile-color-wheel-classic-trim')!, rail = asMaterial(c, p, p.items.find(i => i.name.startsWith('Chair Rail, 2 x 6'))!, 'cap'), start = newJob('w', 'W', 'in');
  const job: Job = { ...start, materials: [...start.materials, rail], surfaces: [newSurface('w', 'Wall', 'wall', inches(60), inches(42))], layers: [newField('f', 'Field', 'w', 'white-gloss-3x6', 'grout-white')] }, capped = setBehind(job, { corners: false, trim: { strip: 'cap', shows: '1/8 in', at: [{ surface: 'w', sides: ['top'] }] } });
  const [f] = capped.layers, top = (j: Job) => bounds(layoutSurface(j, 'w').layers[0].pieces.map(p => p.shape.outer)).y1, gap = 'edgeJoint' in f ? f.edgeJoint : 0;
  assert.ok(Math.abs(top(job) - (inches(42) - gap)) < 0.01); assert.ok(Math.abs(top(capped) - (inches(40) - gap)) < 0.01, String(top(capped) / 25.4));
  assert.deepEqual(findings(capped, capped.surfaces[0]).wrong.filter(t => !findings(job, job.surfaces[0]).wrong.includes(t)), []);
  assert.ok(jobTakeoff(capped).items.find(m => m.material.id === 'cap'), 'the cap is on the buying list');
});
