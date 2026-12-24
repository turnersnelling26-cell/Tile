// Draws designs as PNG and SVG: flat stone colors, joints as dark grout lines, fragile pieces outlined in red.
// Usage: node tools/render.js designs/batch-006/candidates.json [--out folder] [--width 900] [--max 12] [ids...]
// The default folder is tools/out; width is in pixels, max is the longest piece in inches.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const { compose, MAT, SC, readDesigns } = require('./load.js');

const args = process.argv.slice(2), o = args.indexOf('--out');
const out = o < 0 ? path.join(__dirname, 'out') : path.resolve(args.splice(o, 2)[1]);
const number = (name, usual) => { const i = args.indexOf(name); return i < 0 ? usual : +args.splice(i, 2)[1]; };
const WIDTH = number('--width', 900), LONGEST = number('--max', 12);
const [file, ...ids] = args;
if (!file || !(WIDTH >= 50 && WIDTH <= 8000 && LONGEST > 0)) { console.error('Usage: node tools/render.js candidates.json [--out folder] [--width 900] [--max 12] [ids...]'); process.exit(2); }
const designs = readDesigns(file), missing = ids.filter(id => !designs.some(d => d.id === id));
if (missing.length) { console.error('Not in this file: ' + missing.join(', ')); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

const MARGIN = .5, SUB = 4; // pixels, inches, and samples per pixel each way
const GROUT = [0x33, 0x33, 0x33], RED = [0xee, 0, 0];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.length === 4 ? hex[(i + 1) / 2].repeat(2) : hex.slice(i, i + 2), 16));

/** Paints one shape (holes by the even-odd rule) into the sample grid. */
function fill(grid, w, h, rings, index) {
  let top = Infinity, bottom = -Infinity;
  for (const r of rings) for (const [, y] of r) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  for (let row = Math.max(0, Math.ceil(top - .5)); row <= Math.min(h - 1, Math.floor(bottom - .5)); row++) {
    const y = row + .5, xs = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [x0, y0] = r[j], [x1, y1] = r[i];
      if ((y0 <= y) !== (y1 <= y)) xs.push(x0 + (y - y0) * (x1 - x0) / (y1 - y0));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] - .5)), to = Math.min(w, Math.ceil(xs[k + 1] - .5));
      if (to > from) grid.fill(index, row * w + from, row * w + to);
    }
  }
}
/** The band covered by a line of this width along a closed outline, one quad per edge. */
const stroke = (ring, width) => ring.flatMap(([x1, y1], i) => {
  const [x0, y0] = ring[(i || ring.length) - 1], len = Math.hypot(x1 - x0, y1 - y0);
  if (!len) return [];
  const dx = (x1 - x0) / len * width / 2, dy = (y1 - y0) / len * width / 2;
  return [[[x0 - dx - dy, y0 - dy + dx], [x1 + dx - dy, y1 + dy + dx], [x1 + dx + dy, y1 + dy - dx], [x0 - dx + dy, y0 - dy - dx]]];
});
function png(w, h, pixels) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), b = Buffer.alloc(body.length + 8);
    b.writeUInt32BE(data.length, 0); body.copy(b, 4); b.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return b;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) pixels.copy(rows, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

for (const d of designs) {
  if (ids.length && !ids.includes(d.id)) continue;
  const start = Date.now(), { pieces, fixes } = compose(d, .25, LONGEST);
  const [W, H] = d.canvas.circle ? [2 * d.canvas.circle, 2 * d.canvas.circle] : d.canvas.rect;
  const w = WIDTH, scale = w / (W + 2 * MARGIN), h = Math.round((H + 2 * MARGIN) * scale);

  const d2 = ps => ps.map(p => 'M' + p.map(q => (q.X / SC).toFixed(2) + ',' + (q.Y / SC).toFixed(2)).join('L') + 'Z').join('');
  const color = p => (MAT[d.stones[p.s]] || { c: '#ff00ff' }).c;
  const box = `${-W / 2 - MARGIN} ${-H / 2 - MARGIN} ${W + 2 * MARGIN} ${H + 2 * MARGIN}`, [bx, by, bw, bh] = box.split(' ');
  fs.writeFileSync(path.join(out, d.id + '.svg'),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#333"/>` +
    pieces.map(p => `<path d="${d2(p.ps)}" fill="${color(p)}" fill-rule="evenodd"${p.fragile ? ' stroke="#e00" stroke-width=".08"' : ''}/>`).join('') + '</svg>');

  const palette = [GROUT, RED], index = new Map(), sw = w * SUB, sh = h * SUB, grid = new Uint8Array(sw * sh), s = scale * SUB;
  for (const p of pieces) {
    const c = color(p);
    if (!index.has(c)) { index.set(c, palette.length); palette.push(rgb(c)); }
    const rings = p.ps.map(r => r.map(q => [(q.X / SC + W / 2 + MARGIN) * s, (q.Y / SC + H / 2 + MARGIN) * s]));
    fill(grid, sw, sh, rings, index.get(c));
    if (p.fragile) for (const r of rings) for (const quad of stroke(r, .08 * s)) fill(grid, sw, sh, [quad], 1);
  }
  const pixels = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) { const c = palette[grid[(y * SUB + j) * sw + x * SUB + i]]; r += c[0]; g += c[1]; b += c[2]; }
    const at = (y * w + x) * 3, n = SUB * SUB;
    pixels[at] = r / n + .5; pixels[at + 1] = g / n + .5; pixels[at + 2] = b / n + .5;
  }
  fs.writeFileSync(path.join(out, d.id + '.png'), png(w, h, pixels));
  console.log(d.id.padEnd(26), pieces.length, 'pcs', Date.now() - start + 'ms', 'fragile', pieces.filter(p => p.fragile).length, 'seams', fixes.seams, 'merged', fixes.merged);
}
