import { useEffect, useRef } from 'react';
import { bounds } from '../core/geometry.ts';
import type { Material } from '../core/job.ts';
import { faceRing } from '../core/tileShape.ts';
import { slabOf, type Skin } from '../view/slab.ts';

const LONG = 260;
/** One tile's face, lit low from the upper left so relief shows. The live view and pictures light it properly. */
export function FacePreview({ m }: { m: Material }) {
  const canvas = useRef<HTMLCanvasElement>(null), scale = Math.max(...m.size) / LONG;
  const ring = m.shape === 'rectangle' || m.shape === 'none' ? null : faceRing(m), b = ring && bounds([ring]), wide = Math.max(1, Math.round((b ? b.x1 - b.x0 : m.size[0]) / scale)), high = Math.max(1, Math.round((b ? b.y1 - b.y0 : m.size[1]) / scale));
  const look = JSON.stringify([m.id, m.color, m.shape, m.size, m.point, m.finish, m.veins, m.relief]);
  useEffect(() => {
    const slab = slabOf(m, 512), out = new ImageData(wide, high), flat = [1, 3, 5].map(i => parseInt(m.color.slice(i, i + 2), 16));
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
    canvas.current!.getContext('2d')!.putImageData(out, 0, 0);
  }, [look]);
  return <canvas ref={canvas} className="face" width={wide} height={high} role="img" aria-label="One tile"
    style={ring && b ? { clipPath: `polygon(${ring.map(([x, y]) => `${((x - b.x0) / (b.x1 - b.x0) * 100).toFixed(2)}% ${((b.y1 - y) / (b.y1 - b.y0) * 100).toFixed(2)}%`).join(', ')})` } : undefined} />;
}
