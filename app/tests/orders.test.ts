// Change orders: amounts worked out by hand, what was agreed in all, and that nothing written down changes by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, backTo } from '../src/core/approve.ts';
import { describeChanges } from '../src/core/changes.ts';
import { findings } from '../src/core/findings.ts';
import { newPlan, tasksOf, withTime } from '../src/core/days.ts';
import { readJob, SCHEMA_VERSION, writeJob, type FieldLayer, type Job, type Labor, type Order } from '../src/core/job.ts';
import { agreedOf, atAgreedPrices, contractOf, costOf, daysOf, draft, isBehind, scopeChanges, withExtras, withOrder, withoutOrder, writeOrder } from '../src/core/orders.ts';
import { priceOf } from '../src/core/price.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { siteHtml } from '../src/install/package.ts';
import { changeOrderHtml } from '../src/share/changeOrder.ts';

const line = (text: string, of: Labor['of'], rate: number, per: Labor['per'] = 'm2'): Labor => ({ id: text.toLowerCase().replaceAll(' ', '-'), text, of, count: 1, per, rate, optional: false });
/** A dry floor of 2 x 3 m at 50 a m², a wall of 4 x 2 m at 60, niches at 275; 10% tax on everything: 300 + 480 + 78 = 858. */
function rooms(): Job {
  const job = newJob('j', 'J', 'mm');
  job.materials.push({ ...newMaterial('tile'), id: 't', name: 'White', size: [198, 98] }, { ...newMaterial('tile'), id: 'u', name: 'Blue', size: [198, 98] });
  const floor = newSurface('floor', 'Floor', 'floor', 2000, 3000), wall = newSurface('wall', 'Wall', 'wall', 4000, 2000); floor.place.x = 9000;
  job.surfaces = [floor, wall]; job.layers = ['floor', 'wall'].map(s => ({ ...newField(`f-${s}`, 'Field', s, 't'), edgeJoint: 0 }));
  job.offer = { ...job.offer, showPrice: true, materials: false, labor: [line('Set floor tile', 'floors', 50), line('Set wall tile', 'walls', 60), line('Niches', 'niches', 275, 'piece')], taxPercent: 10, taxOn: 'everything' };
  return job;
}
const agreed = (job = rooms(), total: number | null = priceOf(job).total): Job => ({ ...job, approvals: [approve(job, { by: 'Ann', role: 'client', on: '2026-12-01', note: '', total, surfaces: job.surfaces.map(s => s.id) })] });
const edit = (job: Job, change: (j: Job) => void): Job => { const j = structuredClone(job); change(j); return readJob(writeJob(j)); };
const withNiche = (job: Job) => edit(job, j => { j.surfaces[1].openings = [newOpening('n', 'Niche', 'niche', 1000, 500, 500, 1000)]; });
const add = (job: Job, o: Order): Job => readJob(writeJob({ ...job, orders: withOrder(job, o) })), yes = (o: Order): Order => ({ ...o, state: 'agreed', settled: { by: 'Ann', on: '2026-12-10' } });

test('a niche added after the approval: less wall tile, one niche, tax, and an amount of one’s own', () => {
  const job = agreed(); assert.equal(job.approvals[0].total, 858); assert.ok(draft(job)!.nothing); assert.throws(() => writeOrder(job, { on: '2026-12-05' }), /Nothing is different/);
  const now = withNiche(job), d = draft(now)!;
  // The niche is 0.5 x 1 m: 7.5 m² of wall at 60 is 30 less; one niche is 275; 10% of 245 is 24.50.
  assert.deepEqual(d.cost, { lines: [{ text: 'Set wall tile', detail: '8 m² → 7.5 m²', amount: -30 }, { text: 'Niches', detail: '0 pieces → 1 piece', amount: 275 }], tax: 24.5, amount: 269.5, missing: [] });
  assert.deepEqual(d.changes, ['Wall: new niche, Niche, 500 mm × 1000 mm']);
  const o = writeOrder(now, { on: '2026-12-05', title: 'A niche', extras: [{ id: 'x', text: 'Extra trip', amount: 40 }] });
  assert.deepEqual([o.number, o.state, o.tax, o.amount, o.days, o.contract, o.base], [1, 'waiting', 28.5, 313.5, null, now.approvals[0].id, now.approvals[0].id]);
  const less = withExtras(add(now, o), o, []); assert.deepEqual([less.tax, less.amount, less.changes], [24.5, 269.5, o.changes]);

  // Waiting, it does not count. Agreed, it does, and the next one is compared with it.
  const waits = add(now, o); assert.equal(agreedOf(waits)!.total, 858);
  const done = add(now, yes(o)); assert.equal(agreedOf(done)!.total, 1171.5); assert.ok(draft(done)!.nothing);
  const next = edit(done, j => { j.surfaces = j.surfaces.filter(s => s.id !== 'floor'); j.layers = j.layers.filter(l => l.surface !== 'floor'); }), two = writeOrder(next, { on: '2026-12-12' });
  assert.deepEqual([two.number, two.base, two.amount, two.changes], [2, o.id, -330, ['Left out: Floor']]); assert.equal(agreedOf(add(next, yes(two)))!.total, 841.5);
  // Declined, it keeps its number, and what was agreed is a click away.
  const no = add(next, { ...two, state: 'declined', settled: { by: 'Ann', on: '2026-12-13' } }); assert.equal(agreedOf(no)!.total, 1171.5); assert.equal(writeOrder(no, { on: '2026-12-14' }).number, 3);
  const back = readJob(writeJob({ ...no, ...backTo(no, agreedOf(no)!.last) })); assert.ok(draft(back)!.nothing); assert.equal(back.surfaces.length, 2); assert.equal(back.orders!.length, 2);
});

test('agreed prices are held, unless today’s are asked for; what is bought already is not money back', () => {
  const job = agreed(edit(rooms(), j => { j.offer.materials = true; j.offer.taxPercent = 0; j.offer.markupPercent = 10; j.rules.wastePercent = 0; j.materials.find(m => m.id === 't')!.price = { amount: 1, per: 'piece' }; }));
  const now = edit(withNiche(job), j => { j.offer.labor[1].rate = 70; j.offer.markupPercent = 50; j.materials.find(m => m.id === 't')!.price = { amount: 2, per: 'piece' }; j.onHand = [{ material: 't', count: 100 }]; });
  const { held } = draft(now)!; assert.deepEqual(held, ['White: $1.00, now $2.00', 'Set wall tile: $60.00, now $70.00', 'Added to materials: 10%, now 50%']);
  const kept = draft(now)!.cost, wall = (c: typeof kept) => c.lines.find(l => l.text === 'Set wall tile')!.amount; assert.equal(wall(kept), -30);
  assert.deepEqual(kept, draft(withNiche(job))!.cost, 'the same as if no price had changed');
  assert.equal(wall(draft(now, false)!.cost), 7.5 * 70 - 480);
  assert.equal(writeOrder(now, { on: '2026-12-05' }).hold, true); assert.equal(atAgreedPrices(job, job).held.length, 0);
  // Another product under the same id has its own price.
  const other = edit(job, j => { const m = j.materials.find(m => m.id === 't')!; m.name = 'Green'; m.price = { amount: 3, per: 'piece' }; }); assert.deepEqual(draft(other)!.held, []); assert.ok(draft(other)!.cost.amount > 0);
  // Needed in another amount and never priced: named, not guessed.
  const bare = agreed(edit(rooms(), j => { j.offer.materials = true; })); assert.ok(draft(withNiche(bare))!.cost.missing.includes('White')); assert.deepEqual(draft(bare)!.cost.missing, []);
});

test('what changed is said in words for the client, once for all places it is in', () => {
  const was = rooms(), say = (change: (j: Job) => void) => scopeChanges(was, edit(was, change)), f = (j: Job, i: number) => j.layers[i] as FieldLayer;
  assert.deepEqual(say(() => {}), []); assert.deepEqual(say(j => { j.name = 'Other'; j.materials[0].source = 'x'; f(j, 0).name = 'Renamed'; }), []);
  assert.deepEqual(say(j => { f(j, 1).material = 'u'; }), ['Wall, tile: White → Blue']); assert.deepEqual(say(j => { f(j, 0).material = f(j, 1).material = 'u'; }), ['Floor, Wall, tile: White → Blue']);
  assert.deepEqual(say(j => { f(j, 0).joint = 5; }), ['Floor, joints: 3.2 mm → 5 mm']);
  assert.match(say(j => { f(j, 1).pattern = { type: 'herringbone' } as any; }).join(), /^Wall, pattern: .* → herringbone$/); assert.deepEqual(say(j => { f(j, 1).origin = [50, 0]; }), ['Wall: the tile starts in another place']);
  assert.deepEqual(say(j => { j.surfaces[1].outline = [[0, 0], [4100, 0], [4100, 2000], [0, 2000]]; }), ['Wall: 4000 mm × 2000 mm → 4100 mm × 2000 mm']);
  assert.deepEqual(say(j => { j.offer.lines.push({ id: 'd', text: 'Delivery', amount: 80, optional: false }); j.offer.labor.push({ ...line('Prep', 'typed', 65, 'hour'), count: 6 }); }), ['Added work: Prep, 6 hours', 'Added work: Delivery']);
  assert.deepEqual(costOf(was, edit(was, j => { j.offer.lines.push({ id: 'd', text: 'Delivery', amount: 80, optional: true }); }), []).lines, [], 'an option is not in the price');
  // Whatever changes a piece is told, also when no rule above has a word for it.
  assert.deepEqual(say(j => { j.materials.find(m => m.id === 't')!.thickness = 12; }).length > 0, true);
});

test('days later come from the work plan, and only where the changed work has a time', () => {
  const job = rooms(), m2 = 1e6, plan = (floors: number | null) => [...tasksOf(job).keys()].reduce((p, t) => withTime(p, t, t === 'floors' ? floors : t === 'walls' ? 4 * m2 : t === 'grout' ? 20 * m2 : 0), { ...newPlan(), weekends: true }), out = (j: Job) => edit(j, x => { x.surfaces = x.surfaces.filter(s => s.id !== 'floor'); x.layers = x.layers.filter(l => l.surface !== 'floor'); });
  assert.equal(daysOf(job, out(job)).days, null); const a = { ...job, plan: plan(3 * m2) }; assert.equal(daysOf(a, a).days, 0); assert.ok(daysOf(a, out(a)).days! <= -2, 'two days of floor less');
  const b = { ...job, plan: plan(null) }; assert.match(daysOf(b, out(b)).why, /no time in the work plan/); assert.equal(daysOf(b, withNiche(b)).days, 0);
});

test('work that is done and goods that are here are pointed out before the price goes to the client', () => {
  const now = edit(agreed(), j => { (j.layers[1] as FieldLayer).material = 'u'; (j.layers[0] as FieldLayer).material = 'u'; j.site.work = [{ id: 'w', surface: 'wall', on: '2026-12-03', what: 'Tile set', by: '', note: '' }]; j.site.lots = [{ id: 'l', material: 't', lot: 'B7', note: '' }]; });
  const h = draft(now)!.hints; assert.equal(h.length, 2); assert.match(h[0], /Wall \(Tile set, 2026-12-03\)/); assert.match(h[1], /^Not needed any more: White\. White is here already/);
});

test('the paper adds up, says what was agreed, and stays as it was written', () => {
  const now = withNiche(agreed()), o = writeOrder(now, { on: '2026-12-05', title: 'A niche & shelf', reason: 'Asked for on site', days: 2 }), job = add(now, o), html = changeOrderHtml(job, o);
  for (const t of ['Change order 1', 'A niche &amp; shelf', 'December 5, 2026', '8 m² → 7.5 m²', '+$269.50', 'Agreed on December 1, 2026', '$858.00', '$1,127.50', '2 days later', 'data-surface="wall"', 'Signature']) assert.ok(html.includes(t), t);
  assert.ok(!html.includes('data-surface="floor"'), 'only what looks different is drawn');
  const later = edit(job, j => { j.offer.labor[1].rate = 500; (j.layers[1] as FieldLayer).joint = 6; }); assert.equal(changeOrderHtml(later, later.orders![0]), html); assert.equal(isBehind(o, draft(job, o.hold, o.extras)!), false); assert.equal(isBehind(later.orders![0], draft(later)!), true);
  const again = writeOrder(later, { on: '2026-12-06' }); assert.deepEqual([again.id, again.number, again.title, again.days], [o.id, 1, 'A niche & shelf', 2]); assert.equal(again.changes.length, 2);
  const total = edit(job, j => { j.offer.itemized = false; }), short = writeOrder(total, { on: '2026-12-05' }); assert.ok(!changeOrderHtml(add(total, short), short).includes('Set wall tile'));
});

test('an agreed change order takes the place of the approval on the drawing and in the record', () => {
  const now = withNiche(agreed()), wall = (j: Job) => findings(j, j.surfaces[1]).wrong.filter(w => w.startsWith('Changed since')); assert.equal(wall(now).length, 1);
  const job = add(now, yes(writeOrder(now, { on: '2026-12-05' }))); assert.equal(wall(job).length, 0); assert.match(siteHtml(job, 'today'), /Change order 1<br><span>As approved: Floor, Wall/);
  assert.equal(wall(edit(job, j => { (j.layers[1] as FieldLayer).joint = 6; })).length, 1);
  const o = job.orders![0]; assert.deepEqual(describeChanges(now, job), ['Change order 1: written']); assert.deepEqual(describeChanges(add(now, { ...o, state: 'waiting', settled: null }), job), ['Change order 1: agreed by Ann, 2026-12-10']); assert.deepEqual(describeChanges(job, { ...job, orders: withoutOrder(job, o.id) }), ['Change order 1: taken back']);
});

test('which approval counts, and older files', () => {
  assert.equal(draft(rooms()), null); assert.throws(() => writeOrder(rooms(), { on: '2026-12-05' }), /not agreed to anything yet/);
  const job = agreed(), who = { by: 'Ann', role: 'client', on: '2026-12-08', note: '', surfaces: ['wall'] } as const, make = (total: number | null, role: 'client' | 'installer' = 'client') => ({ ...job, approvals: [...job.approvals, { ...approve(job, { ...who, surfaces: ['wall'], role, total }) }] });
  assert.equal(contractOf(make(null))!.total, 858, 'an approval of looks alone does not end the price'); assert.equal(contractOf(make(900))!.total, 900); assert.equal(contractOf(make(900, 'installer'))!.total, 858);
  const open = agreed(rooms(), null); assert.equal(agreedOf(open)!.total, null); const o = writeOrder(withNiche(open), { on: '2026-12-05' }); assert.equal(o.amount, 269.5); assert.ok(!changeOrderHtml(add(withNiche(open), o), o).includes('New total'));
  assert.throws(() => writeJob({ ...withNiche(job), approvals: [], orders: [o] }), /there is no approval/);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v36.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 36); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
