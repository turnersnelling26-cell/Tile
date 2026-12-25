// Reads one sheet of a floor plan the user brings (PDF or picture): its picture, its words with their places, and the lines it was drawn with, for core/plan.ts.
// The file is only looked at: nothing in it is run.
import { extname } from 'node:path';
import type { Line, PlanWord, Raster, Sheet } from '../../src/core/plan.ts';
import { Unreadable } from './table.ts';

export const PLANS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
/** Fine enough to tell a wall from a line at 1/8 in to the foot, and little enough to hold (pixels). */
const DOTS = 200 / 72, MOST = 5600, LINES = 60000;
export type PlanFile = { sheet: Sheet; png: Buffer; raster: Raster };
type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

export async function readPlan(name: string, data: Uint8Array, page = 1): Promise<PlanFile> {
  const type = extname(name).toLowerCase();
  if (!data.length) throw new Unreadable('The file is empty.');
  if (!PLANS.includes(type)) throw new Unreadable(`“${name}” cannot be read as a plan. Bring a PDF, or a picture as PNG, JPG or WebP.${/dwg|dxf|rvt|skp/.test(type) ? ' A drawing program can save a PDF.' : type === '.heic' ? ' An iPhone can send its photos as JPG.' : ''}`);
  return type === '.pdf' ? readPdf(data, page) : readPicture(name, data);
}
const grayOf = (rgba: Uint8ClampedArray, width: number, height: number): Raster => { const gray = new Uint8Array(width * height); for (let i = 0, o = 0; o < gray.length; i += 4, o++) gray[o] = (rgba[i] * 77 + rgba[i + 1] * 151 + rgba[i + 2] * 28) >> 8; return { width, height, gray }; };

async function readPicture(name: string, data: Uint8Array): Promise<PlanFile> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const image = await loadImage(Buffer.from(data)).catch(() => { throw new Unreadable(`“${name}” cannot be opened as a picture. It may be damaged.`); });
  if (image.width < 200 || image.height < 200) throw new Unreadable('This picture is too small to measure on.');
  const by = Math.min(1, MOST / Math.max(image.width, image.height)), w = Math.round(image.width * by), h = Math.round(image.height * by), canvas = createCanvas(w, h), c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(image, 0, 0, w, h);
  return { sheet: { page: 1, pages: 1, width: w, height: h, dots: 1, paper: false, words: [], lines: [] }, png: await canvas.encode('png'), raster: grayOf(c.getImageData(0, 0, w, h).data, w, h) };
}

async function readPdf(data: Uint8Array, n: number): Promise<PlanFile> {
  const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs'), { createCanvas } = await import('@napi-rs/canvas');
  let doc; try { doc = await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise; }
  catch (e) { throw new Unreadable((e as Error).name === 'PasswordException' ? 'This PDF is locked with a password. Bring one without.' : 'This PDF cannot be opened. It may be damaged.'); }
  try {
    if (n < 1 || n > doc.numPages) throw new Unreadable(`This PDF has ${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'}.`);
    const page = await doc.getPage(n), unit = page.getViewport({ scale: 1 }), dots = Math.min(DOTS, MOST / Math.max(unit.width, unit.height)), view = page.getViewport({ scale: dots }), w = Math.ceil(view.width), h = Math.ceil(view.height), canvas = createCanvas(w, h), c = canvas.getContext('2d');
    await page.render({ canvas: canvas as never, canvasContext: c as never, viewport: view, background: '#ffffff' }).promise;
    const top = unit.transform as Matrix, words: PlanWord[] = [];
    for (const i of (await page.getTextContent()).items) if ('str' in i && i.str.trim()) { const m = times(top, i.transform as Matrix); if (Math.abs(m[1]) > Math.abs(m[0]) * 0.1) continue; words.push({ x: m[4], y: m[5], w: i.width, h: Math.hypot(m[2], m[3]) || i.height, s: i.str }); }
    const ops = await page.getOperatorList(), lines: Line[] = [], stack: Matrix[] = []; let m = top;
    const line = (a: number[], b: number[]) => { const [x0, y0] = [m[0] * a[0] + m[2] * a[1] + m[4], m[1] * a[0] + m[3] * a[1] + m[5]], [x1, y1] = [m[0] * b[0] + m[2] * b[1] + m[4], m[1] * b[0] + m[3] * b[1] + m[5]]; if (Math.hypot(x1 - x0, y1 - y0) > 2) lines.push([x0, y0, x1, y1].map(v => Math.round(v * 1000) / 1000) as unknown as Line); };
    ops.fnArray.forEach((op, i) => {
      const args = ops.argsArray[i];
      if (op === OPS.save) stack.push(m); else if (op === OPS.restore) m = stack.pop() ?? m; else if (op === OPS.transform) m = times(m, args as Matrix);
      else if (op === OPS.paintFormXObjectBegin) { stack.push(m); if (args[0]) m = times(m, args[0] as Matrix); } else if (op === OPS.paintFormXObjectEnd) m = stack.pop() ?? m;
      else if (op === OPS.constructPath) {
        // Numbers in a row: what comes next (move, line, curve, short curve, close), then its points.
        const d = args[1]?.[0] as ArrayLike<number> | null; if (!d || typeof d.length !== 'number') return;
        let at = [0, 0], from = at;
        for (let k = 0; k < d.length;) { const what = d[k++]; if (what === 0) { at = from = [d[k], d[k + 1]]; k += 2; } else if (what === 1) { const to = [d[k], d[k + 1]]; line(at, to); at = to; k += 2; } else if (what === 2) { at = [d[k + 4], d[k + 5]]; k += 6; } else if (what === 3) { at = [d[k + 2], d[k + 3]]; k += 4; } else if (what === 4) { line(at, from); at = from; } else return; }
      }
    });
    const long = (l: Line) => Math.hypot(l[2] - l[0], l[3] - l[1]);
    return { sheet: { page: n, pages: doc.numPages, width: unit.width, height: unit.height, dots, paper: true, words, lines: lines.length > LINES ? lines.sort((a, b) => long(b) - long(a)).slice(0, LINES) : lines }, png: await canvas.encode('png'), raster: grayOf(c.getImageData(0, 0, w, h).data, w, h) };
  } finally { await doc.loadingTask.destroy(); }
}

/** The sheet with the rooms drawn on it, for a program that cannot see the screen. */
export async function planPicture(file: PlanFile, rooms: { name: string; outline: [number, number][]; leave: [number, number][][] }[], part?: { x0: number; y0: number; x1: number; y1: number }): Promise<Buffer> {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas'), { sheet } = file, b = part ?? { x0: 0, y0: 0, x1: sheet.width, y1: sheet.height }, wide = b.x1 - b.x0, high = b.y1 - b.y0, by = 1600 / Math.max(wide, high), canvas = createCanvas(Math.round(wide * by), Math.round(high * by)), c = canvas.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.drawImage(await loadImage(file.png), b.x0 * sheet.dots, b.y0 * sheet.dots, wide * sheet.dots, high * sheet.dots, 0, 0, canvas.width, canvas.height);
  // A ruler in the units of the sheet along two sides, so that a place can be named.
  const step = [10, 20, 25, 50, 100, 200, 250, 500, 1000].find(s => wide / s <= 16) ?? 2000; c.fillStyle = '#0a5c8f'; c.font = '14px sans-serif';
  for (let x = Math.ceil(b.x0 / step) * step; x < b.x1; x += step) { c.fillRect((x - b.x0) * by, 0, 1, 10); c.fillText(String(x), (x - b.x0) * by + 3, 14); } for (let y = Math.ceil(b.y0 / step) * step; y < b.y1; y += step) { c.fillRect(0, (y - b.y0) * by, 10, 1); c.fillText(String(y), 3, (y - b.y0) * by + 15); }
  for (const r of rooms) {
    const path = (ring: [number, number][]) => { ring.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo']((x - b.x0) * by, (y - b.y0) * by)); c.closePath(); };
    c.beginPath(); path(r.outline); r.leave.forEach(path); c.fillStyle = 'rgba(214,84,38,0.2)'; c.fill('evenodd'); c.strokeStyle = '#d65426'; c.lineWidth = 3; c.stroke();
  }
  return canvas.encode('jpeg', 88);
}
