// Floor warming: the runs of the cable keep their distance from walls, things and each other, and the cable, its power and its parts are those of the maker's list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { describeChanges } from '../src/core/changes.ts';
import { findings } from '../src/core/findings.ts';
import { ringArea, type Point, type Ring } from '../src/core/geometry.ts';
import { cablesFor, coldFloor, fitCables, HEAT_RULES, heatPlans, heatProblems, warmFloor, type HeatWish, type Keep } from '../src/core/heat.ts';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { priceOf, startLabor, workIn, noUsual } from '../src/core/price.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { newThing } from '../src/core/things.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { heatFacts, heatSteps } from '../src/install/heatSheet.ts';
import { heatHtml, packageHtml } from '../src/install/package.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), S = HEAT_RULES.schluter, P = S.pitch;
const floor = (ring: [number, number][]): Job => { const job = startedJob('t', 'T', 'in'); return { ...job, surfaces: [{ ...newSurface('s', 'Bath floor', 'floor', 1000, 1000), outline: ring.map(([x, y]): Point => [inches(x), inches(y)]) }], layers: [newField('f', 'Field', 's')] }; };
const box = (w: number, h: number) => floor([[0, 0], [w, 0], [w, h], [0, h]]);
const keep = (kind: Keep['kind'], x: number, y: number, w: number, h: number): Keep => ({ id: `${kind}-${x}-${y}`, name: kind, kind, at: [inches(x), inches(y)], size: [inches(w), inches(h)] });
const warm = (job: Job, wish: HeatWish = {}) => { const next = warmFloor(job, all, 's', wish); assert.deepEqual(readJob(writeJob(next)), next); return next; };
const plan = (job: Job) => heatPlans(job)[0];

/** Distance between two straight pieces. */
const reach = (p: Point, a: Point, b: Point) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const toRing = (p: Point, r: Ring) => Math.min(...r.map((a, i) => reach(p, a, r[(i + 1) % r.length])));
const inside = (p: Point, r: Ring) => r.reduce((n, a, i) => { const b = r[(i + 1) % r.length]; return n !== ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]); }, false);
/** Of the one toilet that is drawn and looks to the front: in the middle, 305 of its 711 mm off the wall. */
const drainOf = (job: Job) => { const t = job.things.find(t => t.kind === 'toilet')!; assert.equal(t.turnDeg, 0); return [t.at.x + t.size[0] / 2, t.at.y - t.size[1] * 305 / 711]; };
/** Everything the maker forbids, looked for in the drawn line itself and not in how it was found. */
function sound(job: Job) {
  const p = plan(job), { rules } = p, P = rules.pitch, ring = p.surface.outline, seen = new Set<string>();
  for (const { line, cable } of p.runs) {
    let long = 0;
    line.forEach((q, i) => {
      if (i) { const d = Math.hypot(q[0] - line[i - 1][0], q[1] - line[i - 1][1]); long += d; assert.ok(i === line.length - 1 ? d <= P + 0.01 : Math.abs(d - P) < 0.01, `a step of ${d}`); }
      const at = `${Math.round(q[0])},${Math.round(q[1])}`; assert.ok(!seen.has(at), `the cable comes to ${at} twice`); seen.add(at);
      assert.ok(inside(q, ring) && toRing(q, ring) >= rules.clear.wall - 0.1, `${at} is ${toRing(q, ring)} from the wall`);
      for (const z of p.zones) if (z.kind === 'toilet') { assert.ok(!inside(q, z.shape), `the cable is under ${z.name}`); const c = z.keep ? [0, 1].map(k => (Math.min(...z.shape.map(v => v[k])) + Math.max(...z.shape.map(v => v[k]))) / 2) : drainOf(job); assert.ok(Math.hypot(q[0] - c[0], q[1] - c[1]) >= rules.clear.toilet * Math.cos(Math.PI / 24) - 0.1, 'too near its drain'); } else assert.ok(!inside(q, z.shape) && toRing(q, z.shape) >= rules.clear[z.kind] - 0.1, `${at} is ${toRing(q, z.shape)} from ${z.name}`);
    });
    if (cable) assert.ok(Math.abs(long - cable.length) < 1, `${long} drawn of ${cable.length}`);
  }
  // No other part of a cable nearer than three studs.
  const points = p.runs.flatMap(r => r.line.slice(0, -1)); for (let i = 0; i < points.length; i += 3) for (let j = 0; j < points.length; j++) if (i !== j) assert.ok(Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]) > P - 0.01);
  return p;
}

test('every cable of the catalog is read, and its length three studs apart gives the area on the list', () => {
  const [low, high] = [cablesFor(all, 'schluter', 120), cablesFor(all, 'schluter', 240)]; assert.deepEqual([low.length, high.length], [15, 18]);
  for (const c of [...low, ...high]) assert.ok(Math.abs(c.length * P / c.area - 1) < 0.012, `${c.sku}: ${c.length * P / c.area}`);
  for (const [cables, volts] of [[low, 120], [high, 240]] as const) for (const c of cables) assert.ok(Math.abs(c.watts / volts - c.amps) < 0.07, `${c.sku}: ${c.watts} W is not ${c.amps} A`);
  assert.deepEqual(low[3], { sku: 'DHE HK 120 27', area: Math.round(26.7 * SQFT_MM2), length: Math.round(88.2 * 304.8), watts: 338, amps: 2.8 });
});

test('a plain floor: the runs fill what is left of it, and the longest cable that fits is taken', () => {
  // 60 x 96 in less 2 in all round is 56 x 92 in, or 35.8 sq ft. At 3.63 in that is 16 lanes with 26 points each, and every point has 3.63 in of cable: 125.8 ft.
  // The cable of 124.1 ft would just go in, but is made for 37.5 sq ft; the one before it for 32.
  const job = warm(box(60, 96)), p = sound(job), feet = p.room / 304.8;
  assert.ok(Math.abs(feet - 125.8) < 0.1, `${feet} ft of runs`); assert.deepEqual(job.heat![0].cables.map(c => c.sku), ['DHE HK 120 32']);
  assert.deepEqual([p.watts, p.amps, p.modules, job.heat![0].volts], [405, 3.4, 0, 120]); assert.equal(+(p.warm / SQFT_MM2).toFixed(1), 32);
  assert.deepEqual(job.parts.map(x => [x.sku, x.count, x.heat]), [['DHE HK 120 32', 1, 's'], ['DHE RT 104/BW', 1, 's']]);
});

test('the cable goes round a vanity, a toilet, a register and a fireplace, on floors of any shape', () => {
  const many = [keep('cabinet', 0, 40, 21, 36), keep('toilet', 45, 60, 15, 15), keep('drain', 24, 10, 12, 4), keep('heat', 0, 90, 20, 6)];
  const p = sound(warm(box(60, 96), { keep: many })); assert.equal(p.zones.length, 4); assert.ok(p.room < plan(warm(box(60, 96))).room - 20 * 304.8);
  sound(warm(floor([[0, 0], [144, 0], [144, 60], [72, 60], [72, 120], [0, 120]]), {})); // an L
  sound(warm(floor([[0, 0], [40, 0], [40, 60], [100, 60], [100, 100], [-60, 100], [-60, 60], [0, 60]]))); // a T
  sound(warm(floor([[0, 0], [90, 3], [84, 100], [30, 100], [0, 70]]))); // out of square, a corner cut off
  sound(warm(box(180, 144), { keep: [keep('cabinet', 60, 50, 72, 40)] })); // an island in the middle
  for (const way of ['across', 'up'] as const) assert.equal(sound(warm(box(60, 96), { way })).way, way);
});

test('what does not get warm is at the edges: the runs in the middle of the floor stay', () => {
  const p = sound(warm(box(60, 96), { keep: [keep('cabinet', 0, 40, 21, 36), keep('toilet', 45, 60, 15, 15)] })), points = p.runs[0].line;
  // Where people stand: every spot of the open middle has cable within one run.
  for (let x = 28; x <= 40; x += 2) for (let y = 14; y <= 84; y += 2) assert.ok(Math.min(...points.map(q => Math.hypot(q[0] - inches(x), q[1] - inches(y)))) < P * 1.05, `${x}, ${y} is cold`);
});

test('the sensor lies between two runs, a foot into the layout, near the thermostat', () => {
  const p = plan(warm(floor([[0, 0], [40, 0], [40, 60], [100, 60], [100, 100], [-60, 100], [-60, 60], [0, 60]]))), q = p.sensor!, near = p.runs[0].line.map(a => Math.hypot(a[0] - q[0], a[1] - q[1])).sort((a, b) => a - b);
  assert.ok(Math.abs(near[0] - P / 2) < 0.1 && Math.abs(near[1] - P / 2) < 0.1); assert.ok(toRing(q, p.surface.outline) >= S.sensor); assert.ok(Math.hypot(q[0] - p.box[0], q[1] - p.box[1]) < 2.2 * S.sensor);
});

test('things that stand in the drawing are gone round by themselves', () => {
  const job = box(96, 96), s = job.surfaces[0], tub = newThing(job, 'tub', s), toilet = { ...newThing(job, 'toilet', s), at: { x: inches(4), y: inches(94), z: 0 } };
  const p = sound(warm({ ...job, things: [tub, toilet, newThing(job, 'mirror', s)] })); assert.deepEqual(p.zones.map(z => z.kind), ['cabinet', 'toilet']);
  assert.ok(Math.abs(ringArea(p.zones[0].shape) - inches(60) * inches(32)) < 1);
});

test('a large floor takes 240 V and two cables, which start side by side and need a power module', () => {
  const job = warm(box(300, 240)), p = sound(job); assert.deepEqual(job.heat![0].cables.map(c => c.sku), ['DHE HK 240 225', 'DHE HK 240 225']);
  assert.equal(p.amps, 23.8); assert.equal(p.modules, 1); assert.ok(Math.hypot(p.runs[0].line[0][0] - p.runs[1].line[0][0], p.runs[0].line[0][1] - p.runs[1].line[0][1]) < P + 0.01);
  assert.deepEqual(job.parts.map(x => [x.sku, x.count]), [['DHE HK 240 225', 2], ['DHE RT 104/BW', 1], ['DHE RR 1/BW', 1]]);
  assert.equal(warm(job, { thermostat: 'DHE RT 105/BW' }).parts.at(-1)!.sku, 'DHE RR 2/BW'); // the smart one has a module of its own
  assert.deepEqual(fitCables(cablesFor(all, 'schluter', 120), 20 * 304.8, 1e9, P), []);
});

test('the cable stays when the floor changes, and what no longer fits is said', () => {
  const job = warm(box(60, 96)), less = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: s.outline.map(([x, y]): Point => [x, y * 0.7]) })) }, p = plan(less);
  assert.equal(p.heat.cables[0].sku, 'DHE HK 120 32'); assert.match(heatProblems(less, p).join('\n'), /105\.8 ft long, and only .* fit/); assert.match(findings(less, less.surfaces[0]).wrong.join('\n'), /never cut/);
  assert.ok(heatProblems(warm(less), plan(warm(less))).every(t => !/never cut/.test(t)), 'asked again, a shorter one is taken');
  assert.match(heatProblems(warm(box(60, 96), { cables: ['dhehk12038'] }), plan(warm(box(60, 96), { cables: ['dhehk12038'] }))).join(), /fits only just/); assert.match(heatProblems(warm(box(60, 96), { cables: ['dhehk12043'] }), plan(warm(box(60, 96), { cables: ['dhehk12043'] }))).join(), /never cut/); // written as dealers do
  assert.throws(() => warm(box(60, 96), { cables: ['DHEHK99'] }), /no heating cable/);
  const tiny = warm(box(9, 9)); assert.match(heatProblems(tiny, plan(tiny)).join(), /No (cable fits|120 V cable)/); assert.equal(tiny.parts.length, 0);
});

test('the build-up takes the mat that holds the cable, with its trowel, and says so where it cannot', () => {
  const job = warm(box(60, 96)), built = (j: Job, system: 'schluter' | 'laticrete') => assemble(j, all, { ...startBuild(j), system, floor: 'concrete' }), p = built(job, 'schluter');
  assert.equal(p.lines.find(l => l.role === 'floor-mat')!.product!.id, 'schluter-ditra-heat'); assert.equal(p.job.materials.find(m => m.id === p.job.surfaces[0].waterproofing)!.product, 'schluter-ditra-heat');
  assert.deepEqual(p.job.heat, job.heat); assert.ok(p.job.parts.some(x => x.sku === 'DHE HK 120 32'), 'the cable stays'); assert.match(p.job.parts.find(x => x.role === 'mat-mortar')!.note, /DITRA-HEAT/);
  assert.deepEqual(heatProblems(p.job, plan(p.job)).filter(t => !/Nothing stands/.test(t)), []);
  const other = built(job, 'laticrete'); assert.match(other.warnings.join('\n'), /mixed/); assert.equal(other.job.materials.find(m => m.id === other.job.surfaces[0].waterproofing)!.product, 'schluter-ditra-heat'); assert.match(heatProblems(other.job, plan(other.job)).join('\n'), /Schluter wants its own/);
  // Two floors, one of them warm: the other keeps the usual mat.
  const two = built({ ...job, surfaces: [...job.surfaces, { ...newSurface('hall', 'Hall', 'floor', 2000, 1000), place: { ...job.surfaces[0].place, x: 5000 } }], layers: [...job.layers, newField('g', 'Hall tile', 'hall')] }, 'schluter');
  assert.deepEqual(two.job.surfaces.map(s => two.job.materials.find(m => m.id === s.waterproofing)!.product), ['schluter-ditra-heat', 'schluter-ditra']); assert.match(two.warnings.join('\n'), /Bath floor is warmed/);
});

test('LATICRETE STRATA_HEAT keeps its own distances, sizes and parts, and says between which ohms a wire has to be', () => {
  const [low, high] = [cablesFor(all, 'laticrete', 120), cablesFor(all, 'laticrete', 240)]; assert.deepEqual([low.length, high.length], [13, 15]);
  // By the size guide of the manual, which is a little less than length times three pegs; ohms are volts squared by watts, within the printed band.
  for (const [cables, volts] of [[low, 120], [high, 240]] as const) for (const c of cables) { assert.ok(c.length * HEAT_RULES.laticrete.pitch / c.area > 0.99 && c.length * HEAT_RULES.laticrete.pitch / c.area < 1.03, c.sku); const ohms = volts ** 2 / c.watts; assert.ok(ohms > c.ohms![0] * 0.99 && ohms < c.ohms![1], `${c.sku}: ${ohms} ohms`); }
  const bare = box(60, 96), first = assemble(bare, all, { ...startBuild(bare), system: 'laticrete', floor: 'concrete' }).job, job = warm(first), p = sound(job); // follows the build-up
  // 2 3/8 in off the walls leaves 55 1/4 x 91 1/4 in, 35.0 sq ft. The wire for 30 sq ft fits; the one for 40 does not.
  assert.equal(p.heat.system, 'laticrete'); assert.deepEqual(p.heat.cables.map(c => [c.sku, c.watts, c.ohms]), [['0804-0100-2', 390, [35.1, 40.6]]]);
  assert.deepEqual(job.parts.filter(x => x.heat).map(x => x.sku), ['0804-0100-2', '0804-0404-TW']);
  const built = assemble(job, all, { ...startBuild(job), system: 'laticrete', floor: 'concrete' }); assert.equal(built.lines.find(l => l.role === 'floor-mat')!.product!.id, 'laticrete-strata-heat-mat'); assert.doesNotMatch(built.warnings.join('\n'), /mixed/);
  const said = heatProblems(built.job, plan(built.job)).filter(t => !/Nothing stands/.test(t)); assert.equal(said.length, 1); assert.match(said[0], /at least 3 1\/2 in over STRATA_HEAT Mat, and White gloss 3 x 6 is smaller/);
  const page = heatHtml(built.job, 'today'); assert.match(page, /35\.1 to 40\.6 ohms/); assert.match(page, /Its manual names no distance from a toilet/); assert.doesNotMatch(page, /DITRA|SET,/);
  // Over to the other maker and back, with everything that belongs to it.
  const other = warm(job, { system: 'schluter' }); assert.deepEqual(other.parts.filter(x => x.heat).map(x => x.sku), ['DHE HK 120 32', 'DHE RT 104/BW']); assert.equal(warm(other, { cables: ['0804 0084 2'] }).heat![0].system, 'laticrete');
  const jointed = (system: 'schluter' | 'laticrete') => { const w = warm(box(60, 96), { system }), j = { ...w, surfaces: w.surfaces.map(s => ({ ...s, movementJoints: [{ id: 'm', runs: 'across' as const, at: inches(48), width: 6, sealant: null }] })) }; return heatProblems(j, plan(j)).join('\n'); };
  assert.match(jointed('laticrete'), /crosses a movement joint of Bath floor\. LATICRETE forbids/); assert.match(jointed('schluter'), /crosses a movement joint.*ask Schluter/);
  const large = warm(box(300, 240), { system: 'laticrete' }); assert.match(heatProblems(large, plan(large)).join('\n'), /contactor or relay/);
});

test('it is priced, bought, written down and taken out again', () => {
  const job = assemble(warm(box(60, 96)), all, { ...startBuild(box(60, 96)), system: 'schluter', floor: 'concrete' }).job, work = workIn(job);
  assert.equal(+(work.heat / SQFT_MM2).toFixed(1), 32); const labor = startLabor(job, noUsual()); assert.ok(labor.some(l => l.of === 'heat')); assert.ok(labor.some(l => /Electrician/.test(l.text)));
  assert.ok(startLabor(box(60, 96), noUsual()).every(l => l.of !== 'heat' && !/Electrician/.test(l.text)));
  const rated = { ...job, offer: { ...job.offer, labor: labor.filter(l => l.of === 'heat').map(l => ({ ...l, rate: 10 })) } }; assert.equal(priceOf(rated).lines.find(l => /heating cable/.test(l.text))!.amount, 320);
  assert.ok(jobTakeoff(job).parts.some(x => x.part.sku === 'DHE RT 104/BW'));
  const page = packageHtml(job, 'today'); for (const t of [/Floor warming, Bath floor/, /DHE HK 120 32, 105\.8 ft, 120 V/, /405 W, 3\.4 A at 120 V, 12\.7 W\/sq ft/, /within 10%/, /7 days after grouting/, /data-readings/, /floor warming sheet, before any mortar/]) assert.match(page, t);
  assert.match(heatHtml(job, 'today'), /Schluter Illustrated Price List/); assert.equal(heatSteps(job, plan(job)).length, 9); assert.ok(heatFacts({ ...job, units: 'mm' }, plan(job)).some(([, v]) => /W\/m²/.test(v)));
  assert.match(describeChanges(box(60, 96), job).join('\n'), /Floor warming of Bath floor: DHE HK 120 32/);
  const off = coldFloor(job, 's'); assert.equal(off.heat, undefined); assert.ok(off.parts.every(x => !x.heat)); assert.doesNotMatch(packageHtml(off, 'today'), /Floor warming/); assert.deepEqual(readJob(writeJob(off)), off);
  assert.throws(() => warmFloor({ ...job, surfaces: job.surfaces.map(s => ({ ...s, wet: true })) }, all, 's'), /dry floor/);
});

test('files of version 30 open as they were', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v30.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 30);
  assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
