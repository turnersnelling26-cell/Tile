// What the tool picture_to_stone does: artwork of the user becomes a drawing of stone pieces, laid as any inlay. How is in src/core/pictureStone.ts; what the shop rules say about it is
// said by art.ts, as for a drawing of our own.
import { readFileSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute } from 'node:path';
import { z } from 'zod';
import { area, bounds } from '../src/core/geometry.ts';
import { MAT } from '../src/core/inlay-engine.js';
import { ART_LIMIT, isTile, type Job } from '../src/core/job.ts';
import { DETAILS, pictureInStone, STONES_FROM, STONES_TO, type Detail, type PictureStone, type Pixels, type StoneChoice } from '../src/core/pictureStone.ts';
import { readArt, readSvg } from '../src/core/prints.ts';
import { formatLength } from '../src/core/units.ts';
import { colorGap } from '../src/core/wear.ts';
import { artReport, putArt } from './art.ts';
import { RIGHTS } from './prints.ts';

const length = z.union([z.string(), z.number()]).describe('A length, such as "5\' 3 1/2\\"", "60 in" or "1524 mm". A bare number is in the units of the job.');
export const pictureStoneShape = {
  job: z.string().describe('Id of the job'), surface: z.string().describe('Id of the surface it is laid on'),
  file: z.string().optional().describe('Whole path of the picture on this PC: PNG, JPEG, WebP or SVG'), svg: z.string().optional().describe('Or a flat SVG drawing of your own, <svg viewBox="0 0 60 36">…</svg>: filled shapes without shading, shadows or text'),
  width: length.optional().describe('As laid. With only one of the two, the picture keeps its shape; with none, it is as large as the surface allows'), height: length.optional().describe('With both, what does not fit that shape is cut off evenly on two sides'),
  left: length.optional().describe('Its middle, from the left end of the surface; the middle when left out'), up: length.optional().describe('Its middle, above the foot of the surface'),
  stones: z.number().int().min(STONES_FROM).max(STONES_TO).optional().describe('How many different stones at most, 6 when left out. Fewer is calmer and cheaper to buy'),
  detail: z.enum(DETAILS).optional().describe('coarse: large pieces only; medium, the usual; fine: smaller pieces, more to cut and to set'),
  among: z.array(z.string()).min(1).optional().describe('Only these: names of stones as stone_art lists them (crema, nero, sage), or ids of tiles and stones of this job. The nearest in color is taken for each part. All our stones when left out'),
  joint: length.optional().describe('Between the pieces; 1/16 in when left out'), name: z.string().min(1).optional(), grout: z.string().optional().describe('Id of a grout of the job'),
  replace: z.string().optional().describe('Id of an inlay there, which this takes the place of: for another size, number of stones or detail'), clear: z.boolean().optional().describe('Takes all else off the surface first'),
  anyway: z.boolean().optional().describe('Lays it although it is a photo or too finely shaded. Only when the user has heard that it will not look like the picture'),
};
type Given = { [K in keyof typeof pictureStoneShape]?: z.infer<(typeof pictureStoneShape)[K]> } & { job: string; surface: string };
/** The same with its lengths in mm. */
export type PictureStoneAsk = Omit<Given, 'job' | 'width' | 'height' | 'left' | 'up' | 'joint'> & { width?: number; height?: number; left?: number; up?: number; joint?: number };
export const PICTURE_STONE_LENGTHS = ['width', 'height', 'left', 'up', 'joint'] as const;
export const PICTURE_STONE_SAYS = 'Turns a picture of the user’s own into cut stone (opus sectile): a sketch, a logo, a flat illustration they drew or had made. Every color area becomes pieces of one stone with one joint between them, none too small or thin for a waterjet as far as that can be done; large parts get straight seams, thin stems are widened, outlines become joints. It is then an inlay like any other: stone_art with “replace” and “stones” swaps stones, cut_or_print prints it instead, look shows it. Flat drawings with clear areas come out well; photos and fine shading do not and are refused. For a picture printed on tile as it is, use picture_on_tile. Look at the result and show it to the user before you go on.';

/** A long side of more pixels than this adds nothing: the board has far fewer cells. */
const LONG = 1600;
/** Reads a picture into pixels, without what a camera wrote into it. Fails in words. */
export async function pixelsOf(a: { file?: string; svg?: string }): Promise<{ pixels: Pixels; name: string }> {
  if (!a.file === !a.svg) throw new Error('Give the picture as “file”, a whole path on this PC, or as “svg”, a drawing: one of the two.');
  let read: ReturnType<typeof readArt>, name = 'Drawing';
  if (a.file) {
    if (!isAbsolute(a.file)) throw new Error('“file” has to be a whole path, such as C:\\Pictures\\heron.png.');
    let bytes: Buffer; try { if (statSync(a.file).size > ART_LIMIT * 0.75) throw new Error(`The file is larger than ${Math.round(ART_LIMIT * 0.75 / 1e6)} MB. Save it smaller: 1600 pixels on the long side are enough here.`); bytes = readFileSync(a.file); } catch (e) { throw (e as NodeJS.ErrnoException).code ? new Error(`“${a.file}” cannot be read: ${(e as Error).message}`) : e; }
    read = readArt(bytes); name = basename(a.file, extname(a.file)); if (!read) throw new Error(`“${basename(a.file)}” is not a picture this app takes. It takes JPEG, PNG, WebP and SVG.`);
  } else { read = readSvg(a.svg!); if (!read) throw new Error('“svg” has to be a whole drawing, <svg viewBox="0 0 60 36">…</svg>, with a viewBox or a width and height.'); }
  const [w, h] = read.size, k = read.kind === 'svg' ? LONG / Math.max(w, h) : Math.min(1, LONG / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  // A drawing is painted at the size it is needed, not painted small and blown up.
  const data = read.kind === 'svg' ? Buffer.from(read.data.replace(/^(<svg[^>]*?\swidth=")[^"]*("\sheight=")[^"]*"/, `$1${W}$2${H}"`)) : Buffer.from(read.data.slice(read.data.indexOf(',') + 1), 'base64');
  const { createCanvas, loadImage } = await import('@napi-rs/canvas'), pen = createCanvas(W, H).getContext('2d'); let image: Awaited<ReturnType<typeof loadImage>>;
  try { image = await loadImage(data); } catch { throw new Error(`${name} could not be opened as a picture. Save it again as PNG and try that.`); }
  pen.fillStyle = '#ffffff'; pen.fillRect(0, 0, W, H); pen.imageSmoothingQuality = 'high'; pen.drawImage(image, 0, 0, W, H);
  return { pixels: { width: W, height: H, data: pen.getImageData(0, 0, W, H).data }, name };
}

/** The stones that may be used. A tile of the job is matched by its own color but drawn as the likest of our stones, and swapped once it is laid. */
function choices(job: Job, among: string[] | undefined): { list: StoneChoice[] | undefined; swaps: Map<string, string> } {
  const swaps = new Map<string, string>(); if (!among) return { list: undefined, swaps };
  const plain = (s: string) => s.trim().toLowerCase(), names = Object.keys(MAT), list: StoneChoice[] = [], later: { id: string; color: string }[] = [];
  for (const want of new Set(among)) {
    const own = job.materials.find(m => m.id === want.trim() && isTile(m)), stone = own ? undefined : names.find(n => plain(n) === plain(want) || plain(MAT[n].n) === plain(want));
    if (own && isTile(own)) later.push({ id: own.id, color: own.color }); else if (stone) list.push({ stone, color: MAT[stone].c });
    else throw new Error(`There is no stone “${want}”. Take names of stones (${names.join(', ')}) or ids of tiles of this job (${job.materials.filter(isTile).map(m => m.id).join(', ') || 'it has none'}).`);
  }
  for (const m of later) { const stand = names.filter(n => !list.some(l => l.stone === n)).reduce((a, b) => colorGap(MAT[b].c, m.color) < colorGap(MAT[a].c, m.color) ? b : a); list.push({ stone: stand, color: m.color }); swaps.set(stand, m.id); }
  if (list.length < 2) throw new Error('Give at least two stones in “among”: with one, nothing would be seen but the joints.');
  return { list, swaps };
}

/** Lays a picture in stone. Lengths in mm. Fails in words. */
export function putPicture(was: Job, a: PictureStoneAsk, { pixels, name }: { pixels: Pixels; name: string }): { job: Job; layers: string[]; said: string[]; made: PictureStone } {
  const s = was.surfaces.find(x => x.id === a.surface); if (!s) throw new Error(`There is no surface “${a.surface}”. The surfaces are ${was.surfaces.map(x => x.id).join(', ')}.`);
  const b = bounds([s.outline]), shape = pixels.width / pixels.height, said: string[] = [], L = (n: number) => formatLength(n, was.units).replace('≈ ', ''), old = a.replace === undefined ? undefined : was.layers.find(l => l.id === a.replace);
  let width = a.width ?? (a.height === undefined ? Math.min(b.x1 - b.x0, (b.y1 - b.y0) * shape) : a.height * shape), height = a.height ?? width / shape;
  if (!(width > 0 && height > 0)) throw new Error('“width” and “height” have to be more than 0.');
  // A hair larger than its place would only cut slivers off at the edge.
  width = Math.round(width * 100) / 100; height = Math.round(height * 100) / 100;
  if (width > b.x1 - b.x0 + 1 || height > b.y1 - b.y0 + 1) said.push(`It is larger than ${s.name} (${L(b.x1 - b.x0)} x ${L(b.y1 - b.y0)}), so what runs over is cut off.`);
  const off = Math.abs(width / height / shape - 1); if (off > 0.01) said.push(`The picture has another shape than ${L(width)} x ${L(height)}, so ${Math.round((1 - Math.min(width / height / shape, shape * height / width)) * 100)}% of it is cut off at ${width / height > shape ? 'top and bottom' : 'both sides'}.`);
  const { list, swaps } = choices(was, a.among), detail: Detail = a.detail ?? 'medium', made = pictureInStone(pixels, { width, height, stones: Math.min(a.stones ?? 6, list?.length ?? STONES_TO), detail, among: list, name: a.name ?? name });
  const why = `${Math.round(made.lost * 100)}% of it lies in patches too small for stone, and its shading is ${made.shading.toFixed(1)} (a flat drawing has 0 to 2)`;
  if (made.verdict === 'unfit' && !a.anyway) throw new Error(`Nothing was laid: this looks like a photo or a finely shaded picture. ${why}. In stone it would become patches that nobody recognizes. Better: have it drawn flat first, a few clear areas of color without shadows, and give that; or print it on tile as it is with picture_on_tile. “detail”: "fine" or a larger size helps only a little. “anyway” lays it all the same.`);
  if (made.verdict !== 'good') said.push(`This picture is ${made.verdict === 'unfit' ? 'not one for stone' : 'finely detailed or softly shaded'}: ${why}. Soft shading becomes steps of single stones. Show the user how it looks before they decide.`);
  const at = a.left === undefined && a.up === undefined ? undefined : [a.left === undefined ? (b.x0 + b.x1) / 2 : b.x0 + a.left, a.up === undefined ? (b.y0 + b.y1) / 2 : b.y0 + a.up] as [number, number];
  const used = new Set(made.stones.map(x => x.stone)), now = Object.fromEntries([...swaps].filter(([stone]) => used.has(stone)));
  const laid = putArt(was, { surface: a.surface, draw: made.design as unknown as Record<string, unknown>, width, height, at, joint: a.joint ?? 25.4 / 16, name: a.name ?? old?.name ?? name, grout: a.grout, replace: a.replace, clear: a.clear, ...Object.keys(now).length ? { stones: now } : {} }, []);
  if (made.widened) said.push(`${made.widened === 1 ? 'One thin line was' : `${made.widened} thin lines were`} made as wide as stone has to be.`);
  const far = made.stones.filter(x => x.off > 18); if (far.length) said.push(`No stone here comes near to ${far.map(x => `${x.from} (now ${MAT[x.stone].n})`).join(', ')}. Another can be chosen with stone_art, “replace” and “stones”.`);
  return { job: laid.job, layers: laid.layers, said: [...said, ...laid.said.filter(x => !swaps.size || !/: now /.test(x))], made };
}
/** What was laid, in words, with the pieces that are too weak by name. */
export function pictureStoneReport(job: Job, r: { layers: string[]; said: string[]; made: PictureStone }): string {
  const sizes = r.made.design.parts.flatMap(p => p.t === 'shape' ? [area([{ outer: p.p as [number, number][], holes: [] }])] : []).sort((a, b) => a - b), mid = sizes[sizes.length >> 1] ?? 0;
  return [`The picture is now ${r.made.pieces} pieces of ${r.made.stones.length} stones; half of them are larger than ${mid.toFixed(0)} sq in.`, ...r.said, ...r.layers.map(id => artReport(job, id)), RIGHTS].join('\n');
}
