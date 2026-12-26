// A picture of a border as it is cut and turned round a rectangle, in its veined stone, to judge it by eye.
// node tools/border-sheet.ts <border id> <width in> <height in> <out.png> [pixels on the long side]
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { borderArt } from '../src/core/borderArt.ts';
import { readBorders } from '../src/core/borderDesign.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newBorder, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const [id, w, h, out, long = '1400'] = process.argv.slice(2), W = inches(+w), H = inches(+h), all = [...borderArt(), ...readBorders(readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8'))], one = all.find(b => b.id === id);
if (!one || !out) throw new Error(`node tools/border-sheet.ts <id> <width> <height> <out.png>. Borders: ${all.map(b => b.id).join(', ')}`);
const job = newJob('j', 'J', 'in'), { layer, materials } = newBorder('b', 'Border', 'floor', one, [], 'grout-grey'), t = performance.now();
Object.assign(job, { surfaces: [newSurface('floor', 'Floor', 'floor', W, H)], materials: [...job.materials, ...materials], layers: [{ ...layer, inset: 0, joint: inches(1 / 16) }] });
const { pieces, plan } = layoutSurface(job, 'floor').layers[0], size = pieces.map(p => p.area / 645.16).sort((a, b) => a - b);
console.log(`${pieces.length} pieces, ${size[0].toFixed(2)} to ${size.at(-1)!.toFixed(1)} sq in; repeats ${plan!.sides.map(s => `${s.repeats} x ${s.stretch.toFixed(2)}`).join(', ')}; cut in ${((performance.now() - t) / 1000).toFixed(1)} s`);
for (const p of pieces.filter(p => p.thin || p.weak)) { const [x, y] = p.shape.outer[0]; console.log(`  weak: ${p.tile} near ${(x / 25.4).toFixed(1)}, ${(y / 25.4).toFixed(1)} (y up) ${(p.area / 645.16).toFixed(2)} sq in`); }
const made = await build({ logLevel: 'error', configFile: false, build: { write: false, minify: false, lib: { entry: new URL('../src/view/stones.ts', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), name: 'S', formats: ['iife'] } } }), code = (Array.isArray(made) ? made[0] : made as { output: { code: string }[] }).output[0] as { code: string };
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage(), k = +long / Math.max(W, H); await page.addScriptTag({ content: code.code + ';globalThis.S = S;' });
  const data = await page.evaluate(({ pieces, W, H, k }) => {
    const S = (globalThis as unknown as { S: typeof import('../src/view/stones.ts') }).S, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d')!; g.fillStyle = '#e9e5da'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, -k, 0, c.height);
    const slabs: import('../src/view/stones.ts').Slabs = new Map();
    for (const { material: m } of pieces) if (!slabs.has(m.id)) { const s = S.slabSkin(m, 1024); if (!s) { slabs.set(m.id, null); continue; } const o = document.createElement('canvas'); o.width = o.height = s.px; o.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.px, s.px), 0, 0); slabs.set(m.id, { pattern: S.slabPattern(g, o), world: s.world, px: s.px }); }
    S.paintStones(g, 'art', pieces, slabs); return c.toDataURL('image/png');
  }, { pieces, W, H, k });
  await writeFile(out, Buffer.from(data.split(',')[1], 'base64'));
} finally { await browser.close(); }
