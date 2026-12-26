// A shower without a curb: how much lower its subfloor has to lie, worked out by hand; the joint at its entrance; and what stays open until it is written down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { atDrain, measure, workGroups } from '../src/core/amounts.ts';
import { bases, basePoints, baseSteps } from '../src/core/base.ts';
import { ENTRANCE_NOTE, MEMBRANE_NOTE, curblessWords, framingWords, written } from '../src/core/curbless.ts';
import { findings } from '../src/core/findings.ts';
import { readJob, type Build, type Group, type Job } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { formatCut, inches } from '../src/core/units.ts';
import { runRows, wetPlan } from '../src/core/wet.ts';
import { baseSection, frameSection } from '../src/install/baseSheet.ts';
import { boardSection } from '../src/install/boardSheet.ts';
import { wetLines, wetSteps, wetSvg } from '../src/install/wetSheet.ts';
import { catalog } from '../server/catalog.ts';

const c = catalog(), len = (v: number) => formatCut(v, 'in'), near = (a: number | null | undefined, b: number) => assert.ok(a != null && Math.abs(a - b) < 0.3, `${a}, not ${b} mm`);
/** 48 x 48 in inside, with 1/4 in tile, in front of and beside a level floor with 5/16 in tile. */
function curbless(shower: Partial<Shower> = {}, build: Partial<Build> = {}, room = true): Job {
  const start = startedJob('curbless', 'Curbless', 'in'), made = buildShower({ ...newShower('in', 2), width: inches(48), depth: inches(48), curb: null, ...shower }); assert.deepEqual(made.problems, []);
  // An L of floor: in front of the shower, and along its right side.
  const floor = { ...newSurface('bath', 'Bath floor', 'floor', inches(96), inches(96)), outline: [[0, 0], [inches(96), 0], [inches(96), inches(96)], [inches(48), inches(96)], [inches(48), inches(48)], [0, inches(48)]] as [number, number][] };
  const surfaces = room ? [...made.surfaces, { ...floor, place: { ...floor.place, x: 0, y: -inches(96), z: 0, turnDeg: 0, tiltDeg: 0 } }] : made.surfaces;
  const bare: Job = { ...start, surfaces, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, s.name, s.id, s.id === 'bath' ? 'sand-matte-12x12' : s.type === 'floor' ? 'white-hex-2' : 'white-gloss-3x6')) };
  return assemble(bare, c, { ...startBuild(bare), walls: 'studs', floor: 'wood', ...build }).job;
}
const back = { drain: { type: 'linear' as const, along: 'back' as const, length: inches(43), width: inches(2.5) } }, only = (job: Job) => { const [b] = bases(job); assert.ok(b.curbless); return b.curbless; };

test('a tray that falls to the back: 46 mm and its tile, less mat and tile outside', () => {
  const job = curbless(back), q = only(job); assert.equal(bases(job)[0].parts.tray?.sku, 'KSLT 1220 S');
  // 46 + 6.35 (1/4 in) = 52.35. Outside 3.5 (DITRA) + 7.94 (5/16 in) = 11.44. The rest is 40.9 mm, 1 5/8 in.
  assert.deepEqual(q.shower.map(l => +l.thick.toFixed(2)), [46, 6.35]); assert.deepEqual(q.room.map(l => +l.thick.toFixed(2)), [3.5, 7.94]); near(q.step, 40.91);
  const words = curblessWords(q, len).join(' '); assert.match(words, /subfloor under the shower has to lie 1 5\/8 in lower, or the floor of the room 1 5\/8 in higher/); assert.match(words, /Tray at the entrance 1 13\/16 in \+ .* 1\/4 in = 2 1\/16 in; in Bath floor: DITRA.* 1\/8 in \+ .* 5\/16 in = 7\/16 in\. Thin-set is not counted/);
  assert.match(words, /whoever designs the framing.*No joist is touched/); assert.doesNotMatch(words, /notch|cut the joist/i);
});

test('a channel at the entrance has the low end of the tray there, a middle drain its edge, a mortar bed what is drawn', () => {
  // 46 mm less 2% of 1219.2 mm = 21.6; with tile 27.97, less 11.44.
  const front = only(curbless({ drain: { ...back.drain, along: 'front' } })); near(front.step, 16.53); assert.ok(front.channel); assert.match(curblessWords(front, len).join(' '), /channel at the entrance.*was not read/);
  // KST 1220/1525 is 28 mm high all round: 34.35 less 11.44.
  near(only(curbless({ drain: { type: 'point', fromLeft: inches(24), fromBack: inches(24), size: inches(4) } })).step, 22.91);
  // 1 1/4 in at the drain and what the floor falls, with KERDI of 8 mil and tile.
  const bed = curbless(back, { pan: 'mortar' }), b = bases(bed)[0]; near(only(bed).step, 31.75 + b.fall + 0.2 + 6.35 - 11.44); assert.ok(b.fall > 20 && b.fall < 25);
});

test('what is missing is said, and what is known is still of use', () => {
  const lat = only(curbless({ drain: { type: 'point', fromLeft: inches(24), fromBack: inches(24), size: inches(4) } }, { system: 'laticrete' })); assert.equal(lat.step, null);
  // Tile 6.35, less STRATA_MAT 3.18 and tile 7.94: 4.76 mm off the height of the tray.
  near(lat.rest, -4.76); assert.match(curblessWords(lat, len)[0], /Measure the height of the tray at its edge and take off 3\/16 in\. It is not in the catalog/);
  const alone = only(curbless(back, {}, false)); assert.equal(alone.step, null); assert.match(curblessWords(alone, len)[0], /Missing: the floor outside the entrance/);
});

test('a corner shower: the joint is sealed on both open sides, and the one that slopes cannot meet a level floor', () => {
  const job = curbless({ ...back, walls: { back: true, left: true, right: false } }), q = only(job), p = wetPlan(job), row = runRows(p).find(r => r.entrance)!; assert.equal(q.open.length, 2);
  near(q.open[0].rise, 0); near(q.open[1].rise, 24.4); near(q.step, 40.91); assert.match(basePoints(bases(job)[0], len).join(' '), /Along the open side of 48 in the shower floor falls by 15\/16 in/);
  // The side that lies level is the entrance, at the bottom of the plan; the drain is opposite.
  const [b] = bases(job); assert.equal(b.drain!.side?.name, 'Shower back wall'); assert.ok(b.drain!.at[1] > b.size[1] / 2); assert.equal(row.count, 2); assert.ok(Math.abs(row.length - 2 * inches(48)) < 2); assert.equal(row.where, 'Shower floor to Bath floor');
  const svg = wetSvg(job, p, p.faces.find(f => f.face.group === 'pan')!.face); assert.equal(svg.split(`data-run="${row.label}"`).length - 1, 2);
  assert.match(wetLines(job, p).join('\n'), /At the entrance without a curb: 8.0 ft/);
  // The band there is counted with that of the corners: 8 ft more than the corners alone.
  const w = workGroups(job), at = { on: ['pan', 'wet-walls'] as Group[], step: [0, 0] as [number, number] }, walls = measure(w, { by: 'corner-lengths', on: ['wet-walls'], ...{ step: at.step } }), foot = w.all.filter(m => m.corner === 'inside' && !atDrain(m) && [m.one, m.other].some(x => w.groups.get('pan')!.includes(x.surface)) && [m.one, m.other].some(x => w.groups.get('wet-walls')!.includes(x.surface))).reduce((n, m) => n + m.length, 0);
  assert.ok(Math.abs(measure(w, { by: 'corner-lengths', ...at }) - walls - foot - 2 * inches(48)) < 45, `${measure(w, { by: 'corner-lengths', ...at })} ${walls} ${foot}`);
  const steps = wetSteps(job, p).join('\n'); assert.match(steps, /KERDI-BAND centered over the joint/); assert.match(steps, /temporary dam at the entrance/); assert.doesNotMatch(steps, /curb/);
  assert.ok(p.problems.some(t => /How far does the waterproofing go on.*names no distance/.test(t)));
});

test('the sheets of a shower without a curb do not speak of one, and carry the number', () => {
  const job = curbless(back), html = baseSection(job); assert.match(html, /<h2>Shower base: drain and floor<\/h2>/); assert.match(html, /Floor from the boards to the entrance/); assert.match(html, /data-entrance.*would stand higher by<\/b><\/td><td class="n"><b>1 5\/8 in/s);
  assert.doesNotMatch(html.replace(/Entrance without a curb|has no curb/g, ''), /curb/i); assert.doesNotMatch(boardSection(job), /curb/i); assert.match(baseSteps(bases(job)[0])!.steps.join(' '), /At the entrance .* KERDI-BAND/);
  const side = baseSection(curbless({ drain: { ...back.drain, along: 'left' } })), arrow = /data-fall=""[^>]* d="M([-\d.]+) ([-\d.]+)L([-\d.]+) ([-\d.]+)/.exec(side)?.slice(1).map(Number); assert.ok(arrow, 'an arrow'); assert.ok(arrow[2] < arrow[0] && arrow[1] === arrow[3], `to the left: ${arrow}`);
  assert.doesNotMatch(baseSection(curbless(back, { system: 'laticrete' })).replace(/Entrance without a curb|has no curb/g, ''), /curb/i);
  const niche = curbless({ ...back, niches: [{ wall: 'back', across: inches(18), up: inches(44), width: inches(12), height: inches(12), depth: inches(3.5) }] }); assert.match(frameSection(niche), /1 5\/8 in lower.*The layers are on the sheet of the shower base/s);
});

test('it stays open until it is written down, in the notes or as work done, in English or Spanish', () => {
  const job = curbless(back), pan = (j: Job) => findings(j, j.surfaces.find(s => s.id === bases(j)[0].id)!).unsure.filter(t => /curb|waterproofing go|framing/.test(t)); assert.equal(pan(job).length, 3);
  const noted: Job = { ...job, notes: `Call Ann.\n${ENTRANCE_NOTE} joists set 1 5/8 in lower, agreed with the engineer`, site: { ...job.site, work: [{ id: 'w', surface: null, on: '2026-12-25', what: `${MEMBRANE_NOTE} the whole bath floor`, by: '', note: '' }] } };
  assert.deepEqual(pan(noted), []); assert.deepEqual(wetPlan(noted).problems.filter(t => /How far/.test(t)), []); assert.match(baseSection(noted), /As written down:<\/b> joists set 1 5\/8 in lower/); assert.match(framingWords(only(noted), len)[0], /as written down: joists/); assert.match(wetLines(noted, wetPlan(noted)).join('\n'), /Membrane past the entrance: the whole bath floor/);
  assert.equal(written({ ...job, notes: 'Entrada de la ducha: vigas más bajas' }, ENTRANCE_NOTE), 'vigas más bajas'); assert.equal(written({ ...job, notes: `${ENTRANCE_NOTE}  ` }, ENTRANCE_NOTE), '');
});

test('a shower with a curb has none of it', () => {
  const marble = readJob(readFileSync(new URL('./fixtures/marble-curb-as-drawn.json', import.meta.url), 'utf8')), p = wetPlan(marble); assert.ok(bases(marble).every(b => b.curbless === null)); assert.ok(p.runs.every(r => !r.entrance)); assert.match(baseSection(marble), /Shower base: drain, floor and curb/); assert.match(wetSteps(marble, p).join(' '), /top of the curb or a dam/);
  assert.equal(bases(curbless({ ...back, curb: newShower('in', 2).curb }))[0].curbless, null);
});
