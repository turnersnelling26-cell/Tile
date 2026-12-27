// Full-size drawings over several pages of ordinary paper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, intersect, poly, rect, type Box, type Poly, type Ring } from '../src/core/geometry.ts';
import { sheets } from '../src/install/package.ts';
import type { TileCut } from '../src/make/cutlist.ts';
import { cutPlan, labelPoint } from '../src/make/nest.ts';
import { LAP, printHtml, printMap, printTemplates, split, type Drawing, type PrintedDrawing } from '../src/make/paper.ts';
import { entryway } from '../samples/entryway.ts';
import { mural } from '../samples/mural-wall.ts';
import { app, shot } from './browser.ts';

const near = (a: number, b: number, tolerance = 0.001, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const box = (b: Box) => [b.x0, b.y0, b.x1, b.y1].map(v => +v.toFixed(3));
const ring = (b: Box): Ring => rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
const drawing = (...parts: Ring[]): Drawing => ({ name: 'd', parts: parts.map(poly), lines: [], texts: [] });
const LETTER = [215.9, 279.4] as const;

test('a drawing is spread over pages as worked out by hand', () => {
  // Letter paper less 10 mm all round, 14 for the strip below and .5 to spare: 195.9 x 244.9 is left for the drawing.
  // 300 x 100 with 3 of air round it is 306 wide: two pages that share 10 reach 381.8, so 40.9 left of it and 40.9 right.
  const { pages, grid } = split(drawing(rect(0, 0, 300, 100)), LETTER);
  assert.deepEqual(grid, [1, 2]);
  assert.deepEqual(pages.map(p => [p.name, p.right, p.below]), [['A1', true, false], ['A2', false, false]]);
  assert.deepEqual(pages.map(p => box(p.window)), [[-40.9, -72.45, 155, 172.45], [145, -72.45, 340.9, 172.45]]);
  assert.deepEqual(pages.map(p => box(p.cell)), [[-40.9, -72.45, 150, 172.45], [150, -72.45, 340.9, 172.45]]);
  // The crosses are in the middle of the 10 they share, a quarter of the way from the top and the bottom.
  assert.deepEqual(pages.map(p => p.joins.map(j => [j.to, ...j.at.map(v => +v.toFixed(3))])), [[['A2', 150, -11.225], ['A2', 150, 111.225]], [['A1', 150, -11.225], ['A1', 150, 111.225]]]);
  // What just fits is on one page without a name, and a hair more is not.
  assert.deepEqual(split(drawing(rect(5, 5, 189.9, 238.9)), LETTER).pages.map(p => p.name), ['']);
  assert.equal(split(drawing(rect(5, 5, 190, 238.9)), LETTER).pages.length, 2);
  // A page with nothing on it is left out: two strips along the left and the bottom need no upper right page.
  assert.deepEqual(split(drawing(rect(0, 0, 20, 400), rect(0, 0, 300, 20)), LETTER).pages.map(p => p.name), ['A1', 'B1', 'B2']);
});

/** What must hold for any drawing: nothing is missing, and each page says where the next one goes. */
function sound({ drawing: { parts }, pages }: PrintedDrawing) {
  const boxes = parts.map(p => bounds([p.outer])), by = new Map(pages.map(p => [p.name, p]));
  assert.equal(by.size, pages.length);
  let shown = 0;
  for (const { cell, window, joins, name } of pages) {
    const here = area(intersect(parts.filter((_, i) => boxes[i].x0 < cell.x1 && boxes[i].x1 > cell.x0 && boxes[i].y0 < cell.y1 && boxes[i].y1 > cell.y0), [poly(ring(cell))]));
    assert.ok(here > 0, `${name} has something on it`);
    shown += here;
    for (const { at: [x, y], to } of joins) {
      const other = by.get(to)!;
      assert.ok(other.joins.some(j => j.to === name && j.at[0] === x && j.at[1] === y), `${to} has the same cross as ${name}`);
      for (const w of [window, other.window]) assert.ok(x - LAP / 2 > w.x0 - 0.001 && x + LAP / 2 < w.x1 + 0.001 && y - LAP / 2 > w.y0 - 0.001 && y + LAP / 2 < w.y1 + 0.001, 'the whole cross is on the page');
    }
  }
  // The polygon library rounds corners to 1/1000 mm, which moves each side by up to half of that.
  const outline = parts.reduce((s, p) => s + p.outer.reduce((n, [x, y], i) => { const [u, v] = p.outer[(i + 1) % p.outer.length]; return n + Math.hypot(u - x, v - y); }, 0), 0);
  near(shown, area(parts), 0.01 + outline * 0.0005, 'all of it is on the pages:');
}

test('maps and templates of the samples are complete, and every page knows its neighbors', () => {
  for (const job of [entryway(), mural()]) for (const m of cutPlan(job).maps) for (const paper of ['letter', 'a4'] as const) {
    const print = printMap(job, m, paper);
    assert.equal(print.pages, print.drawings[0].pages.length);
    print.drawings.forEach(sound);
  }
  const job = entryway(), [{ surface, cuts: { cuts } }] = sheets(job), own = cuts.filter(c => c.kind === 'shaped'), print = printTemplates(job, surface.name, own, 'letter');
  print.drawings.forEach(sound);
  // 12 in tile does not fit on Letter paper, so each template has its own pages, at the size of the piece.
  assert.deepEqual(print.drawings.map(d => d.drawing.name.split(':')[0]).sort(), own.map(c => c.label).sort());
  for (const { drawing: { name, parts } } of print.drawings) { const c = own.find(c => name.startsWith(c.label + ':'))!, b = bounds([parts[0].outer]); near(b.x1 - b.x0, c.size[0]); near(b.y1 - b.y0, c.size[1]); near(area(parts), area([c.shape])); }
});

test('small templates share pages without touching, each with its number', () => {
  const job = entryway(), material = job.materials[0], tile = rect(0, 0, 100, 100);
  const cuts = Array.from({ length: 9 }, (_, i): TileCut => {
    const w = 40 + 5 * i, shape: Poly = poly([[0, 0], [w, 0], [w * 0.8, 30], [w * 0.5, 50], [0, 60]]);
    return { number: i + 1, label: `1-${i + 1}`, layer: job.layers[0], material, kind: 'shaped', shape, tile, size: [w, 60], pieces: [], rounds: [], narrow: false };
  });
  const { drawings, pages, size } = printTemplates(job, 'Floor', cuts, 'letter');
  assert.ok(pages < cuts.length && pages === drawings.length, `${pages} pages`);
  const labels = drawings.flatMap(d => d.drawing.texts.filter(t => t.layer === 'LABEL').map(t => t.text));
  assert.deepEqual(labels.sort(), cuts.map(c => c.label));
  for (const { drawing: { parts, lines, texts }, pages: [{ window }] } of drawings) {
    const shapes = parts.slice(0, -1), boxes = shapes.map(p => bounds([p.outer])); // the last part is the page itself
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a.x1 + 5 < b.x0 || b.x1 + 5 < a.x0 || a.y1 + 5 < b.y0 || b.y1 + 5 < a.y0)));
    const all = bounds(lines.map(l => l.ring)), low = Math.min(...texts.map(t => t.at[1]));
    assert.ok(all.x0 >= window.x0 && all.x1 <= window.x1 && all.y1 <= window.y1 && Math.min(all.y0, low) >= window.y0, 'on the page');
    // Grey lines are the edges of the whole tile beside the cut: the lower left corner here.
    assert.equal(lines.filter(l => l.layer === 'SHEET').length, 2 * shapes.length);
  }
  assert.deepEqual([...size].sort(), [...LETTER].sort());
});

test('every number on a map lies in its own piece, also in a curved strip', () => {
  for (const job of [entryway(), mural()]) for (const m of cutPlan(job).maps) for (const { label, piece: { shape } } of m.pieces) {
    const { at: [x, y] } = labelPoint(shape);
    assert.ok(area(intersect([poly(rect(x - 0.05, y - 0.05, 0.1, 0.1))], [shape])) > 0.009, label);
  }
});

test('in the browser the pages are true to size, join up, and print one to a sheet', async () => {
  const page = await app(), job = entryway(), map = cutPlan(job).maps[1], print = printMap(job, map, 'letter');
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => { window.print = () => { (window.top as any).printed = document.documentElement.outerHTML; window.dispatchEvent(new Event('afterprint')); }; });
  await page.reload();
  await page.getByRole('button', { name: /entryway floor sample/ }).click();
  await page.getByRole('button', { name: 'Install', exact: true }).click();
  await page.getByRole('button', { name: /^Print templates for Entry floor on \d+ pages$/ }).click();
  await page.waitForFunction(() => (window as any).printed?.includes('templates for shaped cuts'));
  await page.getByRole('button', { name: 'Cutting' }).click();
  await page.getByLabel('Paper').selectOption('a4');
  await page.getByRole('button', { name: /^Print map B on/ }).click();
  await page.waitForFunction(() => (window as any).printed?.includes('Medallion') && (window as any).printed.includes('A4 paper'));
  await page.getByLabel('Paper').selectOption('letter');
  await page.getByRole('button', { name: `Print map B on ${print.pages} pages` }).click();
  await page.waitForFunction(() => (window as any).printed?.includes('Letter paper'));
  await page.getByText('Which piece goes where').scrollIntoViewIfNeeded();
  await shot(page, 'print-buttons');

  await page.setContent(printHtml(print));
  await page.emulateMedia({ media: 'print' });
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g)!.length, print.pages + 1, 'the cover, and one sheet for each page');
  const [w, h] = /MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf)!.slice(1).map(n => Number(n) / 72 * 25.4);
  near(w, print.size[0], 0.2); near(h, print.size[1], 0.2);

  const seen = await page.evaluate(() => {
    const mm = 25.4 / 96, at = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x * mm, y: r.y * mm, w: r.width * mm, h: r.height * mm }; };
    return { square: at(document.querySelector('.check')!), rulers: [...document.querySelectorAll('.ruler')].map(at),
      pages: [...document.querySelectorAll('svg[data-page]')].map(s => ({ name: s.getAttribute('data-page')!, joins: [...s.querySelectorAll('.join')].map(j => ({ to: j.getAttribute('data-to')!, ...at(j) })),
        lines: [...s.querySelectorAll('g:first-child > path')].map(p => ({ d: p.getAttribute('d')!, ...at(p) })) })) };
  });
  near(seen.square.w, 100, 0.05); near(seen.square.h, 100, 0.05);
  assert.equal(seen.rulers.length, print.pages);
  for (const r of seen.rulers) near(r.w, 100, 0.05);
  // Laid so that the crosses meet, a piece that is on both pages is in one place.
  let checked = 0;
  for (const a of seen.pages) for (const j of a.joins) {
    const b = seen.pages.find(p => p.name === j.to)!, own = a.joins.filter(k => k.to === b.name), back = b.joins.filter(k => k.to === a.name), k = own.indexOf(j);
    const dx = back[k].x - j.x, dy = back[k].y - j.y;
    for (const l of a.lines) { const m = b.lines.find(n => n.d === l.d); if (m) { near(m.x - l.x, dx, 0.02); near(m.y - l.y, dy, 0.02); checked++; } }
  }
  assert.ok(checked > 50, `${checked} pieces on two pages`);
});
