// Makes the small pictures of the inlay designs for the design library, from the pieces as they are really cut.
// Run it after a batch was added or the engine has changed. node tools/design-pictures.ts [design id ...]
import { MADE_ART } from '../src/core/artShelf.ts';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { bounds } from '../src/core/geometry.ts';
import { inlayOutline, placeInlay } from '../src/core/inlay.ts';
import { readDesigns, type InlayDesign } from '../src/core/inlayDesign.ts';
import { newInlay } from '../src/core/starter.ts';

const folder = new URL('../src/assets/designs/', import.meta.url), batches = new URL('../../inlay/designs/', import.meta.url), wanted = process.argv.slice(2), LONG = 360; // px on the long side
const designs: InlayDesign[] = [];
for (const b of (await readdir(batches)).filter(n => n.startsWith('batch-'))) designs.push(...readDesigns(await readFile(new URL(`${b}/candidates.json`, batches), 'utf8')));
await mkdir(folder, { recursive: true });
if (!wanted.length) for (const f of await readdir(folder)) if (!f.startsWith('border-') /* tools/border-sheet.ts */ && ![...designs, ...MADE_ART].some(d => `${d.id}.webp` === f)) await rm(new URL(f, folder));
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage();
  for (const design of designs.filter(d => !wanted.length || wanted.includes(d.id))) {
    const { layer, materials } = newInlay('p', 'p', 's', design, [0, 0], [1e6, 1e6], [], ''), b = bounds([inlayOutline(layer)]), w = b.x1 - b.x0, h = b.y1 - b.y0, k = LONG / Math.max(w, h);
    const color = new Map(layer.stones.map(s => [s.code, materials.find(m => m.id === s.material)!.color]));
    const d = (p: { outer: number[][]; holes: number[][][] }) => [p.outer, ...p.holes].map(r => 'M' + r.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join('L') + 'Z').join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k * 2)}" height="${Math.round(h * k * 2)}" viewBox="${b.x0} ${-b.y1} ${w} ${h}">${'circle' in design.canvas ? `<circle r="${w / 2}" fill="#8f8b84"/>` : `<rect x="${b.x0}" y="${-b.y1}" width="${w}" height="${h}" fill="#8f8b84"/>`}${placeInlay(layer).pieces.map(p => `<path fill="${color.get(p.code)}" fill-rule="evenodd" d="${d(p.shape)}"/>`).join('')}</svg>`;
    const data = await page.evaluate(async ([svg, W, H]) => {
      const image = new Image(); image.src = URL.createObjectURL(new Blob([svg as string], { type: 'image/svg+xml' })); await image.decode();
      const c = new OffscreenCanvas(W as number, H as number), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, W as number, H as number);
      return [...new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer())];
    }, [svg, Math.round(w * k), Math.round(h * k)] as const);
    await writeFile(new URL(`${design.id}.webp`, folder), new Uint8Array(data));
  }
} finally { await browser.close(); }
