// A sheet with every motif of core/motifs.ts, for looking at them: one tile, four in a field, and four turned. node tools/motif-sheet.ts <file.png> [rectangle|hexagon|long]
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { rect, type Ring } from '../src/core/geometry.ts';
import { MOTIFS, motifOn, turnsOf } from '../src/core/motifs.ts';

const [file = 'motifs.png', way = 'rectangle'] = process.argv.slice(2), hex = way === 'hexagon', long = way === 'long', kinds = Object.keys(MOTIFS), COLS = 5, CELL = 330, k = 0.42;
const colors = ['#e9e3d6', '#2f4f63', '#b8693f'], g = createCanvas(COLS * CELL, Math.ceil(kinds.length / COLS) * 240), x = g.getContext('2d');
x.fillStyle = '#fff'; x.fillRect(0, 0, g.width, g.height);
kinds.forEach((kind, i) => {
  const ox = i % COLS * CELL + 10, oy = Math.floor(i / COLS) * 240 + 24, size: [number, number] = hex ? [200, 200] : long ? [300, 100] : [200, 200], m = { shape: hex ? 'hexagon' as const : 'rectangle' as const, size, motif: { kind, colors } }, turns = turnsOf(m);
  x.fillStyle = '#222'; x.font = '15px sans-serif'; x.fillText(kind, ox, oy - 8);
  const one = (px: number, py: number, turn: number) => {
    const R = 100 / Math.cos(Math.PI / 6), whole: Ring = hex ? [30, 90, 150, 210, 270, 330].map(a => [px + R * Math.cos(a * Math.PI / 180), py + R * Math.sin(a * Math.PI / 180)]) : rect(px, py, ...size);
    const fill = (r: Ring[], c: string) => { x.beginPath(); for (const q of r) { q.forEach(([a, b], n) => n ? x.lineTo(ox + a * k, oy + 200 - b * k) : x.moveTo(ox + a * k, oy + 200 - b * k)); x.closePath(); } x.fillStyle = c; x.fill('evenodd'); };
    fill([whole], colors[0]); for (const { color, shape } of motifOn(m, { whole, shape: { outer: whole, holes: [] }, cut: false, turn })!) fill([shape.outer, ...shape.holes], color);
  };
  const w = hex ? 203 : size[0] + 3, h = hex ? 176 : size[1] + 3, n = long ? 2 : 3, rows = long ? 4 : hex ? 2 : 2;
  for (let r = 0; r < rows; r++) for (let q = 0; q < n; q++) one(q * w + (hex ? 100 + (r % 2 ? w / 2 : 0) : 0), r * h + (hex ? 110 : 0), turns[(q + (r % 2 ? 2 * r + 1 - q : 0) + (r % 2 ? q : 0)) % turns.length] * (q || r ? 1 : 0));
});
writeFileSync(file, g.toBuffer('image/png'));
