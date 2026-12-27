// A sheet of every arrangement by name (WAYS of core/compose.ts) with every patterned tile that can be turned, to judge by eye which goes with which (SUITS in core/motifs.ts):
// node tools/turn-sheet.ts <file.png> [square|hexagon|long|third] [kind,kind ...]
import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { WAYS } from '../src/core/compose.ts';
import { rect, type Ring } from '../src/core/geometry.ts';
import { MOTIFS, motifOn, turnsOf } from '../src/core/motifs.ts';
import type { Material } from '../src/core/job.ts';

const [file = 'turns.png', form = 'square', only] = process.argv.slice(2), hex = form === 'hexagon', size: [number, number] = form === 'long' ? [200, 100] : form === 'third' ? [300, 100] : [100, 100], shape = hex ? 'hexagon' as const : 'rectangle' as const, type = hex ? 'hexagon' : 'grid';
const kinds = Object.keys(MOTIFS).filter(k => only ? only.split(',').includes(k) : MOTIFS[k as keyof typeof MOTIFS].ways(hex) > 1), ways = Object.keys(WAYS).filter(k => k !== 'one-way' && WAYS[k].step({ c: 0, r: 0, n: turnsOf({ shape, size }).length, key: '', seed: 0, m: { shape, size, motif: { kind: 'half', colors: [] } } as unknown as Material, type }) !== null);
const COL = 176, ROW = 190, k = 160 / 800, colors = ['#e9e3d6', '#2f4f63', '#b8693f'], g = createCanvas(90 + ways.length * COL, 24 + kinds.length * ROW), x = g.getContext('2d');
x.fillStyle = '#fff'; x.fillRect(0, 0, g.width, g.height); x.fillStyle = '#222'; x.font = '15px sans-serif'; ways.forEach((w, i) => x.fillText(w, 90 + i * COL, 16));
kinds.forEach((kind, j) => {
  x.fillStyle = '#222'; x.fillText(kind, 4, 24 + j * ROW + 80);
  ways.forEach((way, i) => {
    const m = { id: 'm', shape, size, motif: { kind, colors } } as unknown as Material, turns = turnsOf(m), ox = 90 + i * COL, oy = 24 + j * ROW + 164, R = 50 / Math.cos(Math.PI / 6); x.save(); x.beginPath(); x.rect(ox, oy - 160, 160, 160); x.clip(); x.fillStyle = '#999'; x.fillRect(ox, oy - 160, 160, 160);
    // Like patterns.ts: every other row of hexagons half a tile to the right, corners up.
    const [sx, sy] = hex ? [102, 102 * Math.sqrt(3) / 2] : [size[0] + 2, size[1] + 2];
    for (let r = 0; r * sy < 900; r++) for (let c = -1; c * sx < 900; c++) {
      const px = c * sx + (hex && r % 2 ? sx / 2 : 0), py = r * sy, step = WAYS[way].step({ c, r, n: turns.length, key: `${c}:${r}`, seed: 0, m, type })!, whole: Ring = hex ? [30, 90, 150, 210, 270, 330].map(a => [px + R * Math.cos(a * Math.PI / 180), py + R * Math.sin(a * Math.PI / 180)]) : rect(px, py, ...size);
      const fill = (rs: Ring[], q: string) => { x.beginPath(); for (const s of rs) { s.forEach(([a, b], n) => n ? x.lineTo(ox + a * k, oy - b * k) : x.moveTo(ox + a * k, oy - b * k)); x.closePath(); } x.fillStyle = q; x.fill('evenodd'); };
      fill([whole], colors[0]); for (const p of motifOn(m, { whole, shape: { outer: whole, holes: [] }, cut: false, turn: turns[step] })!) fill([p.shape.outer, ...p.shape.holes], p.color);
    }
    x.restore();
  });
});
writeFileSync(file, g.toBuffer('image/png'));
