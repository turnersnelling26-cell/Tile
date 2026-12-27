// Tile with its markings and relief in flat pictures: the drawing, the catalog and the trays. The faces are worked out beside the
// screen (`faceWorker.ts`), one at a time, so a picture is first plain and then gets its face.
import { useEffect, useId, useMemo, useState } from 'react';
import { isShaped, type FieldLayer, type Material } from '../core/job.ts';
import { motifFills } from '../core/motifs.ts';
import { facePart, slabMatrix } from '../core/panels.ts';
import { coatOf, CUTS, cutOf, hasFace, litSlab } from '../view/face.ts';
import type { FaceAnswer, FaceAsk } from './faceWorker.ts';
import { pieceFacets, shadeOf } from '../view/shaped.ts';
import { glazeStep, isGlaze, randoms, type Faced } from '../view/slab.ts';
import type { Piece } from '../core/layout.ts';
import type { Ring } from '../core/geometry.ts';

type Face = { url: string; world: number };
const kept = new Map<string, Face>(), waiting = new Map<string, { m: Faced; px: number; tell: Set<(f: Face) => void> }>(), MOST = 400;
let working = false; const idle = new Set<() => void>();
/** Done when no face is being made, for whoever takes a picture of the page. */
export const facesDone = (): Promise<void> => new Promise(d => { if (!working && !waiting.size && !painting) d(); else idle.add(d); });
let painting = 0; const settled = () => { if (working || waiting.size || painting) return; idle.forEach(f => f()); idle.clear(); };
/** Counts something that is painted from faces among them until it is done. */
export async function whilePainting<T>(p: Promise<T>): Promise<T> { painting++; try { return await p; } finally { painting--; setTimeout(settled, 60); /* the picture has to reach the page first */ } }
const soon = (f: () => void) => 'requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 20);
let worker: Worker | null | undefined; // null where there can be none: the screen then does it itself, between other things
function beside(ask: FaceAsk): Promise<FaceAnswer | null> {
  if (worker === null) return Promise.resolve(null);
  return new Promise(done => {
    try {
      const w = worker ??= new Worker(new URL('./faceWorker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<FaceAnswer>) => done(e.data); w.onerror = () => { w.terminate(); worker = null; done(null); }; w.postMessage(ask);
    } catch { worker = null; done(null); }
  });
}
async function onScreen(m: Faced, px: number): Promise<{ blob: Blob | null; world: number }> {
  const s = litSlab(m, px), canvas = document.createElement('canvas'); canvas.width = canvas.height = s.px;
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.px, s.px), 0, 0);
  return { blob: await new Promise<Blob | null>(d => canvas.toBlob(d)), world: s.world };
}
async function work(): Promise<void> {
  const next = waiting.entries().next().value;
  if (!next) { working = false; settled(); return; }
  const [key, { m, px, tell }] = next, { blob, world } = await beside({ key, m, px }) ?? await onScreen(m, px);
  waiting.delete(key);
  if (blob) { const face = { url: URL.createObjectURL(blob), world }; kept.set(key, face); tell.forEach(f => f(face)); }
  if (kept.size > MOST) { const [old, f] = kept.entries().next().value!; kept.delete(old); URL.revokeObjectURL(f.url); }
  soon(() => void work());
}
const keyOf = (m: Faced, px: number) => JSON.stringify([px, m.id, m.color, m.size, m.finish, m.veins, m.relief, m.marks, m.bumps]);
/** The same for whoever can wait for it; null for a tile of one plain color. */
export const faceOf = (m: Material, px: number): Promise<Face | null> => new Promise(done => {
  const key = keyOf(m, px); if (!hasFace(m)) return done(null); if (kept.has(key)) return done(kept.get(key)!);
  (waiting.get(key) ?? waiting.set(key, { m, px, tell: new Set() }).get(key)!).tell.add(done);
  if (!working) { working = true; soon(() => void work()); }
});
/** The face of a tile as a picture that repeats without a seam, or null while it is not there or the tile has one plain color. */
export function useFace(m: Faced | null, px: number): Face | null {
  const key = m && hasFace(m) ? keyOf(m, px) : '', [made, setMade] = useState<{ key: string; face: Face } | null>(null), here = kept.get(key) ?? null;
  useEffect(() => {
    if (!key || kept.has(key)) return;
    const tell = (face: Face) => setMade({ key, face }), job = waiting.get(key) ?? waiting.set(key, { m: m!, px, tell: new Set() }).get(key)!; job.tell.add(tell);
    if (!working) { working = true; soon(() => void work()); }
    return () => { job.tell.delete(tell); if (!job.tell.size && waiting.size > 1) waiting.delete(key); }; // a card that was scrolled away is not worked out for nobody
  }, [key]);
  return here ?? (made?.key === key ? made.face : null);
}
/** Where on the slab each cut lies, in millimetres: the same for everyone. */
const PLACES = Array.from({ length: CUTS }, (_, i) => { const r = randoms(i + 11); return [r() * 1000, r() * 1000]; });

/** Fills for an SVG in millimetres with y down, one for each place on the slab. `k` is how many units of the picture a millimetre takes. */
export function FaceFills({ id, face, turns, k = 1 }: { id: string; face: Face; turns: number[]; k?: number }) {
  const size = face.world * k;
  return <defs>{turns.flatMap(t => PLACES.map(([x, y], i) => <pattern key={`${t}/${i}`} id={`${id}-${i}-${t}`} patternUnits="userSpaceOnUse" width={size} height={size} patternTransform={`rotate(${-t}) translate(${x * k} ${y * k})`}><image href={face.url} width={size} height={size} preserveAspectRatio="none" /></pattern>))}</defs>;
}
/** Lighter and darker pieces, as far apart as the tile varies. */
const TONES = [0, 0.8, -0.8, 0.35, -0.4];

const outline = (rings: Ring[]): string => rings.map(r => `M${r.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L')}Z`).join('');
/** Light and shade of faces with a true depth, facet by facet, over whatever they are filled with. Points with y up, drawn with y down. */
export function ReliefShade({ m, pieces, px }: { m: Pick<Material, 'bumps' | 'relief' | 'thickness'>; pieces: Pick<Piece, 'tile' | 'whole' | 'shape' | 'turn'>[]; px: number }) {
  const shaped = isShaped(m) && m.relief.spacing / px > 1.5, paths = useMemo(() => {
    const by = new Map<number, string[]>(); if (!shaped) return by;
    for (const p of pieces) for (const { ring, holes, facet } of pieceFacets(m, p.whole, p.shape, p.tile, p.turn)) { const s = shadeOf(facet, ring); if (s) (by.get(s) ?? by.set(s, []).get(s)!).push(outline([ring, ...holes])); }
    return by;
  }, [shaped, m, pieces]), edges = useMemo(() => shaped && m.bumps === 'ledger' ? pieces.flatMap(p => pieceFacets(m, p.whole, p.shape, p.tile, p.turn).map(({ ring, holes }) => outline([ring, ...holes]))).join('') : '', [shaped, m, pieces]);
  return <>{[...paths].map(([s, d]) => <path key={s} d={d.join('')} fill={s > 0 ? '#fff' : '#000'} opacity={Math.abs(s) * (s > 0 ? 0.75 : 0.6)} stroke="none" fillRule="evenodd" shapeRendering="crispEdges" />)}{edges && <path d={edges} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={Math.max(px, m.relief.height * 0.12)} />}</>;
}

/** The pattern on the face of a tile, over pieces that are filled already. Points with y up, drawn with y down. */
export function MotifFills({ m, pieces }: { m: Pick<Material, 'shape' | 'motif'>; pieces: Pick<Piece, 'whole' | 'shape' | 'cut' | 'turn'>[] }) {
  const fills = useMemo(() => motifFills(m, pieces)?.map(([color, all]) => [color, all.map(p => outline([p.outer, ...p.holes])).join('')] as const), [m.shape, m.motif, pieces]);
  return fills ? <g className="motif" pointerEvents="none" aria-hidden="true">{fills.map(([color, d]) => <path key={color} d={d} fill={color} fillRule="evenodd" stroke="none" />)}</g> : null;
}
/** The pieces of one material of a drawing with their faces, laid over the same pieces in plain color. Nothing for a plain tile, or while tiles are too small on screen to show it. */
export function FacedPieces({ m, pieces, px, draw, layer, detail = 512 }: { m: Material; pieces: Piece[]; /** Of large panels whose veins meet: each then shows its own place on the slab. */ layer?: FieldLayer; /** Millimetres to a pixel of the screen. */ px: number; draw: (pieces: Piece[]) => string; detail?: number }) {
  const small = Math.max(...m.size) / px < 9, face = useFace(small ? null : m, detail), id = useId();
  if (m.motif) return <MotifFills m={m} pieces={pieces} />;
  if (!face || small) return null;
  if (layer && pieces[0] && facePart(layer, m, pieces[0].whole)) {
    const panels = [...Map.groupBy(pieces, p => p.tile).values()];
    return <g className="faces" pointerEvents="none" aria-hidden="true"><defs>{panels.map(([p], i) => <pattern key={p.tile} id={`${id}-panel-${i}`} patternUnits="userSpaceOnUse" width={face.world} height={face.world} patternTransform={`matrix(${slabMatrix(facePart(layer, m, p.whole)!).map(n => +n.toFixed(6)).join(' ')})`}><image href={face.url} width={face.world} height={face.world} preserveAspectRatio="none" /></pattern>)}</defs>
      {panels.map((own, i) => <path key={own[0].tile} data-panel-face={i} d={draw(own)} fill={`url(#${id}-panel-${i})`} fillRule="evenodd" />)}</g>;
  }
  const groups = Map.groupBy(pieces, p => { const { cut, turn } = cutOf(m, p.tile, p.whole); return `${cut}-${turn}`; }), turns = [...new Set([...groups.keys()].map(k => +k.split('-')[1]))], glaze = isGlaze(m);
  return <g className="faces" pointerEvents="none" aria-hidden="true"><FaceFills id={id} face={face} turns={turns} />{[...groups].map(([key, own]) => {
    const d = draw(own), tone = glaze ? 0 : TONES[+key.split('-')[0]] * m.variation / 100;
    return <g key={key}><path d={d} fill={`url(#${id}-${key})`} fillRule="evenodd" />{Math.abs(tone) > 0.004 && <path d={d} fill={tone > 0 ? '#fff' : '#000'} opacity={Math.abs(tone)} fillRule="evenodd" />}</g>;
  })}{glaze && [...Map.groupBy(pieces, p => glazeStep(p.tile))].map(([step, own]) => <path key={`coat ${step}`} d={draw(own)} {...coatOf(m, step)} fillRule="evenodd" />)}<ReliefShade m={m} pieces={pieces} px={px} /></g>;
}
