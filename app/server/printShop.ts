// The files for a print shop, a decal printer or a silk screener, for a program: src/make/printShop.ts makes them; the PNG pictures are painted here without a browser.
import type { Artwork, Job, Print } from '../src/core/job.ts';
import { DPIS, drawingOf, FILMS_SAY, gridOf, itemsOf, paintStone, rasters, shopFiles, shopLine, shopStart, tagPng, colorKey, keyBody, type Films, type ShopAsk, type ShopFile } from '../src/make/printShop.ts';
import { artOf, together } from '../src/core/prints.ts';
import { zip } from '../src/make/zip.ts';

export type ShopCall = { svg?: boolean; png?: number; films?: { way?: Films['way']; overlap?: number; order?: Films['order'] }; bleed?: number; mirror?: boolean; spares_each?: number; spares_percent?: number; /** mm². */ jar_covers?: number };
/** Bytes in one ZIP, so that the server takes it; a larger set comes in parts. */
const PART = 40e6;
/** Dots of all PNG pictures of one call: they are in the memory together. Our own limit. */
const MOST = 4e8;

/** Whether a photo has to be painted by the app on screen: how it was held, and its own colors, are followed there only. */
function oddPhoto(a: Artwork): string | null {
  const b = Buffer.from(a.data.slice(a.data.indexOf(',') + 1), 'base64');
  if (b[0] === 0xff && b[2] === 0xff && b[3] === 0xe1 && b.subarray(6, 10).toString('latin1') === 'Exif') return `${a.name} was taken with the camera held another way`;
  const head = b.subarray(0, 400000); return head.includes('ICC_PROFILE') || head.includes('iCCP') || head.includes('ICCP') ? `${a.name} has a color profile of its own` : null;
}
/** What the painter used here does not know, or draws in another way than a browser. Colors one can see through it does alike. */
const oddDrawing = (a: Artwork): string | null => { const d = drawingOf(a); return typeof d !== 'string' || /see through/.test(d) && !/<(style|text|image|use|mask|filter|clipPath|pattern|foreignObject|linearGradient|radialGradient)\b|\s(style|filter|mask|clip-path|vector-effect|stroke-dasharray)=|url\(/.test(a.data) ? null : d; };
/** Every PNG, one after the other. */
async function pictures(job: Job, p: Print, ask: ShopAsk): Promise<ShopFile[]> {
  for (const q of together(job, p)) { const a = artOf(job, q), why = a.from?.look === 'stone' ? null : a.kind === 'svg' ? oddDrawing(a) : oddPhoto(a); if (why) throw new Error(`PNG of this picture can only be made in the app on screen, because ${why}. There it is under “Files for a print shop” beside the picture. The PDF sheets work from here.`); }
  const dots = itemsOf(job, p).reduce((t, i) => { const [w, h] = gridOf(i.m, ask.bleed, ask.png!).px; return t + w * h; }, 0); if (dots > MOST) throw new Error(`These tiles have ${Math.round(dots / 1e6)} million dots at ${ask.png} dots per inch, more than can be made from here at once (${MOST / 1e6} million). Take fewer dots per inch, or save them in the app on screen, which works tile by tile.`);
  const { createCanvas, loadImage } = await import('@napi-rs/canvas'), photos = new Map<string, Awaited<ReturnType<typeof loadImage>>>(), out: ShopFile[] = [];
  for (const r of rasters(job, p, ask)) {
    if (r.stone) { out.push({ name: r.name, data: paintStone(r, ask.png!) }); continue; }
    const canvas = createCanvas(...r.px), g = canvas.getContext('2d');
    if (r.svg) g.drawImage(await loadImage(Buffer.from(r.svg)), 0, 0);
    else { const im = photos.get(r.art.id) ?? await loadImage(Buffer.from(r.art.data.slice(r.art.data.indexOf(',') + 1), 'base64')); photos.set(r.art.id, im); g.imageSmoothingQuality = 'high'; for (const m of r.at) { g.setTransform(...m); g.drawImage(im, r.crop[0] * im.width, r.crop[1] * im.height, r.crop[2] * im.width, r.crop[3] * im.height, 0, -1, 1, 1); } }
    out.push({ name: r.name, data: tagPng(await canvas.encode('png'), ask.png!) });
  }
  return out;
}
/** What is made for one picture on the tile, as one ZIP or several, with a line on what they are. Lengths in mm. */
export async function shopOf(job: Job, id: string | undefined, c: ShopCall): Promise<{ files: { name: string; data: Uint8Array }[]; line: string }> {
  const p = id ? job.prints?.find(p => p.id === id) : job.prints?.length && together(job, job.prints[0]).length === job.prints.length ? job.prints[0] : undefined; if (!p) throw new Error(`Say for which picture on the tile, with “change”. ${job.prints?.length ? `There are: ${job.prints.map(p => p.id).join(', ')}.` : 'There are none yet.'}`);
  if (c.png !== undefined && !(DPIS as readonly number[]).includes(c.png)) throw new Error(`“png” is ${DPIS.join(', ')} dots per inch.`); if (c.bleed !== undefined && !(c.bleed >= 0 && c.bleed <= 25)) throw new Error('“bleed” is from 0 to 1 in.'); if (c.films?.overlap !== undefined && !(c.films.overlap >= 0 && c.films.overlap <= 3)) throw new Error('“overlap” is from 0 to 1/8 in (3 mm).');
  if (c.spares_each !== undefined && c.spares_percent !== undefined) throw new Error('Give the spares as “spares_each” or as “spares_percent”, not both.');
  const start = shopStart(job, p), ask: ShopAsk = { ...start, svg: c.svg ?? (c.png === undefined && !c.films && start.svg), png: c.png ?? null, films: c.films ? { way: c.films.way ?? 'knock-out', trap: c.films.overlap ?? 0, order: c.films.order ?? 'drawn' } : null, bleed: c.bleed ?? start.bleed, mirror: !!c.mirror, spares: c.spares_each !== undefined ? { each: c.spares_each } : c.spares_percent !== undefined ? { percent: c.spares_percent } : {}, jar: c.jar_covers ?? null };
  const all = shopFiles(job, p, ask), text = new TextEncoder(); if (ask.png) all.push(...await pictures(job, p, ask));
  const parts: ShopFile[][] = [[]]; let size = 0; for (const f of all) { const own = typeof f.data === 'string' ? text.encode(f.data).length : f.data.length; if (size && size + own > PART) { parts.push([]); size = 0; } parts.at(-1)!.push(f); size += own; }
  const key = colorKey(job, p, ask.films?.order, ask.spares), base = `${together(job, p)[0].id}-shop${ask.films ? '-films' : ''}${ask.png ? `-${ask.png}dpi` : ''}${ask.mirror ? '-mirrored' : ''}`;
  return { files: parts.map((f, i) => ({ name: `${base}${parts.length > 1 ? `-${i + 1}` : ''}.zip`, data: zip(f) })), line: [shopLine(job, p, ask), ...ask.films ? [FILMS_SAY[ask.films.way], FILMS_SAY.trap, FILMS_SAY.order] : [], ...key ? [`Colors: ${[...keyBody(key, job.units, 170, ask.jar).body.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map(m => m[1]).join(' | ')}`] : []].join('\n') };
}
