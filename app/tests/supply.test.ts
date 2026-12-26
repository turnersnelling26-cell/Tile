// Orders to suppliers: what is on them, what is missing after the drawing changed, what came, and lots that differ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeChanges } from '../src/core/changes.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { planDays, newPlan } from '../src/core/days.ts';
import { needsOf, notHere, received, stateOf, supplyOf, supplyText, withoutSupply, withSupply, writeSupply } from '../src/core/supply.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { designOnly } from '../src/core/changes.ts';
import { supplyHtml } from '../src/install/supplySheet.ts';

const bath = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8')), needs = needsOf(bath), tile = needs.filter(n => n.shelf === 'tile'), day = '2026-12-26';
const order = (job: Job, keys: string[], to = 'Daltile showroom'): Job => ({ ...job, supply: withSupply(job, writeSupply(job, { to, on: day, take: keys.map(key => ({ key })) })) });

test('every line of the buying list can be ordered once, in the packs it is sold in', () => {
  const list = jobTakeoff(bath), bought = list.items.filter(p => !p.shared && (p.packs === null || p.packs > 0)).length + list.parts.filter(p => !p.shared && p.part.count > 0).length;
  assert.equal(needs.length, bought); assert.equal(new Set(needs.map(n => n.key)).size, needs.length); assert.ok(tile.length >= 3 && tile.every(n => n.lots));
  for (const p of list.items.filter(p => !p.shared && p.packs)) assert.equal(needs.find(n => n.key === `material/${p.material.id}`)!.count, p.packs);
  assert.deepEqual(needs.filter(n => n.shelf === 'fixtures').map(n => n.maker), bath.parts.filter(p => p.fixture).map(p => p.maker));
});
test('what is ordered leaves the open list, comes back when the drawing needs more, and is named when it needs less', () => {
  const job = order(bath, tile.map(n => n.key)), s = supplyOf(job); assert.equal(s.open.length, needs.length - tile.length); assert.deepEqual(s.says, []); assert.equal(stateOf(job.supply![0]), 'written');
  assert.throws(() => writeSupply(job, { to: 'X', on: day, take: [{ key: tile[0].key }] }), /ordered already/); assert.throws(() => writeSupply(job, { to: ' ', on: day, take: [{ key: tile[0].key }] }), /who the order goes to/); assert.throws(() => writeSupply(bath, { to: 'X', on: day, take: [{ key: 'part/none' }] }), /nothing “part\/none”/);
  const more = supplyOf({ ...job, rules: { ...job.rules, wastePercent: job.rules.wastePercent + 40 } }), grown = more.open.find(n => n.shelf === 'tile')!; assert.equal(grown.missing, grown.count - grown.ordered); assert.ok(more.says.some(x => /ordered, and the drawing needs \d+ now/.test(x)));
  const one = tile[0].key.slice('material/'.length), less = supplyOf({ ...job, layers: job.layers.filter(l => !(l.type === 'field' && l.material === one)) }); assert.ok(less.says.some(x => x.startsWith(tile[0].name) && /no need of it now|more than the drawing needs now/.test(x)), less.says.join('\n'));
});
test('a delivery in two parts: what is missing, two shades named, and the lots in the site record', () => {
  let job = order(bath, tile.map(n => n.key)); const o = job.supply![0], l = o.lines.find(l => l.count > 1) ?? o.lines[0], first = Math.max(1, l.count - 1);
  job = { ...job, ...received(job, o.id, [{ key: l.key, count: first, lot: 'A12' }], day) }; assert.equal(stateOf(job.supply![0]), 'part'); assert.equal(job.supply![0].sent, day); const due = supplyOf(job).due; assert.equal(due.length, o.lines.length - (first === l.count ? 1 : 0));
  job = { ...job, ...received(job, o.id, o.lines.map(x => ({ key: x.key, count: x === l ? Math.max(1, l.count - first) : x.count, lot: 'B04' })), day) }; assert.equal(stateOf(job.supply![0]), 'came'); assert.equal(supplyOf(job).due.length, 0);
  assert.ok(supplyOf(job).says.some(x => x.startsWith(l.name) && /2 lots \(A12, B04\)/.test(x))); assert.equal(job.site.lots.find(x => `material/${x.material}` === l.key)!.lot, 'A12, B04');
  assert.throws(() => received(job, o.id, [{ key: 'part/none', count: 1 }], day), /not on order 1/);
  assert.deepEqual(readJob(writeJob(job)).supply, job.supply); assert.ok(describeChanges(bath, job).some(c => c === 'Order 1 to Daltile showroom: written')); assert.equal(designOnly(job).supply, undefined, 'an approval is about the design'); assert.equal(withoutSupply(job, o.id), undefined);
});
test('the sheet and the text for a mail have item numbers and amounts, and no prices', () => {
  const job = order(bath, needs.filter(n => !n.loose).map(n => n.key), 'Smith & Sons'), o = job.supply![0], html = supplyHtml(job, o), text = supplyText(job, o);
  for (const l of o.lines) { assert.ok(text.includes(l.name)); if (l.sku) assert.ok(text.includes(l.sku) && html.includes(l.sku.replace('&', '&amp;')), l.sku); }
  assert.match(html, /To Smith &amp; Sons/); assert.match(html, /No prices are given/); assert.match(text, /one shade and size lot/); assert.doesNotMatch(text, /\$/);
});
test('each day of the work plan names what of its things is not here', () => {
  const set = tile.find(n => n.count > 1)!, bring = planDays(bath, { ...newPlan(), times: [] }), names = bring.days.flatMap(d => d.bring.map(b => b.name)); assert.ok(!names.length || names.length > 3);
  assert.deepEqual(notHere(bath, [set.name], day), [], 'nothing before the first order'); let job = order(bath, [set.key]); job = { ...job, supply: [{ ...job.supply![0], need: '2027-01-09' }] };
  assert.deepEqual(notHere(job, [set.name, set.name], '2027-01-05'), [`${set.name}: ${set.count} ${set.unit}s still to come from Daltile showroom, asked for by 2027-01-09, which is after this day`]); assert.doesNotMatch(notHere(job, [set.name], '2027-01-10')[0], /after this day/);
  const other = needs.find(n => n.shelf === 'setting' && !n.loose)!; assert.match(notHere(job, [other.name], null)[0], /not ordered yet$/); assert.deepEqual(notHere({ ...job, ...received(job, 'order-1', [{ key: set.key, count: set.count }], day) }, [set.name], null), []);
});
