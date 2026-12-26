// How test tiles came out, what that proves for a job, the print in its fired colors, and blanks that a firing is too hot for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BLANK_HEAT, tooHot } from '../src/core/blankHeat.ts';
import { methodFindings } from '../src/core/decorPlace.ts';
import { colorsApart, colorStates, firedColors, firedJob, labOf, NEAR, recolored, stateWords, testPlan } from '../src/core/fired.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { coneCelsius } from '../src/core/kiln.ts';
import { firingPlan, newMyKiln, readMyKiln, writeMyKiln, type MyKiln } from '../src/core/myKiln.ts';
import { clayWords } from '../src/core/ownClay.ts';
import { layPattern, patternOf } from '../src/core/patternLay.ts';
import { drawn, newPrint } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { hexOf, readTest, type TestTile } from '../src/core/testTiles.ts';
import { kilnHtml } from '../src/install/kilnPage.ts';
import { asFired, firedTurn, showFired } from '../src/view/fired.ts';
import { keepTest, testList, testsSaid } from '../server/kilnTools.ts';

const GREEN = '#1f7a3a', BLUE = '#123456', CREAM = '#ffffee', art = { id: 'a', name: 'Lemons', kind: 'svg' as const, data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 36"><rect width="60" height="36" fill="#FFE"/><path fill="${GREEN}" stroke="${BLUE}80" d="M0 0h9v9z"/><path style="fill:${GREEN}" id="1f7a3a" d="M0 0h9v9z"/></svg>`, size: [60, 36] as [number, number], source: '', spots: [] };
function job(cone: string | null = '06', product = 'krueger-bisque-tile-6'): Job {
  const j = newJob('trial', 'Trial', 'in'), s = newSurface('wall', 'Range wall', 'wall', 1200, 900), tile = { ...newMaterial('tile'), id: 'six', name: 'Bisque 6 x 6', product, size: [150, 150] as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  const l = { ...newField('field', 'Tile', 'wall', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const } } as FieldLayer, next = { ...w, layers: [l], artworks: [art] } as Job;
  return { ...next, prints: [{ ...newPrint(next, art, ['field'], 'mural'), method: 'glaze-paint', firings: [{ what: 'Clear glaze', cone }] }] };
}
const tile = (patch: Partial<TestTile> = {}): TestTile => ({ id: 'test', name: 'Leaf', maker: 'Mayco', number: 'SC-26', meant: GREEN, method: 'glaze-paint', cone: '06', hold: 10, glaze: 'S-2101', out: '#446622', words: 'yellower', good: true, date: '2026-12-20', note: '2 coats', ...patch });
const kiln = (...tests: Partial<TestTile>[]): MyKiln => ({ ...newMyKiln(), tests: tests.map((t, i) => tile({ id: `t${i}`, ...t })) }), stateOf = (j: Job, my: MyKiln, hex = GREEN) => colorStates(j, j.prints![0], my).find(s => s.hex === hex)!;

test('tests are kept with the kiln, a kiln from before has none, and nonsense is refused', () => {
  const my = kiln({}, { good: null, meant: null, out: null, hold: null, cone: null, method: null, date: '' }); assert.deepEqual(readMyKiln(writeMyKiln(my)), my);
  const { tests: _, ...old } = newMyKiln(); assert.deepEqual(readMyKiln(JSON.stringify(old)).tests, []);
  assert.equal(hexOf('FFE'), CREAM); assert.equal(hexOf('green'), null); assert.throws(() => readTest(tile({ cone: '99' })), /no cone/); assert.throws(() => readTest(tile({ out: 'greener' })), /no color/); assert.throws(() => readTest(tile({ name: ' ' })), /name of the color/); assert.throws(() => readTest(tile({ date: '2026-13-40' })), /no day/); assert.throws(() => readMyKiln(writeMyKiln(kiln({ id: 'x' }, { id: 'x' }))), /same id/);
});
test('Lab color: known values, and how near counts', () => {
  assert.deepEqual(labOf('#ffffff').map(v => Math.round(v) + 0), [100, 0, 0]); assert.deepEqual(labOf('#ff0000').map(Math.round), [53, 80, 67]); assert.equal(colorsApart(GREEN, GREEN), 0);
  assert.ok(colorsApart(GREEN, '#207b3b') < 1); assert.ok(colorsApart('#ffffff', '#fbf8ef') > NEAR, 'cream does not prove white');
});
test('a test counts only for its color, its cone and its way', () => {
  const j = job(); assert.equal(stateOf(j, newMyKiln()).state, 'none'); assert.equal(stateOf(j, kiln({})).state, 'good'); assert.equal(stateOf(j, kiln({}), BLUE).state, 'none');
  assert.equal(stateOf(j, kiln({ cone: '6' })).state, 'other', '6 is not 06'); assert.equal(stateOf(j, kiln({ method: 'screen' })).state, 'other'); assert.equal(stateOf(j, kiln({ meant: '#2f9a4a' })).state, 'none'); assert.equal(stateOf(job(null), kiln({})).state, 'other', 'no cone planned');
  assert.equal(stateOf(j, kiln({ good: null })).state, 'open'); assert.equal(stateOf(j, kiln({ good: false }, { name: 'Moss', good: true, date: '2026-01-01' })).state, 'good', 'another jar did well');
  assert.equal(stateOf(j, kiln({ date: '2026-12-01' }, { good: false, date: '2026-12-24' })).state, 'bad', 'the last test of one jar counts');
  assert.match(stateWords(j, j.prints![0], stateOf(j, kiln({ meant: '#207c3b' }))), /Tested on Dec 20, 2026 with Leaf, Mayco SC-26, cone 06, held 10 min, under S-2101: came out #446622, yellower\. Good\. The test was for #207c3b, not quite/); assert.match(stateWords(j, j.prints![0], stateOf(j, newMyKiln())), /Not tested yet at cone 06/);
});
test('a color of our own pattern is found by its name where the test says no color', () => {
  const laid = layPattern({ ...job(), prints: [], artworks: [] }, 'field', { id: 'porch-star', way: 0, colors: {} }, false).job, c = patternOf('porch-star')!.colors[0], j = { ...laid, prints: laid.prints!.map(p => ({ ...p, method: 'glaze-paint', firings: [{ what: 'Glaze', cone: '06' }] })) }, hex = c.hex.toLowerCase();
  const by = stateOf(j, kiln({ name: c.name.toUpperCase(), meant: null }), hex); assert.deepEqual([by.state, by.by], ['good', 'name']); assert.match(stateWords(j, j.prints[0], by), /Found by its name; the test does not say/);
  assert.equal(stateOf(j, kiln({ name: c.name, meant: '#ff00ff' }), hex).state, 'none', 'the same name for another color proves nothing'); assert.equal(stateOf(job(), kiln({ meant: null, name: 'green' })).state, 'none', 'a color without a name of its own is not guessed');
});
test('the print in fired colors is a copy: the job and its drawing stay', () => {
  const j = job(), before = writeJob(j), next = firedJob(j, kiln({})), data = next.artworks![0].data; assert.equal(writeJob(j), before); assert.equal(data.match(/#446622/g)!.length, 2); assert.ok(data.includes('id="1f7a3a"') && data.includes('fill="#FFE"') && data.includes(`${BLUE}80`));
  assert.ok(readJob(writeJob(next))); assert.equal(firedJob(j, kiln({})).artworks![0], next.artworks![0], 'the same colors give the same copy'); assert.notEqual(drawn(j, 'field'), drawn(next, 'field'));
  for (const no of [newMyKiln(), kiln({ good: false }), kiln({ out: null }), kiln({ cone: '05' }), kiln({ good: null })]) assert.equal(firedJob(j, no), j);
  assert.ok(recolored(art, new Map([[BLUE, '#000011']])).data.includes('#00001180')); assert.equal(firedColors({ ...j, prints: [{ ...j.prints![0], method: 'uv' }] }, { ...j.prints![0], method: 'uv' }, kiln({ method: 'uv' })).size, 0);
  // Two colors that change places do not run into one.
  const swap = recolored(art, new Map([[GREEN, BLUE], [BLUE, GREEN]])).data; assert.ok(swap.includes(`fill="${BLUE}" stroke="${GREEN}80"`));
  const two = { ...j, prints: [j.prints![0], { ...j.prints![0], id: 'second', method: 'overglaze' }] }, both = firedJob(two, kiln({})); assert.equal(both.artworks!.length, 2); assert.equal(both.artworks!.find(a => a.id === both.prints![1].art)!.data, art.data); assert.ok(readJob(writeJob(both)));
});
test('the switch is a way of looking at one job, and is taken back', () => {
  const j = job(); assert.equal(asFired(j), j); showFired({ job: 'trial', my: kiln({}) }); assert.ok(firedTurn('trial')); assert.notEqual(asFired(j), j); assert.equal(asFired(j), asFired(j)); const other = { ...j, id: 'other' }; assert.equal(asFired(other), other); showFired(null); assert.equal(asFired(j), j); assert.equal(firedTurn('trial'), 0);
});
test('the plan leaves out what is proven, asks for the rest, and warns of a bad one', () => {
  const j = job(), p = j.prints![0], plan = testPlan(j, p, kiln({}, { meant: BLUE, name: 'Navy', good: false, words: 'crawled' })); assert.deepEqual(plan.proven.map(s => s.hex), [GREEN]); assert.deepEqual(plan.todo.map(s => s.hex).sort(), [BLUE, CREAM].sort()); assert.match(plan.line, /1 of 3 colors is proven and needs no test\. 2 colors still need a good test/); assert.match(plan.warnings[0], /#123456 did not come out well.*crawled/);
  assert.match(testPlan(j, p, kiln({}, { meant: BLUE }, { meant: CREAM })).line, /All 3 colors have come out well/); assert.match(testPlan(job(null), job(null).prints![0], kiln({})).line, /Type the cone/);
  const html = kilnHtml(j, kiln({}, { meant: BLUE, name: 'Navy', good: false, words: 'crawled' }), 'today')!, sheet = html.slice(html.indexOf('data-test=""')); assert.match(html, /data-tested/); assert.match(html, /Tested on Dec 20, 2026/); assert.match(html, /did not come out well/); assert.ok(!sheet.includes(GREEN) && sheet.includes(BLUE) && sheet.includes(CREAM));
});
test('a firing hotter than the blank stands: cones with a 0 run backwards', () => {
  const said = (cone: string, product?: string) => { const j = job(cone, product); return tooHot(j, j.prints![0]); };
  for (const cool of ['022', '06', '05', '04']) assert.deepEqual(said(cool), [], cool); for (const hot of ['03', '01', '1', '6', '10']) assert.equal(said(hot).length, 1, hot);
  assert.match(said('6')[0].text, /“Clear glaze” at cone 6 .*cone 04 .*Do not fire higher than cone 04.*kruegerpottery\.com, read 2026-12-26/); assert.equal(said('6')[0].firm, true); assert.equal(said('1', 'alligator-bisque-tile')[0].firm, false); assert.deepEqual(said('6', ''), []);
  const j = job('6'), found = methodFindings(j).filter(f => f.source); assert.equal(found.length, 1); assert.equal(found[0].firm, true); assert.match(kilnHtml(j, newMyKiln(), 'today')!, /data-hot/); assert.doesNotMatch(kilnHtml(job(), newMyKiln(), 'today')!, /data-hot/); assert.match(kilnHtml(job('06', ''), newMyKiln(), 'today')!, /not known here: ask its seller/);
});
test('what is said of blanks stands in the catalog with the same page', () => {
  const c = JSON.parse(readFileSync(new URL('../src/catalog/blanks.json', import.meta.url), 'utf8')) as { sources: { id: string; url: string }[]; products: { id: string; facts: { label: string; value: string }[]; proof: { source: string; says: string }[] }[] };
  for (const b of BLANK_HEAT) { const p = c.products.find(p => p.id === b.product)!; assert.ok(p, b.product); assert.ok(p.proof.some(x => x.says.replace(/-/g, '–').includes(b.says.replace(/-/g, '–').replace(/\.$/, '')) && c.sources.find(s => s.id === x.source)!.url === b.source), b.product); assert.ok(p.facts.some(f => f.value.toLowerCase().includes(`cone`) && f.value.includes(b.most)), b.product); assert.ok(coneCelsius(b.most)); }
  // A bisque blank that gives a cone is not forgotten here.
  for (const p of c.products) if (/bisque/.test(p.id) && p.facts.some(f => /cone 0?\d/i.test(f.value))) assert.ok(BLANK_HEAT.some(b => b.product === p.id), p.id);
});
test('a program writes tests down, changes them, forgets them, and hears what they prove', () => {
  const j = job('6'), one = keepTest(newMyKiln(), { test: { color: 'Leaf', meant: GREEN, method: 'glaze-paint', cone: 'cone 6', good: true, came_out: '#446622' } }, '2026-12-26'); assert.equal(one.my.tests[0].cone, '6'); assert.equal(one.my.tests[0].date, '2026-12-26'); assert.match(one.said[0], /Kept for all jobs: test, Leaf/);
  assert.match(testsSaid(j, j.prints![0], one.my), /WRONG: .*hotter than the blank may be fired[\s\S]*1 of 3 colors[\s\S]*#1f7a3a: Tested on Dec 26, 2026/); assert.match(testList(one.my), /- test: Dec 26, 2026, Leaf/);
  const two = keepTest(one.my, { test: { id: 'test', good: false, words: 'crawled' } }, '2027-01-01').my.tests[0]; assert.deepEqual([two.good, two.words, two.out, two.date], [false, 'crawled', '#446622', '2026-12-26']);
  assert.match(keepTest(newMyKiln(), { test: { color: 'Leaf' } }, '2026-12-26').said[1], /Not said yet: .*“meant”.*the cone/); assert.equal(keepTest(one.my, { forget_test: 'test' }, '').my.tests.length, 0); assert.throws(() => keepTest(newMyKiln(), { forget_test: 'x' }, ''), /no test tile/); assert.throws(() => keepTest(newMyKiln(), { test: { maker: 'Mayco' } }, ''), /name on the jar/);
});
test('tile from own clay: how large to form it, from the test the user measured', () => {
  const own = (clay: { mark: number; along: number | null; across: number | null }): Job => { const j = job('06', ''); return { ...j, materials: j.materials.map(m => m.id === 'six' ? { ...m, thickness: 8, clay } : m) }; }, words = (j: Job) => clayWords(j, j.prints![0]).join(' ');
  // 100 mm wet is 92 along and 90 across: 150 / 0.92 = 163.0, 150 / 0.9 = 166.7, 8 x (1.0870 + 1.1111) / 2 = 8.8.
  const j = own({ mark: 100, along: 92, across: 90 }); assert.match(words(j), /form it 163 mm x 166\.7 mm and 8\.8 mm thick.*150 mm x 150 mm x 8 mm after.*shrinks 8% along and 10% across.*enlarge them to 108\.7% along and 111\.1% across/); assert.deepEqual(clayWords(job(), job().prints![0]), []);
  assert.match(words(own({ mark: 100, along: null, across: null })), /not measured yet/); assert.match(kilnHtml(j, newMyKiln(), 'today')!, /From your own clay[\s\S]*form it 163 mm/); assert.match(testsSaid(j, j.prints![0], newMyKiln()), /ask the maker of the clay[\s\S]*form it 163 mm/);
  const bought = { ...j, materials: j.materials.map(m => ({ ...m, product: 'krueger-bisque-tile-6' })) }, hot = { ...bought.prints![0], firings: [{ what: 'Glaze', cone: '6' }] }; assert.deepEqual(tooHot(bought, hot), [], 'the page of a bought blank says nothing about own clay');
  const load = (x: Job) => firingPlan(x, x.prints![0], newMyKiln()).batches[0]; assert.equal(load(job('06', '')).width, 150); assert.ok(Math.abs(load(j).width - 150 / 0.92) < 0.01 && Math.abs(load(j).height - 150 / 0.9) < 0.01, 'on the shelf it is as large as it was formed');
});
