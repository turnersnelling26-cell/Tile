// Waterproofing strip by strip: strips, laps, rolls, coats, bands and corners worked out by hand, for each of the four systems.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { liveParts, workGroups } from '../src/core/amounts.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { area, bounds, intersect, poly, rect, union, type Point } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Build, type Job } from '../src/core/job.ts';
import { noUsual, startLabor } from '../src/core/price.ts';
import { asMaterial } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { inches } from '../src/core/units.ts';
import { gallons, offRolls, rollOf, runRows, wetPlan, WET_RULES, type WetPlan } from '../src/core/wet.ts';
import { packageHtml, wetHtml } from '../src/install/package.ts';
import { wetSteps } from '../src/install/wetSheet.ts';
import { catalog } from '../server/catalog.ts';
import { waterproofed } from '../server/say.ts';
import { layTile } from '../server/tools.ts';

const all = catalog(), near = (a: number, b: number, off = 0.1) => assert.ok(Math.abs(a - inches(b)) < off * 25.4, `${(a / 25.4).toFixed(3)} is not ${b}`);
/** One wet wall with a membrane of the catalog on it. */
const wall = (w: number, h: number, product: string, item = 0): Job => { const p = all.products.find(x => x.id === product)!, m = asMaterial(all, p, p.items[item], 'membrane'), job = startedJob('t', 'T', 'in'); return { ...job, materials: [...job.materials, m], surfaces: [{ ...newSurface('s', 'Wall', 'wall', inches(w), inches(h)), wet: true, waterproofing: 'membrane' }] }; };
const shower = (change: object = {}): Job => { const job = startedJob('t', 'T', 'in'); return layTile({ ...job, surfaces: buildShower({ ...newShower('in', 2), ...change }).surfaces }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job; };
const built = (job: Job, build: Partial<Build>): Job => { const p = assemble(job, all, { ...startBuild(job), ...build }); assert.deepEqual(readJob(writeJob(p.job)), p.job); return p.job; };
/** What has to be true of every plan. */
function sound(p: WetPlan) {
  for (const s of p.sheets) {
    for (const { face, strips, laps } of s.faces) {
      const [there, covered, twice] = [area(face.shape), area(union(strips.map(x => x.shape))), strips.reduce((t, x) => t + area([x.shape]), 0)];
      assert.ok(Math.abs(there - covered) < 50, `${face.name} is covered`); assert.ok(Math.abs(twice - covered - area(laps)) < 50, 'strips lie over each other where a lap is drawn, and nowhere else');
      for (const x of strips) assert.ok(Math.min(...x.size) <= s.roll[1] + 1 && Math.max(...x.size) <= s.roll[0] + 1);
    }
    const cut = s.rolls.flatMap(r => r.pieces); assert.equal(new Set(cut.map(c => c.strip)).size, s.strips.length, 'every strip is cut once'); assert.equal(cut.length, s.strips.length);
    for (const r of s.rolls) { assert.ok(r.used <= s.roll[0] + 1); r.pieces.forEach((c, i) => { assert.ok(c.at.x0 >= -1 && c.at.y0 >= -1 && c.at.x1 <= r.used + 1 && c.at.y1 <= s.roll[1] + 1); r.pieces.slice(i + 1).forEach(d => assert.ok(area(intersect([poly(rect(c.at.x0, c.at.y0, c.at.x1 - c.at.x0, c.at.y1 - c.at.y0))], [poly(rect(d.at.x0, d.at.y0, d.at.x1 - d.at.x0, d.at.y1 - d.at.y0))])) < 100)); }); }
  }
}

test('a wall of 60 x 96 in in KERDI, as worked out by hand', () => {
  const job = wall(60, 96, 'schluter-kerdi'), p = wetPlan(job), [s] = p.sheets; sound(p);
  assert.deepEqual(rollOf(s.material), [5000, 1000]);
  // A roll is 39 3/8 in wide. Across it takes three strips, each 2 in over the last: 39 3/8, 39 3/8 and 96 - 2 x 37 3/8 = 21 1/4. That is 3 x 60 = 180 in of the roll; upright it would be 2 x 96 = 192.
  assert.equal(s.faces[0].way, 'across'); assert.deepEqual(s.strips.map(x => x.label), ['M1', 'M2', 'M3']); [39.37, 39.37, 21.26].forEach((h, i) => { near(s.strips[i].size[0], 60); near(s.strips[i].size[1], h); });
  near(s.strips[1].box.y0, 37.37); assert.equal(s.rolls.length, 1); near(s.rolls[0].used, 180); near(area(s.faces[0].laps) / inches(60), 4);
  // Bought by its strips, not by its area.
  const buy = jobTakeoff(job).items.find(i => i.material.id === 'membrane')!; assert.equal(buy.packs, 1); assert.match(buy.notes[0], /3 strips/);
  // At 100 in long it is 300 in, more than the 197 in of one roll of 5 m, though 66.7 sq ft and 10% would fit on two as well.
  assert.equal(jobTakeoff(wall(100, 96, 'schluter-kerdi')).items.find(i => i.material.id === 'membrane')!.packs, 2);
  // The other way when it is asked for.
  const up = wetPlan({ ...job, build: { ...startBuild(job), membrane: [{ surface: 's', way: 'up' }] } }).sheets[0]; assert.equal(up.strips.length, 2); near(up.strips[1].size[0], 60 - 37.37); near(up.rolls[0].used, 192);
});

test('narrow pieces come off beside each other, and long ones never past the end of a roll', () => {
  const [one] = offRolls([[400, 2000], [500, 1500], [300, 400]], [5000, 1000]); assert.equal(one.used, 2000); assert.equal(one.pieces.length, 3);
  assert.equal(offRolls([[1000, 3000], [1000, 3000]], [5000, 1000]).length, 2);
});

test('RedGard, HYDRO BAN and AquaDefense: gallons and wet film as their sheets have them', () => {
  // 60 x 96 in = 40 sq ft. RedGard 55 sq ft to the gallon in all: 0.73 gal, 110 a coat, which is 14.6 mils. HYDRO BAN 50: 0.8 gal, 16 mils, inside the 15 to 22 it asks for. AquaDefense 60: 0.67 gal, 13.4 mils.
  for (const [id, gal, film] of [['custom-redgard', 40 / 55, 14.6], ['laticrete-hydro-ban', 0.8, 16], ['mapei-aquadefense', 40 / 60, 13.4]] as const) {
    const items = all.products.find(x => x.id === id)!, k = items.items.findIndex(i => /^1 gal/.test(i.name)), job = wall(60, 96, id, k), c = wetPlan(job).coats[0];
    const how = items.coverage.find(x => /^1 gal/.test(x.how) && /all coats|2 coats/.test(x.how))!.how, m = asMaterial(all, items, items.items[k], 'membrane', how), p = wetPlan({ ...job, materials: job.materials.map(x => x.id === 'membrane' ? m : x) });
    assert.ok(c); const [d] = p.coats; assert.ok(Math.abs(gallons(d.litres!) - gal) < 0.01, `${id} ${gallons(d.litres!)}`); assert.ok(Math.abs(d.mils! - film) < 0.3, `${id} ${d.mils}`); assert.deepEqual(p.problems, []);
  }
});

test('a shower in each system: every wet surface is kept dry, every corner sealed once', () => {
  for (const system of ['schluter', 'laticrete', 'custom', 'mapei'] as const) for (const walls of ['studs', 'cement-board'] as const) for (const pan of ['tray', 'mortar'] as const) {
    const job = built(shower(), { system, walls, pan }), p = wetPlan(job), say = `${system} ${walls} ${pan}`; sound(p);
    assert.deepEqual(p.problems, [], say); assert.ok(p.faces.length >= 6 && p.faces.every(f => f.how !== 'open'), say); assert.equal(p.rule, WET_RULES[{ schluter: 'schluter-kerdi', laticrete: 'laticrete-hydro-ban', custom: 'custom-redgard', mapei: 'mapei-aquadefense' }[system]], say);
    // Three walls, floor and curb: two upright corners of 8 ft, the floor all round, and the curb at both side walls. A KERDI-LINE brings its collar for the wall it fills.
    const channel = job.parts.some(x => x.product === 'schluter-kerdi-line-center');
    const inside = p.runs.filter(r => r.kind === 'inside'), floors = inside.filter(r => r.cove && /floor/i.test(r.where)); assert.equal(inside.filter(r => !r.cove && !/curb/i.test(r.where)).length, 2, say); assert.equal(floors.length, channel ? 3 : 4, say);
    const steps = wetSteps(job, p).join('\n'), page = wetHtml(job, 'today'); assert.doesNotMatch(steps + waterproofed(job) + page, /undefined|NaN|null|Infinity/, say); assert.match(page, /Water test/); assert.match(steps, /Plug the drain/);
    assert.match(packageHtml(job, 'today'), /data-wet-sheets/); assert.ok(startLabor(job, noUsual()).some(l => /^Water test/.test(l.text)));
  }
});

test('KERDI-BOARD: a band on every seam, row of screws and outside edge, and all of it on the buying list', () => {
  const job = built(shower({ niches: [{ wall: 'back', across: inches(18), up: inches(42), width: inches(24), height: inches(13), depth: inches(3.5) }] }), { system: 'schluter', walls: 'studs' }), p = wetPlan(job), part = liveParts(job).find(x => x.role === 'seam-band')!, sum = (k: string) => p.runs.filter(r => r.kind === k).reduce((t, r) => t + r.length, 0);
  assert.ok(sum('screws') > 0 && sum('seam') > 0); assert.equal(part.counts!.by, 'band-seams');
  assert.equal(part.count, Math.ceil((sum('seam') + sum('screws') + sum('outside')) * (1 + job.rules.wastePercent / 100) / part.counts!.per - 1e-6));
  // Ready corners drawn are those that are counted.
  const w = workGroups(job); for (const kind of ['inside', 'outside'] as const) { const c = liveParts(job).find(x => x.role === `${kind}-corners`), drawn = p.spots.filter(s => s.kind === kind).length; if (c) assert.equal(c.count, Math.ceil((drawn - c.counts!.less) / c.counts!.per)); } assert.ok(w.groups.size);
});

test('where two screwed foam boards meet, the 7 1/4 in band reaches 2 in past the screws; elsewhere the 5 in one stays', () => {
  const bands = (job: Job) => job.surfaces.flatMap(s => s.edges.flatMap(e => e.strips.map(id => ({ s, e, m: job.materials.find(m => m.id === id)! })))).filter(x => x.m.product === 'schluter-kerdi-band'), foam = built(shower(), { system: 'schluter', walls: 'studs' }), wide = bands(foam).filter(x => x.m.size[1] === 185);
  // A washer 1 1/4 in across at the corner has its screw 5/8 in out, and 2 in more is past half of 5 in, but not past half of 7 1/4 in.
  assert.ok(0.625 + 2 > 125 / 25.4 / 2 && 0.625 + 2 < 185 / 25.4 / 2);
  assert.equal(wide.length, 2, 'back wall with each side wall'); assert.ok(wide.every(x => x.s.type === 'wall' && Math.abs(x.s.outline[x.e.side][0] - x.s.outline[(x.e.side + 1) % x.s.outline.length][0]) < 0.01)); assert.ok(bands(foam).some(x => x.m.size[1] === 125), 'the foot of the walls');
  const p = wetPlan(foam), rows = runRows(p).filter(r => r.wide); assert.equal(rows.length, 2); for (const r of p.runs.filter(r => rows.some(x => x.label === r.label))) for (const o of r.on) near(o.wide, 185 / 25.4 / 2, 0.01);
  const words = wetSteps(foam, p).join(' '); assert.match(words, new RegExp(`In ${rows[0].label}, ${rows[1].label} take the 7 1/4 in band`)); assert.doesNotMatch(words, /may be needed/);
  // It is bought: once two heights of wall, in rolls of 5 m or 30 m, and the choice can be left out.
  assert.ok(jobTakeoff(foam).items.some(i => i.material.product === 'schluter-kerdi-band' && i.material.size[1] === 185));
  const again = built(foam, { system: 'schluter', walls: 'studs' }); assert.equal(bands(again).length, bands(foam).length, 'pressed again, nothing is there twice');
  // Cement board gets the membrane over its screws, so the 5 in band does, and other makers have no such band.
  assert.equal(bands(built(shower(), { system: 'schluter', walls: 'cement-board' })).some(x => x.m.size[1] === 185), false); assert.equal(bands(built(foam, { system: 'custom', walls: 'studs' })).length, 0);
});

test('a wall that only has one row of studs between its ends: rows of screws as by hand', () => {
  // A wall 40 in wide on studs 16 in apart, one sheet standing: rows at both ends and on the studs at 16 and 32. No corner beside it covers the ends.
  const job = startedJob('t', 'T', 'in'), one: Job = { ...job, surfaces: [{ ...newSurface('s', 'Wall', 'wall', inches(40), inches(90)), wet: true }] }, made = built(one, { system: 'schluter', walls: 'studs' }), rows = wetPlan(made).runs.filter(r => r.kind === 'screws'); assert.equal(rows.length, 1); assert.equal(rows[0].count, 4); near(rows[0].length, 4 * 90, 14);
});

test('a floor that falls from four sides is one membrane, and what is not chosen is said', () => {
  const point = { drain: { type: 'point', fromLeft: inches(30), fromBack: inches(18), size: inches(4) } }, job = built(shower(point), { system: 'schluter', walls: 'cement-board', pan: 'mortar' }), p = wetPlan(job), floor = p.faces.filter(f => f.face.group === 'pan'); sound(p);
  assert.equal(floor.length, 1); assert.ok(floor[0].face.surfaces.length > 1); assert.equal(p.spots.filter(s => s.kind === 'drain').length, 1);
  const bare = wetPlan(shower()); assert.ok(bare.faces.every(f => f.how === 'open')); assert.match(bare.problems[0], /nothing keeps it dry/);
  assert.deepEqual(wetPlan(startedJob('t', 'T', 'in')).faces, []);
});

test('jobs of version 28 open as they were', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v28.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 28);
  const job = readJob(JSON.stringify(old)); assert.deepEqual(job, { ...old, schemaVersion: SCHEMA_VERSION }); sound(wetPlan(job)); assert.ok(runRows(wetPlan(job)).length);
  const hill = readJob(readFileSync(new URL('../samples/hill-country-shower.json', import.meta.url), 'utf8')); assert.deepEqual(wetPlan(hill).problems, []); assert.ok(bounds([hill.surfaces[0].outline] as Point[][]).x1 > 0);
});
