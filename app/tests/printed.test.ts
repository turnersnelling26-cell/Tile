// Cut stone made as printed tile, and back: the drawing is the one source, nothing is lost, and the picture is painted anew for the tiles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bothWays } from '../src/core/bothWays.ts';
import { area, bounds, intersect } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION, writeJob, type FieldLayer, type InlayLayer, type Job } from '../src/core/job.ts';
import { askOf, canPrint, cutAgain, NOT_STONE, printAgain, printCells, printedOn, printInstead } from '../src/core/printed.ts';
import { decorated } from '../src/core/prints.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { inches } from '../src/core/units.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { putPrint } from '../server/prints.ts';
import { putArt } from '../server/art.ts';
import { jpeg } from '../src/make/jpeg.ts';
import { paint, wholeOf } from '../src/make/stonePaint.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
/** A bare wall of 60 x 48 in with one design of the library on it. */
const wall = (design: string): { job: Job; id: string } => { const start = sample('rose-wall-bath'), s = start.surfaces.find(s => s.id === start.layers.find(l => l.type === 'inlay')!.surface)!, one = { ...start, surfaces: start.surfaces.map(x => x === s ? { ...s, openings: [] } : x) }, made = putArt(one, { surface: s.id, design, clear: true } as Parameters<typeof putArt>[1], []); return { job: made.job, id: made.layers[0]! }; };

test('a bloom wall, a border, a medallion and a mosaic go to print and back, and the job file is the same', () => {
  for (const [name, ids] of [['rose-wall-bath', ['inlay']], ['entryway', ['border', 'medallion']], ['mural-wall', ['frame']]] as const) {
    const job = sample(name), text = writeJob(job);
    for (const id of ids) { const made = printInstead(job, id), saved = readJob(writeJob(made.job)); assert.ok(!saved.layers.some(l => canPrint(l) && l.id === id)); assert.equal(writeJob(cutAgain(saved, made.print)), text, `${name}, ${id}`); }
    if (ids.length > 1) { const a = printInstead(job, ids[0]!), b = printInstead(a.job, ids[1]!); assert.equal(writeJob(cutAgain(cutAgain(b.job, b.print), a.print)), text, 'both, undone the other way round'); assert.equal(writeJob(cutAgain(cutAgain(b.job, a.print), b.print)), text, 'and in the order they were printed'); }
  }
});
test('so do a vine floor and a geometric design of the library', () => {
  for (const design of ['vine-blue-court', 'quincunx']) { let made: ReturnType<typeof wall>; try { made = wall(design); } catch (e) { assert.fail(`${design}: ${(e as Error).message}`); } const r = printInstead(made.job, made.id); assert.equal(writeJob(cutAgain(r.job, r.print)), writeJob(made.job), design); }
});
test('the tile covers what the stone covered, and carries all of the picture', () => {
  const job = sample('entryway');
  for (const id of ['border', 'medallion']) {
    const was = layoutSurface(job, job.layers.find(l => l.id === id)!.surface).layers.find(l => l.layer.id === id)!.grouted, { job: next, print } = printInstead(job, id), p = next.prints!.find(p => p.id === print)!, own = p.layers.map(x => next.layers.find(l => l.id === x) as FieldLayer), laid = own.flatMap(l => layoutSurface(next, l.surface).layers.find(x => x.layer === l)!.grouted);
    near(area(laid) / area(was), 1, 0.015, `${id}, area`); near(area(intersect(laid, was)) / area(was), 1, 0.015, `${id}, place`);
    for (const l of own) assert.equal(decorated(next, p, l).length, layoutSurface(next, l.surface).layers.find(x => x.layer === l)!.pieces.length, 'no tile without picture');
    assert.equal(own.length, id === 'border' ? 4 : 1, 'a frame is laid as its four sides');
  }
});
test('it is painted anew: stone in every piece, lines between them, the same bytes each time', () => {
  const { job, print } = printInstead(sample('entryway'), 'medallion'), f = job.artworks!.find(a => a.id === job.prints!.find(p => p.id === print)!.art)!.from!, px: [number, number] = [300, 300], to = wholeOf(f, px), a = paint(f, to, px, '#ffffff', 512), { cells } = printCells(f);
  const at = (x: number, y: number) => [...a.rgb.subarray(3 * (y * 300 + x), 3 * (y * 300 + x) + 3)];
  assert.deepEqual(at(1, 1), [255, 255, 255], 'outside the circle there is nothing');
  let right = 0, seen = 0; for (const c of cells) { const b = bounds([c.shape.outer]); if (c.shape.holes.length || Math.min(b.x1 - b.x0, b.y1 - b.y0) < 40) continue; const m = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] as [number, number]; if (!area(intersect([c.shape], [{ outer: [[m[0] - 4, m[1] - 4], [m[0] + 4, m[1] - 4], [m[0] + 4, m[1] + 4], [m[0] - 4, m[1] + 4]], holes: [] }]))) continue; seen++; const hue = at(Math.floor(to[0] * m[0] + to[4]), Math.floor(to[3] * m[1] + to[5])), own = [1, 3, 5].map(i => parseInt(c.material.color.slice(i, i + 2), 16)); if (Math.hypot(...hue.map((v, i) => v - own[i])) < 60) right++; }
  assert.ok(seen > 15 && right / seen > 0.9, `${right} of ${seen} pieces have the color of their stone`);
  assert.deepEqual(jpeg(a.rgb, ...px), jpeg(paint(structuredClone(f), to, px, '#ffffff', 512).rgb, ...px));
  // The ground between the flower and the rim, above and to the right of the middle.
  const spread = (q: Uint8Array) => new Set(Array.from({ length: 144 }, (_, i) => { const k = 3 * ((62 + Math.floor(i / 12)) * 300 + 158 + i % 12 - 20 + 105); return q[k] << 16 | q[k + 1] << 8 | q[k + 2]; })).size; assert.ok(spread(a.rgb) >= 5 && spread(paint({ ...f, look: 'plain' }, to, px).rgb) <= 2, `veins, not one color to a stone: ${spread(a.rgb)}`);
});
test('without lines the pieces meet, and wider lines are wider', () => {
  const job = sample('entryway'), of = (line: null | { width: number }) => { const r = printInstead(job, 'medallion', { line }); return printCells(r.job.artworks!.at(-1)!.from!); }, all = (c: ReturnType<typeof of>) => c.cells.reduce((t, x) => t + area([x.shape]), 0);
  assert.ok(all(of(null)) > area(of(null).ground) * 0.999); assert.ok(all(of({ width: 3 })) < all(of({ width: 1 })) - 1000);
});
test('something else chosen prints it anew and keeps how it is made; the real tile stays when it is one of the job', () => {
  const start = printInstead(sample('entryway'), 'medallion'), ready = { ...start.job, prints: start.job.prints!.map(p => ({ ...p, method: 'overglaze' })) }, next = printAgain(ready, start.print, { tile: inches(8), look: 'plain' }), p = next.job.prints!.find(p => p.id === next.print)!;
  assert.equal(p.method, 'overglaze'); assert.deepEqual([askOf(next.job, next.print).tile, askOf(next.job, next.print).look], [inches(8), 'plain']); assert.equal(next.job.materials.filter(m => m.name.startsWith('White tile to print on')).length, 1, 'the blank of before is gone');
  assert.equal(writeJob(cutAgain({ ...next.job }, next.print)), writeJob(sample('entryway')));
});
test('the buying list has blanks in place of stone, and both ways stand side by side', () => {
  const job = sample('entryway'), { job: next, print } = printInstead(job, 'medallion'), blank = next.materials.at(-1)!, items = (j: Job) => jobTakeoff(j).items.map(i => i.material.id);
  assert.ok(items(next).includes(blank.id)); const cut = new Set((job.layers.find(l => l.id === 'medallion') as InlayLayer).stones.map(s => s.material)), other = new Set(next.layers.flatMap(l => l.type === 'border' && l.fill.type === 'inlay' ? l.fill.stones.map(s => s.material) : [])); for (const id of cut) if (!other.has(id)) assert.ok(!items(next).includes(id), `${id} is not bought any more`);
  const ways = bothWays(next, print); assert.deepEqual(ways, bothWays(job, 'medallion'), 'from either side the same'); assert.match(ways.rows[0].cut, /149 pieces of stone/); assert.match(ways.rows[0].printed, /tiles/);
  assert.equal(printedOn(next, 'medallion')!.id, print);
});
test('client papers say that it is no stone, and a program cannot lose the drawing', () => {
  const { job, print } = printInstead(sample('entryway'), 'medallion'); assert.ok(proposalHtml(job, 'today').includes(NOT_STONE));
  assert.throws(() => putPrint(job, { remove: print }), /cut_or_print/); assert.throws(() => putPrint(job, { change: print, width: 100 }), /cut_or_print/); assert.doesNotThrow(() => putPrint(job, { change: print, method: 'overglaze' }));
  assert.throws(() => printInstead(job, job.layers.find(l => l.type === 'field' && !printedOn(job, l.id))!.id), /no drawing/);
});
test('a job of the version before opens as it was', () => {
  const text = writeJob(sample('entryway')); assert.equal(writeJob(readJob(text.replace(`"schemaVersion": ${SCHEMA_VERSION}`, `"schemaVersion": ${SCHEMA_VERSION - 1}`))), text);
});
test('the grout between printed tiles is the one that shows least, unless one was chosen', () => {
  const job = sample('rose-wall-bath'), of = (j: Job, id: string) => { const p = j.prints!.find(p => p.id === id)!; return j.layers.filter(l => p.layers.includes(l.id)).map(l => l.grout); };
  assert.equal(job.layers.find(l => l.id === 'inlay')!.grout, 'grout-charcoal');
  const quiet = printInstead(job, 'inlay'); assert.deepEqual(of(quiet.job, quiet.print), ['grout-white'], 'white roses: charcoal joints would lay a grid over them'); assert.ok(quiet.said.some(s => s.includes('shows least')));
  const line = quiet.job.artworks!.find(a => a.from)!.from!.line!; assert.equal(line.color, job.materials.find(m => m.id === 'grout-charcoal')!.color, 'the printed lines keep the color of the cut design');
  const chosen = printAgain(quiet.job, quiet.print, { ...askOf(quiet.job, quiet.print), grout: 'grout-grey' }); assert.deepEqual(of(chosen.job, chosen.print), ['grout-grey']);
  const later = printAgain(chosen.job, chosen.print, { ...askOf(chosen.job, chosen.print), look: 'plain' }); assert.deepEqual(of(later.job, later.print), ['grout-grey'], 'another change keeps it');
  assert.throws(() => printInstead(job, 'inlay', { grout: 'marble' }), /not a grout of this job/);
});
test('the outer tiles of a printed wall are never narrow strips', () => {
  for (const design of ['magnolia', 'vine-blue-court', 'quincunx']) {
    const start = wall(design), made = printInstead(start.job, start.id), p = made.job.prints!.find(p => p.id === made.print)!, side = inches(6);
    for (const id of p.layers) for (const { piece } of decorated(made.job, p, made.job.layers.find(l => l.id === id) as FieldLayer)) { const b = bounds([piece.shape.outer]); assert.ok(Math.min(b.x1 - b.x0, b.y1 - b.y0) > side / 2 - 2, `${design}: ${b.x1 - b.x0} x ${b.y1 - b.y0} of ${side}`); }
  }
});
