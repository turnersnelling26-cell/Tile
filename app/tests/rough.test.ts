// A rough price for the first phone call: counted by hand, held back while a number is missing, set beside agreed jobs, and turned into a job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve } from '../src/core/approve.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { learn, noUsual, readUsual, workIn, writeUsual, type Usual } from '../src/core/price.ts';
import { draftOf, jobFrom, newRough, noCosts, pastOf, readSize, ROUGH_KINDS, roughMessage, roughOf, roundOut, spaceWords, withRate, type RoughCosts, type RoughKind } from '../src/core/rough.ts';

const rate = (of: 'floors' | 'walls' | 'wet-floors' | 'tops' | 'boards' | 'waterproofing', r: number) => ({ of, text: `Rate for ${of}`, count: 1, per: 'sqft' as const, rate: r, optional: false });
const usual: Usual = { ...noUsual(), labor: [rate('floors', 14), rate('walls', 18), rate('wet-floors', 25), rate('tops', 20), rate('boards', 4), rate('waterproofing', 5), { ...rate('floors', 250), of: 'niches', per: 'piece' }] }, costs: RoughCosts = { per: 'sqft', tile: [4, 9], wet: 13, dry: 3, least: null, room: 10 };
const floor = newRough('floor', 'in'), price = (s = [floor], u = usual, c = costs, extra: number | null = null) => roughOf(s, 'in', u, c, extra, []);

test('a floor comes to what one works out by hand', () => {
  // 10 x 8 ft: 80 sq ft x 1.1 x $4 = 352 or x $9 = 792; 80 x 3 = 240; 80 x 14 = 1120. Together 1712 to 2152, and 10% on the upper end is 2367.20.
  const r = price(); assert.deepEqual(r.missing, []); assert.deepEqual(r.range, [1700, 2400]); assert.deepEqual(r.lines.map(l => [Math.round(l.low), Math.round(l.high)]), [[352, 792], [240, 240], [1120, 1120], [0, 215]]);
  // With 20% on what is bought and 10% tax on that: goods 710.40 to 1238.40, and with the work 1901.44 to 2482.24, which 10% makes 2730.46.
  assert.deepEqual(price([floor], { ...usual, markupPercent: 20, taxPercent: 10 }).range, [1900, 2750]);
  assert.deepEqual(price([floor], usual, { ...costs, least: 2000 }).range, [2000, 2400]); assert.deepEqual(price([{ ...floor, width: 304.8, depth: 304.8 }], usual, { ...costs, least: 600 }).range, [600, 600]);
  assert.deepEqual(price([floor], usual, costs, 1000).range, [2700, 3400]); assert.deepEqual(roundOut([1001, 4999]), [1000, 5000]);
});

test('a shower has board, waterproofing and its own cost of goods, and a dry floor beside it does not take them', () => {
  const shower = newRough('shower', 'in'), r = price([shower, floor]), line = (t: RegExp) => r.lines.filter(l => t.test(l.text)); assert.equal(r.kind, 'shower'); assert.deepEqual(r.missing, []);
  const goods = line(/^Board, mortar/); assert.equal(goods.length, 2); const dry = goods.find(l => /dry/.test(l.text))!; assert.equal(Math.round(dry.high), 240);
  // Board: walls of 5 + 3 + 3 ft by 7 ft are 77 sq ft, and what the curb adds is little.
  const board = line(/boards/)[0]; assert.ok(board.high >= 77 * 4 && board.high < 88 * 4, String(board.high)); assert.equal(line(/waterproofing/).length, 1);
  assert.match(r.assumed.join(' '), /Glass, valve and other fixtures are not in it/); assert.doesNotMatch(price([shower], usual, costs, 900).assumed.join(' '), /Glass, valve/);
});

test('while something is missing there is no price and nothing to send', () => {
  const none = roughOf([floor], 'in', noUsual(), noCosts('in'), null, []); assert.equal(none.range, null); assert.equal(none.missing.length, 3); assert.deepEqual(none.open.map(l => l.of), ['floors']); assert.equal(roughMessage(none, [floor], 'in', noCosts('in'), noUsual(), null), null);
  const out = price([{ ...floor, out: true }]); assert.equal(out.range, null); assert.match(out.missing.join(), /Tear out and haul away/);
  const then = withRate(usual, out.open[0], 500), told = price([{ ...floor, out: true }], then); assert.deepEqual(told.range, [2200, 2950]) // (2152 + 500) x 1.1 = 2917.20
  assert.equal(withRate(then, out.open[0], 600).labor.length, then.labor.length);
  assert.match(roughMessage(told, [{ ...floor, out: true }], 'in', costs, then, null)!, /a floor of 10' x 8', I would expect \$2,200 to \$2,950\.[^]*taking out the old\.[^]*not a quote/);
});

test('what was kept from one job does not make every other one dearer', () => {
  const typed = (text: string, rate: number) => ({ of: 'typed' as const, text, count: 1, per: 'job' as const, rate, optional: false }), kept = { ...usual, labor: [...usual.labor, typed('Replace rotten subfloor', 800), typed('Electrician for the floor warming', 400), typed('Water test of the shower floor', 75), typed('Dumpster and dump fees', 300), typed('Protect and clean up', 100)] };
  const r = price([floor], kept); assert.deepEqual(r.range, [1800, 2500]); assert.match(r.assumed.join(' '), /Not in it: [^.]*replace rotten subfloor/); assert.ok(price([newRough('shower', 'in')], kept).lines.some(l => /Water test/.test(l.text)));
  // Taken out twice when two spaces are, and only the one that is ticked is named.
  const out = withRate(usual, price([{ ...floor, out: true }]).open[0], 500), two = [{ ...floor, out: true }, { ...newRough('tub', 'in'), out: true }], sum = (s: typeof two) => price(s, out).lines.find(l => /Tear out/.test(l.text))!.high; assert.equal(sum(two), 1000); assert.equal(sum([two[0], { ...two[1], out: false }]), 500); assert.match(roughMessage(price([two[0], { ...two[1], out: false }], out), [two[0], { ...two[1], out: false }], 'in', costs, out, null)!, /taking out the old floor\./);
});

test('a space can have tile at a price of its own', () => {
  const shower = { ...newRough('shower', 'in'), tile: [10, 20] as [number, number] }, tile = (s: Parameters<typeof price>[0]) => price(s).lines.find(l => l.text === 'Tile')!, a = tile([shower]), b = tile([floor]), both = tile([shower, floor]);
  assert.ok(Math.abs(both.low - a.low - b.low) < 0.01 && Math.abs(both.high - a.high - b.high) < 0.01); assert.match(both.detail, /\$10\.00 to \$20\.00 \(shower\), \$4\.00 to \$9\.00 \(floor\)/); assert.deepEqual(price([shower], usual, { ...costs, tile: null }).missing, []);
  assert.equal(price([{ ...shower, tile: [0, 0] }]).range, null, 'ticked, but not typed yet');
  assert.match(roughMessage(price([shower, floor]), [shower, floor], 'in', costs, usual, null)!, /tile at \$10\.00 to \$20\.00 a sq ft for the shower and \$4\.00 to \$9\.00 a sq ft for the floor/);
});

test('sizes are read as they are said', () => {
  const at = (t: string, kind: RoughKind, key: 'width' | 'depth' | 'height' = 'width') => Math.round(readSize(t, 'in', { kind }, key)! / 25.4); assert.deepEqual([at('12', 'floor'), at('60', 'shower'), at('5', 'shower'), at('7', 'shower', 'height'), at('84', 'tub', 'height'), at('18', 'backsplash', 'height'), at('7', 'steps', 'height'), at('4', 'steps'), at("5' 3", 'floor')], [144, 60, 60, 84, 84, 18, 7, 48, 63]); assert.equal(readSize('3', 'mm', { kind: 'floor' }, 'width'), 3000); assert.equal(readSize('wide', 'in', { kind: 'floor' }, 'width'), null);
});

test('every kind can be drawn, in inches and millimetres, and becomes a job with bare surfaces', () => {
  for (const kind of Object.keys(ROUGH_KINDS) as RoughKind[]) for (const units of ['in', 'mm'] as const) {
    const s = { ...newRough(kind, units), niches: kind === 'shower' || kind === 'tub' ? 2 : 0, bench: kind === 'shower' }, r = roughOf([s], units, usual, costs, null, []); assert.ok(r.range && r.range[0] > 0, `${kind} ${units}: ${r.missing}`);
    const job = readJob(writeJob(jobFrom(r, [s], units, 'Lane', 'Pat Lane', '2026-12-26'))); assert.equal(job.layers.length, 0); assert.ok(job.surfaces.length); assert.match(job.notes, /Rough price told on 2026-12-26/);
  }
  assert.throws(() => draftOf([{ ...newRough('shower', 'in'), depth: 20 }], 'in'), /Shower/); assert.equal(spaceWords({ ...newRough('shower', 'in'), width: 63.5 * 25.4, niches: 1, bench: true }, 'in'), 'a shower of 5\' 3 1/2" x 3\', tiled to 7\', with a niche and a bench');
});

test('beside it stands what clients agreed to pay for own jobs of the kind, and nothing else', () => {
  const job = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')); assert.equal(pastOf(job), null, 'nobody agreed to it');
  const agreed = { ...job, approvals: [approve(job, { by: 'Pat', role: 'client', on: '2026-11-02', note: '', total: 1500, surfaces: job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)).map(s => s.id) })] }, p = pastOf(agreed, 'ortiz')!; assert.equal(p.kind, 'backsplash'); assert.equal(p.total, 1500); assert.equal(Math.round(p.area), Math.round(workIn(job).walls));
  const s = newRough('backsplash', 'in'), r = roughOf([s], 'in', usual, costs, null, [p, { ...p, id: 'b', total: 3000 }, { ...p, kind: 'floor' }, { ...p, currency: '€' }]); assert.equal(r.past!.jobs.length, 2); const each = r.area / p.area; assert.deepEqual(r.past!.range, roundOut([1500 * each, 3000 * each]));
  assert.equal(roughOf([floor], 'in', usual, costs, null, [p]).past, null); assert.equal(roughOf([s, { ...floor, width: 500, depth: 500 }], 'in', usual, costs, null, [p]).past!.range, null, 'spaces of two kinds');
});

test('what things cost is kept with the usual rates, also when a job teaches new ones', () => {
  const kept = readUsual(writeUsual({ ...usual, rough: costs })); assert.deepEqual(kept.rough, costs); assert.deepEqual(learn(kept, draftOf([floor], 'in').offer).rough, costs);
});
