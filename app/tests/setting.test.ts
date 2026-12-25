// Mortar, waterproofing, sealant, trim and movement joints, against examples worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openProblems, slipping } from '../src/core/checks.ts';
import { gapsAt, groutLine, longRuns, movementProblems, openSides, sealAll, sealantAt, stripsNeeded } from '../src/core/edges.ts';
import { spread } from '../src/core/joints.ts';
import { cornerProblems, corners, decideCorners, setCorner, edgeAt, meetings, reshape, sidesOf, withEdge } from '../src/core/sides.ts';
import { rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job, type Material, type Surface } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { conflict, usedBy } from '../src/core/library.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { buyingHtml, packageHtml } from '../src/install/package.ts';
import { entryway } from '../samples/entryway.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { mural } from '../samples/mural-wall.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { addSettingFields } from './upgrade.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const supply = (type: 'mortar' | 'sealant' | 'waterproofing' | 'strip', pack: Partial<Material['pack']>, amount: number, per: 'pack' | 'm' | 'm2' | 'piece' = 'pack', more: Partial<Material> = {}): Material => {
  const m = newMaterial(type);
  return { ...m, id: type, name: type, pack: { ...m.pack, ...pack }, price: { amount, per }, ...more };
};
/** A floor against a wall 1000 high along its back: 100 mm tile 10 thick, 5 mm joints, a 5 mm gap at the edges. */
function room(w = 2000, d = 1500, more: Partial<FieldLayer> = {}): Job {
  const j = newJob('r', 'Room', 'mm');
  Object.assign(j.materials[0], { size: [100, 100], thickness: 10 });
  j.materials.push(supply('mortar', { area: 1e6 }, 30), supply('sealant', { litres: 0.3 }, 12), supply('waterproofing', { area: 2e6 }, 90), supply('strip', {}, 20, 'pack', { size: [2500, 10] }));
  const wall = newSurface('wall', 'Wall', 'wall', w, 1000);
  wall.place.y = d;
  j.surfaces = [newSurface('floor', 'Floor', 'floor', w, d), wall];
  const field = { ...newField('f', 'Field', 'floor'), pattern: { type: 'grid' as const }, joint: 5, edgeJoint: 5, origin: [5, 5] as [number, number], ...more };
  j.layers = [field, { ...field, id: 'g', surface: 'wall' }];
  return j;
}
const change = (j: Job, id: string, patch: Partial<Surface>): Job => ({ ...j, surfaces: j.surfaces.map(s => s.id === id ? { ...s, ...patch } : s) });
const side = (s: Surface, i: number, opening: string | null = null) => sidesOf(s).find(x => x.side === i && (x.opening?.id ?? null) === opening)!;
const item = (j: Job, id: string) => jobTakeoff(j).items.find(i => i.material.id === id)!;

test('mortar and waterproofing match hand-worked areas, bags and cost', () => {
  let j = room();
  j.layers = j.layers.map(l => ({ ...l, mortar: 'mortar' }));
  j = change(j, 'floor', { waterproofing: 'waterproofing', wet: true, openings: [newOpening('o', 'Drain', 'drain', 500, 500, 100, 100)] });
  // Tile and joints, 5 mm in from every edge and from the drain: 1990 x 1490 - 110 x 110 = 2,953,000 mm2; the wall 1990 x 990 = 1,970,100.
  // Together 4.9231 m2, and with 10% 5.41541: six bags of 1 m2 at 30.
  const mortar = item(j, 'mortar');
  near(mortar.used, 4923100, 1); near(mortar.need, 5415410, 1);
  assert.deepEqual([mortar.packs, mortar.cost], [6, 180]);
  // The whole floor less the drain: 2.99 m2, with 10% 3.289: two pails of 2 m2.
  const membrane = item(j, 'waterproofing');
  near(membrane.used, 2990000, 1); assert.deepEqual([membrane.packs, membrane.cost], [2, 180]);
  assert.deepEqual(jobTakeoff(j).gaps, []);
  // By the square metre, whole pails are still paid for: 4 m2 x 50.
  j.materials = j.materials.map(m => m.id === 'waterproofing' ? { ...m, price: { amount: 50, per: 'm2' } } : m);
  assert.equal(item(j, 'waterproofing').cost, 200);
});

test('what is not chosen is named, and waterproofing counts even where no tile is laid', () => {
  const j = change(change(room(), 'floor', { wet: true }), 'wall', { waterproofing: 'waterproofing' });
  assert.deepEqual(jobTakeoff(j).gaps, ['No mortar chosen for Floor: Field, Wall: Field.', 'Gets wet, but no waterproofing chosen: Floor.']);
  j.layers.pop();
  assert.equal(item(j, 'waterproofing').used, 2e6);
});

test('sealant is counted from the real gap', () => {
  let j = room();
  const seal = (i: number) => { j = change(j, 'floor', { edges: withEdge(side(j.surfaces[0], i), { sealant: 'sealant' }) }); };
  seal(0);
  // 2000 long, 5 wide, 10 deep: 100 cm3.
  near(sealantAt(j, side(j.surfaces[0], 0), layoutSurface(j, 'floor')), 100, 0.01);
  seal(1);
  // And 1500 x 5 x 10 = 75: 0.175 litres, with 10% 0.1925, one tube of 0.3. A third side of 100 makes 0.3025: two.
  near(item(j, 'sealant').used, 0.175, 1e-5); assert.equal(item(j, 'sealant').packs, 1);
  seal(2);
  near(item(j, 'sealant').need, 0.3025, 1e-5); assert.deepEqual([item(j, 'sealant').packs, item(j, 'sealant').cost], [2, 24]);
  // Tile over the left half only: half the length has a gap to fill. Its own right side is not at the edge.
  const half = { ...j, layers: j.layers.map(l => l.id === 'f' ? { ...l, region: rect(0, 0, 1000, 1500) } as FieldLayer : l) };
  const [g] = gapsAt(half, side(half.surfaces[0], 0), layoutSurface(half, 'floor'));
  near(g.length, 990, 10); assert.deepEqual([g.width, g.depth], [5, 10]);
  // Beside an opening: all four sides of a 100 mm square.
  const drain = change(j, 'floor', { openings: [newOpening('o', 'Post', 'obstacle', 500, 500, 100, 100)] });
  for (let i = 0; i < 4; i++) near(sealantAt(drain, side(drain.surfaces[0], i, 'o'), layoutSurface(drain, 'floor')), 5, 0.01);
});

test('trim is cut from whole pieces, not from a total length', () => {
  // Four sides of 1500 are 6000, but only one fits in each piece of 2500.
  assert.deepEqual(stripsNeeded([1500, 1500, 1500, 1500], 2500), { pieces: 4, joined: 0 });
  // 1000 and 1500 share one.
  assert.deepEqual(stripsNeeded([1500, 1000, 1500, 1000], 2500), { pieces: 2, joined: 0 });
  // 6000 is two whole pieces and 1000 of a third.
  assert.deepEqual(stripsNeeded([6000], 2500), { pieces: 3, joined: 1 });
  // Waste: 5000 fits in two, with 10% it is 5500, so three.
  assert.deepEqual(stripsNeeded([2500, 2500], 2500, 1.1), { pieces: 3, joined: 0 });
  assert.deepEqual(stripsNeeded([], 2500), { pieces: 0, joined: 0 });
  let j = room();
  for (const i of [0, 1]) j = change(j, 'floor', { edges: withEdge(side(j.surfaces[0], i), { strips: ['strip'] }) });
  // 2000 and 1500 do not share a piece of 2500, so two at 20. In boxes of 10, one box; by the metre, 10 pieces x 2.5 x 4.
  assert.deepEqual([item(j, 'strip').used, item(j, 'strip').need, item(j, 'strip').cost], [3500, 2, 40]);
  const sold = (pack: Partial<Material['pack']>, price: Material['price']) => { j.materials = j.materials.map(m => m.id === 'strip' ? { ...m, pack: { ...m.pack, ...pack }, price } : m); return item(j, 'strip'); };
  assert.equal(sold({}, { amount: 4, per: 'm' }).cost, 20);
  const boxed = sold({ kind: 'box', pieces: 10 }, { amount: 4, per: 'm' });
  assert.deepEqual([boxed.packs, boxed.cost], [1, 100]);
  assert.equal(sold({ kind: 'box', pieces: null }, { amount: 4, per: 'pack' }).cost, null);
});

test('sides that touch in the room are found, with the kind of corner', () => {
  const j = room(), [m, ...rest] = meetings(j);
  assert.equal(rest.length, 0);
  assert.deepEqual([m.one.name, m.other.name, m.corner, Math.round(m.length)], ['Side 3 to 4', 'Side 1 to 2', 'inside', 2000]);
  // A second floor beside it runs on, and a curb that drops from its edge is an outside corner, whichever comes first in the job.
  const beside = newSurface('b', 'B', 'floor', 2000, 500); beside.place.y = 1500;
  assert.equal(meetings({ ...j, surfaces: [j.surfaces[0], beside] })[0].corner, 'flat');
  const curb = newSurface('c', 'C', 'other', 2000, 100); curb.place = { x: 2000, y: 1500, z: -100, turnDeg: 180, tiltDeg: 90 };
  assert.equal(meetings({ ...j, surfaces: [j.surfaces[0], curb] })[0].corner, 'outside');
  assert.equal(meetings({ ...j, surfaces: [curb, j.surfaces[0]] })[0].corner, 'outside'); assert.equal(meetings({ ...j, surfaces: [...j.surfaces].reverse() })[0].corner, 'inside');
  const short = change(j, 'wall', { outline: rect(500, 0, 700, 1000) });
  assert.deepEqual([meetings(short)[0].from, meetings(short)[0].length].map(Math.round), [800, 700], 'measured along the floor, which runs the other way');
});

test('a floor without a movement joint at its edges is reported until each is dealt with', () => {
  let j = room();
  const said = (id = 'floor') => movementProblems(j, j.surfaces.find(s => s.id === id)!, layoutSurface(j, id)).join(' ');
  assert.match(said(), /^No movement joint at: side 1 to 2; side 2 to 3; side 3 to 4; side 4 to 1\./);
  assert.match(said('wall'), /^No movement joint at: side 1 to 2\./, 'the other sides of the wall may be open');
  // The corner is sealed on the wall, which settles it for the floor too. An edge marked free needs none.
  j = change(j, 'wall', { edges: withEdge(side(j.surfaces[1], 0), { sealant: 'sealant' }) });
  assert.equal(said('wall'), ''); assert.match(said(), /side 1 to 2; side 2 to 3; side 4 to 1\./);
  j = change(j, 'floor', { edges: withEdge(side(j.surfaces[0], 0), { free: true }) });
  assert.match(said(), /at: side 2 to 3; side 4 to 1\./);
  j = { ...j, surfaces: sealAll(j, 'sealant') };
  assert.equal(said(), '');
  assert.deepEqual(j.surfaces.map(s => s.edges.filter(e => e.sealant).map(e => e.side)), [[1, 3], [0]], 'the corner is not sealed twice');
  assert.ok(openProblems(room(), room().surfaces[0], null, []).some(p => /No movement joint/.test(p)), 'it reaches the screen and the package');
  // Sealant needs room.
  j.layers = j.layers.map(l => ({ ...l, edgeJoint: 0 }));
  assert.match(said(), /Side 2 to 3: sealant is chosen, but the edge gap there is 0/);
  // Nothing laid, nothing to report; and a drain that takes up a whole edge leaves no tile there.
  assert.deepEqual(movementProblems({ ...j, layers: [] }, j.surfaces[0], null), []);
  const drained = change(room(), 'floor', { openings: [newOpening('o', 'Drain', 'drain', 0, 0, 2000, 60)] });
  assert.deepEqual(openSides(drained, drained.surfaces[0]).map(x => x.name), ['Side 2 to 3', 'Side 3 to 4', 'Side 4 to 1']);
});

test('tile over the entered spacing is reported, and movement joints settle it', () => {
  let j = room(10000, 3000);
  j.rules = { ...j.rules, jointSpacing: 6000, jointSpacingExposed: 2500 };
  const floor = () => j.surfaces[0], said = () => movementProblems(j, floor(), null).filter(p => /runs|sealant chosen/.test(p));
  assert.deepEqual(said(), ['Tile runs 10000 mm without a movement joint. Your limit here is 6000 mm.']);
  // One is enough: 10000 / 6000. Tiles start at 5, 110, 215..., so joints are centred on 107.5 + 105 k; the one nearest 5000 is 4937.5 + ... k = 47: 5042.5, k = 46: 4937.5.
  const spreadJoints = (job: Job, s: Surface, sealant: string | null) => spread(job, s, { width: 5, sealant }), made = spreadJoints(j, floor(), 'sealant');
  assert.deepEqual(made.map(x => [x.runs, x.at, x.width]), [['up', 5042.5, 5]]);
  j = change(j, 'floor', { movementJoints: made });
  assert.deepEqual(said(), []); assert.deepEqual(longRuns(floor(), 5000).map(Math.round), [5040]);
  // It follows a grout joint, so no tile is cut that was whole, and its sealant is 3000 x 5 x 10 = 150 cm3. Grout no longer fills it.
  const before = layoutSurface(room(10000, 3000), 'floor').layers[0], after = layoutSurface(j, 'floor').layers[0];
  assert.equal(after.pieces.filter(p => p.cut).length, before.pieces.filter(p => p.cut).length);
  near(item(j, 'sealant').used, 0.15, 1e-6);
  const area = (l: typeof before) => l.grouted.reduce((s, p) => s + Math.abs(p.outer.reduce((t, a, i) => { const b = p.outer[(i + 1) % p.outer.length]; return t + a[0] * b[1] - a[1] * b[0]; }, 0) / 2), 0);
  near(area(before) - area(after), 2990 * 5, 1);
  // Off the grout joint it cuts tile, which the drawing and the cut list then show.
  const off = change(j, 'floor', { movementJoints: [{ ...made[0], at: 5000 }] });
  assert.ok(layoutSurface(off, 'floor').layers[0].pieces.filter(p => p.cut).length > after.pieces.filter(p => p.cut).length);
  assert.equal(groutLine(off, off.surfaces[0], 'up', 5000)!.at, 5042.5);
  // Outdoors the other limit counts, both ways: 10000 / 2500 and 3000 / 2500.
  j = change(j, 'floor', { outdoors: true, movementJoints: [] });
  const many = spreadJoints(j, floor(), null);
  assert.deepEqual(longRuns({ ...floor(), movementJoints: many }, 2500), []);
  assert.ok(many.filter(x => x.runs === 'up').length <= 4 && many.filter(x => x.runs === 'across').length === 1);
  j = change(j, 'floor', { movementJoints: many });
  assert.match(said().join(), /movement joints have no sealant chosen/); assert.match(jobTakeoff(j).gaps.join(), /No sealant chosen for a movement joint in Floor/);
});

test('grout joints are found on turned tile too', () => {
  const lines = (rotationDeg: number) => {
    const j = room(2000, 1500, { rotationDeg, origin: [1000, 700] });
    Object.assign(j.materials[0], { size: [200, 100] });
    const pieces = layoutSurface(j, 'floor').layers[0].pieces.filter(p => !p.cut);
    for (const runs of ['up', 'across'] as const) {
      const { at } = groutLine(j, j.surfaces[0], runs, 600)!, axis = runs === 'up' ? 0 : 1;
      assert.ok(pieces.every(p => p.whole.every(q => q[axis] < at - 2.49) || p.whole.every(q => q[axis] > at + 2.49)), `${rotationDeg} ${runs} ${at}`);
    }
  };
  for (const deg of [0, 90, 180, 270, -90]) lines(deg);
  const bond = room(2000, 1500, { pattern: { type: 'running-bond', offset: 0.5 } });
  assert.equal(groutLine(bond, bond.surfaces[0], 'up', 600), null); assert.ok(groutLine(bond, bond.surfaces[0], 'across', 600));
});

test('edges stay with their sides when corners come and go', () => {
  const s = newSurface('s', 'S', 'floor', 100, 100), marked: Surface = { ...s, edges: [1, 3].map(i => ({ opening: null, side: i, sealant: 'x', strips: [], free: false, against: false, laps: null })) };
  const now = (outline: Surface['outline']) => reshape(marked, { outline }).edges.map(e => e.side).sort();
  assert.deepEqual(now([[0, 0], [100, 0], [100, 50], [100, 100], [0, 100]]), [1, 2, 4], 'a corner on side 1 leaves two halves');
  assert.deepEqual(now([[0, 0], [50, 0], [100, 0], [100, 100], [0, 100]]), [2, 4]);
  assert.deepEqual(now([[0, 0], [100, 0], [100, 100], [0, 100], [0, 50]]), [1, 3, 4]);
  assert.deepEqual(now([[0, 0], [100, 0], [100, 100]]), [1], 'side 3 went with its corner');
  assert.deepEqual(now([[100, 0], [100, 100], [0, 100]]), [0, 2]);
  assert.deepEqual(now([[0, 0], [120, 0], [120, 90], [0, 90]]), [1, 3], 'moving corners changes nothing');
  assert.deepEqual(now([[7, 7], [8, 7], [8, 8], [7, 9], [6, 9], [5, 8]]), []);
  const holed: Surface = { ...s, openings: [newOpening('o', 'O', 'niche', 10, 10, 20, 20)], edges: [{ opening: 'o', side: 2, sealant: null, strips: ['t'], free: false, against: false, laps: null }] };
  assert.equal(reshape(holed, { openings: [] }).edges.length, 0); assert.equal(edgeAt(side(holed, 2, 'o')).strips.length, 1);
  assert.deepEqual(sidesOf(holed).filter(x => x.opening).map(x => x.name), ['O, bottom', 'O, right', 'O, top', 'O, left']);
});

test('slip resistance of a wet floor is compared with the limit', () => {
  const j = change(room(), 'floor', { wet: true }), set = (dcof: number | null) => { j.materials[0].dcof = dcof; return slipping(j, 'floor').map(s => [s.unsuitable, s.text]); };
  assert.match(set(null)[0][1] as string, /No wet slip resistance \(DCOF\) entered/); assert.equal(set(null)[0][0], false);
  assert.deepEqual(set(0.3), [[true, `Wet slip resistance (DCOF) of ${j.materials[0].name} is 0.3. Your limit is 0.42.`]]);
  assert.deepEqual(set(0.42), []); assert.deepEqual(slipping(j, 'wall'), []);
  assert.deepEqual(slipping(change(j, 'floor', { wet: false }), 'floor'), []);
});

test('a job of the sixth version opens with nothing lost, and mistakes in the new parts are refused', () => {
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v6.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 6);
  assert.deepEqual(readJob(JSON.stringify(old)), addSettingFields(old));
  const j = { ...room(), surfaces: sealAll(room(), 'sealant') };
  assert.deepEqual(readJob(writeJob(j)), j);
  const broken = (edit: (j: any) => void) => () => { const x = JSON.parse(writeJob(j)); edit(x); readJob(JSON.stringify(x)); };
  assert.throws(broken(x => { x.surfaces[0].edges[0].side = 4; }), /no side 4/);
  assert.throws(broken(x => { x.surfaces[0].edges[0].opening = 'gone'; }), /of "gone"/);
  assert.throws(broken(x => { x.surfaces[0].edges[0].sealant = 'mortar'; }), /is not a sealant/);
  assert.throws(broken(x => { x.surfaces[0].edges.push(x.surfaces[0].edges[0]); }), /used twice/);
  assert.throws(broken(x => { x.surfaces[0].waterproofing = 'nothing'; }), /no material "nothing"/);
  assert.throws(broken(x => { x.layers[0].mortar = 'grout-white'; }), /is not a mortar/);
  assert.throws(broken(x => { x.layers[0].material = 'mortar'; }), /is a mortar, not a tile/);
  assert.deepEqual(usedBy(j, 'sealant').map(u => u.name), ['Floor']);
  assert.match(conflict(j, { ...newMaterial('grout'), id: 'sealant' })!, /“Floor” uses this as sealant/);
});

test('the list on paper and for a spreadsheet says the same as the count', () => {
  const j = backsplash(), { items, total } = jobTakeoff(j);
  j.materials.find(m => m.id === 'sample-mortar')!.name = '=HYPERLINK("x"), a <b>';
  const lines = buyingCsv(j).replace('\ufeff', '').trimEnd().split('\r\n');
  assert.equal(lines.filter(l => l.split(',').length >= 16).length, 1 + items.length);
  assert.ok(lines.some(l => l.startsWith('"\'=HYPERLINK(""x""), a <b>",')), 'text that looks like a formula is not run');
  assert.ok(lines.some(l => l.startsWith('Total,') && l.includes(String(total))));
  const page = buyingHtml(j, 'today');
  assert.ok(page.includes('a &lt;b>') || page.includes('a &lt;b&gt;')); assert.ok(page.includes(`$${total.toFixed(2)}`));
  assert.match(page, /Not counted, unless added by the piece: backer rod/);
});

test('the four samples have everything chosen, and their sheets say what goes where', () => {
  for (const make of [backsplash, entryway, mural, shower]) {
    const j = make();
    assert.deepEqual(jobTakeoff(j).gaps, [], j.name);
    for (const s of j.surfaces) assert.deepEqual(movementProblems(j, s, null), [], s.name);
  }
  const page = packageHtml(shower(), 'today');
  assert.match(page, /Waterproof the surface with Liquid waterproofing/); assert.match(page, /set in Tile mortar/);
  assert.match(page, /Niche 1, top<\/td><td class="n">24 in<\/td><td>Metal edge trim/); assert.match(page, /with Shower back wall/);
  assert.match(packageHtml(room(), 'today'), /Mortar, Field<\/td><td><span class="bad">not chosen/);
});

const widths = (j: Job, id: string) => { const xs = layoutSurface(j, id).layers[0].pieces.flatMap(p => p.shape.outer), of = (k: 0 | 1) => [Math.min(...xs.map(p => p[k])), Math.max(...xs.map(p => p[k]))]; return { x: of(0), y: of(1) }; };
/** A shower corner: a back wall 900 wide and a left wall 800 wide, both 2100 high. Tile 300 x 600, 10 thick, 3 mm joints and gaps, on 4 mm of mortar. */
function cornerJob(): Job {
  const j = newJob('c', 'Corner', 'mm');
  Object.assign(j.materials[0], { size: [300, 600], thickness: 10 });
  const back = newSurface('back', 'Back', 'wall', 900, 2100), left = newSurface('left', 'Left', 'wall', 800, 2100);
  left.place = { x: 0, y: -800, z: 0, turnDeg: 90, tiltDeg: 90 }; // its right end meets the left end of the back wall
  j.surfaces = [back, left];
  const field = { ...newField('b', 'Field', 'back'), pattern: { type: 'grid' as const }, joint: 3, edgeJoint: 3, bed: 4, origin: [3, 3] as [number, number] };
  j.layers = [field, { ...field, id: 'l', surface: 'left' }];
  return j;
}

test('a hand-worked shower corner gives the right cut widths', () => {
  const j = cornerJob(), cut = (x: Job, id: string) => layoutSurface(x, id).layers[0].pieces.filter(p => p.cut).map(p => p.shape.outer).map(r => Math.max(...r.map(p => p[0])) - Math.min(...r.map(p => p[0])));
  // Left wall: 800 wide, 3 mm gap at each end leaves 794. Two tiles of 300 and two joints of 3 take 606, so the last tile is 188 wide.
  near(Math.min(...cut(j, 'left')), 188, 0.01); assert.deepEqual(widths(j, 'left').x.map(Math.round), [3, 797]);
  assert.match(cornerProblems(j, j.surfaces[1]).join(), /^Cuts do not allow for the tile on the next surface at: side 2 to 3 \(Back\)/);
  // The back wall goes first. Its tile stands 4 + 10 = 14 off the board, so the left wall ends at 800 - 14 - 3 = 783 and the cut is 174.
  const back = { ...j, surfaces: decideCorners(j) };
  assert.deepEqual(back.surfaces.map(s => s.edges.map(e => [e.side, e.against])), [[], [[1, true]]]);
  near(Math.min(...cut(back, 'left')), 174, 0.01); assert.deepEqual(widths(back, 'back'), widths(j, 'back'));
  assert.deepEqual(cornerProblems(back, back.surfaces[1]), []);
  // The other way round, the back wall starts at 17 and the left wall is as before.
  const left = { ...back, surfaces: setCorner(back, side(back.surfaces[0], 3), 'stops') };
  assert.deepEqual(widths(left, 'back').x.map(Math.round), [17, 897]); assert.deepEqual(widths(left, 'left'), widths(j, 'left'));
  assert.deepEqual(setCorner(left, side(left.surfaces[0], 3), 'behind'), back.surfaces); assert.deepEqual(setCorner(left, side(left.surfaces[0], 3), 'open'), j.surfaces);
  // Both cannot stop.
  const both = { ...left, surfaces: left.surfaces.map(s => s.id === 'left' ? { ...s, edges: withEdge(side(s, 1), { against: true }) } : s) };
  assert.match(cornerProblems(both, both.surfaces[0]).join(), /One of them has to run behind/);
  // Sealant fills the gap in front of the other tile: 2100 x 3 x 10 = 63 cm3, less the ends.
  const sealed = { ...back, surfaces: sealAll({ ...back, materials: [...back.materials, supply('sealant', {}, 1)] }, 'sealant') };
  assert.deepEqual(sealed.surfaces.map(s => s.edges.filter(e => e.sealant).map(e => e.side)), [[], [1]], 'it goes on the tile that stops');
  near(sealantAt(sealed, side(sealed.surfaces[1], 1), layoutSurface(sealed, 'left')), 63, 0.3);
  // With no tile on the back wall there is nothing to clear.
  assert.deepEqual(widths({ ...back, layers: back.layers.slice(1) }, 'left').x.map(Math.round), [3, 797]);
});

test('corners that are not square, or only partly shared, are cleared where they need it', () => {
  // The left wall leans in 45 degrees over the back wall: the front edge of its tile, 14 off, meets the other face at (14 + 14 cos 45) / sin 45 = 33.8.
  const j = cornerJob(), turn = (deg: number) => { const a = deg * Math.PI / 180; return { ...j, surfaces: [j.surfaces[0], { ...j.surfaces[1], place: { ...j.surfaces[1].place, x: -800 * Math.cos(a), y: -800 * Math.sin(a), turnDeg: deg } }] }; };
  const clear = (x: Job) => corners(x).find(c => c.one.surface.id === 'left')!.clear;
  near(clear(turn(90)), 14, 1e-6);
  near(clear(turn(135)), (14 + 14 * Math.SQRT1_2) / Math.SQRT1_2, 0.01); // sharp: the walls are 45 degrees apart
  near(clear(turn(45)), 14 / Math.SQRT1_2, 0.01); // wide: 135 degrees apart
  // A half-height wall takes room only as high as it is.
  const low = { ...j, surfaces: [{ ...j.surfaces[0], outline: rect(0, 0, 900, 1000) }, j.surfaces[1]] }, cut = { ...low, surfaces: decideCorners(low) }, { grouted } = layoutSurface(cut, 'left').layers[0];
  const reach = (y: number) => Math.max(...grouted.flatMap(p => p.outer).filter(p => Math.abs(p[1] - y) < 200).map(p => p[0]));
  near(reach(3), 783, 0.01); near(reach(2097), 797, 0.01);
});

test('a border that cannot be laid is reported on its surface, and does not stop the checks of the others', () => {
  const j = entryway(), border = j.layers.find(l => l.type === 'border')!;
  j.layers = j.layers.map(l => l === border ? { ...border, width: 5000 } : l);
  const wall = newSurface('w', 'W', 'wall', j.surfaces[0].outline[1][0], 1000);
  j.surfaces = [...j.surfaces, { ...wall, place: { ...wall.place, turnDeg: 180, x: wall.outline[1][0] } }]; j.layers.push(newField('wf', 'Wall field', 'w'));
  assert.throws(() => layoutSurface(j, 'entry-floor'), /too wide/);
  assert.deepEqual(jobTakeoff(j).failed, ['Entry floor']);
  assert.ok(openProblems(j, j.surfaces[0], null, []).length > 0); assert.ok(layoutSurface(j, 'w').layers[0].pieces.length > 0);
});
