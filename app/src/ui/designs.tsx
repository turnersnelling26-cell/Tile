// The inlay project's designs with the user's ratings of them, and their pictures.
import { useEffect, useMemo, useState } from 'react';
import { bounds } from '../core/geometry.ts';
import { inlayOutline, placeInlay } from '../core/inlay.ts';
import { readDesigns, type InlayDesign } from '../core/inlayDesign.ts';
import { joinRatings, readAllRatings, readRatings, writeAllRatings, type AllRatings, type BatchRatings, type Rating } from '../core/ratings.ts';
import { newInlay } from '../core/starter.ts';
import { shared } from './shared.ts';
import { shapes } from './SurfaceView.tsx';

// Read when they are first asked for. A new batch folder shows up by itself.
const BATCHES = import.meta.glob<string>('../../../inlay/designs/batch-*/candidates.json', { query: '?raw', import: 'default' });
const RATINGS = import.meta.glob<string>('../../../inlay/designs/batch-*/ratings.json', { query: '?raw', import: 'default' });
export type Group = { name: string; overall: string; designs: { design: InlayDesign; rating: Rating | null; /** What the ratings file in the folder says. */ filed?: Rating }[] };

// Ratings given in the app are kept for all jobs together until they are saved as a file; they count before those in the folder.
const kept = shared<AllRatings>('ratings', 'tile-ratings', () => ({}), readAllRatings, writeAllRatings, joinRatings);
/** Fails when what is kept cannot be read. It is then left alone. */
export const storedRatings = kept.read;
export const storeRatings = (batch: string, change: (b: BatchRatings) => BatchRatings): Promise<AllRatings> => kept.change(now => ({ ...now, [batch]: change(now[batch] ?? { overall: '', ratings: {} }) }));

/** All batches, the newest first. */
export async function loadGroups(): Promise<Group[]> {
  const mine = await storedRatings().catch(() => ({} as AllRatings));
  const groups = await Promise.all(Object.entries(BATCHES).map(async ([path, load]): Promise<Group> => {
    const name = /batch-\d+/.exec(path)![0], file = RATINGS[path.replace('candidates', 'ratings')], given = file ? readRatings(await file()) : { overall: '', ratings: {} }, own = mine[name];
    return { name, overall: own?.overall || given.overall, designs: readDesigns(await load()).map(design => ({ design, rating: own?.ratings[design.id] ?? given.ratings[design.id] ?? null, filed: given.ratings[design.id] })) };
  }));
  return groups.sort((a, b) => b.name.localeCompare(a.name));
}

/** The pieces in the design's own colors. A large mural takes a few seconds to cut, so the page is shown first. */
export function DesignPicture({ design }: { design: InlayDesign }) {
  const [ready, setReady] = useState<InlayDesign | null>(null);
  useEffect(() => { const t = setTimeout(() => setReady(design), 30); return () => clearTimeout(t); }, [design]);
  const drawn = useMemo(() => {
    if (!ready) return null;
    const { layer, materials } = newInlay('preview', '', '', ready, [0, 0], [1e6, 1e6], [], ''), b = bounds([inlayOutline(layer)]);
    try { return { pieces: placeInlay(layer).pieces, b, color: new Map(layer.stones.map(s => [s.code, materials.find(m => m.id === s.material)!.color])) }; } catch { return null; }
  }, [ready]);
  if (ready !== design) return <p className="hint">Drawing {design.id}</p>;
  if (!drawn) return <p className="problem">This design cannot be cut at its own size.</p>;
  const { b, pieces, color } = drawn;
  return <svg className="design" role="img" aria-label={`Preview of ${design.id}`} viewBox={`${b.x0} ${-b.y1} ${b.x1 - b.x0} ${b.y1 - b.y0}`}>
    {[...color].map(([code, fill]) => <path key={code} fill={fill} fillRule="evenodd" d={shapes(pieces.filter(p => p.code === code).map(p => p.shape))} />)}</svg>;
}
