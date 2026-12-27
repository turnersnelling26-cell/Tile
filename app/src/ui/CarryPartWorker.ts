// Works out the rest of a room beside the screen (CarryPart.tsx), one way after the other, each with its small picture.
import type { Job, Surface } from '../core/job.ts';
import { bounds } from '../core/geometry.ts';
import type { Catalog } from '../core/products.ts';
import { CARRIES, carry, leadOf, PLACE_WORDS, type Carry } from '../core/roomIdea.ts';
import { shortName } from '../core/wear.ts';
import { foldedSvg } from './ComposeWallPicture.ts';

export type Ask = { n: number; job: Job; /** Sent when it is new. */ catalog?: Catalog; surfaces: string[] };
export type Way = { way: Carry; svg: string; job: Job; /** Each place and the tile it gets, as one reads it. */ lays: [string, string][]; notes: string[] };
export type Answer = { n: number } & (Way | { way: Carry | null; failed: string });

let catalog: Catalog | null = null, newest = 0;
self.onmessage = async (e: MessageEvent<Ask>) => {
  const { n, job, surfaces } = e.data; newest = n; if (e.data.catalog) catalog = e.data.catalog;
  try {
    const lead = leadOf(job, surfaces), wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, wall = job.surfaces.filter(s => s.type === 'wall' && surfaces.includes(s.id)).sort((a, b) => wide(b) - wide(a))[0].id;
    for (const way of Object.keys(CARRIES) as Carry[]) {
      await new Promise(r => setTimeout(r)); if (newest !== n) return;
      try {
        // The other walls stay: whoever composed by hand chose which belong to the picture.
        const made = carry(job, catalog!, way, lead, ['walls']);
        self.postMessage({ n, way, svg: foldedSvg(made.job, wall, made.places.filter(p => p.place === 'pan' || p.place === 'curb').flatMap(p => p.surfaces)), job: made.job, lays: made.places.map((p): [string, string] => [p.place === 'curb' && !p.surfaces.some(id => /bench|seat/.test(id)) ? 'Curb' : PLACE_WORDS[p.place], p.tile ? `${p.tile.maker ? `${p.tile.maker} ` : ''}${shortName(p.tile)}` : 'the picture of the wall runs on']), notes: made.notes } satisfies Answer);
      } catch (x) { self.postMessage({ n, way, failed: (x as Error).message } satisfies Answer); }
    }
  } catch (x) { self.postMessage({ n, way: null, failed: (x as Error).message } satisfies Answer); }
};
