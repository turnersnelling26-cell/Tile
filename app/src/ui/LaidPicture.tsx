// A small picture of tile laid in its pattern and grout, made by the same rules as the drawing, so what a picture shows is what will be laid.
import { memo, useMemo } from 'react';
import type { FieldLayer, Job, Material } from '../core/job.ts';
import { layoutSurface, type Piece } from '../core/layout.ts';
import { newSurface } from '../core/starter.ts';
import { faceArea } from '../core/tileShape.ts';
import { FacedPieces } from './Face.tsx';
import { shapes } from './SurfaceView.tsx';

const WIDE = 160, HIGH = 100;
/** mm across the picture: about 14 tiles, but large tile is let look larger than small. */
export const across = (m: Material) => Math.max(Math.max(...m.size) * 1.25, 900 * (Math.sqrt(14 * faceArea(m) * WIDE / HIGH) / 900) ** 0.72);
/** No two tiles of a batch are quite alike; a hair of it keeps the picture from looking printed. */
const TONES = [0, 0.03, -0.035, 0.012];
const toned = (hex: string, by: number) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 + by)))).toString(16).padStart(2, '0')).join('');

type LaidPieces = { w: number; h: number; paths: { fill: string; d: string }[]; pieces: Piece[] };
/** `job.materials` holds everything the layer names. `wide`: millimetres to show, instead of what suits a small card; the picture is then `tall` times as high, two thirds unless said. */
export function laidPaths(job: Job, layer: FieldLayer, wide?: number, tall = 2 / 3): LaidPieces | null {
  const main = job.materials.find(m => m.id === layer.material);
  if (!main) return null;
  const w = wide ?? across(main), h = wide ? w * tall : w * HIGH / WIDE, s = newSurface('picture', '', 'wall', w, h);
  try {
    const laid = layoutSurface({ ...job, surfaces: [s], layers: [{ ...layer, surface: s.id, region: null, trim: null, origin: [w * 0.04, h * 0.05], edgeJoint: 0, swaps: [], turns: undefined }] }, s.id).layers[0].pieces, by = new Map<string, string[]>();
    laid.forEach((p, i) => { const fill = toned(p.material.color, TONES[(i * 7 + (i >> 2)) % 4]), d = shapes([p.shape]); if (!by.has(fill)) by.set(fill, []); by.get(fill)!.push(d); });
    return { w, h, paths: [...by].map(([fill, d]) => ({ fill, d: d.join('') })), pieces: laid };
  } catch { return null; }
}

/** Joints are drawn at least a pixel wide, or a small picture would show none. */
export const LaidPicture = memo(function LaidPicture({ job, layer }: { job: Job; layer: FieldLayer }) {
  const laid = useMemo(() => laidPaths(job, layer), [job.materials, layer]), grout = job.materials.find(m => m.id === layer.grout)?.color ?? '#cfcfcb';
  if (!laid) return <span className="laid" />;
  return <Laid {...laid} grout={grout} />;
});
export function Laid({ w, h, paths, pieces, grout, detail = 256 }: LaidPieces & { grout: string; /** Pixels of a face. */ detail?: number }) {
  return <svg className="laid" viewBox={`0 ${-h} ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="0" y={-h} width={w} height={h} fill={grout} />
    {paths.map(p => <path key={p.fill} d={p.d} fill={p.fill} fillRule="evenodd" stroke={grout} />)}
    {[...Map.groupBy(pieces, p => p.material)].map(([m, own]) => <FacedPieces key={m.id} m={m} pieces={own} px={w / WIDE} detail={detail} draw={all => shapes(all.map(p => p.shape))} />)}
    {paths.map(p => <path key={`joint ${p.fill}`} d={p.d} fill="none" stroke={grout} />)}</svg>;
}
