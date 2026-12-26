// What is painted or printed on the tile of one layer, in the flat drawing.
import { memo, useEffect, useMemo, useState } from 'react';
import type { Artwork, Job } from '../core/job.ts';
import { drawn, printsOn } from '../core/prints.ts';
import { hasStone, stonePicture } from '../view/stoneFile.ts';
import { asFired } from '../view/fired.ts';
import { whilePainting } from './Face.tsx';
import { useFired } from './FiredNote.tsx';

const urls = new WeakMap<Artwork, string>();
/** The picture as a file of this window: its text can be many megabytes, which a drawing should not carry about. */
export function artFile(a: Artwork): string {
  const had = urls.get(a); if (had) return had;
  const url = URL.createObjectURL(a.kind === 'svg' ? new Blob([a.data], { type: 'image/svg+xml' }) : new Blob([Uint8Array.from(atob(a.data.slice(a.data.indexOf(',') + 1)), c => c.charCodeAt(0))], { type: a.data.slice(5, a.data.indexOf(';')) }));
  urls.set(a, url); return url;
}
const painted = new WeakMap<Artwork, string>();
/** Printed stone is first shown in plain colors, and with its veins once they are painted. */
function useStone(job: Job, layer: string): number {
  const [n, turn] = useState(0);
  useEffect(() => { let on = true; for (const p of printsOn(job, layer)) { const a = job.artworks!.find(a => a.id === p.art)!; if (hasStone(a) && !painted.has(a)) void whilePainting(stonePicture(a).then(b => { if (!b) return; painted.set(a, URL.createObjectURL(new Blob([b as BlobPart], { type: 'image/jpeg' }))); if (on) turn(n => n + 1); })); } return () => { on = false; }; }, [job.prints, job.artworks, layer]);
  return n;
}
/** The words are ours (core/prints.ts); the picture in them is only shown, and nothing in it runs. */
export const PrintedTile = memo(function PrintedTile({ job, layer }: { job: Job; layer: string }) {
  const n = useStone(job, layer), fired = useFired(job), __html = useMemo(() => { try { return drawn(asFired(job), layer, 'on', a => painted.get(a) ?? artFile(a)); } catch { return ''; } }, [job.prints, job.artworks, job.layers, job.surfaces, job.materials, layer, n, fired]);
  return __html ? <g className="printed" pointerEvents="none" dangerouslySetInnerHTML={{ __html }} /> : null;
});
