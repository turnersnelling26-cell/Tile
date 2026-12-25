// Approvals, change history, the client presentation and the as-built record, worked out without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approve, approvedJob, changesSince, recordSave } from '../src/core/approve.ts';
import { describeChanges, designOnly } from '../src/core/changes.ts';
import { fingerprint, jobMarks, outdated, sceneMark, standing } from '../src/core/marks.ts';
import { readJob, withoutMaterial, withoutSurface, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml, siteHtml } from '../src/install/package.ts';
import { measuredSizes } from '../src/install/record.ts';
import { siteSizes } from '../src/install/setout.ts';
import { priceOf } from '../src/core/price.ts';
import { colorSvg, isCurrent, presentationHtml, shade } from '../src/share/presentation.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { addRecords } from './upgrade.ts';
import { entryway } from '../samples/entryway.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { mural } from '../samples/mural-wall.ts';
import { shower } from '../samples/walk-in-shower.ts';

const samples = { entryway, backsplash, mural, shower };
const copy = (job: Job): Job => structuredClone(job);
const who = { by: 'Ann Client', role: 'client', on: '2026-12-01', note: 'by email', total: null } as const;
/** Two walls of 300 x 100 tile in a grid with 5 mm joints. */
function walls(): Job {
  const job = newJob('walls', 'Walls', 'mm');
  job.surfaces = [newSurface('a', 'Left wall', 'wall', 1000, 500), newSurface('b', 'Right wall', 'wall', 800, 500)];
  Object.assign(job.materials[0], { size: [300, 100], thickness: 8 });
  job.layers = ['a', 'b'].map(s => ({ ...newField(`field-${s}`, 'Field', s), pattern: { type: 'grid' as const }, joint: 5, edgeJoint: 0 }));
  return job;
}
const field = (job: Job, i = 0) => job.layers[i] as FieldLayer;
const states = (job: Job) => standing(job, job.approvals[0]).map(s => [s.name, s.state]);

test('the fingerprint is the published cyrb53', () => {
  for (const [text, known] of [['a', 7929297801672961n], ['b', 8684336938537663n]] as const) assert.equal(BigInt('0x' + fingerprint(text)) & 0x1fffffffffffffn, known);
});

test('a job of version 7 opens with empty records and nothing else changed', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v7.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 7);
  assert.deepEqual(readJob(JSON.stringify(old)), addRecords(old));
});

test('each sample job can be approved, saved and opened, and a later change is found on the right surface', () => {
  for (const [name, make] of Object.entries(samples)) {
    const job = make(), tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id));
    job.approvals = [approve(job, { ...who, surfaces: tiled.map(s => s.id) })];
    const again = readJob(writeJob(job));
    assert.deepEqual(again, job, name);
    assert.ok(states(again).length === tiled.length && states(again).every(([, s]) => s === 'same'), name);
    assert.deepEqual(changesSince(again, again.approvals[0]), []);
    assert.deepEqual(approvedJob(again.approvals[0]), designOnly(make()));
    const f = again.layers.find(l => l.type === 'field')!, on = again.surfaces.find(s => s.id === f.surface)!.name;
    f.joint += 1;
    assert.deepEqual(states(again).filter(([, s]) => s !== 'same'), [[on, 'changed']], name);
    assert.equal(changesSince(again, again.approvals[0]).length, 1);
    assert.match(packageHtml(again, 'today'), new RegExp(`Ann Client \\(client\\), 2026-12-01.*Changed since approval: ${on}`));
  }
});

test('only what is really built counts as a change', () => {
  const base = walls(), was = jobMarks(base).get('a'), after = (change: (j: Job) => void) => { const j = copy(base); change(j); return jobMarks(j).get('a') === was; };
  assert.ok(after(j => { j.name = 'Other'; j.surfaces[0].name = 'North wall'; field(j).name = 'Main tile'; j.materials[0].price = { amount: 3, per: 'piece' }; j.materials[0].source = 'data sheet'; }), 'names, prices and sources');
  assert.ok(after(j => { field(j).origin = [305, 105]; }), 'a start one whole tile further gives the same pieces');
  assert.ok(after(j => { j.surfaces[0].outline = [...j.surfaces[0].outline.slice(2), ...j.surfaces[0].outline.slice(0, 2)]; }), 'the same outline from another corner');
  assert.ok(after(j => { field(j).origin = [1e-9, -1e-9]; }), 'noise');
  const changes: [string, (j: Job) => void][] = [
    ['start', j => { field(j).origin = [1, 0]; }], ['joint', j => { field(j).joint = 4; }], ['grout set back', j => { field(j).groutRecess = 2; }], ['tile color', j => { j.materials[0].color = '#123456'; }], ['tile thickness', j => { j.materials[0].thickness = 9; }],
    ['opening', j => { j.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 100, 100, 70, 115)]; }], ['substrate', j => { j.surfaces[0].substrate = 'Drywall'; }],
    ['sealant', j => { j.surfaces[0].edges = [{ opening: null, side: 0, sealant: null, strips: [], free: true, against: false, laps: null }]; }],
  ];
  for (const [what, change] of changes) assert.ok(!after(change), what);
});

test('two tiles that trade places are a change, although pieces and materials are the same', () => {
  const job = walls(), other = { ...structuredClone(job.materials[0]), id: 'other', name: 'Blue', color: '#224488' };
  job.materials.push(other);
  const half = (x: number) => [[x, 0], [x + 500, 0], [x + 500, 500], [x, 500]] as [number, number][];
  job.layers = [{ ...field(job), region: half(0) }, { ...field(job), id: 'second', region: half(500), material: 'other' }];
  const was = jobMarks(job).get('a'), swapped = copy(job);
  field(swapped).material = 'other'; field(swapped, 1).material = job.materials[0].id;
  assert.notEqual(jobMarks(swapped).get('a'), was);
});

test('removed, added and broken surfaces are told apart, and the latest approval counts', () => {
  const job = walls();
  job.approvals = [approve(job, { ...who, surfaces: ['a', 'b'] })];
  const gone = readJob(writeJob({ ...job, ...withoutSurface(job, 'b') }));
  assert.deepEqual(states(gone), [['Left wall', 'same'], ['Right wall', 'gone']]);
  const more = copy(job);
  more.surfaces.push(newSurface('c', 'Third wall', 'wall', 500, 500)); more.layers.push({ ...field(more), id: 'field-c', surface: 'c' });
  more.surfaces[0].outline = [[0, 0], [1000, 500], [1000, 0], [0, 500]];
  assert.deepEqual(states(more), [['Left wall', 'broken'], ['Right wall', 'same'], ['Third wall', 'new']]);
  assert.throws(() => approve(more, { ...who, surfaces: ['a'] }), /Left wall .*cannot be approved/);

  const later = copy(job);
  field(later).joint = 3;
  const mark = jobMarks(later).get('a')!;
  assert.deepEqual(outdated(later, 'a', mark).map(a => a.by), ['Ann Client']);
  later.approvals.push(approve(later, { ...who, on: '2026-12-02', surfaces: ['a'] }));
  assert.deepEqual(outdated(later, 'a', mark), [], 'approved again');
});

test('changes are told in words, with the old and the new value', () => {
  const job = walls(), next = copy(job);
  job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 100, 100, 70, 115)];
  next.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 120, 100, 70, 115)];
  field(next).joint = 3; field(next).pattern = { type: 'running-bond', offset: 0.5 }; field(next).material = next.materials[1].id;
  next.surfaces[1].outline = [[0, 0], [810, 0], [810, 500], [0, 500]];
  next.materials[0].price = { amount: 4.5, per: 'sqft' };
  next.client = 'Ann'; next.rules.wastePercent = 15;
  assert.deepEqual(describeChanges(job, next), [
    'Job: client nothing → “Ann”', 'Left wall, Outlet: moved from 100 mm across, 100 mm up to 120 mm across, 100 mm up', 'Right wall: outline 800 mm × 500 mm → 810 mm × 500 mm',
    `Left wall, Field: tile ${job.materials[0].name} → ${job.materials[1].name}`, 'Left wall, Field: pattern grid → running bond, 50%', 'Left wall, Field: joint 5 mm → 3 mm',
    `Material ${job.materials[0].name}: price not entered → $4.50 per sq ft`, 'Limits: waste 10% → 15%',
  ]);
  assert.deepEqual(describeChanges(job, copy(job)), []);
  const two = copy(job); two.layers.push({ ...field(two), id: 'x', name: 'Panel' });
  assert.deepEqual(describeChanges(job, two), ['Left wall, Panel: added']);
  const swapped = copy(two); swapped.layers.reverse();
  assert.deepEqual(describeChanges(two, swapped), ['Left wall: order of the layers changed']);
  assert.deepEqual(describeChanges(two, { ...two, ...withoutSurface(two, 'a') }), ['Left wall: removed', 'Left wall, Field: removed', 'Left wall, Panel: removed']);
});

test('every part of a job file is covered by the history', () => {
  // Changing any top-level part has to give at least one line, so a new part of the format cannot be forgotten here.
  const job = entryway(), other: Partial<Record<keyof Job, unknown>> = {
    name: 'x', client: 'x', notes: 'x', units: 'mm', currency: '€', rules: { ...job.rules, minPiece: 1 }, surfaces: [], materials: [], layers: [], stock: [{ id: 's', name: 'S' }], onHand: [{ material: job.materials[0].id, count: 3 }], parts: [{ id: 'd', name: 'Drain', count: 1 }], clay: { ...job.clay, wall: 2 }, views: [], lighting: { ...job.lighting, daylight: 1 }, things: [{ id: 't', name: 'T' }],
    pictures: [{ id: 'p', name: 'P' }], offer: { ...job.offer, showPrice: true }, approvals: [{ id: 'a', by: 'B', on: '2026-01-01' }], site: { ...job.site, punch: [{ id: 'x' }] },
  };
  for (const key of Object.keys(job) as (keyof Job)[]) {
    if (['kind', 'schemaVersion', 'id', 'history'].includes(key)) continue;
    assert.ok(key in other, `add "${key}" to describeChanges and to this test`);
    assert.ok(describeChanges(job, { ...job, [key]: other[key] } as Job).length > 0, key);
  }
});

test('each save with changes gets one entry', () => {
  const job = walls(), next = copy(job); field(next).joint = 3;
  const one = recordSave([], null, job, '2026-12-01T10:00:00.000Z'), two = recordSave(one, job, next, '2026-12-02T10:00:00.000Z');
  assert.deepEqual(two, [{ at: '2026-12-01T10:00:00.000Z', changes: ['First saved.'] }, { at: '2026-12-02T10:00:00.000Z', changes: ['Left wall, Field: joint 5 mm → 3 mm'] }]);
  assert.equal(recordSave(two, next, copy(next), '2026-12-03T10:00:00.000Z'), two);
  assert.deepEqual(readJob(writeJob({ ...next, history: two })).history, two);
});

test('the price is materials with the percentage added, and the lines of the user', () => {
  // The left wall takes 4 columns x 5 rows = 20 tiles, and the right one 3 x 5 = 15 (300 + 5 + 300 + 5 = 610, so the third is cut).
  // 35 tiles + 10% = 38.5, so 39 at $2 = $78. With 25%: $97.50. Labor 400 and a discount of 50: $447.50.
  const job = walls();
  job.materials[0].price = { amount: 2, per: 'piece' };
  Object.assign(job.offer, { showPrice: true, markupPercent: 25, lines: [{ id: 'l', text: 'Labor <all>', amount: 400 }, { id: 'd', text: 'Discount', amount: -50 }] });
  const price = priceOf(job), grout = job.materials.find(m => m.id === field(job).grout)!.name;
  assert.deepEqual(price.lines, [{ text: 'Materials', amount: 97.5 }, { text: 'Labor <all>', amount: 400 }, { text: 'Discount', amount: -50 }]);
  assert.equal(price.total, 447.5);
  assert.deepEqual(price.missing, [grout]);
  const html = presentationHtml(job, 'today');
  assert.match(html, /Labor &lt;all&gt;.*−\$50\.00.*\$447\.50.*Not in this price yet/s);
  job.offer.showPrice = false;
  assert.doesNotMatch(presentationHtml(job, 'today'), /447|Labor|Price<|2\.00/);
});

test('the presentation shows every tiled surface in its own colors, and no cut lists', () => {
  for (const [name, make] of Object.entries(samples)) {
    const job = make(), html = presentationHtml(job, 'December 23, 2026');
    for (const s of job.surfaces) assert.equal(html.includes(`<section data-surface="${s.id}"`), job.layers.some(l => l.surface === s.id), `${name}, ${s.name}`);
    assert.doesNotMatch(html, /Setting out|data-cut|Whole tiles|<script/);
    assert.match(html, /Stand-in: the real product/);
  }
  const job = walls(), svg = colorSvg(job, job.surfaces[0], layoutSurface(job, 'a')), pieces = [...svg.matchAll(/<path fill="(#\w+)" fill-rule="evenodd" d="([^"]*)"/g)].slice(1);
  assert.equal(pieces.reduce((n, [, , d]) => n + d.split('M').length - 1, 0), 20, 'every tile is drawn once');
  assert.deepEqual([shade('#808080', 0), shade('#000000', 1), shade('#ffffff', -0.5), shade('#204060', 0.5)], ['#808080', '#ffffff', '#808080', '#90a0b0']);
});

test('a picture is marked as old when the design changes, and not when the paperwork does', () => {
  const job = walls(), look = { from: { x: 0, y: -1000, z: 0 }, to: { x: 0, y: 0, z: 0 }, fovDeg: 40 };
  job.pictures = [{ id: 'p', name: 'Front <view>', ...look, width: 2, height: 1, surroundings: true, made: sceneMark(job), jpeg: 'data:image/jpeg;base64,AAAA' }];
  assert.ok(isCurrent(readJob(writeJob(job)), job.pictures[0]));
  const paper = copy(job); paper.client = 'x'; paper.surfaces[0].name = 'y'; paper.materials[0].price = { amount: 1, per: 'piece' }; paper.offer.intro = 'z';
  assert.ok(isCurrent(paper, job.pictures[0]));
  for (const change of [(j: Job) => { field(j).joint = 4; }, (j: Job) => { j.materials[0].finish = 'matte'; }, (j: Job) => { j.lighting.daylight = 9; }, (j: Job) => { j.surfaces[0].place.x = 5; }]) {
    const j = copy(job); change(j);
    assert.ok(!isCurrent(j, job.pictures[0]));
    assert.match(presentationHtml(j, 'today'), /<img src="data:image\/jpeg;base64,AAAA" alt="Front &lt;view&gt;">.*Made before the last change/);
  }
  // The picture goes into a page, so nothing but picture data may be in there.
  // A picture made from where the room was filmed stands beside the frame of the video.
  assert.doesNotMatch(presentationHtml(readJob(writeJob(job)), '2026-12-24'), /class="pair"/); assert.match(presentationHtml(readJob(writeJob({ ...job, views: [{ id: 'v', name: 'V', ...look, before: 'data:image/jpeg;base64,BBBB' }] })), '2026-12-24'), /class="pair"><div><div><img src="data:image\/jpeg;base64,BBBB" alt="Before">/);
  for (const jpeg of ['data:image/jpeg;base64,AA"onerror="x', 'data:image/svg+xml;base64,AAAA', 'http://example.com/a.jpg']) assert.throws(() => writeJob({ ...job, pictures: [{ ...job.pictures[0], jpeg }] }), /JPEG/);
});

test('measured sizes are kept, compared and printed', () => {
  const job = newJob('k', 'K', 'in');
  job.surfaces = [newSurface('w', 'Wall', 'wall', inches(96), inches(48))];
  job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', inches(10), inches(12), inches(3), inches(5))];
  job.layers = [newField('f', 'Field', 'w')];
  assert.deepEqual(siteSizes(job.surfaces[0]).map(s => [s.check, s.what, +(s.size / 25.4).toFixed(3)]), [
    ['side 1', 'Corner 1 to 2', 96], ['side 2', 'Corner 2 to 3', 48], ['side 3', 'Corner 3 to 4', 96], ['side 4', 'Corner 4 to 1', 48], ['diagonal 1', 'Diagonal 1 to 3', 107.331], ['diagonal 2', 'Diagonal 2 to 4', 107.331],
    ['o left', 'Outlet, from the left', 10], ['o bottom', 'Outlet, from the bottom', 12], ['o width', 'Outlet, width', 3], ['o height', 'Outlet, height', 5],
  ]);
  job.site.sizes = [{ surface: 'w', check: 'side 1', drawn: inches(96), measured: inches(95.75) }, { surface: 'w', check: 'o left', drawn: inches(10), measured: inches(10) }];
  job.site.lots = [{ id: 'l', material: field(job).material, lot: 'B-77', note: '' }];
  job.site.work = [{ id: 'w', surface: 'w', on: '2026-12-03', what: 'Grouted', by: 'Sam', note: '' }, { id: 'v', surface: null, on: '2026-12-01', what: 'Tile set', by: '', note: '' }];
  job.site.punch = [{ id: 'p', surface: 'w', text: 'Chip at <outlet>', by: 'Sam', found: '2026-12-04', done: null }];
  const read = readJob(writeJob(job)), html = siteHtml(read, 'today');
  assert.match(html, /<td>96<\/td><td>95 3\/4<\/td><td>1\/4 less<\/td>/);
  assert.match(html, /<td>10<\/td><td>10<\/td><td>none<\/td>/);
  assert.match(html, /Tile set.*Grouted/s, 'in order of day');
  assert.match(html, /B-77.*1 point open.*Chip at &lt;outlet&gt;/s);
  const pack = packageHtml(read, 'today');
  assert.match(pack, /<td>Corner 1 to 2<\/td><td class="n">96<\/td><td>95 3\/4<\/td>/);
  assert.match(pack, /<td>Corner 2 to 3<\/td><td class="n">48<\/td><td><span class="write">/);
  assert.match(pack, /<h2>As built<\/h2>/);
  // When the drawing is corrected afterwards, the record says so.
  read.surfaces[0].outline = [[0, 0], [inches(95.75), 0], [inches(95.75), inches(48)], [0, inches(48)]];
  assert.deepEqual(measuredSizes(read).map(m => [m.what, m.moved]), [['Corner 1 to 2', true], ['Outlet, from the left', false]]);
  // Records outlive what they were about.
  const less = readJob(writeJob({ ...read, ...withoutSurface(read, 'w') }));
  assert.deepEqual([less.site.sizes.length, less.site.work[0].surface, less.site.work[0].note, less.site.punch[0].surface, less.site.punch[0].text], [0, null, '(was: Wall)', null, 'Chip at <outlet> (was: Wall)']);
  assert.deepEqual(withoutMaterial(job, field(job).material).site!.lots, []);
});
