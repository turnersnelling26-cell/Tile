// One picture of how the app draws tiles of the catalog, beside the words each look was made from, to judge them by eye:
// node tools/look-sheet.ts <file.png> [part of a name, part of a name ...]      Without names: one of every kind and the finishes that differ most.
import { readdirSync, readFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { chromium } from 'playwright-core';
import { lengthMm, readCatalog } from '../src/core/catalog.ts';
import { LIKENESS, lookWords, tileLookOf } from '../src/core/looks.ts';
import { asMaterial, joinCatalog, materialType } from '../src/core/products.ts';
import { litSlab } from '../src/view/face.ts';
import { randoms, hash } from '../src/view/slab.ts';

const [out = 'node_modules/.shots/looks.png', ...names] = process.argv.slice(2), W = 330, H = 210;
const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));
const all = catalog.products.flatMap(p => p.kind === 'tile' || p.kind === 'mosaic' ? p.items.filter(i => i.size && materialType(p, i)).map(i => ({ p, i, look: tileLookOf(p, i)! })) : []);
const seen = new Map<string, number>(), chosen = names.length ? names.flatMap(n => all.filter(x => `${x.p.name} ${x.i.name}`.toLowerCase().includes(n.toLowerCase())).slice(0, 1))
  : all.filter((x, n) => n % 7 === 0 && x.look.told).filter(x => { const k = `${x.look.kind} ${x.look.bumps ?? ''}`, c = seen.get(k) ?? 0; if (c > 1) return false; seen.set(k, c + 1); return true; }).slice(0, 36);
function png(rgb: Uint8Array): string {
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) raw.set(rgb.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 3 + 1) + 1);
  const part = (t: string, d: Buffer) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]).toString('base64');
}
const cards = chosen.map(({ p, i, look }) => {
  const m = asMaterial(catalog, p, i, `${p.id}`.slice(0, 60).replace(/-$/, '')), start = performance.now(), s = litSlab(m, 1024), ms = Math.round(performance.now() - start), [l, w] = i.size!.map(x => lengthMm(x ?? i.size![0])), scale = Math.max(l / 215, w / 95, 0.35), rgb = new Uint8Array(W * H * 3), joint = Math.max(1.5, 3 / scale);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor(y / (w / scale + joint)), shift = row % 2 ? l / scale / 2 : 0, col = Math.floor((x + shift) / (l / scale + joint)), u = x + shift - col * (l / scale + joint), v = y - row * (w / scale + joint), at = 3 * (y * W + x);
    if (u > l / scale || v > w / scale) { rgb.set([150, 147, 140], at); continue; }
    const r = randoms(hash(`${row}/${col}`)), ox = r() * s.world, oy = r() * s.world, tone = 1 + m.variation / 100 * (2 * r() - 1), per = s.px / s.world, n = Math.max(1, Math.round(scale * per)), sum = [0, 0, 0];
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const k = 4 * (Math.floor((oy + v * scale) * per + b) % s.px * s.px + Math.floor((ox + u * scale) * per + a) % s.px); for (let c = 0; c < 3; c++) sum[c] += s.data[k + c]; }
    rgb.set(sum.map(q => Math.min(255, q / n / n * tone)), at);
  }
  return `<figure><img src="data:image/png;base64,${png(rgb)}"><figcaption><b>${p.name}: ${i.name}</b><br>${lookWords(look)} <i>${ms} ms</i></figcaption></figure>`;
});
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage({ viewport: { width: 2100, height: 900 } });
  await page.setContent(`<style>body{font:12px system-ui;margin:12px;background:#fff}div{display:grid;grid-template-columns:repeat(6,330px);gap:14px}figure{margin:0}img{display:block}figcaption{padding:4px 0;color:#333}</style><p>${LIKENESS}</p><div>${cards.join('')}</div>`);
  await page.screenshot({ path: out, fullPage: true });
} finally { await browser.close(); }
console.log(`${chosen.length} looks in ${out}`);
