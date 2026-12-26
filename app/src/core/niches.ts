// Ready-made niches: foam boxes with a flange that are bought instead of built. Which sizes there are comes from the catalog; how each maker wants its niche
// fixed and sealed stands here, with the page it was read on.
import { lengthMm, type Item, type Product } from './catalog.ts';
import { area, bounds, intersect, poly, rect, subtract } from './geometry.ts';
import type { Recess } from './build.ts';
import type { Job, Opening, Surface } from './job.ts';
import type { Catalog } from './products.ts';
import { inches, tidy } from './units.ts';

export type Ready = NonNullable<Opening['ready']>;
type Rule = {
  /** How far the flange goes past the opening at each side, and above and below, in inches. */ flange: (item: string) => [side: number, end: number];
  /** Fixing it to the framing. */ fix: string; /** Sealing it to the wall: where that is a board waterproof by itself, and under a membrane. */ board: string; membrane: string;
  /** What it is glued or sealed with, and how many inches of bead one tube makes; 0: one tube for each. */ sealant?: { product: string; item?: string; inches: number; why: string };
  /** What comes in its box, or has to be bought and is not counted. */ note: string; source: string;
};
/** Inside depth of all of them: 3 1/2 in, on the pages named here. */
export const READY_DEPTH = inches(3.5);
/** Read on 2026-12-25. */
export const READY_NICHES: Record<string, Rule> = {
  'schluter-kerdi-board-sn': {
    flange: () => [2, 2], fix: 'Trace round its flange, cut the board out there, and screw the flange to the studs: every corner, and at most 12 in apart.',
    board: 'Screws with washers go along the seam between board and niche. Seal the seam with the KERDI-BAND frame from its box, 2 in over it in all directions.', membrane: 'Screws without washers, about 1/4 in from its edge. KERDI on the wall runs over the flange and is cut at the opening.',
    note: 'Screws, washers and the KERDI-BAND frame come with it.', source: 'Schluter Shower System Installation Handbook, 04/2026, page 23',
  },
  'laticrete-hydro-ban-niche': {
    flange: item => item === '9315-0808-S' ? [1.25, 1.25] : item === '9314-1220-M' ? [1.75, 1.625] : [1.75, 1.75], fix: 'Put cross pieces between the studs to carry it, glue its flange to the framing with HYDRO BAN Adhesive & Sealant, and bring the 1/2 in board flush up to the flange.',
    board: 'Coat the joint between niche and board with HYDRO BAN; wider than 1/8 in it takes the fabric too.', membrane: 'Coat the joint between niche and board with HYDRO BAN; wider than 1/8 in it takes the fabric too.',
    sealant: { product: 'laticrete-hydro-ban-adhesive-sealant', inches: 300, why: 'Glues the flange to the framing. One tube makes 25 ft of 1/4 x 1/4 in bead.' }, note: 'Its opening measures 1/4 to 1/2 in more than its name says.', source: 'LATICRETE data sheet DS-33-0925, page 2, and its dimensioned drawings',
  },
  'wedi-niche': {
    flange: () => [2, 2], fix: 'Cut the board out for its flange and screw that to the middle of studs 16 in apart: every corner, and every 12 in at the sides.',
    board: 'Set wedi Joint Sealant all along the joint between wall and niche.', membrane: 'Set wedi Joint Sealant all along the joint between wall and niche. Ask the maker of the membrane how it joins.',
    sealant: { product: 'wedi-joint-sealant', item: 'US5000013', inches: 0, why: 'wedi asks for one more tube for a niche.' }, note: 'wedi screws and washers are not counted: 6 to 10 for one niche.', source: 'wedi Technical Handbook, September 2024, pages 17 and 107',
  },
};
/** Size of the hole in the board: the outside of the flange. */
export const flangeSize = (r: Ready): [number, number] => [r.size[0] + 2 * r.flange[0], r.size[1] + 2 * r.flange[1]];
export type ReadyChoice = { p: Product; i: Item; ready: Ready; /** A shelf comes with it. */ shelf: boolean };
/** Every ready niche with one plain opening whose size is known, by maker and from small to large. */
export function readyChoices(c: Catalog): ReadyChoice[] {
  return c.products.filter(p => p.kind === 'niche' && READY_NICHES[p.id]).flatMap(p => p.items.filter(i => i.sku && i.size?.[1] && !/peaked/.test(i.name)).map((i): ReadyChoice => {
    const [high, wide] = i.size!.map(x => tidy(lengthMm(x!)));
    return { p, i, ready: { product: p.id, item: i.sku!, size: [wide, high], flange: READY_NICHES[p.id].flange(i.sku!).map(inches) as [number, number] }, shelf: /shel(f|ves)/.test(i.name) };
  })).sort((a, b) => a.p.maker.localeCompare(b.p.maker) || a.ready.size[0] * a.ready.size[1] - b.ready.size[0] * b.ready.size[1]);
}
export type InWall = { wall: Job['surfaces'][number]; opening: Opening; ready: Ready };
/** The ready niches of a job, where they are. */
export const readyIn = (job: Job): InWall[] => job.surfaces.flatMap(wall => wall.openings.flatMap(opening => opening.type === 'niche' && opening.ready ? [{ wall, opening, ready: opening.ready }] : []));

/** A recess of a new space made ready-made: it takes that size, its middle and lower edge stay. */
export const asReady = <T extends Recess>(n: T, { ready }: ReadyChoice): T => ({ ...n, across: tidy(n.across + (n.width - ready.size[0]) / 2), width: ready.size[0], height: ready.size[1], depth: READY_DEPTH, ready });
/** Where the flange of a ready niche runs past its wall or over another opening, in words. */
export const flangeTrouble = (walls: Surface[]): string[] => walls.flatMap(wall => wall.openings.flatMap(o => {
  if (!o.ready) return [];
  const b = bounds([o.outline]), [W, H] = flangeSize(o.ready), own = [poly(rect(b.x0 - o.ready.flange[0], b.y0 - o.ready.flange[1], W, H))], says = `The flange of ${o.name}`;
  if (area(subtract(own, [poly(wall.outline)])) > 1) return [`${says} runs past the edge of ${wall.name}. Move it further in.`];
  const hit = wall.openings.find(x => x !== o && area(intersect(own, [poly(x.outline)])) > 1); return hit ? [`${says} runs over ${hit.name}. Move one of them.`] : [];
}));
