// The walk round a space: what is asked, and the walls that come out of the sizes, worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, type Point, type Ring } from '../src/core/geometry.ts';
import { checkJob, type Job, type Surface } from '../src/core/job.ts';
import { meetings } from '../src/core/sides.ts';
import { newJob } from '../src/core/starter.ts';
import { toRoom } from '../src/core/surface.ts';
import { inches, parseLength } from '../src/core/units.ts';
import { buildWalk, doubt, fourSided, neededOf, nextOf, refuse, share, sketchOf, stepsOf, type Answers, type Taped, type Walk, type WalkKind } from '../src/install/walk.ts';

const job = (units: 'in' | 'mm' = 'mm'): Job => ({ ...newJob('w', 'W', units), surfaces: [], layers: [] });
const walk = (kind: WalkKind, answers: Answers): Walk => ({ kind, name: 'S', answers });
const near = (a: number, b: number, what = '', by = 0.05) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const get = (t: Taped, name: string): Surface => { assert.deepEqual(t.problems, []); const s = t.surfaces.find(x => x.name === `S ${name}`); assert.ok(s, `no ${name} in ${t.surfaces.map(x => x.name)}`); return s; };
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearRing = (a: Ring, b: Ring, what: string, by = 0.05) => { assert.equal(a.length, b.length, what); a.forEach((p, i) => { near(p[0], b[i][0], `${what}, corner ${i + 1} across`, by); near(p[1], b[i][1], `${what}, corner ${i + 1} up`, by); }); };
/** The walls beside the back wall meet it along their whole height, in the room and not only on paper. */
const joined = (t: Taped, pairs: string[]) => { const j = { ...job(), surfaces: t.surfaces }; checkJob(j); const have = new Set(meetings(j).map(m => [m.one.surface.name.slice(2), m.other.surface.name.slice(2)].sort().join(' + '))); for (const p of pairs) assert.ok(have.has(p), `${p} do not meet: ${[...have]}`); };

test('sizes as a laser types them are read', () => {
  for (const [text, mm] of [["2'2\"13/32", 26 + 13 / 32], ["2' 2\" 13/32", 26 + 13 / 32], ["5'3 1/2", 63.5], ['12" 1/2', 12.5]] as const) near(parseLength(text, 'in')!, mm * 25.4, text, 1e-5);
  assert.equal(parseLength('7.123m', 'in'), 7123); assert.equal(parseLength('7.123 m', 'mm'), 7123);
  for (const wrong of ['6 1/2 1/4', '12" 13', '2\'2"13/32 1/2', '3 in 2 ft', '3 4']) assert.equal(parseLength(wrong, 'in'), null, wrong);
});

test('a tub surround asks for what is needed, in order, and for a diagonal only when the widths differ', () => {
  const w = walk('tub', {}), keys = () => stepsOf(w, 'mm').map(s => s.key);
  assert.deepEqual(keys(), ['walls', 'top', 'rim', 'tub', 'back.bottom', 'back.top', 'back.left', 'back.1', 'left.bottom', 'left.top', 'left.1', 'right.bottom', 'right.top', 'right.1']);
  assert.equal(nextOf(w, 'mm')!.key, 'walls');
  Object.assign(w.answers, { walls: 'all', top: 'ceiling', rim: 500, tub: 750, 'back.bottom': 1500, 'back.top': 1490 });
  assert.ok(keys().includes('back.diagonal') && keys().includes('back.right') && keys().includes('left.front'));
  w.answers['back.top'] = 1500; assert.ok(!keys().includes('back.diagonal'));
  w.answers.walls = 'left'; w.answers['back.top'] = 1490; assert.ok(!keys().includes('back.diagonal') && !keys().includes('right.bottom'), 'with one side wall there is no doubt which one leans');
  Object.assign(w.answers, { 'back.1': 'niche' }); assert.ok(keys().includes('back.1.depth') && keys().includes('back.2'));
  assert.deepEqual(neededOf(w, 'mm').map(s => s.key), ['back.left', 'back.1.across', 'back.1.up', 'back.1.width', 'back.1.height', 'left.bottom']);
});

test('a slip is asked about, a size that cannot be is refused', () => {
  const steps = stepsOf(walk('tub', { 'back.bottom': inches(60) }), 'in'), of = (key: string) => steps.find(s => s.key === key)!;
  assert.match(doubt(of('back.bottom'), inches(5), 'in')!, /Only 5 in\?.*feet/); assert.equal(doubt(of('back.bottom'), inches(60), 'in'), null);
  assert.match(doubt(of('back.top'), inches(63), 'in')!, /3 in more than at the bottom/); assert.equal(doubt(of('back.top'), inches(60.375), 'in'), null);
  assert.ok(refuse(of('back.top'), 0)); assert.equal(refuse(of('back.top'), 1500), null);
});

test('which side leans comes from the diagonal', () => {
  // 1500 at the bottom, 1490 at the top, 2000 high. The left corner leans in by 4 and the right one by 6, so the diagonal ends at 1494 across.
  const s = share(1500, 1490, 2000, Math.hypot(1494, 2000), { left: true, right: true })!; near(s.left, 4, 'left', 1e-6); near(s.right, 6, 'right', 1e-6);
  assert.deepEqual(share(1500, 1490, 2000, null, { left: true, right: true }), { left: 5, right: 5 });
  assert.deepEqual(share(1500, 1490, 2000, null, { left: false, right: true }), { left: 0, right: 10 });
  assert.equal(share(1500, 1490, 2000, 3000, { left: true, right: true }), null); assert.equal(share(1500, 1490, 2000, 1900, { left: true, right: true }), null);
});

test('a tub with leaning walls and a crooked ceiling is drawn as it was measured', () => {
  const t = buildWalk(walk('tub', { walls: 'all', top: 'ceiling', rim: 500, tub: 750, 'back.bottom': 1500, 'back.top': 1490, 'back.left': 2000, 'back.right': 2012, 'back.diagonal': Math.hypot(1494, 2012), 'back.1': 'niche', 'back.1.across': 600, 'back.1.up': 700, 'back.1.width': 300, 'back.1.height': 600, 'back.1.depth': 90, 'back.2': 'none',
    'left.bottom': 850, 'left.top': 842, 'left.front': 2006, 'left.1': 'none', 'right.bottom': 750, 'right.top': 742, 'right.front': null, 'right.1': 'none' }), job()), back = get(t, 'back wall'), left = get(t, 'left wall'), right = get(t, 'right wall');
  // Upright it is measured along a wall that leans by 8 in 2000, which is .016 longer.
  nearRing(back.outline, [[0, 0], [1500, 0], [1494, 2012], [4, 2000]], 'back');
  near(dist(back.outline[2], back.outline[3]), Math.hypot(1490, 12), 'top');
  // 100 mm past the tub the wall goes down to the floor.
  nearRing(left.outline, [[0, 0], [100, 0], [100, 500], [850, 500], [842, 2500], [0, 2506]], 'left', 0.1); // its top corner slides 8 along a top that falls 6 in 850
  nearRing(right.outline, [[0, 0], [750, 0], [750, 2012], [8, 2012]], 'right', 0.1);
  // The niche was 600 from the wall at its own height, 1000 up, where the corner has come in by 2.
  near(bounds([back.openings[0].outline]).x0, 602, 'niche across'); near(bounds([back.openings[0].outline]).y0, 700, 'niche up');
  joined(t, ['back wall + left wall', 'back wall + right wall']); joined(t, ['back wall + niche, left', 'back wall + niche, right', 'back wall + niche, sill']);
  // In the room the top of the left wall stands 4 further in than its foot, and the back wall 8 further forward.
  near(toRoom(left, [0, 2506])[0] - toRoom(left, [0, 0])[0], 4 * 2506 / 2000, 'left wall in the room'); near(toRoom(back, [700, 2000])[1] - toRoom(back, [700, 0])[1], -8 * 2000 / 2012, 'back wall in the room', 0.1);
  assert.match(t.found.join(' '), /left wall leans in by 4 mm/); assert.match(t.found.join(' '), /right wall leans in by 6 mm/); assert.match(t.found.join(' '), /back wall leans in by 8 mm/); assert.match(t.found.join(' '), /12 mm higher at the right end/);
});

test('a plumb and square tub is the same as from the form, and says so', () => {
  const t = buildWalk(walk('tub', { 'back.bottom': 1500, 'back.top': 1500, 'back.left': 1600, 'left.bottom': 750, 'left.top': 750, rim: 500, tub: 750 }), job());
  assert.deepEqual(get(t, 'back wall').outline, [[0, 0], [1500, 0], [1500, 1600], [0, 1600]]); assert.deepEqual(get(t, 'right wall').outline, [[0, 0], [750, 0], [750, 1600], [0, 1600]]);
  assert.deepEqual(t.found, ['The walls are plumb and square, as far as they were measured.']);
});

test('a shower that is wider at the entrance: the side wall swings, and floor and curb are cut to it', () => {
  // 1500 at the back, 1510 at the entrance, 1000 deep; from back left to front right it is as long as with the right wall alone swung out.
  const t = buildWalk(walk('shower', { walls: 'all', top: 'line', 'back.bottom': 1500, 'back.top': 1496, 'back.diagonal': Math.hypot(1500, 2100), 'back.left': 2100, 'back.1': 'window', 'back.1.across': 400, 'back.1.up': 1200, 'back.1.width': 600, 'back.1.height': 600, 'back.1.depth': 100, 'left.bottom': 1000, 'left.top': 1000,
    drain: 'back', 'floor.front': 1510, 'floor.diagonal': Math.hypot(1510, 1000), curb: 'yes', 'curb.height': 100, 'curb.width': 125, bench: 'none' }), job());
  const floor = get(t, 'floor'), at = floor.outline.map(p => toRoom(floor, p)), xs = (back: boolean) => at.filter(p => back === p[1] > -500).map(p => p[0]).sort((a, b) => a - b);
  near(xs(true)[1] - xs(true)[0], 1500, 'at the back'); near(xs(false)[1] - xs(false)[0], 1510, 'at the entrance'); near(xs(false)[0], 0, 'the left wall stays square'); near(dist([xs(false)[1], -1000], [0, 0]), Math.hypot(1510, 1000), 'diagonal');
  const outside = bounds([get(t, 'curb, outside').outline]); near(outside.x1 - outside.x0, 1511.25, 'the outside of the curb is wider still: 10 in 1000, over 1125');
  // The left wall leans in by 4 at the top, the right one not at all.
  const back = get(t, 'back wall'), top = back.outline.filter(p => p[1] > 1000).map(p => p[0]).sort((a, b) => a - b); near(top[0], 4, 'left'); near(top[1], 1500, 'right');
  joined(t, ['back wall + left wall', 'back wall + right wall', 'floor + right wall', 'floor + left wall', 'curb, inside + right wall', 'back wall + window, sill']);
  assert.equal(back.openings[0].type, 'window'); assert.match(t.found.join(' '), /right wall is not square to the back wall: the entrance is 10 mm wider/);
});

test('every kind can be built at every step with the usual sizes, and drawn', () => {
  const picks: Record<string, string>[] = [{}, { drain: 'point', bench: 'left', curb: 'no', walls: 'left' }, { drain: 'front', bench: 'back', walls: 'right', top: 'ceiling' }, { drain: 'left', bench: 'right' }, { drain: 'right', range: 'yes', walls: 'all', 'back.1': 'outlet', 'back.2': 'window', 'front.1': 'door' }];
  for (const units of ['in', 'mm'] as const) for (const kind of ['shower', 'tub', 'backsplash', 'room'] as const) for (const p of picks) {
    const w = walk(kind, {});
    for (let i = 0; ; i++) {
      assert.ok(i < 80, `${kind} never ends`);
      const s = nextOf(w, units), t = buildWalk(w, job(units)), what = `${kind} ${JSON.stringify(p)} before ${s?.key}`;
      assert.deepEqual(t.problems, [], what); assert.ok(t.surfaces.length, what);
      const k = sketchOf(w, job(units), t, s); assert.ok(k.ring.length > 2 && [...k.ring, ...k.tape ?? []].flat().every(Number.isFinite), what);
      if (s?.along && !['depth'].includes(s.along)) assert.ok(k.tape, `${what}: no tape on the picture`);
      if (!s) break;
      w.answers[s.key] = s.type === 'choice' ? s.options.some(([v]) => v === p[s.key]) ? p[s.key] : s.usual : s.skip ? null : s.usual;
    }
    assert.deepEqual(neededOf(w, units), []); checkJob({ ...job(units), surfaces: buildWalk(w, job(units)).surfaces });
  }
});

test('a room out of square, by its diagonal', () => {
  // Front 3000, right 2400 leaning out by 20, back 2990, left upright from the corner: worked back from its corners.
  const c: Ring = [[0, 0], [3000, 0], [3020, 2399.9], [30, 2410]], [f, r, b, l] = c.map((p, i) => dist(p, c[(i + 1) % 4]));
  nearRing(fourSided(f, r, b, l, dist(c[0], c[2]))!, c, 'corners', 1e-5);
  const square: Ring = [[0, 0], [3000, 0], [3020, 2399.9], [0, 2410]], [f2, r2, b2, l2] = square.map((p, i) => dist(p, square[(i + 1) % 4]));
  nearRing(fourSided(f2, r2, b2, l2, null)!, square, 'square corner', 1e-5);
  assert.equal(fourSided(3000, 100, 3000, 100, 5000), null);
  const t = buildWalk(walk('room', { walls: 'all', front: f, right: r, back: b, left: l, diagonal: dist(c[0], c[2]), height: 1200, 'front.1': 'door', 'front.1.across': 500, 'front.1.width': 800, 'front.1.height': 2000 }), job());
  nearRing(get(t, 'floor').outline, c, 'floor', 1e-3); near(bounds([get(t, 'right wall').outline]).x1, r, 'right wall'); joined(t, ['back wall + floor', 'floor + left wall', 'floor + right wall', 'floor + front wall', 'back wall + left wall', 'front wall + right wall']);
  assert.match(t.found.join(' '), /out of square/);
  assert.match(buildWalk(walk('room', { front: 3000, right: 2400, back: 3000, left: 2400, diagonal: 9000 }), job()).problems[0], /diagonal does not fit/);
});

test('a backsplash under cabinets that are not level', () => {
  const t = buildWalk(walk('backsplash', { 'back.bottom': 2400, 'back.left': 450, 'back.right': 462, range: 'yes', 'range.across': 800, 'range.width': 760, 'range.top': 750, 'range.below': null, 'back.1': 'outlet', 'back.1.across': 300, 'back.1.up': 150, 'back.1.width': null, 'back.1.height': null, 'back.2': 'none', left: 600, 'left.1': 'none', right: 0, counter: 900 }), job());
  nearRing(get(t, 'back wall').outline, [[0, 0], [2400, 0], [2400, 462], [1560, 457.8], [1560, 750], [800, 750], [800, 454], [0, 450]], 'back'); assert.equal(get(t, 'left wall').place.z, 900);
  joined(t, ['back wall + left wall']);
});
