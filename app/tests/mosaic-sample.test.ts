// The mosaic panel sample, and chips too big for a drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Mesh } from 'three';
import { narrowPieces, openProblems } from '../src/core/checks.ts';
import { bounds } from '../src/core/geometry.ts';
import { writeJob } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { packageHtml } from '../src/install/package.ts';
import { patterns } from '../src/make/sections.ts';
import { buildScene } from '../src/view/scene.ts';
import { mosaicPanel } from '../samples/mosaic-panel.ts';
import { design, near, wall } from './mosaic.ts';

test('chips too big for the lines of a drawing are reported, with the stone that is lost', () => {
  const note = (chip: number, scale = 1) => { const { layers: [l] } = layoutSurface(wall(design('b6-camellia-mist-side'), { chip, scale }), 's'); return l.note; };
  assert.equal(note(10), null); assert.match(note(19)!, /^Much of what is drawn in Noce travertine is too thin/); assert.equal(note(19, 2), null);
});

test('the mosaic panel sample goes through every step', () => {
  const job = mosaicPanel(), s = job.surfaces[0], layout = layoutSurface(job, s.id), [{ pieces, layer }] = layout.layers;
  assert.equal(readFileSync(new URL('../samples/mosaic-panel.json', import.meta.url), 'utf8'), writeJob(job), 'run: node samples/mosaic-panel.ts');
  assert.ok(pieces.length > 14000 && pieces.length < 19000, String(pieces.length));
  assert.deepEqual(narrowPieces(job, layout), []); assert.deepEqual(openProblems(job, s, layout, []), []);
  const [p] = patterns(job).patterns; assert.equal(p.sections.length, 24); assert.equal(p.sections.reduce((n, x) => n + x.pieces.length, 0), pieces.length); // 4 x 6 sections of a foot
  const html = packageHtml(job, 'today');
  assert.match(html, /Camellias, pattern A: chips for each section/); assert.match(html, /<td>A-24<\/td>/); assert.match(html, /Mosaic, pattern A/); assert.match(html, /Camellias: make the sections on pattern A/);
  assert.doesNotMatch(html, /<h3>Cuts:/);
  // In 3D the chips of each stone are one mesh, and its faces are as large as the chips.
  const { scene, dispose } = buildScene(job, false), stones = [...new Set(pieces.map(x => x.material))];
  for (const m of stones) {
    const mesh = scene.getObjectByName(`panel/${layer.id}/tile/${m.id}`) as Mesh; mesh.geometry.computeBoundingBox(); const b = mesh.geometry.boundingBox!;
    const own = bounds(pieces.filter(x => x.material === m).map(x => x.shape.outer)); near(b.max.x * 1000, own.x1, 0.05); near(b.min.y * 1000, own.y0, 0.05);
  }
  dispose();
});
