// The price of a job, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shower } from '../samples/walk-in-shower.ts';
import { readJob, writeJob, type Job, type Labor } from '../src/core/job.ts';
import { amountOfWork, learn, noUsual, priceOf, readUsual, startLabor, startOffer, workIn, writeUsual } from '../src/core/price.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { proposalHtml, until } from '../src/share/proposal.ts';
import { addOffer } from './upgrade.ts';

const line = (more: Partial<Labor>): Labor => ({ id: (more.text ?? 'x').toLowerCase().replaceAll(' ', '-'), text: 'Work', of: 'typed', count: 1, per: 'job', rate: null, optional: false, ...more });
/** A dry floor of 2 x 3 m, a shower floor of 1 x 1 m, and a wall of 4 x 2 m with a niche of 0.5 x 1 m, a pipe and 2 m of trim. No edge gaps, so areas are whole. */
function rooms(): Job {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'T', size: [198, 98] }, { ...newMaterial('waterproofing'), id: 'wp', name: 'WP' }, { ...newMaterial('strip'), id: 'trim', name: 'Trim' }, { ...newMaterial('strip'), id: 'band', name: 'Band' });
  const floor = newSurface('floor', 'Floor', 'floor', 2000, 3000), pan = { ...newSurface('pan', 'Pan', 'floor', 1000, 1000), wet: true, waterproofing: 'wp' }, wall = { ...newSurface('wall', 'Wall', 'wall', 4000, 2000), waterproofing: 'wp' }, bare = newSurface('bare', 'Bare', 'wall', 9000, 9000);
  floor.place.x = 9000; pan.place.x = 20000;
  wall.openings = [newOpening('n', 'Niche', 'niche', 1000, 500, 500, 1000)];
  wall.edges = [{ opening: null, side: 1, laps: null, against: false, sealant: null, strips: ['trim'], free: true } as any, { opening: null, side: 3, laps: null, against: false, sealant: null, strips: ['band'], free: false } as any];
  job.surfaces = [floor, pan, wall, bare];
  job.layers = ['floor', 'pan', 'wall'].map(s => ({ ...newField(`f-${s}`, 'Field', s, 't'), edgeJoint: 0 }));
  return job;
}
const round = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));

test('the drawing gives the areas, lengths and pieces that work is charged by', () => {
  assert.deepEqual(round(workIn(rooms())), { floors: 6e6, 'wet-floors': 1e6, walls: 7.5e6, ceilings: 0, tops: 0, boards: 0, waterproofing: 8.5e6, mats: 0, heat: 0, leveling: 0, 'old-walls': 0, 'old-floors': 0, 'old-things': 0, debris: 0, trim: 2000, niches: 1, holes: 0 });
  const job = rooms(), work = workIn(job);
  assert.equal(amountOfWork(line({ of: 'walls', per: 'm2' }), work), 7.5); assert.equal(amountOfWork(line({ of: 'walls', per: 'sqft' }), work), 80.7); // 7.5 / 0.09290304 = 80.73
  assert.equal(amountOfWork(line({ of: 'trim', per: 'ft' }), work), 6.6); assert.equal(amountOfWork(line({ of: 'niches', per: 'piece' }), work), 1);
});

test('the mat under a dry floor is charged by itself, and an older job keeps its price', () => {
  const job = rooms(); job.surfaces = job.surfaces.map(s => s.id === 'floor' ? { ...s, waterproofing: 'wp' } : s);
  const work = workIn(job); assert.deepEqual([Math.round(work.mats), Math.round(work.waterproofing)], [6e6, 8.5e6]);
  assert.deepEqual(startLabor(job, noUsual()).filter(l => ['mats', 'waterproofing'].includes(l.of)).map(l => l.text), ['Waterproofing', 'Lay mat under floor tile']);
  // Version 48 had one line for both: 14.5 m² at 10.
  const old = JSON.parse(writeJob({ ...job, offer: { ...job.offer, markupPercent: 0, taxPercent: 0, labor: [line({ id: 'w', text: 'Waterproofing', of: 'waterproofing', per: 'm2', rate: 10 })] } })); old.schemaVersion = 48;
  const now = readJob(JSON.stringify(old)), lines = now.offer.labor;
  assert.deepEqual(lines.map(l => [l.of, l.rate, amountOfWork(l, workIn(now))]), [['waterproofing', 10, 8.5], ['mats', 10, 6]]); assert.equal(new Set(lines.map(l => l.id)).size, 2);
  assert.deepEqual(readJob(writeJob(now)), now);
});

test('labor, options, tax and deposit add up, and what has no rate is said', () => {
  const job = rooms();
  job.layers = []; job.surfaces = job.surfaces.map(s => ({ ...s, waterproofing: null, edges: [] })); job.parts = [{ id: 'd', name: 'Drain', maker: '', sku: '', product: '', count: 2, unit: 'piece', note: '', price: 50, source: '', verified: false }];
  job.offer = { ...job.offer, markupPercent: 20, taxPercent: 10, taxOn: 'materials', depositPercent: 50, labor: [line({ text: 'Prep', per: 'hour', count: 3, rate: 40.5 }), line({ text: 'Tear out' }), line({ text: 'Seal', rate: 100, optional: true })], lines: [{ id: 'd', text: 'Discount', amount: -21.5, optional: false }, { id: 'e', text: 'Extra', amount: 30, optional: true }] };
  // 100 with 20% is 120; 121.50; -21.50. Tax on the 120 only.
  let p = priceOf(job);
  assert.deepEqual(p.lines, [{ text: 'Materials', amount: 120 }, { text: 'Prep', amount: 121.5, detail: '3 hours' }, { text: 'Discount', amount: -21.5 }]);
  assert.deepEqual([p.cost, p.subtotal, p.tax, p.total, p.deposit, p.missing], [100, 220, 12, 232, 116, ['Tear out (no rate)']]);
  assert.deepEqual(p.options.map(o => o.amount), [100, 30]);
  job.offer = { ...job.offer, taxOn: 'everything' }; p = priceOf(job);
  assert.deepEqual([p.tax, p.total, p.options.map(o => o.amount)], [22, 242, [110, 33]]);
});

test('an estimate starts with the work in the drawing at the usual rates, and leaves what is there', () => {
  const job = rooms(), first = startLabor(job, noUsual());
  assert.deepEqual(first.map(l => l.of), ['typed', 'typed', 'waterproofing', 'wet-floors', 'floors', 'walls', 'niches', 'trim', 'typed']); assert.ok(first.every(l => l.rate === null && !l.optional));
  assert.deepEqual([first.find(l => l.of === 'walls')!.per, first.find(l => l.of === 'trim')!.per], ['m2', 'm']);
  job.offer = { ...job.offer, from: 'Hill Tile', taxPercent: 8, labor: first.map(l => l.of === 'walls' ? { ...l, rate: 90 } : l.text === 'Prep walls and floor' ? { ...l, rate: 55 } : l) };
  const usual = learn(noUsual(), job.offer), again = readUsual(writeUsual(usual)); assert.deepEqual(again, usual); assert.equal(usual.labor.length, 2, 'only what has a rate');
  const next = rooms(); next.offer = { ...next.offer, taxPercent: 5, labor: [line({ text: 'My floors', of: 'floors', per: 'm2', rate: 70 })] };
  const o = startOffer(next, usual);
  assert.deepEqual([o.from, o.taxPercent, o.showPrice], ['Hill Tile', 5, true], 'what was entered stays');
  assert.deepEqual(o.labor.filter(l => l.of === 'floors').map(l => l.text), ['My floors']); assert.equal(o.labor.find(l => l.of === 'walls')!.rate, 90); assert.equal(o.labor.find(l => l.text === 'Prep walls and floor')!.rate, 55);
  assert.equal(new Set(o.labor.map(l => l.id)).size, o.labor.length); writeJob({ ...next, offer: o });
  // A rate by the square metre is not a rate by the square foot.
  assert.equal(startLabor({ ...rooms(), units: 'in' }, usual).find(l => l.of === 'walls')!.rate, null);
  // A later rate for the same work takes the place of the older one.
  assert.deepEqual(learn(usual, { ...job.offer, labor: [line({ text: 'set wall tile', of: 'walls', per: 'm2', rate: 95 })] }).labor.map(l => l.rate).sort(), [55, 95]);
  assert.throws(() => readUsual('{"kind":"tile-usual"}'), /missing/);
});

test('the proposal says what is laid, with what, for how much, and what is left out', () => {
  const job = shower(); job.client = 'Ann <A>';
  job.offer = { ...startOffer(job, noUsual()), from: 'Hill Tile\n12 Main St', excludes: 'Plumbing & glass', terms: 'Rest when done', depositPercent: 40, taxPercent: 8.25 };
  job.offer.labor = job.offer.labor.map((l, i) => ({ ...l, rate: 10 + i }));
  const html = proposalHtml(job, 'December 24, 2026'), p = priceOf(job);
  for (const x of ['Hill Tile\n12 Main St', 'Good until January 23, 2027', 'For Ann &lt;A&gt;', 'Veined marble 12 x 24', 'Not included', 'Plumbing &amp; glass', 'Set shower floor tile', 'Tax, 8.25% on materials', 'Accepted', `$${p.total.toLocaleString('en-US', { minimumFractionDigits: 2 })}`]) assert.ok(html.includes(x), x);
  assert.ok(!/undefined|NaN/.test(html));
  const total = proposalHtml({ ...job, offer: { ...job.offer, itemized: false } }, 'December 24, 2026'); assert.ok(!total.includes('Set shower floor tile')); assert.ok(total.includes('Work and materials'));
  assert.equal(until('December 24, 2026', 0), null); assert.equal(until('today', 5), null);
});

test('jobs of version 23 open with their lines, and a rate in the wrong unit is refused', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v23.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 23); assert.equal(old.offer.lines.length, 2); assert.deepEqual(readJob(JSON.stringify(old)), addOffer(old));
  const job = rooms(); job.offer = { ...job.offer, labor: [line({ of: 'walls', per: 'hour' })] };
  assert.throws(() => writeJob(job), /walls is counted by sqft or m2, not by hour/);
});
