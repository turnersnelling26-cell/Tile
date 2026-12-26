// Small tile on sheets: which tiles are on which sheet, and how many sheets to buy, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeChanges } from '../src/core/changes.ts';
import { flagCut, leastCut, openProblems, suggestStarts } from '../src/core/checks.ts';
import { area, intersect, poly, ringArea, subtract, type Point } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job, type Material } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newMaterial, newOpening, newSurface } from '../src/core/starter.ts';
import { likeSheet, sheetArea, sheetCuts, sheetSize } from '../src/core/sheets.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { setOut } from '../src/install/setout.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { shower } from '../samples/walk-in-shower.ts';
import { addMake } from './upgrade.ts';

const near = (a: number, b: number, tolerance = 0.01) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** Tiles of 23 with joints of 2, so 12 x 12 of them take 300 x 300. */
const chip = (more: Partial<Material> = {}): Material => ({ ...newMaterial('tile'), id: 'chip', name: 'Chip', size: [23, 23], sheet: { across: 12, up: 12, joint: 2, offset: 0 }, ...more });
function wall(w: number, h: number, m = chip(), more: Partial<FieldLayer> = {}): Job {
  const job = newJob('j', 'J', 'mm');
  job.materials.push(m); job.surfaces = [newSurface('s', 'Wall', 'wall', w, h)];
  job.layers = [{ ...newField('f', 'Field', 's', m.id), edgeJoint: 0, origin: [1, 1], ...likeSheet(m), ...more }];
  return job;
}
const laid = (job: Job) => layoutSurface(job, 's').layers[0];

test('a wall of 900 x 600 takes six whole sheets, and 100 more takes two cut ones', () => {
  assert.deepEqual(sheetSize(chip()), [298, 298]); near(sheetArea(chip()), 90000);
  const six = laid(wall(900, 600)).sheets!;
  assert.equal(six.length, 6); assert.ok(six.every(s => s.whole && s.pieces.length === 144));
  const job = wall(1000, 600), { layer, sheets: all } = laid(job);
  assert.equal(all!.length, 8);
  assert.deepEqual(sheetCuts(layer as FieldLayer, all!), [{ count: 2, size: [98, 298], sides: ['right'], notched: false }]); // four tiles of 23 and three joints of 2
  // An outlet inside a sheet takes a piece out of it; its size stays.
  job.surfaces[0].openings = [newOpening('o', 'Outlet', 'outlet', 90, 90, 100, 100)];
  const cut = laid(job), list = sheetCuts(cut.layer as FieldLayer, cut.sheets!);
  assert.deepEqual(list.map(c => [c.count, c.size, c.sides, c.notched]), [[2, [98, 298], ['right'], false], [1, [298, 298], [], true]]);
});

test('sheets are bought whole: eight and 10% waste is nine', () => {
  const buy = (more: Partial<Material>) => { const { items } = jobTakeoff(wall(1000, 600, chip(more))); return items.find(i => i.material.id === 'chip')!; };
  const loose = buy({}), pack = { area: null, litres: null };
  assert.deepEqual([loose.unit, loose.used, loose.need], ['sheets', 8, 9]);
  const single = buy({ pack: { ...pack, kind: 'sheet', pieces: null }, price: { amount: 12, per: 'pack' } });
  assert.deepEqual([single.packs, single.cost], [9, 108]);
  const boxed = buy({ pack: { ...pack, kind: 'box', pieces: 5 }, price: { amount: 12, per: 'piece' } });
  assert.deepEqual([boxed.packs, boxed.cost], [2, 120]); // two full boxes are ten sheets
  const byArea = buy({ pack: { ...pack, kind: 'box', pieces: 5 }, price: { amount: 50, per: 'm2' } });
  near(byArea.cost!, 45); // ten sheets of 0.09 m2
  const [row] = takeoff(wall(1000, 600), 's');
  assert.deepEqual(row.kinds[0].sheets, { used: 8, order: 9, whole: true }); assert.equal(row.tiles, 40 * 24);
});

test('the outlines of sheets fit into each other and hold their own tiles, however they are stepped or turned', () => {
  const kinds: [string, Partial<Material>][] = [['grid', {}], ['half', { size: [48, 23], sheet: { across: 6, up: 12, joint: 2, offset: 0.5 } }], ['third', { size: [73, 23], sheet: { across: 4, up: 9, joint: 2, offset: 1 / 3 } }],
    ['hexagon', { shape: 'hexagon', size: [50, 50], sheet: { across: 6, up: 6, joint: 3, offset: 0 } }], ['hexagon with odd rows', { shape: 'hexagon', size: [50, 50], sheet: { across: 5, up: 7, joint: 3, offset: 0 } }]];
  for (const [name, more] of kinds) for (const rotationDeg of [0, 30]) {
    const m = chip(more), l = laid(wall(1500, 1400, m, { rotationDeg, origin: [310, 290] })), whole = l.sheets!.filter(s => s.whole);
    assert.ok(whole.length >= 4, `${name}: ${whole.length} whole`);
    assert.equal(l.sheets!.reduce((n, s) => n + s.pieces.length, 0), l.pieces.length);
    for (const s of whole) {
      near(ringArea(s.ring), sheetArea(m), 1); // rounding to a micron along the outline
      for (const p of s.pieces) assert.ok(area(subtract([p.shape], [poly(s.ring)])) < 0.01, `${name}: a tile sticks out of its sheet`);
    }
    whole.forEach((a, i) => whole.slice(i + 1).forEach(b => assert.ok(area(intersect([poly(a.ring)], [poly(b.ring)])) < 1, `${name}: sheets overlap`)));
  }
});

test('tile laid another way than its sheets are made is counted loose, and the user is told', () => {
  const job = wall(900, 600, chip(), { pattern: { type: 'running-bond', offset: 0.5 } }), said = (j: Job) => openProblems(j, j.surfaces[0], layoutSurface(j, 's'), []).join(' ');
  assert.equal(laid(job).sheets, undefined);
  assert.match(said(job), /comes on sheets in another pattern/);
  const { items } = jobTakeoff(job), [row] = takeoff(job, 's'), item = items.find(i => i.material.id === 'chip')!;
  assert.equal(row.kinds[0].sheets!.whole, false); near(row.kinds[0].sheets!.used, row.tiles / 144);
  assert.equal(item.used, Math.ceil(row.tiles / 144)); assert.match(item.notes.join(' '), /144 tiles.*set tile by tile/);
  assert.match(said(wall(900, 600, chip({ sheet: { across: 12, up: 10, joint: 2, offset: 1 / 3 } }))), /do not come back to where they began/);
  const wide = wall(900, 600, chip(), { joint: 4 });
  assert.ok(laid(wide).sheets); assert.match(said(wide), /every sheet would show/);
  assert.doesNotMatch(said(wall(900, 600)), /sheet/);
});

test('a start with whole sheets from the corner is offered, and comes first where it saves sheets', () => {
  // 600 x 300 is two sheets less the joint round them, so with a gap of 1 they just fit; started 100 in, it takes parts of six.
  const job = wall(600, 300, chip(), { edgeJoint: 1, origin: [101, 101] }), [best, ...rest] = suggestStarts(job, job.layers[0] as FieldLayer);
  assert.deepEqual([best.name, best.origin, best.sheets, best.cuts], ['whole sheets from the lower left', [1, 1], 2, 0]);
  assert.equal(rest.find(s => s.name === 'where it is now')!.sheets, 6);
});

test('small tile is only flagged when less than half of it is left', () => {
  const red = (w: number) => { const j = wall(w, 600); j.rules.minPiece = 25; return sheetsOf(j); }, sheetsOf = (j: Job) => /cut pieces? ha(?:ve|s) a part/.test(sheets(j)[0].problems.join(' '));
  assert.equal(red(914), false); // 13 of 23 are left in the last row across
  assert.equal(red(908), true); // 7
});

test('a mosaic cut is only reported where another start would avoid it', () => {
  // 2 in tile with 1/8 in joints: two cuts at the ends of a row can always be 15/16 in or more; with hexagons every other row is half a tile on, so 13/32 in.
  const inch = 25.4, chip2 = (shape: Material['shape'], size = 2 * inch) => ({ ...chip(), shape, size: [size, size], sheet: null }) as Material, job = wall(600, 600), layer = { ...job.layers[0], joint: inch / 8 } as FieldLayer; job.rules.minPiece = inch;
  assert.ok(Math.abs(flagCut(job, chip2('rectangle'), layer) - 15 / 16 * inch) < 0.01); assert.ok(Math.abs(flagCut(job, chip2('hexagon'), layer) - 13 / 32 * inch) < 0.01);
  assert.equal(flagCut(job, chip2('rectangle', 4 * inch), layer), inch, 'a 4 in tile is no mosaic: the limit of the job holds'); assert.equal(leastCut(job, chip2('hexagon')), inch, 'a start is still looked for that leaves half a tile');
});

test('the installer gets sheets, not a number on every small tile', () => {
  const job = wall(1000, 700), [sheet] = sheets(job), first = setOut(job.surfaces[0], sheet.layout!.layers[0])!;
  assert.deepEqual(sheet.cuts.cuts, []);
  assert.ok(first.sheet!.whole); assert.deepEqual(first.at, [301, 1] as Point); // the lower left tile of the middle sheet
  const html = packageHtml(job, 'today');
  assert.match(html, /6 whole sheets, 6 cut/); // 4 x 3 sheets, the last column and row cut
  assert.match(html, /on sheets of 144, 298 mm × 298 mm/); assert.match(html, /lay the sheet outlined in red first, with the marked corner of its lowest left tile/);
  assert.match(html, /data-sheets="f"/); assert.match(html, /data-cut-sheets/);
  // The shower sample lays its floor and niche in sheets.
  const s = shower(), floor = sheets(s).find(x => x.surface.id === 'shower-floor')!;
  assert.ok(floor.layout!.layers[0].sheets!.length > 10); assert.deepEqual(floor.cuts.cuts, []);
  assert.equal(jobTakeoff(s).items.find(i => i.material.id === 'white-hex-2')!.unit, 'sheets');
});

test('sheets are saved, checked, told in the history, and missing from older files', () => {
  const job = wall(900, 600), broken = (sheet: Material['sheet']) => () => writeJob({ ...job, materials: job.materials.map(m => m.id === 'chip' ? { ...m, sheet } : m) });
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.throws(broken({ across: 1.5, up: 2, joint: 2, offset: 0 }), /whole number/); assert.throws(broken({ across: 1, up: 1, joint: 2, offset: 0 }), /more than one/);
  assert.throws(() => writeJob({ ...job, materials: job.materials.map(m => m.type === 'grout' ? { ...m, sheet: chip().sheet } : m) }), /only tile/);
  const other = { ...job, materials: job.materials.map(m => m.id === 'chip' ? { ...m, sheet: null } : m) };
  assert.deepEqual(describeChanges(job, other), ['Material Chip: sheets 12 × 12 tiles, 2 mm joints → none']);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v10.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 10); assert.deepEqual(readJob(JSON.stringify(old)), addMake(old));
});
