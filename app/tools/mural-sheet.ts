// Pictures of our murals with the joints of a tile drawn over them, to judge them by eye.
// node tools/mural-sheet.ts <folder> [mural id or all] [color way] [sizes in inches, as 36x24,30x60] [tile in inches, 0 for none]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { drawMural, MURALS } from '../src/core/muralArt.ts';

const [folder, which = 'all', way, sizes = '36x24,48x30,30x60,60x36', tile = '6'] = process.argv.slice(2); if (!folder) throw new Error('node tools/mural-sheet.ts <folder> [mural] [way] [sizes] [tile]');
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage();
  for (const m of MURALS.filter(m => which === 'all' || which.split(',').includes(m.id))) for (const one of sizes.split(',')) {
    const [w, h] = one.split('x').map(Number), t = +tile, from: [number, number] = [w / 2 % t, h / 2 % t], a = performance.now(), { svg } = drawMural(m.id, w * 25.4, h * 25.4, way && way !== '-' ? way : undefined, t ? { step: [t * 25.4, t * 25.4], from: [from[0] * 25.4, from[1] * 25.4] } : null), ms = performance.now() - a, k = 1300 / Math.max(w, h), size = { width: Math.round(w * k), height: Math.round(h * k) };
    const joints = t ? [...Array(Math.ceil(w / t) + 1)].map((_, i) => `<i style="position:absolute;top:0;bottom:0;width:1.5px;background:#d8d4ca;left:${(from[0] + i * t) * k}px"></i>`).join('') + [...Array(Math.ceil(h / t) + 1)].map((_, i) => `<i style="position:absolute;left:0;right:0;height:1.5px;background:#d8d4ca;top:${(from[1] + i * t) * k}px"></i>`).join('') : '';
    await page.setViewportSize(size); await page.setContent(`<body style="margin:0;position:relative;overflow:hidden"><style>svg{display:block;width:100vw;height:100vh}</style>${svg}${joints}`); await page.screenshot({ path: join(folder, `${m.id}-${one}${way && way !== '-' ? `-${way}` : ''}.png`) });
    console.log(`${m.id} ${one}: ${Math.round(svg.length / 1024)} KB, ${svg.split('<path').length - 1} shapes, ${Math.round(ms)} ms`);
  }
} finally { await browser.close(); }
