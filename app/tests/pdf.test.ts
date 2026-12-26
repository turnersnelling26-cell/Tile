// The papers of a job as real PDFs: pages, words and foot, nothing cut off or empty, and drawings that measure what their scale says.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { catalog } from '../server/catalog.ts';
import { pagesIn, papersOf } from '../server/papers.ts';
import { Press } from '../server/press.ts';
import { readPlan } from '../server/readers/plan.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { scaleFrom, scaleNote, scaleWords } from '../src/make/scale.ts';
import { versionOf } from '../src/share/stamp.ts';

const press = new Press(), DAY = 'December 25, 2026';
after(() => press.close());
const shower = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
const pages = async (pdf: Buffer) => { const first = await readPlan('a.pdf', pdf), out = [first.sheet]; for (let i = 2; i <= first.sheet.pages; i++) out.push((await readPlan('a.pdf', pdf, i)).sheet); return out; };
type Page = Awaited<ReturnType<typeof pages>>[number];
const said = (p: Page) => p.words.map(w => w.s).join(' ').replace(/\s+/g, ' ');
const paper = async (job: Job, name: string, more: Partial<Parameters<typeof papersOf>[2]> = {}) => { const found = (await papersOf(job, DAY, { catalog: catalog(), ...more })).find(p => p.name === name && p.html); assert.ok(found?.html, name); return press.print(found.html); };
/** The length (points) of the line that stands for a known length, beside the words that say the scale. */
function ruler(p: Page, scale: string, long: string): number[] {
  return p.words.filter(w => w.s.startsWith(`Scale ${scale}`)).map(w => {
    const end = p.words.filter(x => x.s.trim() === long && Math.abs(x.y - w.y) < 45 && x.x > w.x).sort((a, b) => Math.hypot(a.x - w.x, 5 * (a.y - w.y)) - Math.hypot(b.x - w.x, 5 * (b.y - w.y)))[0]; assert.ok(end, `${long} beside ${w.s}`);
    // The clip of the drawing has two sides that run the same way, above and below the line.
    const level = p.lines.filter(l => Math.abs(l[1] - l[3]) < 0.1 && Math.abs(l[1] - end.y) < 10 && Math.max(l[0], l[2]) < end.x && end.x - Math.max(l[0], l[2]) < 12 && Math.abs(l[2] - l[0]) > 20), ys = level.map(l => l[1]), [line] = level.filter(l => l[1] > Math.min(...ys) + 1 && l[1] < Math.max(...ys) - 1);
    assert.ok(line, `a line beside ${w.s}`); return Math.abs(line[2] - line[0]);
  });
}

test('every paper of a shower is a PDF with its foot on every page, nothing empty and nothing past the edge', async () => {
  for (const p of await papersOf(shower, DAY, { catalog: catalog() })) {
    if (!p.html) { assert.equal(p.name, 'buying-list'); continue; }
    const pdf = await press.print(p.html), all = await pages(pdf);
    assert.equal(pdf.toString('latin1', 0, 5), '%PDF-'); assert.equal(pagesIn(pdf), all.length, p.name); assert.ok(pdf.length < 3e6, `${p.name}: ${pdf.length}`);
    if (['installer-package', 'waterproofing', 'presentation', 'backer-board'].includes(p.name)) assert.ok(all.reduce((n, x) => n + trueToScale(x), 0) > 2, p.name);
    all.forEach((x, i) => {
      const text = said(x), at = `${p.name}, page ${i + 1}`;
      assert.deepEqual([Math.round(x.width), Math.round(x.height)], [792, 612], at);
      assert.ok(text.includes(`Version ${versionOf(shower)}, ${DAY}. Page ${i + 1} of ${all.length}`), `${at}: ${text.slice(-200)}`); assert.ok(text.includes(shower.name), at);
      const body = x.words.filter(w => w.y < 570); assert.ok(body.length > 3 || x.lines.length > 20, `${at} is empty`);
      for (const w of x.words) assert.ok(w.x >= 20 && w.x + w.w <= 772 && w.y > 15 && w.y < 600, `${at}: “${w.s}” at ${w.x}, ${w.y}`);
    });
  }
});

/** The line under every drawing of a page is as long as its scale says, on Letter as on a large sheet. */
function trueToScale(p: Page): number {
  // Its length stands beside or below the words; sizes in the drawing are above them.
  const FEET = 304.8, notes = p.words.filter(w => /^Scale (1:|full)/.test(w.s));
  for (const w of notes) {
    const k = +(/1:(\d+)/.exec(w.s)?.[1] ?? 1), after = p.words.filter(x => /^[\d.]+ (ft|in|mm|m)$/.test(x.s.trim()) && x.x > w.x && x.y > w.y - 6 && x.y < w.y + 45).sort((a, b) => Math.hypot(a.x - w.x, 5 * (a.y - w.y)) - Math.hypot(b.x - w.x, 5 * (b.y - w.y)))[0].s.trim(), [n, unit] = after.split(' '), want = +n * { ft: FEET, in: 25.4, mm: 1, m: 1000 }[unit]! / k * 72 / 25.4;
    for (const got of ruler({ ...p, words: p.words.filter(x => x === w || x.s.trim() === after) }, '', after)) assert.ok(Math.abs(got - want) < 0.15, `${w.s} ${after}: ${got}, not ${want}`);
  }
  return notes.length;
}

test('a drawing measures what its scale says', async () => {
  const all = await pages(await paper(shower, 'installer-package')), own = all.find(p => said(p).includes('3. Shower back wall') && said(p).includes('Scale'))!;
  // 60 in wide and 96 3/4 in high, at 1:24: 2 1/2 in on paper, and 4 ft are 2 in. A point is 1/72 in.
  const [line] = ruler(own, '1:24', '4 ft'); assert.ok(Math.abs(line - 144) < 0.15, `${line}`);
  assert.ok(own.lines.some(l => Math.abs(l[1] - l[3]) < 0.1 && Math.abs(Math.abs(l[0] - l[2]) - 180) < 0.3), 'the lower side of the wall');
  const boards = (await pages(await paper(shower, 'backer-board'))).flatMap(p => ruler(p, '1:24', '4 ft')); assert.equal(boards.length, 3); for (const n of boards) assert.ok(Math.abs(n - 144) < 0.15, `${n}`);
  const curb = (await pages(await paper(shower, 'presentation'))).flatMap(p => ruler(p, '1:8', '1 ft')); assert.ok(curb.length > 2); for (const n of curb) assert.ok(Math.abs(n - 108) < 0.15, `${n}`);
});

test('a drawing with many small cuts takes a large sheet, and only that', async () => {
  const wall = (units: 'in' | 'mm') => { const job = newJob('t', 'T', units); job.surfaces = [newSurface('w', 'Wall', 'wall', 4200, 2600)]; Object.assign(job.materials[0], { size: [75, 25], thickness: 8 }); job.layers = [{ ...newField('f', 'Field', 'w'), pattern: { type: 'herringbone' }, rotationDeg: 45, joint: 2, edgeJoint: 2, origin: [2, 2] }]; return job; };
  for (const [units, usual, large] of [['in', [792, 612], [1224, 792]], ['mm', [842, 595], [1191, 842]]] as const) {
    const all = await pages(await paper(wall(units), 'installer-package')), sizes = all.map(p => `${Math.round(p.width)} x ${Math.round(p.height)}`), big = all.filter(p => p.width > 1000);
    assert.deepEqual([...new Set(sizes)].sort(), [usual, large].map(s => s.join(' x ')).sort()); assert.ok(big.length >= 2 && big.length < 14, `${big.length}`);
    // One large sheet must not make the others smaller: the browser would, if anything ran past the side of a page.
    assert.ok(big.every(p => trueToScale(p) === 1), 'each says its scale'); assert.ok(all.every(p => Math.abs(Math.min(...p.words.filter(w => w.y < p.height - 40).map(w => w.x)) - 28.5) < 6), 'the words begin at the margin'); assert.ok(all.every(p => p.width < 1000 || p.lines.some(l => Math.abs(l[0] - l[2]) > 800))); assert.ok(said(all[0]).includes('Job package'));
  }
});

test('a name with signs cannot break the foot, and a sheet in Spanish has a Spanish one', async () => {
  const job = { ...shower, name: 'Lee "A" </style><b> \\ 50% & Söhne' }, [first] = await pages(await paper(job, 'labels')); assert.ok(said(first).includes('Lee "A" </style><b> \\ 50% & Söhne'), said(first).slice(-200));
  const spoken = await pages(await paper(shower, 'waterproofing-es', { speech: 'es' })); assert.match(said(spoken[0]), /Versión \w{3}-\w{3}, .* Página 1 de \d/); assert.ok(spoken.some(p => /Escala 1:24, 1\/2 pulg por 1 pie/.test(said(p))), said(spoken[1]));
});

test('the version follows the design and not what is written down on site', () => {
  const other = { ...shower, site: { ...shower.site, work: [] }, pictures: [] }; assert.equal(versionOf(other), versionOf(shower)); assert.match(versionOf(shower), /^[0-9A-F]{3}-[0-9A-F]{3}$/);
  assert.notEqual(versionOf({ ...shower, layers: shower.layers.map((l, i) => i ? l : { ...l, joint: l.joint + 1 }) }), versionOf(shower));
});

test('usual scales', () => {
  assert.deepEqual([10, 12, 12.1, 40].map(k => scaleFrom(k, 'in')), [12, 12, 16, 48]); assert.deepEqual([10, 12, 101].map(k => scaleFrom(k, 'mm')), [10, 15, 125]);
  assert.deepEqual([1, 8, 16, 36, 60].map(k => scaleWords(k, 'in')), ['full size', '1:8, 1 1/2 in for 1 ft', '1:16, 3/4 in for 1 ft', '1:36, 1 in for 3 ft', '1:60, 1 in for 5 ft']); assert.equal(scaleWords(20, 'mm'), '1:20');
  assert.match(scaleNote(20, 'mm'), /data-ruler="1000" width="191" height="12"/);
});

test('nothing in a page runs, and it can fetch nothing', async () => {
  let asked = 0; const server = createServer((_, res) => { asked++; res.end('x'); }); await new Promise<void>(done => { server.listen(0, '127.0.0.1', done); }); const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const [page] = await pages(await press.print(`<!doctype html><html><head><link rel="stylesheet" href="${at}/a.css"></head><body><p>As written</p><img src="${at}/a.png"><iframe src="${at}/f"></iframe><script>document.body.textContent = 'Changed'; fetch('${at}/s')</script></body></html>`));
    assert.match(said(page), /As written/); assert.doesNotMatch(said(page), /Changed/); assert.equal(asked, 0);
  } finally { server.close(); }
});

test('the plan of the shower base is itself as large as its scale says', async () => {
  const all = await pages(await paper(shower, 'installer-package')), p = all.find(x => said(x).includes('Shower base: drain, floor and curb') && said(x).includes('Scale 1:16')); assert.ok(p);
  // 60 in at 1:16 is 270 points. The line that measures it runs level across the drawing.
  assert.ok(p.lines.some(l => Math.abs(l[1] - l[3]) < 0.1 && Math.abs(Math.abs(l[2] - l[0]) - 270) < 0.3 && Math.min(l[0], l[2]) < 80), 'a line of 60 in');
});

test('papers asked for together are printed beside each other, each comes back as itself, and one that fails takes no other along', async () => {
  const own = new Press();
  try {
    const bad = own.print(null as unknown as string).then(() => 'printed', () => 'failed'), good = await Promise.all([1, 2, 3, 4, 5].map(n => own.print(`<!doctype html><p>Paper ${n}</p>`)));
    assert.equal(await bad, 'failed');
    for (const [i, pdf] of good.entries()) { const [page] = await pages(pdf); assert.match(JSON.stringify(page), new RegExp(`Paper ${i + 1}`)); }
    assert.match(JSON.stringify((await pages(await own.print('<!doctype html><p>One more</p>')))[0]), /One more/);
  } finally { await own.close(); }
});
