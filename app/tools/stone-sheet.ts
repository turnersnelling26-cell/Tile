// A picture of a design drawn by rule, cut as it will be cut and shown in its veined stone, to judge it by eye.
// node tools/stone-sheet.ts <design id> <width in> <height in> <out.png> [way] [pixels on the long side] [other stones, such as shell=petal,ground=graphite]
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { build } from 'vite';
import { madeArt, MADE_ART, shopOf } from '../src/core/artShelf.ts';
import { inlayDesign } from '../src/core/inlayDesign.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { restone } from '../src/core/restone.ts';
import { newInlay, newJob, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';

const [id, w, h, out, way = '1', long = '1400', swaps = ''] = process.argv.slice(2), W = inches(+w), H = inches(+h), G = inches(1 / 4) /* the edge joints */, t0 = performance.now();
const one = MADE_ART.find(a => a.id === id); if (!one || !out) throw new Error(`node tools/stone-sheet.ts <id> <width> <height> <out.png> [way]. Designs: ${MADE_ART.map(a => a.id).join(', ')}`);
const design = inlayDesign(madeArt(id, +w, +h, +way), 'design'), t1 = performance.now(), job = newJob('j', 'J', 'in'), { layer, materials } = newInlay('art', 'Art', 'wall', design, [(W + G) / 2, (H + G) / 2], [W + G, H + G], [], 'grout-grey');
Object.assign(layer, shopOf(id)); Object.assign(job, { surfaces: [newSurface('wall', 'Wall', 'wall', W + G, H + G)], materials: [...job.materials, ...materials], layers: [layer] });
if (swaps) Object.assign(job, restone(job, 'art', Object.fromEntries(swaps.split(',').map(s => s.split('=')))).job);
const pieces = layoutSurface(job, 'wall').layers[0].pieces, t2 = performance.now(), size = pieces.map(p => p.area / 645.16).sort((a, b) => a - b), line = 'line' in one && one.line ? one.line === 'dark' ? '#6b6764' : '#e9e5da' : '#8f8b84';
console.log(`${pieces.length} pieces, ${size[0].toFixed(2)} to ${size.at(-1)!.toFixed(0)} sq in, middle ${size[size.length >> 1].toFixed(1)}; ${pieces.filter(p => p.thin || p.weak).length} weak; drawn in ${((t1 - t0) / 1000).toFixed(1)} s, cut in ${((t2 - t1) / 1000).toFixed(1)} s`);
for (const p of pieces.filter(p => p.thin || p.weak).slice(0, 8)) { const [x, y] = p.shape.outer[0]; console.log(`  weak: ${p.tile} near ${(x / 25.4 - +w / 2).toFixed(1)}, ${(+h / 2 - y / 25.4).toFixed(1)} (design inches, y down)`); }
const made = await build({ logLevel: 'error', configFile: false, build: { write: false, minify: false, lib: { entry: new URL('../src/view/stones.ts', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), name: 'S', formats: ['iife'] } } }), code = (Array.isArray(made) ? made[0] : made as { output: { code: string }[] }).output[0] as { code: string };
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage(), k = +long / Math.max(W, H); await page.addScriptTag({ content: code.code + ';globalThis.S = S;' });
  const data = await page.evaluate(({ pieces, W, H, k, line }) => {
    const S = (globalThis as unknown as { S: typeof import('../src/view/stones.ts') }).S, c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.fillStyle = line; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, -k, 0, c.height);
    const slabs: import('../src/view/stones.ts').Slabs = new Map();
    for (const { material: m } of pieces) if (!slabs.has(m.id)) { const s = S.slabSkin(m, 1024); if (!s) { slabs.set(m.id, null); continue; } const o = document.createElement('canvas'); o.width = o.height = s.px; o.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.px, s.px), 0, 0); slabs.set(m.id, { pattern: S.slabPattern(g, o), world: s.world, px: s.px }); }
    S.paintStones(g, 'art', pieces, slabs); return c.toDataURL('image/png');
  }, { pieces, W, H, k, line });
  await writeFile(out, Buffer.from(data.split(',')[1], 'base64'));
} finally { await browser.close(); }
