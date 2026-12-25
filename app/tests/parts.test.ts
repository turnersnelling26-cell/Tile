// Drawings of a surface with cuts too small to number: how they are divided, and that every number can be read and found.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { partsOf } from '../src/install/sheet.ts';
import { usualScales } from '../src/make/scale.ts';

/** A wall of tile without sheets. */
function wall(w: number, h: number, size: [number, number], more: Partial<FieldLayer> = {}): Job {
  const job = newJob('t', 'T', 'mm');
  job.surfaces = [{ ...newSurface('w', 'Wall', 'wall', w, h), openings: [newOpening('o', 'Window', 'window', w * 0.4, h * 0.4, w * 0.2, h * 0.3)] }];
  Object.assign(job.materials[0], { size, thickness: 8 });
  job.layers = [{ ...newField('f', 'Field', 'w'), pattern: { type: 'grid' }, joint: 2, edgeJoint: 2, origin: [2, 2], ...more }];
  return job;
}
const read = (job: Job) => { const html = packageHtml(job, 'today'), [s] = sheets(job); return { html, s, parts: partsOf(s.surface, s.cuts, job.units), svgs: [...html.matchAll(/<svg [^>]*class="surface"[^>]*>/g)].map(m => { const [w, h] = ['width', 'height'].map(k => +new RegExp(` ${k}="([\\d.]+)mm"`).exec(m[0])![1]), box = /viewBox="([^"]+)"/.exec(m[0])![1].split(' ').map(Number); return { w, h, box, k: box[2] / w }; }),
  numbers: [...html.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)"[^>]*data-cut="(\d+)"/g)].map(m => ({ x: +m[1], y: -m[2], size: +m[3], cut: +m[4] })) }; };

test('a drawing whose numbers can be read stays in one piece', () => {
  const { parts, html, svgs, numbers } = read(wall(3000, 2400, [600, 300]));
  assert.deepEqual([parts.length, svgs.length], [0, 1]); assert.doesNotMatch(html, /data-part/); assert.ok(numbers.length > 5);
  assert.ok(numbers.every(n => n.size / svgs[0].k >= 1.69), 'about 5 point type at least');
});

test('small herringbone on a large wall is divided, and every number is in a part, large enough to read', () => {
  const job = wall(4200, 2600, [75, 25], { pattern: { type: 'herringbone' }, rotationDeg: 45 }), { parts, html, svgs, numbers, s } = read(job);
  assert.ok(parts.length > 1 && parts.length <= 12, `${parts.length}`); assert.equal(svgs.length, 1 + parts.length);
  const pieces = s.cuts.cuts.reduce((n, c) => n + c.pieces.length, 0); assert.equal(numbers.length, pieces); // each is in the file once
  // The parts lie side by side: none overlaps another, and together with those left out they are the whole wall.
  const [first] = parts, w = first.to[0] - first.from[0], h = first.to[1] - first.from[1];
  for (const p of parts) for (const [i, step] of [w, h].entries()) { const at = (p.from[i] - 0) / step; assert.ok(Math.abs(at - Math.round(at)) < 1e-6 && Math.abs(p.to[i] - p.from[i] - step) < 1e-6); }
  assert.equal(new Set(parts.map(p => p.name)).size, parts.length); assert.equal(first.name, 'A1'); assert.ok(first.to[1] === 2600 && first.from[0] === 0);
  for (const n of numbers) assert.ok(parts.some(p => p.cuts.includes(n.cut) && n.x >= p.from[0] - 0.01 && n.x <= p.to[0] + 0.01 && n.y >= p.from[1] - 0.01 && n.y <= p.to[1] + 0.01), `cut ${n.cut} at ${n.x}, ${n.y}`);
  // On its page a part is at the largest usual scale the page allows, shows its whole area, and nine in ten numbers are at least about 4 1/2 point.
  parts.forEach((p, i) => { const { w, h, box } = svgs[i + 1]; const k = box[2] / w, usual = usualScales('mm'), at = usual.findIndex(s => Math.abs(s - k) < 0.01); assert.ok(w <= 250.01 && h <= 150.01 && at > 0, `${w} x ${h} at 1:${k}`);
    assert.ok(p.to[0] - p.from[0] > 242 * usual[at - 1] || p.to[1] - p.from[1] > 142 * usual[at - 1], 'the largest usual scale that fits');
    assert.ok(box[0] < p.from[0] && box[0] + box[2] > p.to[0] && -box[1] > p.to[1] && -box[1] - box[3] < p.from[1]); });
  const sizes = numbers.map(n => n.size).sort((a, b) => a - b), tenth = sizes[Math.floor(sizes.length / 10)];
  assert.ok(tenth / svgs[0].k < 1.7); assert.ok(tenth / svgs[1].k >= 0.95 * 1.69, `${tenth / svgs[1].k}`);
  // The parts show the drawing itself again.
  assert.equal(html.match(/<g id="drawing-1">/g)!.length, 1); assert.equal(html.match(/<use href="#drawing-1"\/>/g)!.length, parts.length);
  assert.match(html, /data-parts="".*too small to read here.*A1/); assert.match(html, /1\. Wall, part A1<\/h3><p class="soft">From 0 mm to/);
});

test('numbers of neighboring slips do not run into each other', () => {
  const { numbers } = read(wall(4200, 2600, [75, 25], { pattern: { type: 'herringbone' }, rotationDeg: 45 }));
  // Text is about 0.6 as wide as high for each digit. The smallest numbers are left out: those have no room at all and are printed at 0.4 mm.
  const boxes = numbers.map(n => ({ n, w: 0.6 * n.size * String(n.cut).length / 2, h: n.size * 0.7 / 2 })); let hit = 0;
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) if (Math.abs(a.n.x - b.n.x) < a.w + b.w && Math.abs(a.n.y - b.n.y) < a.h + b.h) hit++;
  assert.ok(hit <= numbers.length * 0.01, `${hit} of ${numbers.length}`); assert.ok(bounds([numbers.map(n => [n.x, n.y])]).x1 <= 4200);
});
