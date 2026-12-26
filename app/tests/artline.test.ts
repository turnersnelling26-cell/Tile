// Flowing opus sectile through the tool an LLM uses: first in the list, in its own joint color, and drawn another way by number.
import test from 'node:test';
import assert from 'node:assert/strict';
import { artList, putArt } from '../server/art.ts';
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { VINE_ART } from '../src/core/vineArt.ts';
import { FRONT, lineOf, MADE_ART, waysOf } from '../src/core/artShelf.ts';
import type { InlayLayer, Job } from '../src/core/job.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const wall = (): Job => ({ ...newJob('t', 'T', 'in'), surfaces: [newSurface('wall', 'Wall', 'wall', inches(48), inches(40))] });
const lay = (job: Job, design: string, more = {}) => { const r = putArt(job, { surface: 'wall', design, ...more }, []); return r.job.layers.find(l => l.id === r.layers[0]) as InlayLayer; };

test('the best eight blooms and vines come first, none is lost, and the list says how many ways each is drawn', () => {
  assert.ok(BLOOM_ART.length >= 5 && VINE_ART.length >= 6 && FRONT.length === 8); assert.deepEqual(MADE_ART.slice(0, 8).map(a => a.id), FRONT); for (const a of [...BLOOM_ART, ...VINE_ART]) assert.equal(MADE_ART.filter(b => b === a).length, 1, a.id);
  const said = artList(wall(), wall().surfaces[0], '', []);
  for (const a of [...BLOOM_ART, ...VINE_ART]) assert.match(said, new RegExp(`^- ${a.id} \\(Flowers; .*way 1 to ${waysOf(a)}; colors [a-z, ]+\\): `, 'm'));
  assert.ok(BLOOM_ART.every(a => lineOf(a) === 'dark') && VINE_ART.every(a => lineOf(a) === 'pale'));
});

test('the joint is the dark or pale grout of the job, unless one is asked for or none is near', () => {
  const [bloom, vine] = [BLOOM_ART[0].id, VINE_ART[0].id], job = wall();
  assert.equal(lay(job, bloom).grout, 'grout-charcoal'); assert.equal(lay(job, vine).grout, 'grout-white'); assert.equal(lay(job, bloom, { grout: 'grout-grey' }).grout, 'grout-grey');
  const red = { ...job, materials: job.materials.filter(m => m.type !== 'grout' || m.id === 'grout-grey').map(m => m.type === 'grout' ? { ...m, color: '#a01010' } : m) }; assert.equal(lay(red, vine).grout, 'grout-grey', 'the only one there');
});

test('another number is another drawing, the same number the same one', () => {
  const id = BLOOM_ART[0].id, job = wall(), [a, b, c] = [1, 2, 2].map(way => JSON.stringify(lay(job, id, { way }).design.parts));
  assert.notEqual(a, b); assert.equal(b, c); assert.equal(a, JSON.stringify(lay(job, id).design.parts));
  assert.throws(() => lay(job, id, { way: 9999 }), /“way” is 1 to \d+/); assert.throws(() => lay(job, 'eight-star-lattice', { way: 2 }), /one way only/);
});
