// Was it worth it over all jobs: averages, what they rest on, and what is kept, each number worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { receiptRows, receiptsCsv } from '../src/core/billsList.ts';
import { readJob, writeJob, type Job, type Labor } from '../src/core/job.ts';
import { noUsual, readUsual, writeUsual } from '../src/core/price.ts';
import { addHours, addReceipt, setLeft } from '../src/core/result.ts';
import { jobKinds, jobResult, keepAll, keepWastes, kindsWords, resultsOf, wasteOfWays, worthKeeping } from '../src/core/resultsAll.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import type { Way } from '../src/core/ways.ts';
import { allReceipts, allResults } from '../server/results.ts';

const rate = (of: Labor['of'], text: string, rate: number, per: Labor['per']): Labor => ({ id: text.toLowerCase().replaceAll(' ', '-'), text, of, count: 1, per, rate, optional: false });
type Hours = [task: 'walls' | 'floors' | 'grout' | null, hours: number, people?: number][];
/** A field `wide` x 2 m in whole tiles of 198 x 98 with 2 mm joints. The client buys the materials, so income is the labor: the rate for each m², and 80 for the clean up. */
function done(id: string, wide: number, set: 'walls' | 'floors', per: number, hours: Hours, o: { on?: string | null; paid?: number[]; other?: number; bought?: number; up?: number; currency?: string } = {}): Job {
  const start = newJob(id, id.toUpperCase(), 'mm'), m = newMaterial('tile'), s = newSurface('s', 'Field', set === 'floors' ? 'floor' : 'wall', wide, 2000);
  let job: Job = { ...start, currency: o.currency ?? '$', materials: [...start.materials, { ...m, id: 't', name: 'White', size: [198, 98], pack: { ...m.pack, kind: 'box', pieces: 50, area: null } }], surfaces: [{ ...s, place: { ...s.place, z: o.up ?? s.place.z } }], layers: [{ ...newField('f', 'Field', 's', 't'), joint: 2, edgeJoint: 0 }] };
  job = { ...job, offer: { ...job.offer, showPrice: true, materials: false, labor: [rate(set, set === 'floors' ? 'Set floor tile' : 'Set wall tile', per, 'm2'), rate('typed', 'Protect and clean up', 80, 'job')] } };
  for (const [task, h, people = 1] of hours) job = { ...job, ...addHours(job, { task, hours: h, people, on: '2026-11-02', note: '' }) };
  for (const amount of o.paid ?? []) job = { ...job, ...addReceipt(job, { on: '2026-11-01', kind: 'materials', from: 'Showroom', text: 'thinset', amount }) };
  if (o.other) job = { ...job, ...addReceipt(job, { on: '2026-11-03', kind: 'other', from: 'Dump', text: '', amount: o.other }) };
  if (o.bought) job = { ...job, ...setLeft(job, 't', { count: 0, bought: jobTakeoff(job).items.find(i => i.material.id === 't')!.used * o.bought }) };
  return readJob(writeJob({ ...job, site: { ...job.site, closing: o.on === null ? undefined : { finished: o.on ?? '2026-11-10', promise: '' } } }));
}
/** 8 m²: 320 + 80 = 400, less 100 is 300 in 10 hours: 30 an hour. Tile set in 4 hours by two. */
const a = done('a', 4000, 'walls', 40, [['walls', 4, 2], ['grout', 2]], { paid: [120, -20], bought: 1.10 });
/** 16 m²: 640 + 80 = 720, less 120 and 40 is 560 in 24 hours: 23.33 an hour. */
const b = done('b', 8000, 'walls', 40, [['walls', 16], ['grout', 8]], { on: '2026-12-01', paid: [120], other: 40, bought: 1.04 });
/** 8 m²: 400 + 80 = 480 in 8 hours: 60 an hour. */
const c = done('c', 4000, 'floors', 50, [['floors', 8]]);
/** In the middle of it: 1 hour so far. */
const d = done('d', 4000, 'walls', 40, [['walls', 1]], { on: null });
const all = [a, b, c, d].map(j => jobResult(j)), near = (x: number, y: number, words?: string) => assert.ok(Math.abs(x - y) < 1e-6, `${words ?? ''} ${x} is not ${y}`);

test('what an hour brought in, over all finished jobs and by kind, goes by all hours and not by the mean of the jobs', () => {
  const r = resultsOf(all, null); assert.deepEqual(r.jobs.map(j => [j.id, j.result.perHour, j.result.finished]), [['c', 60, true], ['a', 30, true], ['b', 23.33, true], ['d', 400, false]]);
  assert.deepEqual(r.jobs.map(j => [j.materials, j.result.other, j.result.hours, j.result.income]), [[0, 0, 8, 480], [100, 0, 10, 400], [120, 40, 24, 720], [0, 0, 1, 400]]);
  // 300 + 560 + 480 = 1340 in 10 + 24 + 8 = 42 hours.
  assert.deepEqual(r.all, { jobs: 3, low: 23.33, high: 60, hours: 42, left: 1340, perHour: 31.9 });
  // Walls: 860 in 34 hours is 25.29; the mean of the two jobs would be 26.67.
  assert.deepEqual(r.kinds, [{ kind: 'floor', jobs: 1, low: 60, high: 60, hours: 8, left: 480, perHour: 60 }, { kind: 'walls', jobs: 2, low: 23.33, high: 30, hours: 34, left: 860, perHour: 25.29 }]);
  assert.equal(r.finished, 3); assert.match(r.notes.join(' '), /One job is not marked as finished: listed, but in no average/); assert.deepEqual(r.jobs.map(j => j.on), ['2026-11-10', '2026-11-10', '2026-12-01', '2026-11-02']);
});

test('speeds, rates and waste over the finished jobs, with the lowest and highest', () => {
  const r = resultsOf(all, 50), walls = r.speeds.find(s => s.task === 'walls')!;
  // 24 m² in 4 + 16 hours; the unfinished job would have said 8 m² in one.
  near(walls.perHour, 1.2e6); near(walls.low, 1e6); near(walls.high, 2e6); assert.deepEqual([walls.jobs, walls.of], [2, [1, 2]]); assert.equal(r.speeds.find(s => s.task === 'floors')!.jobs, 1);
  // Hours with grout: 10 for 8 m² is 62.50 at 50 an hour, 24 for 16 m² is 75, together 34 for 24 m² is 70.83.
  assert.deepEqual(r.rates.map(x => [x.labor.of, x.per, x.jobs, x.charged, x.needed, x.low, x.high]).toSorted(), [['floors', 'm²', 1, 50, 50, 50, 50], ['walls', 'm²', 2, 40, 70.83, 62.5, 75]]); assert.deepEqual(resultsOf(all, null).rates, []);
  // 10% over 410 tiles and 4% over 810, each with a sliver of a tile at the end of its rows: 41 + 32.4 is 73.4 of 1220 tiles.
  near(r.waste!.waste, 73.4 / 12.2); near(r.waste!.low, 4); near(r.waste!.high, 10); assert.deepEqual([r.waste!.allow, r.waste!.jobs], [7, 2]);
});

test('keeping takes what rests on two jobs or more, for days of the kept length, and leaves the rest and the jobs alone', () => {
  const r = resultsOf(all, 50), before = all.map(j => writeJob(j.job)), was = { ...noUsual(), hour: 50, markupPercent: 12, labor: [rate('walls', 'Walls, my words', 38, 'm2'), rate('floors', 'Floors', 45, 'm2')].map(({ id: _, ...l }) => l), pace: { weekends: true, hours: 10, times: [{ task: 'floors' as const, value: 5e6 }, { task: 'walls' as const, value: 6e6 }] } };
  const now = keepAll(was, r); assert.deepEqual(now.pace!.times.map(t => [t.task, Math.round(t.value)]).toSorted(), [['floors', 5e6], ['grout', 24e6], ['walls', 12e6]], 'grout: 24 m² in 10 hours'); assert.deepEqual([now.pace!.weekends, now.pace!.hours, now.hour, now.markupPercent], [true, 10, 50, 12]);
  assert.deepEqual(now.labor.map(l => [l.text, l.rate]), [['Walls, my words', 70.83], ['Floors', 45]]); assert.deepEqual(readUsual(writeUsual(now)), now); assert.deepEqual(keepAll(now, r), now, 'pressing twice changes nothing more');
  const way = (id: string, of: Way['for'], waste: Way['waste']): Way => ({ id, name: id, note: '', for: of, build: null, trim: null, spacing: null, waste }) as unknown as Way, ways = [way('walls', ['walls'], [15, 40]), way('any', [], null)];
  assert.deepEqual(wasteOfWays(r, ways).map(x => [x.way.id, x.waste.allow, x.waste.jobs]), [['walls', 7, 2]]); assert.deepEqual(keepWastes(r, ways).map(w => w.waste), [[7, 40], null]); assert.equal(worthKeeping(r, ways), 4);
  assert.deepEqual(all.map(j => writeJob(j.job)), before);
  // One job alone: said, but not kept.
  const one = resultsOf([all[0]], 50); assert.equal(one.speeds[0].jobs, 1); assert.equal(worthKeeping(one, ways), 0); assert.equal(keepAll(was, one), was); assert.equal(keepWastes(one, ways), ways);
});

test('other money is not added up, and nothing finished gives no average', () => {
  const euro = jobResult(done('e', 4000, 'walls', 40, [['walls', 4]], { currency: '€' })), r = resultsOf([...all, euro], 50); assert.deepEqual([r.currency, r.other, r.all!.jobs, r.all!.perHour], ['$', ['€'], 3, 31.9]); assert.equal(r.speeds.find(s => s.task === 'walls')!.jobs, 3); assert.equal(r.rates.find(x => x.labor.of === 'walls')!.jobs, 2); assert.match(r.notes.join(' '), /averaged over jobs in \$\. Jobs in € are listed/);
  const open = resultsOf([all[3]], 50); assert.deepEqual([open.all, open.kinds, open.speeds, open.rates, open.waste], [null, [], [], [], null]); assert.deepEqual(resultsOf([], null).jobs, []);
});

test('the kind of a job comes from the drawing', () => {
  const sample = (name: string) => jobKinds(readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')));
  assert.deepEqual(['walk-in-shower', 'kitchen-backsplash', 'painted-kitchen', 'mosaic-panel'].map(n => sample(n)[0]), ['shower', 'backsplash', 'backsplash', 'panel']); assert.equal(kindsWords(sample('marble-bathroom')), 'Shower, with floor'); assert.equal(sample('entryway')[0], 'floor');
  assert.equal(all[0].kinds[0], 'walls'); assert.equal(jobKinds(done('u', 4000, 'walls', 40, [], { up: 900 }))[0], 'backsplash', 'tile that starts at the height of a counter');
});

test('receipts and credits of all jobs are one table', () => {
  const back: Job = { ...a, name: 'Smith, bath', client: '=SUM(A1)', supply: [{ id: 'o', number: 3, to: 'Tile House', on: '2026-10-20', sent: null, need: null, ship: '', note: '', lines: [{ key: 'material/t', name: 'White', maker: '', sku: '', count: 9, unit: 'box', came: [{ on: '2026-10-25', count: 9, lot: '', note: '' }] }],
    back: [{ id: 'r', number: 1, on: '2026-11-12', why: 'over', note: '', lines: [{ key: 'material/t', count: 2 }], swap: false, expect: 50, credit: { on: '2026-11-20', amount: 45.5 } }, { id: 'q', number: 2, on: '2026-11-13', why: 'over', note: '', lines: [{ key: 'material/t', count: 1 }], swap: false, expect: 25, credit: null }] }] }, rows = receiptRows([b, back, d]);
  assert.deepEqual(rows.map(r => r.slice(0, 9)), [['2026-11-01', 'B', '', 'Showroom', 'thinset', 'Materials', 120, '', '$'], ['2026-11-01', 'Smith, bath', '=SUM(A1)', 'Showroom', 'thinset', 'Materials', 120, '', '$'], ['2026-11-01', 'Smith, bath', '=SUM(A1)', 'Showroom', 'thinset', 'Materials', '', 20, '$'], ['2026-11-03', 'B', '', 'Dump', '', 'Other cost', 40, '', '$'], ['2026-11-20', 'Smith, bath', '=SUM(A1)', 'Tile House', 'Return 1 of order 3: 2 boxes White', 'Returned goods', '', 45.5, '$']]);
  assert.deepEqual(rows.map(r => !!r[9]), [false, false, true, false, true], 'money back in two places is pointed at'); assert.ok(receiptsCsv([back]).startsWith('\ufeffDate,Job,Client,Supplier,What,Kind,Amount,Credit,Currency,Note\r\n')); assert.ok(receiptsCsv([back]).includes('"Smith, bath",\'=SUM(A1),Showroom'));
});

test('the assistant reads them all, and keeps the averages only when asked', async () => {
  const texts = new Map([a, b, c, d].map(j => [j.id, writeJob(j)])), kept = new Map<string, string>(), wrote: string[] = [];
  const client = { list: async () => [...texts.keys(), 'broken'].map(id => ({ id, name: id })), read: async (id: string) => ({ text: texts.get(id) ?? '{"spent"', rev: '1' }), shared: async (n: string) => ({ text: kept.get(n) ?? null, rev: '' }), setShared: async (n: string, t: string) => { kept.set(n, t); wrote.push(n); return { rev: '2' }; } } as unknown as Parameters<typeof allResults>[0];
  const first = await allResults(client); assert.deepEqual(wrote, []); assert.match(first, /left out: broken\./); assert.match(first, /AN HOUR OF WORK brought in \$31\.90 \(3 jobs, \$23\.33 to \$60\.00\)\. Nobody has said/); assert.match(first, /- Floor: \$60\.00 an hour, 8 h \(one job ONLY\)/); assert.match(first, /- D \(d\), Dry walls, NOT finished/); assert.match(first, /- walls \(Set wall tile\): 9\.6 \(2 jobs, 8 to 16\)/);
  assert.match(await allResults(client, { hour: 50 }), /- walls \(Set wall tile\): \$70\.83 a m², charged \$40\.00 \(2 jobs, \$62\.50 to \$75\.00\)/); assert.equal(readUsual(kept.get('usual')!).hour, 50); assert.equal(readUsual(kept.get('usual')!).labor.length, 0);
  const said = await allResults(client, { keep: true }); assert.match(said, /^Kept for the next work plan[^\n]*: 3 averages/); assert.match(said, /kept: \$70\.83/); assert.deepEqual(readUsual(kept.get('usual')!).labor.map(l => [l.of, l.rate]), [['walls', 70.83]]); assert.deepEqual([...texts.values()], [a, b, c, d].map(j => writeJob(j)));
  assert.match(await allReceipts(client), /2026-11-03,B,,Dump,,Other cost,40,,\$,/);
});
