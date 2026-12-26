// Pictures of a sample or job file in each light of view/moods.ts, to judge them side by side.
// node tools/light-sheet.ts <folder for the pictures> <job.json, or several with commas, each with a view of its own as job.json@view> [moods, or "own", with commas] [3d|picture|both] [view, a place of camera.ts such as front, "x,y,z>x,y,z>fov" in mm, the number of a saved view (1 is the first), or whole] [width x height]
import { readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { readJob, writeJob } from '../src/core/job.ts';
import { photo, SHOTS, type Shot } from '../src/view/camera.ts';
import { MOOD_IDS, moodLight, type Mood } from '../src/view/moods.ts';
import type { Ask } from '../src/ui/Shot.tsx';

const [out, files, which = MOOD_IDS.join(','), what = 'both', view = 'whole', size = '960x640'] = process.argv.slice(2);
const root = fileURLToPath(new URL('..', import.meta.url)), outDir = join(root, 'node_modules', '.app-tests', `light-${process.pid}`), [width, height] = size.split('x').map(Number);
const jobs = files.split(',').map(f => {
  const [file, own = view] = f.split('@'), job = readJob(readFileSync(file, 'utf8')), place = own.split('>').map(p => p.split(',').map(Number)), saved = job.views[Number(own) - 1];
  const look: Partial<Ask> = own === 'whole' ? {} : own in SHOTS ? { look: photo(job, own as Shot, width / height)! } : place.length === 3 ? { look: { from: xyz(place[0]), to: xyz(place[1]), fovDeg: place[2][0] } } : { view: saved?.id ?? own };
  return { job, look, name: `${basename(file, '.json')}-${own.replace(/[^a-z0-9]/g, '').slice(0, 24)}` };
});
function xyz([x, y, z]: number[]) { return { x, y, z }; }
await mkdir(out, { recursive: true });
await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
const server = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, strictPort: false, host: '127.0.0.1' } });
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  for (const { job, look, name: called } of jobs) for (const mood of which.split(',')) for (const kind of what === 'both' ? ['3d', 'picture'] as const : [what as '3d' | 'picture']) {
    const page = await (await browser.newContext({ viewport: { width, height } })).newPage(), start = Date.now();
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(`${server.resolvedUrls!.local[0]}#shot`);
    await page.waitForFunction(() => !!window.shot);
    const text = writeJob(mood === 'own' ? job : { ...job, lighting: moodLight(job, mood as Mood) });
    const { jpeg } = await page.evaluate(([t, a]) => window.shot!(t, a), [text, { what: kind, width, height, ...look }] as const);
    const name = join(out, `${called}-${mood}-${kind}.jpg`);
    await writeFile(name, jpeg ? Buffer.from(jpeg.split(',')[1], 'base64') : await page.screenshot({ type: 'jpeg', quality: 88 }));
    console.log(`${name}  ${((Date.now() - start) / 1000).toFixed(1)} s`);
    await page.context().close();
  }
} finally { await browser.close(); await server.close(); await rm(outDir, { recursive: true, force: true, maxRetries: 5 }); }
