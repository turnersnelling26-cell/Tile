// The cut list for field tile, setting out, and the job package made from them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, intersect, poly, rect, rotate, type Point, type Ring } from '../src/core/geometry.ts';
import { inlayOf, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { toRoom } from '../src/core/surface.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { levelLines } from '../src/install/levelLine.ts';
import { labelsHtml, packageHtml, sheets } from '../src/install/package.ts';
import { guide, placed, setOut, siteChecks, stations, type Guide } from '../src/install/setout.ts';
import { spread } from '../src/install/sheet.ts';
import { templateDxf, templateSvg } from '../src/make/cutfile.ts';
import { sheetCuts } from '../src/core/sheets.ts';
import { SAME, surfaceCuts, toLine, type TileCut } from '../src/make/cutlist.ts';
import { entryway } from '../samples/entryway.ts';
import { backsplash } from '../samples/kitchen-backsplash.ts';
import { mural } from '../samples/mural-wall.ts';
import { shower } from '../samples/walk-in-shower.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
/** A wall of 300 x 100 tile in a grid with 5 mm joints and no gap at the edge. */
function wall(w: number, h: number, more: Partial<FieldLayer> = {}): Job {
  const job = newJob('wall', 'Wall', 'mm');
  job.surfaces = [newSurface('w', 'Wall', 'wall', w, h)];
  Object.assign(job.materials[0], { size: [300, 100], thickness: 8 });
  job.layers = [{ ...newField('f', 'Field', 'w'), pattern: { type: 'grid' }, joint: 5, edgeJoint: 0, ...more }];
  return job;
}
const cutsOf = (job: Job, i = 0) => surfaceCuts(job, job.surfaces[i], layoutSurface(job, job.surfaces[i].id));
const brief = (cuts: TileCut[]) => cuts.map(c => [c.label, c.kind, c.pieces.length, ...c.size.map(v => +v.toFixed(3))]);

test('a plain wall gives the cuts worked out by hand', () => {
  // Tiles start at 0, 305, 610 and 915 across, so the last is 1000 - 915 = 85 wide; at 0, 105 and 210 up, so the top row is
  // 250 - 210 = 40 high. Whole: 3 x 2. Cut: 2 of 85 x 100, 3 of 300 x 40, and the corner.
  const job = wall(1000, 250), { cuts, whole } = cutsOf(job);
  assert.deepEqual([...whole.values()], [6]);
  assert.deepEqual(brief(cuts), [['1-1', 'straight', 2, 85, 100], ['1-2', 'straight', 3, 300, 40], ['1-3', 'straight', 1, 85, 40]]);
  // Kept from the lower left of the tile, which shows where the factory edges are.
  assert.deepEqual(bounds([cuts[0].shape.outer]), { x0: 0, y0: 0, x1: 85, y1: 100 });
});

test('a cut that fits when turned round shares a number, and its mirror image does not', () => {
  // Centred on a tile: 1000 = 2 x (joints 5 + end 340) + 300, so whole tiles fill 910 and 40 is left after a joint at each end.
  const { cuts } = cutsOf(wall(1000, 100, { origin: [350, 0] }));
  assert.deepEqual(brief(cuts), [['1-1', 'straight', 2, 40, 100]]);
  // The lower corners of a window cut a notch out of the tiles on both sides: mirror images.
  const job = wall(605, 100);
  job.surfaces[0].openings = [newOpening('o', 'Window', 'window', 200, 50, 205, 50)];
  assert.deepEqual(brief(cutsOf(job).cuts), [['1-1', 'notch', 1, 300, 100], ['1-2', 'notch', 1, 300, 100]]);
  // The same opening turned round: upper right of one tile, lower left of the other. Those are one cut.
  job.surfaces[0].openings = [newOpening('a', 'A', 'outlet', 200, 50, 100, 50), newOpening('b', 'B', 'outlet', 305, 0, 100, 50)];
  assert.deepEqual(brief(cutsOf(job).cuts), [['1-1', 'notch', 2, 300, 100]]);
});

test('holes, angled and curved cuts are told apart', () => {
  const only = (openings: Ring[], outline?: Ring) => {
    const job = wall(300, 100);
    if (outline) job.surfaces[0].outline = outline;
    job.surfaces[0].openings = openings.map((r, i) => ({ ...newOpening(`o${i}`, 'O', 'fixture', 0, 0, 1, 1), outline: r }));
    return cutsOf(job).cuts;
  };
  const [hole] = only([rect(100, 30, 50, 40)]);
  assert.equal(hole.kind, 'hole');
  assert.deepEqual(bounds(hole.shape.holes), { x0: 100, y0: 30, x1: 150, y1: 70 });
  assert.equal(only([], [[0, 0], [300, 0], [300, 60], [0, 90]])[0].kind, 'angled');
  const pipe: Ring = Array.from({ length: 40 }, (_, i) => rotate([190, 100], i * 9, [150, 100]));
  assert.equal(only([pipe])[0].kind, 'shaped');
  // Less than a chip off a corner is no cut, and a chip is no tile.
  assert.equal(only([], [[1, 0], [300, 0], [300, 100], [0, 100], [0, 1]]).length, 0);
  assert.equal(cutsOf(wall(305.002, 100)).cuts.length, 0);
});

test('a turned tile is listed as it lies on the saw', () => {
  // The same wall on its side: tiles stand up, and the list still shows them long side across.
  const { cuts } = cutsOf(wall(250, 1000, { rotationDeg: 90, origin: [250, 0] }));
  assert.deepEqual(brief(cuts).map(([, ...rest]) => rest).sort(), [['straight', 1, 85, 40], ['straight', 2, 85, 100], ['straight', 3, 300, 40]].sort());
});

const samples: [string, () => Job][] = [['backsplash', backsplash], ['entryway', entryway], ['mural', mural], ['shower', shower]];
test('every cut tile of the samples has one number, and its drawing is the tile that goes there', () => {
  // The shower's hexagons come on sheets, which are listed by the sheet. Taken off them, every cut one has to be listed.
  const loose = (): Job => { const job = shower(); return { ...job, materials: job.materials.map(m => ({ ...m, sheet: null })) }; };
  for (const [name, make] of [...samples, ['shower without sheets', loose] as const]) for (const { surface, layout, cuts: { cuts, whole }, problems } of sheets(make())) {
    for (const l of layout!.layers) if (l.sheets) assert.equal(sheetCuts(l.layer as FieldLayer, l.sheets).reduce((n, c) => n + c.count, 0), l.sheets.filter(s => s.pieces.some(p => p.cut) || s.pieces.length < 36).length);
    const field = layout!.layers.filter(l => !inlayOf(l.layer) && !l.sheets).flatMap(l => l.pieces), listed = cuts.flatMap(c => c.pieces);
    assert.equal(new Set(listed).size, listed.length); assert.equal(listed.length, field.filter(p => p.cut).length, `${name} ${surface.name}`);
    assert.equal([...whole.values()].reduce((a, b) => a + b, 0) + listed.length, field.length);
    assert.deepEqual(cuts.map(c => c.number), cuts.map((_, i) => i + 1));
    assert.ok(problems.every(p => !/[{}]/.test(p)));
    for (const c of cuts) {
      assert.ok(area(intersect([c.shape], [poly(c.tile)])) > area([c.shape]) - 0.5, 'inside its tile');
      for (const p of c.pieces) {
        near(area([c.shape]), p.area, SAME * 2000, `${name} ${surface.name} ${c.label}`);
        // Put the listed shape back on the tile it is for, in each way the tile can be turned: one of them covers the place.
        const [a, b, d] = p.whole, long = Math.hypot(b[0] - a[0], b[1] - a[1]) >= Math.hypot(d[0] - b[0], d[1] - b[1]) - 1e-6 || p.whole.length === 6;
        const deg = Math.atan2(...(long ? [b[1] - a[1], b[0] - a[0]] : [d[1] - b[1], d[0] - b[0]]) as Point) * 180 / Math.PI - (p.whole.length === 6 ? 90 : 0);
        const from = bounds([c.tile]), to = bounds([p.whole]), mid: Point = [(from.x0 + from.x1) / 2, (from.y0 + from.y1) / 2], at: Point = [(to.x0 + to.x1) / 2, (to.y0 + to.y1) / 2];
        const best = Math.min(...[0, 60, 90, 120, 180, 240, 270, 300].map(turn => {
          const put = (r: Ring): Ring => r.map(q => { const [x, y] = rotate(q, deg + turn, mid); return [x - mid[0] + at[0], y - mid[1] + at[1]]; }), back = { outer: put(c.shape.outer), holes: c.shape.holes.map(put) };
          return Math.max(...p.shape.outer.map(q => Math.min(...back.outer.map((v, i) => toLine(q, v, back.outer[(i + 1) % back.outer.length])))));
        }));
        assert.ok(best <= SAME + 0.05, `${name} ${surface.name} ${c.label} is ${best} off`);
      }
    }
  }
});

test('layout lines are marked from the corners as a person would measure them', () => {
  const l: Ring = [[0, 0], [1000, 0], [1000, 400], [600, 400], [600, 900], [0, 900]];
  const across = guide(l, [200, 300], 0)!, up = guide(l, [200, 300], 90)!;
  // The left end is 300 up from corner 1 on the side to corner 6; the right end is 100 down from corner 3.
  assert.deepEqual(across.a, { at: [0, 300], from: 1, towards: 6, distance: 300 }); assert.deepEqual(across.b, { at: [1000, 300], from: 3, towards: 2, distance: 100 });
  assert.deepEqual([up.a.at, up.a.from, up.b.at, up.b.from].flat().map(v => +v.toFixed(6)), [200, 0, 1, 200, 900, 6]);
  // It stops where the surface does, not at its furthest edge.
  assert.deepEqual(guide(l, [200, 700], 0)!.b.at, [600, 700]);
  const slope = guide(l, [200, 200], 45)!;
  near(slope.a.distance, 0, 1e-6); assert.equal(slope.a.from, 1); near(slope.b.at[0], 600, 1e-6, 'it goes past the inner corner at (600, 400), to the edge above it:'); near(slope.b.at[1], 600, 1e-6);
  assert.equal(guide(l, [200, 0], 0), null, 'along an edge there is nothing to snap');
});

test('the first tile is a whole one, on both lines, in the lowest whole row of a wall', () => {
  for (const [name, make] of samples) for (const { surface, layout } of sheets(make())) for (const l of layout!.layers) {
    if (l.layer.type !== 'field') continue;
    const s = setOut(surface, l)!;
    assert.ok(!s.first.cut || l.pieces.every(p => p.cut), `${name} ${surface.name}`);
    if (s.at && s.first.cut) assert.ok(area(intersect([s.first.shape], [poly(rect(s.at[0] - 1, s.at[1] - 1, 2, 2))])) > 0.9, 'the marked corner is still on the tile');
    if (!s.at) { assert.ok(l.pieces.every(p => p.cut)); continue; }
    /** From a point to a line without ends: a cut tile's corner can be past the edge of the surface. */
    const off = (g: Guide, [x, y]: Point) => { const [p, q] = [g.a.at, g.b.at]; return Math.abs((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]); };
    for (const g of s.lines) if (g) {
      near(off(g, s.at), 0, 0.001);
      if (s.first.whole.length === 4) assert.equal(s.first.whole.filter(q => off(g, q) < 0.01).length, 2, 'one side of the tile lies along the line');
    } else assert.ok(s.first.whole.some(q => surface.outline.some((a, i) => toLine(q, a, surface.outline[(i + 1) % surface.outline.length]) < 0.01)), 'the tile is at the edge');
    if (s.lowest) assert.ok(l.pieces.every(p => p.cut || bounds([p.whole]).y0 > bounds([s.first.whole]).y0 - 1));
  }
  // One tile covers all of this one, with its corners off the surface: nothing to snap, and the sheet says so.
  const small = wall(200, 60, { origin: [-20, -20] }), lone = setOut(small.surfaces[0], layoutSurface(small, 'w').layers[0])!;
  assert.deepEqual([lone.at, lone.lines], [null, [null, null]]); assert.match(packageHtml(small, 'today'), /every tile loses its corners here/);
  // 30 up: the lowest whole row starts at 30, and the tile nearest the middle (500) is the one from 305 to 605.
  const job = wall(1000, 250, { origin: [0, 30] }), s = setOut(job.surfaces[0], layoutSurface(job, 'w').layers[0])!;
  assert.deepEqual(s.at, [305, 30]); assert.deepEqual(s.lines.map(g => g!.a.distance), [30, 305]);
});

test('sizes to check on site, places and running dimensions', () => {
  const [s] = wall(300, 400).surfaces;
  assert.deepEqual(siteChecks(s).map(c => c.size), [300, 400, 300, 400, 500, 500]);
  assert.deepEqual(placed(s, rect(50, 80, 60, 70)), { left: 50, bottom: 80, width: 60, height: 70 });
  assert.deepEqual(placed(s, rect(0, 0, 60, 70)), { left: null, bottom: null, width: 60, height: 70 });
  s.openings = [newOpening('o', 'O', 'outlet', 50, 80, 60, 70)];
  assert.deepEqual([stations(s, 0), stations(s, 1)], [[0, 50, 110, 300], [0, 80, 150, 400]]);
  // On a leaning edge the distance is taken level with the middle of the opening: at 115 up, the left edge is 11.5 in.
  s.outline = [[0, 0], [300, 0], [300, 400], [40, 400]];
  near(placed(s, s.openings[0].outline).left!, 38.5, 1e-6);
  assert.deepEqual(spread([0, 10, 11, 50], 5, 60), [0, 10, 15, 50]); assert.deepEqual(spread([0, 48, 50], 5, 50), [0, 45, 50]);
});

test('the package holds every surface, every cut and every warning, and a name cannot break it', () => {
  for (const [name, make] of samples) {
    const job = make(), list = sheets(job), html = packageHtml(job, 'today', list);
    assert.doesNotMatch(html, /NaN|undefined|Infinity|null|\[object/, name);
    assert.equal(html, packageHtml(make(), 'today'), 'the same job gives the same page');
    assert.equal(html.match(/<section data-surface/g)!.length, new Set(job.layers.map(l => l.surface)).size);
    const cut = list.reduce((n, s) => n + s.cuts.cuts.reduce((k, c) => k + c.pieces.length, 0), 0);
    assert.equal(html.match(/data-cut="/g)!.length, cut); assert.equal(html.match(/<div class="cut">/g)!.length, list.reduce((n, s) => n + s.cuts.cuts.length, 0));
    assert.equal(labelsHtml(job, list).match(/<div class="label">/g)!.length, cut);
    assert.match(html, /Unproven until checked on site/); assert.match(html, /Where a corner is not decided, cuts go to the bare surface/);
  }
  const job = wall(1000, 250);
  job.name = '<b>A & B</b>'; job.surfaces[0].name = '<script>'; job.client = '"x"';
  const html = packageHtml(job, 'today');
  assert.doesNotMatch(html, /<script|<b>A/); assert.match(html, /&lt;b&gt;A &amp; B/);
  // A surface that cannot be laid out is still in it, with the reason.
  job.surfaces[0].outline = [[0, 0], [1000, 0], [0, 250], [1000, 250]];
  assert.match(packageHtml(job, 'today'), /An outline crosses itself/);
});

test('templates for shaped cuts are at full size, each once', () => {
  const job = entryway(), [{ surface, cuts: { cuts } }] = sheets(job), own = cuts.filter(c => c.kind === 'shaped');
  assert.ok(own.length >= 8, 'the tiles round the medallion');
  const svg = templateSvg(job, surface.name, own), [, w, box] = /width="([\d.]+)mm" height="[\d.]+mm" viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(svg)!;
  assert.equal(w, box); assert.match(svg, /UNPROVEN/);
  const tiles = [.../<g id="SHEET"[^>]*>(.*?)<\/g>/.exec(svg)![1].matchAll(/d="M([^"]*)Z"/g)].map(m => bounds([m[1].split('L').map(p => p.split(' ').map(Number) as Point)]));
  assert.equal(tiles.length, own.length);
  tiles.forEach((b, i) => { near(b.x1 - b.x0, 304.8, 0.01); tiles.slice(i + 1).forEach(c => assert.ok(b.x1 < c.x0 || c.x1 < b.x0 || b.y1 < c.y0 || c.y1 < b.y0, 'they do not overlap')); });
  for (const c of own) assert.ok(templateDxf(job, surface.name, own).includes(`\n${c.label}: cut ${c.pieces.length} from`) );
});

test('the walls of a room share one level line, at a row that starts at a handy height', () => {
  // Three walls 2400 high in a U, in tile 300 high with joints of 3: a row starts every 303. The third wall starts 40 lower in the room, and its tile 100 off
  // the others'. 1200 up is nearest to the row at 4 x 303 = 1212.
  const job = newJob('u', 'U', 'mm'), put = (id: string, x: number, y: number, z: number, turnDeg: number, h = 2400) => ({ ...newSurface(id, id.toUpperCase(), 'wall', 1000, h), place: { x, y, z, turnDeg, tiltDeg: 90 } });
  job.surfaces = [put('a', 0, 0, 0, 0), put('b', 0, -1000, 0, 90), put('c', 1000, 0, -40, -90, 2440), put('low', 0, -3000, 0, 0)];
  job.materials.find(m => m.type === 'tile' && m.shape === 'rectangle')!.size = [300, 300];
  const tile = job.materials.find(m => m.type === 'tile' && m.shape === 'rectangle')!.id;
  job.layers = job.surfaces.map(s => ({ ...newField(s.id, `Tile ${s.id}`, s.id, tile), joint: 3, pattern: { type: 'grid' as const }, origin: [0, s.id === 'c' ? 140 : 0] as [number, number] }));
  const list = sheets(job), lines = levelLines(job, list), at = (id: string) => lines.get(id)!;
  assert.deepEqual([...lines.keys()].sort(), ['a', 'b', 'c'], 'a wall that stands alone has no line to share');
  assert.deepEqual(at('a').others, ['B', 'C']);
  for (const [id, up] of [['a', 1212], ['b', 1212], ['c', 1252]] as const) for (const m of [at(id).line.a, at(id).line.b]) near(m.at[1], up, 0.001);
  // On C rows start 100 higher than on the others.
  assert.deepEqual([at('a').rows, at('b').rows.map(r => r.above)], [[{ name: 'Tile a', above: 0 }], [0]]); near(at('c').rows[0].above, 100, 0.001);
  const html = packageHtml(job, 'today');
  assert.match(html, /Mark one level line at the same height on this wall and on B, C, .*Here it runs from 1188 mm from corner 4 towards corner 1, to 1188 mm from corner 3 towards corner 2\. Tile a: a row starts on it/);
  assert.match(html, /on A, B, .*Tile c: the next row starts 100 mm above it/); assert.equal(html.split('data-level=""').length - 1, 3);

  // In the sample shower the three walls share it; the bench front, bench end and niche do not. It lies at one height in the room.
  const job2 = shower(), found = levelLines(job2, sheets(job2)), name = (id: string) => job2.surfaces.find(s => s.id === id)!;
  assert.deepEqual([...found.keys()].map(id => name(id).name).sort(), ['Shower back wall', 'Shower left wall', 'Shower right wall']);
  const z = [...found].flatMap(([id, l]) => [l.line.a, l.line.b].map(m => toRoom(name(id), m.at)[2])); z.forEach(v => near(v, z[0], 0.001)); assert.ok([...found.values()].every(l => l.rows.every(r => r.above === 0)));
});
