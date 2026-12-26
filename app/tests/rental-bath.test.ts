// What a trial of an ordinary tub surround and of a restaurant bar brought up: strips nobody can cut, the joint at the tub, when the tub comes, and typing in a price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dealtWith, needsJoint, onTub, openSides, sealAll } from '../src/core/edges.ts';
import { hiddenTile } from '../src/core/behind.ts';
import { findings } from '../src/core/findings.ts';
import { backOf, newThing } from '../src/core/things.ts';
import { toRoom } from '../src/core/surface.ts';
import { intoRoom, shellOf } from '../src/view/shell.ts';
import { standAtWall } from '../src/view/stage.ts';
import { newPlan, planDays } from '../src/core/days.ts';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type Job, type Part, type Thing } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { meetings, sidesOf } from '../src/core/sides.ts';
import { buildSpace, newShape, type Shape } from '../src/core/spaces.ts';
import { placeIn, standIn } from '../src/core/stand.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { applyChanges, layTile } from '../server/tools.ts';
import { buying, priced } from '../server/say.ts';

/** A wall with tile of 150 x 75 mm, 1/16 in joints, half a tile on in every other row. */
function wall(width: number, height: number): Job {
  const job = startedJob('t', 'T', 'in'), small = job.materials.map(m => m.id === 'white-gloss-3x6' ? { ...m, size: [150, 75] as [number, number] } : m);
  return layTile({ ...job, materials: small, surfaces: [newSurface('s', 'Wall', 'wall', width, height)] }, { surfaces: 'all', tile: 'white-gloss-3x6', joint: '1/16 in' }).job;
}
/** A bathroom of 8 x 5 ft with a tub at its left end, turned as a whole. `rim`: where the tile starts; the tub drawn is `high`. */
function bath(turnDeg = 0, rim = 15, high = 15, holes: Extract<Shape, { kind: 'room' }>['holes'] = []): Job {
  const job = startedJob('t', 'T', 'in'), room = newShape('room', 'in') as Extract<Shape, { kind: 'room' }>, tub = { ...newShape('tub', 'in') as Extract<Shape, { kind: 'tub' }>, width: inches(60), depth: inches(30), rim: inches(rim), height: inches(84), past: inches(3) };
  const start: Job = { ...job, surfaces: buildSpace({ name: 'Bath', place: { x: 400, y: 100, z: 0, turnDeg }, shape: { ...room, width: inches(96), depth: inches(60), holes } }).surfaces }, stand = { floor: 'bath-floor', wall: 'left' as const, across: 0 }, { place } = placeIn(start, stand, tub);
  const built = buildSpace({ name: 'Tub', place: place!, shape: tub }, start.surfaces.map(s => s.id)), r = standIn(start, stand, tub, place!, built.surfaces, true); assert.deepEqual(r.problems, []);
  return layTile({ ...start, surfaces: r.surfaces, things: r.things.map(t => ({ ...t, size: [t.size[0], t.size[1], inches(high)] })) }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job;
}

test('tile that comes out even leaves no strips thinner than a saw cut, and none is bought', () => {
  // 60 in less two gaps of 1/8 in is 1517.65 mm; ten tiles with nine joints are 1514.29, and with a joint more at each end 1517.46: 0.09 mm were left over at both.
  const job = wall(inches(60), inches(69)), pieces = layoutSurface(job, 's').layers[0].pieces, wide = (p: typeof pieces[number]) => { const b = bounds([p.shape.outer]); return Math.min(b.x1 - b.x0, b.y1 - b.y0); };
  assert.ok(pieces.every(p => wide(p) >= 1), `thinnest ${Math.min(...pieces.map(wide))}`);
  const rows = Map.groupBy(pieces, p => Math.round(bounds([p.whole]).y0)); assert.equal(rows.size, 23);
  assert.deepEqual([...new Set([...rows.values()].map(r => r.length))].sort(), [10, 11], 'ten whole tiles, or nine and two halves');
  assert.equal(jobTakeoff(job).items.find(i => i.material.id === 'white-gloss-3x6')!.used, pieces.length);
  // A real cut stays, however narrow, so that it is still reported.
  const wider = { ...job, surfaces: job.surfaces.map(s => ({ ...s, outline: s.outline.map(([x, y]) => [x > 1 ? x + 4 : x, y] as [number, number]) })) };
  assert.ok(layoutSurface(wider, 's').layers[0].pieces.some(p => wide(p) > 1 && wide(p) < 6));
});

test('the tile over a tub gets its sealant at the rim and beside the apron, however the room is turned', () => {
  for (const turn of [0, 30, 90]) {
    const job = bath(turn), at = job.surfaces.filter(s => s.wet).map(s => sidesOf(s).filter(x => onTub(job, x))), all = meetings(job);
    assert.deepEqual(at.map(x => x.length), [1, 2, 2], `turned ${turn}`); // the back wall on the rim; each side wall on the rim, and its strip beside the apron
    assert.ok(at.flat().every(x => needsJoint(job, x, all) && !dealtWith(x, all)));
    const sealed: Job = { ...job, materials: [...job.materials, { ...job.materials.find(m => m.type === 'grout')!, id: 'silicone', type: 'sealant' }] }; sealed.surfaces = sealAll(sealed, 'silicone');
    assert.deepEqual(sealed.surfaces.flatMap(s => openSides(sealed, s)), []); readJob(writeJob(sealed));
    for (const s of sealed.surfaces.filter(s => s.wet)) for (const x of sidesOf(s).filter(x => onTub(sealed, x))) assert.equal(x.surface.edges.find(e => e.side === x.side && e.opening === null)?.sealant, 'silicone');
  }
  // No tub drawn, or one whose rim is elsewhere, which is reported by itself: nothing is taken for granted.
  assert.ok(!bath(0, 15, 20).surfaces.some(s => sidesOf(s).some(x => x.inward[1] > 0.9 && onTub(bath(0, 15, 20), x))));
  const none = { ...bath(), things: [] }; assert.ok(!none.surfaces.some(s => sidesOf(s).some(x => onTub(none, x))));
});

test('a tub that is built in is on site before the board, one that stands free comes with the fixtures', () => {
  const tub = (name: string): Part => ({ id: 'tub', name, maker: 'M', sku: '1', product: 'p', count: 1, unit: 'piece', note: 'Bathtub', price: null, source: '', verified: false, fixture: { slot: 'tub', finish: 'white', hole: null, plate: null, depth: null, opening: null, notes: '', needs: [] } } as unknown as Part);
  const when = (name: string) => planDays({ ...wall(1500, 1500), parts: [tub(name)] }, newPlan()).steps.find(s => s.bring.some(b => b.name === name))!.task;
  assert.equal(when('Maui alcove bathtub, 60 x 30 in, white'), 'prep'); assert.equal(when('Hibiscus oval freestanding tub, 59 in'), 'finish');
});

test('a price typed as a bare number is refused with what is missing, and the lists say how to enter one', () => {
  const job = wall(1500, 1500), at = 'materials/white-gloss-3x6', set = (price: unknown) => applyChanges(job, [{ at, set: { price } }]).materials.find(m => m.id === 'white-gloss-3x6')!.price;
  for (const price of [2.1, { amount: 2.1 }, { amount: 2.1, per: 'box' }, { amount: '2.1', per: 'sqft' }]) assert.throws(() => set(price), /say what the price is for: "price": \{"amount": 2\.1, "per": "sqft"\}.*piece, pack, sqft/);
  assert.deepEqual(set({ amount: 2.1, per: 'sqft' }), { amount: 2.1, per: 'sqft' }); assert.equal(set(null), null);
  // Only the amount changes where it is known what for.
  const known = applyChanges(job, [{ at, set: { price: { amount: 2.1, per: 'sqft' } } }]); assert.deepEqual(applyChanges(known, [{ at, set: { price: { amount: 3 } } }]).materials.find(m => m.id === 'white-gloss-3x6')!.price, { amount: 3, per: 'sqft' });
  for (const said of [buying(job), priced(job)]) assert.match(said, /To enter what the user pays: edit_job with .*"per": "sqft"/);
  const free = { ...job, materials: job.materials.map(m => ({ ...m, price: { amount: 1, per: 'piece' as const } })) }; assert.doesNotMatch(jobTakeoff(free).items.some(i => i.cost === null) ? '' : buying(free), /To enter/);
});

test('tile that ends up behind cabinets is counted, and that is said', () => {
  // A bar wall of 14 x 8 1/2 ft with cabinets of 14 ft by 34 1/2 in before it: 168 x 34.5 / 144 = 40.25 sq ft.
  const job = wall(inches(168), inches(102)), t = { ...newThing(job, 'base-cabinets', job.surfaces[0]), name: 'Back-bar cabinets' }, at = { ...t, at: { ...t.at, x: job.surfaces[0].place.x }, size: [inches(168), inches(21), inches(34.5)] as [number, number, number] };
  const said = (things: Job['things']) => findings({ ...job, things }, job.surfaces[0]).unsure.filter(x => x.includes('behind'));
  assert.ok(Math.abs(hiddenTile({ ...job, things: [at] }, job.surfaces[0])[0].area / inches(12) ** 2 - 40.25) < 0.01); assert.match(said([at]).join(), /^Back-bar cabinets \(.*\): about 40\.25 sq ft of the tile lies behind/);
  assert.deepEqual(said([]), []); assert.deepEqual(said([{ ...at, at: { ...at.at, y: at.at.y - 500 } }]), [], 'an island stands free');
  assert.deepEqual(said([{ ...at, at: { ...at.at, z: inches(102) } }]), [], 'over the tile');
});

/** In the right wall, 2 in from the corner. */
const DOOR = { type: 'door' as const, wall: 'right' as const, across: inches(2), up: 0, width: inches(30), height: inches(80), depth: 0 };
test('in a bathroom of 5 x 8 ft with a tub, a real toilet and basin are drawn, clear of each other, the tub and the door', () => {
  for (const turn of [0, 90]) {
    const job = bath(turn, 15, 15, [{ ...DOOR }]), shell = shellOf(job)!, foot = (t: { at: { x: number; y: number }; size: number[]; turnDeg: number }) => { const back = backOf(t as Thing), all = [[0, 0], [t.size[0], 0], [0, t.size[1]], [t.size[0], t.size[1]]].map(([x, out]) => { const [a, b] = toRoom(back, [x, 0], out); return intoRoom(shell.turnDeg).to([a, b]); }); return bounds([all as [number, number][]]); };
    const toilet = standAtWall(job, 'toilet', [375, 711, 762], false); assert.ok(toilet, 'the toilet'); const basin = standAtWall({ ...job, things: [...job.things, ...toilet!] }, 'basin', [510, 400, 150], true); assert.ok(basin, 'the basin');
    const tub = foot(job.things.find(t => t.kind === 'tub')!), a = foot(toilet![0]), b = foot(basin![0]), apart = (p: typeof a, q: typeof a) => p.x1 <= q.x0 + 1 || q.x1 <= p.x0 + 1 || p.y1 <= q.y0 + 1 || q.y1 <= p.y0 + 1;
    assert.ok(apart(a, b) && apart(a, tub) && apart(b, tub), JSON.stringify({ a, b, tub })); for (const f of [a, b]) assert.ok(f.x0 > shell.box.p0 - 1 && f.x1 < shell.box.p1 + 1 && f.y0 > shell.box.q0 - 1 && f.y1 < shell.box.q1 + 1, 'in the room');
  }
});
