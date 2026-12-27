// Papers of a wall of thousands of small tiles: each form of tile is worked out once, and drawn as short as it can be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob } from '../src/core/job.ts';
import type { Point, Ring } from '../src/core/geometry.ts';
import { circleOf, ringPath, shapePath, spotOn } from '../src/install/drawn.ts';
import { sheets } from '../src/install/package.ts';
import { mapSections } from '../src/install/tileMap.ts';
import { labelPoint } from '../src/make/nest.ts';
import { path } from '../src/make/cutfile.ts';
import { papersOf } from '../server/papers.ts';
import { hollow, pagesOf, Press } from '../server/press.ts';
import { catalog, useJobs } from '../server/catalog.ts';

const bar = () => readJob(readFileSync(new URL('../samples/golden-string-bar.json', import.meta.url), 'utf8'));
const penny = (x: number, y: number, r = 9.525, n = 24): Ring => Array.from({ length: n }, (_, i): Point => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);

test('a round tile is drawn as four curves through its own circle, every other outline by its corners', () => {
  const d = ringPath(penny(100, 50, 10)); assert.equal(d, 'M90 -50c0 -5.523 4.477 -10 10 -10 5.523 0 10 4.477 10 10 0 5.523 -4.477 10 -10 10 -5.523 0 -10 -4.477 -10 -10Z');
  for (const r of [penny(0, 0).slice(0, 20), penny(0, 0, 10, 8), penny(0, 0).map(([x, y]): Point => [x, y * 1.05]), [[0, 0], [5, 0], [5, 5], [0, 5]] as Ring]) { assert.equal(circleOf(r), null); assert.equal(ringPath(r), path(r)); }
  const hole = penny(0, 0, 3).reverse(); assert.equal(shapePath({ outer: [[-9, -9], [9, -9], [9, 9], [-9, 9]], holes: [hole] }), `M-9 9L9 9L9 -9L-9 -9Z${ringPath(hole)}`);
});

test('the place of a letter is that of the slow way, for whole and for cut tiles', () => {
  const { pieces } = sheets(bar()).find(s => s.layout?.layers[0]?.pieces.length)!.layout!.layers[0], some = [...pieces.filter(p => !p.cut).slice(0, 40), ...pieces.filter(p => p.cut).slice(0, 40)]; assert.ok(some.length > 60);
  for (const p of some) { const a = spotOn(p.shape), b = labelPoint(p.shape); assert.ok(Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 0.05 && Math.abs(a.room - b.room) < 0.05); }
});

test('all papers of a wall of 14,000 penny rounds take seconds, and stay small', async () => {
  useJobs('no-jobs-here'); const job = bar(), start = process.cpuUsage(), papers = await papersOf(job, 'today', { catalog: catalog() }), { user, system } = process.cpuUsage(start);
  // It takes about 3 s, and took 85 before. The room between is for a slow and busy PC.
  assert.ok((user + system) / 1e6 < 40, `${(user + system) / 1e6} s`);
  const tiles = 14393, big = papers.find(p => p.name === 'installer-package')!.html!; assert.equal(big.match(/data-spot=/g)!.length > 0.9 * tiles, true, 'every tile has its letter');
  assert.ok(big.length < 850 * tiles, `${big.length / tiles} characters for a tile`);
  // The same drawing, not one made again, in the package and in the books.
  const list = sheets(job); assert.equal(mapSections(job, list)[0], mapSections(job, list)[0]); for (const name of ['installer-package', 'book', 'book-installer']) assert.match(papers.find(p => p.name === name)!.html!, /data-tile-map/);
});

test('contents say the right pages when large drawings are left out of the first printing, and the paper has them', { timeout: 60000 }, async () => {
  const many = Array.from({ length: 3000 }, (_, i) => `<path d="M${i % 60} ${Math.floor(i / 60)}h.5"/>`).join(''), svg = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="150mm" viewBox="0 0 60 50" stroke="#000" stroke-width=".1">${inside}</svg>`;
  const html = `<!doctype html><html><body><p><a href="#end">End</a> <span data-page-of="end"></span></p>${svg(many)}${svg(many)}<svg width="5mm" height="5mm"><path d="M0 0h9"/></svg><h2 id="end">End</h2></body></html>`, less = hollow(html);
  assert.equal(less, html.replaceAll(many, '')); assert.equal(hollow('<p>no drawing</p>'), '<p>no drawing</p>'); assert.equal(hollow(html.replaceAll('height="150mm" ', '')), html.replaceAll('height="150mm" ', ''), 'one without a size of its own stays');
  const press = new Press(); try {
    const pdf = await press.print(html), at = (await pagesOf(pdf)).get('end')!; assert.ok(at > 1);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, words = (await (await doc.getPage(1)).getTextContent()).items.map(i => 'str' in i ? i.str : '').join(''); await doc.loadingTask.destroy();
    assert.match(words, new RegExp(`End\\s*${at}`)); assert.ok(pdf.length > 3 * (await press.print(less)).length / 2, 'the drawings are in it');
  } finally { await press.close(); }
});
