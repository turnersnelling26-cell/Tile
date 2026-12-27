import { useEffect, useRef } from 'react';
import { bounds, type Ring } from '../core/geometry.ts';
import { isShaped, type Material } from '../core/job.ts';
import { motifFills } from '../core/motifs.ts';
import { faceRing } from '../core/tileShape.ts';
import { facetsOf, shadeOf } from '../view/shaped.ts';
import { hasDirection, slabOf, type Skin } from '../view/slab.ts';

const LONG = 260;
/** One tile's face, lit low from the upper left so relief shows. The live view and pictures light it properly. */
export function FacePreview({ m }: { m: Material }) {
  const canvas = useRef<HTMLCanvasElement>(null), scale = Math.max(...m.size) / LONG;
  const ring = m.shape === 'rectangle' || m.shape === 'none' ? null : faceRing(m), b = ring && bounds([ring]), wide = Math.max(1, Math.round((b ? b.x1 - b.x0 : m.size[0]) / scale)), high = Math.max(1, Math.round((b ? b.y1 - b.y0 : m.size[1]) / scale));
  const look = JSON.stringify([m.id, m.color, m.shape, m.size, m.point, m.finish, m.veins, m.relief, m.marks, m.bumps, m.motif]);
  useEffect(() => {
    const slab = slabOf(m, hasDirection(m) ? 1024 : 512), out = new ImageData(wide, high), flat = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16));
    // The average of the pixels a dot of the preview covers.
    const read = ({ px, world, data }: Skin, x: number, y: number) => {
      const per = scale * px / world, n = Math.max(1, Math.round(per)), sum = [0, 0, 0];
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const i = 4 * (Math.floor((high - 1 - y) * per + b) % px * px + Math.floor(x * per + a) % px);
        for (let c = 0; c < 3; c++) sum[c] += data[i + c];
      }
      return sum.map(v => v / n / n);
    };
    for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
      const color = slab.color ? read(slab.color, x, y) : flat;
      let light = 1;
      if (slab.relief) {
        const [r, g] = read(slab.relief, x, y), k = slab.relief.steepest / 127.5;
        light += Math.max(-0.7, Math.min(0.7, 1.5 * ((g - 127.5) - (r - 127.5)) * k));
      }
      out.data.set([color[0] * light, color[1] * light, color[2] * light, 255], 4 * (y * wide + x));
    }
    const ctx = canvas.current!.getContext('2d')!; ctx.putImageData(out, 0, 0);
    if (m.motif) { const whole = ring ?? [[0, 0], [m.size[0], 0], m.size, [0, m.size[1]]] as Ring, x0 = b?.x0 ?? 0, y0 = b?.y0 ?? 0; for (const [color, on] of motifFills(m, [{ whole, shape: { outer: whole, holes: [] }, cut: false }]) ?? []) { ctx.fillStyle = color; ctx.beginPath(); for (const p of on) for (const r of [p.outer, ...p.holes]) { r.forEach(([x, y], i) => i ? ctx.lineTo((x - x0) / scale, high - (y - y0) / scale) : ctx.moveTo((x - x0) / scale, high - (y - y0) / scale)); ctx.closePath(); } ctx.fill('evenodd'); } }
    if (isShaped(m)) { // a face with true depth, facet by facet
      const x0 = b?.x0 ?? 0, y0 = b?.y0 ?? 0, whole = ring ?? [[0, 0], [m.size[0], 0], m.size, [0, m.size[1]]] as Ring;
      for (const f of facetsOf(m, whole, m.id)) { const s = shadeOf(f, f.ring); ctx.fillStyle = `rgba(${s > 0 ? '255,255,255' : '0,0,0'},${Math.abs(s) * (s > 0 ? 0.75 : 0.6)})`; ctx.beginPath(); f.ring.forEach(([x, y]) => ctx.lineTo((x - x0) / scale, high - (y - y0) / scale)); ctx.closePath(); ctx.fill(); if (f.steps) { ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke(); } }
    }
  }, [look]);
  return <canvas ref={canvas} className="face" width={wide} height={high} role="img" aria-label="One tile"
    style={ring && b ? { clipPath: `polygon(${ring.map(([x, y]) => `${((x - b.x0) / (b.x1 - b.x0) * 100).toFixed(2)}% ${((b.y1 - y) / (b.y1 - b.y0) * 100).toFixed(2)}%`).join(', ')})` } : undefined} />;
}
