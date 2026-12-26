// Makes the small pictures of the blooms, vines, locking sheets and vine borders for the library: they take seconds to draw, so the library shows a picture until one is chosen.
// Run it after their drawing or their stones have changed. node tools/art-pictures.ts [design id ...]
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { lineOf, MADE_ART } from '../src/core/artShelf.ts';
import { borderArt } from '../src/core/borderArt.ts';
import { DRAWN_FROM, pictured } from './drawn-from.ts';

const run = promisify(execFile), root = fileURLToPath(new URL('..', import.meta.url)), at = (id: string) => join(root, 'src/assets/designs', `${id}.webp`), asked = process.argv.slice(2);
type Shot = { file: string; make: (out: string) => string[]; /** The part of the large picture that is shown, and how large. */ take: [number, number] | null; size: [number, number] };
const all: (Shot & { id: string })[] = [
  ...MADE_ART.filter(a => lineOf(a)).map(a => ({ id: a.id, file: at(a.id), make: (out: string) => ['tools/stone-sheet.ts', a.id, '48', '48', out, '1', '1440'], take: null, size: [360, 360] as [number, number] })),
  ...borderArt().map(b => ({ id: `border-${b.id}`, file: at(`border-${b.id}`), make: (out: string) => ['tools/border-sheet.ts', b.id, '54', '35', out, '2032'], take: [1280, 422] as [number, number], size: [640, 211] as [number, number] })),
], some = asked.length ? all.filter(s => asked.includes(s.id)) : all;
if (!some.length) throw new Error(`There is none of these. The designs are ${all.map(s => s.id).join(', ')}.`);
const folder = await mkdtemp(join(tmpdir(), 'tile-art-')), browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage();
  for (const s of some) {
    const out = join(folder, 'large.png'); await run(process.execPath, s.make(out), { cwd: root });
    const url = `data:image/png;base64,${(await readFile(out)).toString('base64')}`, data = await page.evaluate(async ({ url, take, size: [w, h] }) => {
      const image = new Image(); image.src = url; await image.decode(); let from: CanvasImageSource = image, [a, b] = take ?? [image.width, image.height];
      // Halved step by step, or thin joints would come and go.
      for (;;) { const last = a / 2 < w, c = document.createElement('canvas'); c.width = last ? w : Math.round(a / 2); c.height = last ? h : Math.round(b / 2); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, a, b, 0, 0, c.width, c.height); if (last) return c.toDataURL('image/webp', 0.86); from = c; [a, b] = [c.width, c.height]; }
    }, { url, take: s.take, size: s.size });
    await writeFile(s.file, Buffer.from(data.split(',')[1], 'base64')); console.log(s.id);
    // Written after each picture, so that a run that is stopped half way says the truth.
    const known = JSON.parse(await readFile(DRAWN_FROM, 'utf8').catch(() => '{}')) as Record<string, string>; known[s.id] = pictured.find(p => p.id === s.id)!.drawing(); await writeFile(DRAWN_FROM, JSON.stringify(Object.fromEntries(Object.entries(known).filter(([id]) => pictured.some(p => p.id === id)).sort()), null, 2) + '\n');
  }
} finally { await browser.close(); await rm(folder, { recursive: true, force: true }); }
