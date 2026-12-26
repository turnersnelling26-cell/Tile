// The pieces of an inlay in their veined stone, over the same pieces in plain color. Painted once on a canvas while the screen has nothing else to do, so that hundreds
// of pieces, each with its own part of the slab, cost no more to move and zoom than one picture.
import { useEffect, useState } from 'react';
import { bounds } from '../core/geometry.ts';
import { hasFace } from '../view/face.ts';
import { paintStones, slabPattern, type Slabs, type StonePiece } from '../view/stones.ts';
import { faceOf, whilePainting } from './Face.tsx';

const MOST = 2600; // pixels on the long side
// The slab of a large stone is larger too, and so needs more pixels to be as sharp.
type Made = { url: string; x: number; y: number; w: number; h: number };
async function paint(layer: string, pieces: StonePiece[], most: number, slab: number): Promise<Made | null> {
  const stones = [...new Set(pieces.map(p => p.material))], slabs: Slabs = new Map(), b = bounds(pieces.map(p => p.shape.outer)), w = b.x1 - b.x0, h = b.y1 - b.y0, k = Math.min(3, most / Math.max(w, h)), canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * k); canvas.height = Math.ceil(h * k);
  const g = canvas.getContext('2d'); if (!g) return null;
  for (const m of stones) {
    const face = await faceOf(m, Math.max(...m.size) > 450 ? slab : slab / 2); if (!face) { slabs.set(m.id, null); continue; }
    const image = new Image(); image.src = face.url; await image.decode();
    slabs.set(m.id, { pattern: slabPattern(g, image), world: face.world, px: image.width });
  }
  g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, -k, -b.x0 * k, b.y1 * k);
  paintStones(g, layer, pieces, slabs);
  const blob = await new Promise<Blob | null>(d => canvas.toBlob(d));
  return blob && { url: URL.createObjectURL(blob), x: b.x0, y: -b.y1, w: canvas.width / k, h: canvas.height / k };
}
/** For an SVG in millimetres with y down. Nothing while it is being made, or when every stone is plain. */
export function StoneFaces({ layer, pieces, most = MOST, slab = 1024 }: { layer: string; pieces: StonePiece[]; most?: number; slab?: number }) {
  const [made, setMade] = useState<{ of: StonePiece[]; picture: Made } | null>(null);
  useEffect(() => {
    if (!pieces.some(p => hasFace(p.material))) return;
    let here = true, url = '';
    whilePainting(paint(layer, pieces, most, slab)).then(p => { if (!p) return; if (!here) return URL.revokeObjectURL(p.url); url = p.url; setMade({ of: pieces, picture: p }); }, () => { /* the plain colors stay */ });
    return () => { here = false; if (url) URL.revokeObjectURL(url); };
  }, [layer, pieces, most, slab]);
  if (!made || made.of !== pieces) return null;
  const { url, x, y, w, h } = made.picture;
  return <image className="faces" href={url} x={x} y={y} width={w} height={h} preserveAspectRatio="none" pointerEvents="none" aria-hidden="true" />;
}
