// What a trial of the commonest bathroom job, a tub taken out for a walk-in shower, found wrong: days without a time, open questions on paper, a bar over a niche, two narrow strips, a list of what the build-up settles, and long papers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { barOver, barProblems, clearBars, grabBars } from '../src/core/blocking.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { dated, daysLine, newPlan, planDays, tasksOf, withTime } from '../src/core/days.ts';
import { chooseFixtures, startWish } from '../src/core/fixtures.ts';
import { findings } from '../src/core/findings.ts';
import { bounds } from '../src/core/geometry.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { twoStrips } from '../src/core/lay.ts';
import { useProduct } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { decideCorners } from '../src/core/sides.ts';
import { startedJob } from '../src/core/starter.ts';
import { startTearout, tearoutAsks } from '../src/core/tearout.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { packageHtml, packageParts, planHtml, tearoutHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';
import { checked, laidLine } from '../server/say.ts';
import { layTile, moveTile } from '../server/tools.ts';

const all = catalog();
function bath(width = 60, niche = true): Job {
  const shape = newShower('in', 1), made = buildShower({ ...shape, width: inches(width), depth: inches(30), height: inches(84), ...niche ? {} : { niches: [] } }).surfaces;
  return layTile({ ...startedJob('t', 'T', 'in'), surfaces: made }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job;
}
const built = (job: Job) => assemble({ ...job, surfaces: decideCorners(job) }, all, startBuild(job)).job;

test('without any time of the crew no day is named as the end of the job, on the sheet neither', () => {
  const job = built(bath()), plan = { ...newPlan(), start: '2027-01-07' }, p = planDays(job, plan); assert.equal(p.timed, false); assert.ok(p.missing.length > 3);
  assert.doesNotMatch(daysLine(plan, p), /Finished|2027|January/); assert.match(daysLine(plan, p), /When the job is finished is not known: no work has a time of your own yet\./); assert.ok(p.days.every(d => !d.date));
  const html = planHtml({ ...job, plan }, plan, 'December 26, 2026'); assert.doesNotMatch(html, /January 7|2027/); assert.match(html, /no work has a time of your own yet/); assert.deepEqual(speak(html, job, 'es').left, []);
  // One time is enough for days with dates; what still has none is said, as before.
  const walls = withTime(plan, 'walls', 10 * SQFT_MM2), q = planDays(job, walls); assert.ok(tasksOf(job).has('walls')); assert.equal(q.timed, true); assert.equal(dated(walls, q).start, '2027-01-07'); assert.match(q.days[0].date ?? '', /^2027-01-/);
});

test('the open questions of the tear-out stand on its paper, in both languages', () => {
  const job = bath(), t = startTearout(job), html = tearoutHtml({ ...job, tearout: t }, 'December 26, 2026'), asks = tearoutAsks(job, t); assert.ok(asks.length >= 2);
  const list = /<ul class="bad" data-asks="">(.*?)<\/ul>/s.exec(html)![1]; assert.equal(list.split('<li>').length - 1, asks.length); assert.match(list, /How high did the old tile go/);
  const es = speak(html, job, 'es'); assert.match(es.html, /Por aclarar primero/); assert.deepEqual(es.left, []);
});

test('a grab bar is not left over the niche: it moves beside it, or a wall without room for it says so', () => { for (const [width, room] of [[60, false], [96, true]] as const) {
  const job = chooseFixtures(bath(width), all, { ...startWish(bath(width)), finish: 'nickel', add: ['grab-bar'] }).job, [bar] = grabBars(job), wall = job.surfaces.find(s => s.id === bar.surface.id)!, hole = { ...wall.openings.find(o => o.type === 'niche') ?? wall.openings[0] };
  assert.match(bar.part.name, /12 in/); assert.ok(Math.abs(bar.ends[1] - bar.ends[0] - inches(12)) < 0.1, 'drawn as long as it is sold, so the wood is marked where it goes');
  // The niche is put right behind the bar.
  const x = (bar.ends[0] + bar.ends[1]) / 2, y = bar.at[1], /** Without room: a niche that leaves 10 in at each side, for a bar of 12 in. */ w = inches(room ? 6 : 20), h = inches(6), over: Job = { ...job, surfaces: job.surfaces.map(s => s === wall ? { ...s, openings: [{ ...hole, type: 'niche', name: 'Niche', outline: [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]] }] } : s) };
  assert.ok(barOver(grabBars(over)[0])); const said = barProblems(over).map(p => p.text).join(' '); assert.match(said, /hangs over Niche on Shower back wall, where nothing can hold it\. (Move it: the nearest free place|At this height the wall has no free place)/);
  const clear = clearBars(over); assert.equal(/Move it/.test(said), room); if (room) { assert.equal(clear.moved.length, 1); assert.ok(clear.said.length); assert.equal(barOver(grabBars(clear.job)[0]) ?? null, null); assert.doesNotMatch(barProblems(clear.job).map(p => p.text).join(), /hangs over/); } else assert.equal(clear.job, over);
} });

/** 24 x 48 in tile on the back wall of a shower so wide. */
function large(width: number, across: 'tile-centered' | 'joint-centered' | 'full-first') {
  const p = all.products.find(p => p.id.startsWith('msi-kaya-matte-12-x-24-and-24-x-24-and-24-x-48-and-3'))!, made = useProduct(bath(width, false), all, p, p.items.find(i => i.sku === 'NKAYCALLUC2448')!), wall = made.job.surfaces.find(s => /back wall/.test(s.name))!;
  const laid = layTile(made.job, { surfaces: [wall.id], tile: made.id, pattern: 'grid' }), job = moveTile(laid.job, { layer: laid.layers[0], across }).job;
  return { job, id: laid.layers[0], strips: twoStrips(job, job.layers.find(l => l.id === laid.layers[0]) as FieldLayer), unsure: findings(job, job.surfaces.find(s => s.id === wall.id)!).unsure.join('\n') };
}
test('two narrow strips beside a large tile are told, with the one cut there is instead, and only then', () => {
  const two = large(60, 'tile-centered'), line = laidLine(two.job, two.id); assert.equal(two.strips.length, 1);
  // 60 in less a tile of about 48 in, and joints: both strips are under 6 in, and one cut is about 11 5/8 in.
  assert.match(line, /TO CHOOSE: .*5 3\/4 in.*11 5\/8 in/); assert.match(line, new RegExp(`move_tile with \\{"layer": "${two.id}", "across": "full-first"\\}`)); assert.match(two.unsure, /11 5\/8 in/);
  assert.ok(findings(two.job, two.job.surfaces.find(s => /back wall/.test(s.name))!).wrong.every(t => !/11 5\/8/.test(t)), 'a choice, not a fault');
  for (const across of ['joint-centered', 'full-first'] as const) assert.doesNotMatch(laidLine(large(60, across).job, large(60, across).id), /TO CHOOSE/);
  assert.doesNotMatch(laidLine(large(90, 'tile-centered').job, large(90, 'tile-centered').id), /TO CHOOSE/, 'wide cuts on both sides are how a setter wants it');
});

test('what the build-up settles is one line of the check, and nothing else is', () => {
  const job = bath(), said = checked(job), points = Number(/it settles (\d+) points/.exec(said)![1]); assert.ok(points >= 15, `only ${points}`);
  assert.equal(said.match(/run build_up/g)!.length, 1); assert.doesNotMatch(said, /PROBLEM: (No movement joint|Cuts do not allow|Neither tile covers)|^ {2}No mortar chosen/m); assert.match(said, /No movement joint on \d+ surfaces/);
  // A true fault of the layout stays in the list, before and after.
  const back = job.surfaces.find(s => /back wall/.test(s.name))!, layer = job.layers.find(l => l.surface === back.id) as FieldLayer, b = bounds([back.outline]), off: Job = { ...job, layers: job.layers.map(l => l === layer ? { ...layer, origin: [b.x0 - inches(5.7), layer.origin[1]] } : l) };
  assert.match(checked(off), /PROBLEM: \d+ cut pieces? ha(?:ve|s) a part narrower/); assert.match(checked(off), /run build_up; it settles/);
  // Every point it names is gone once the build-up is in.
  const after = checked(built(job)); assert.doesNotMatch(after, /No movement joint at|Cuts do not allow|Neither tile covers|No mortar chosen|no waterproofing|run build_up/);
  // The screen says it once for a surface, and the few points of a small job by name.
  const f = findings(job, back); assert.ok(f.later.length >= 2); assert.equal(f.unsure.filter(t => /Build up behind the tile/.test(t)).length, 1); assert.ok(!f.wrong.some(t => f.later.includes(t)));
  const few = [back, job.surfaces.find(s => /left wall/.test(s.name))!], single = { ...job, surfaces: few, layers: job.layers.filter(l => few.some(s => s.id === l.surface)) }; assert.ok(findings(single, back).wrong.some(t => /^No movement joint at/.test(t)));
});

test('the package says once what is the same on every surface, and the book keeps it all', () => {
  const job = built(bath()), brief = packageHtml(job, 'December 26, 2026'), full = packageParts(job).surfaces.join(''), text = (html: string) => html.replace(/<style>.*?<\/style>|<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '\n').split('\n').map(t => t.trim()).filter(Boolean), have = new Set(text(brief));
  // Nothing on the full sheets is missing from the package, but for the paragraph on corners, which the front page has.
  assert.deepEqual([...new Set(text(full))].filter(t => !have.has(t) && !/^Face up, on the outline of the whole tile/.test(t)), []); assert.match(brief, /Sizes are to the bare surface\. In an inside corner/);
  assert.equal(brief.match(/<section data-once="">/g) ?? brief.match(/<section data-once=""/g)!.length, 1); assert.equal(brief.match(/correct the drawing there and print again/g)!.length, 1); assert.doesNotMatch(full, /data-once|class="flow"|class="follows"/);
  assert.equal(brief.match(/<section data-surface=/g)!.length, full.match(/<section data-surface=/g)!.length); assert.deepEqual(speak(brief, job, 'es').left, []);
});
