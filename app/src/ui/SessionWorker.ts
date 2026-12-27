// Reads what a customer said and lays their six designs beside the screen (SessionForm.tsx), so that nothing stops while the catalog is searched. The rules are those the AI works by: core/session.ts and core/firstRound.ts.
import { firstRound, withRound, type Draft } from '../core/firstRound.ts';
import type { Job, Material, Picked } from '../core/job.ts';
import { withLooks, type Catalog } from '../core/products.ts';
import { otherRound, withOthers } from '../core/otherRound.ts';
import type { SpaceNow, Understood as Right } from '../core/saidGiven.ts';
import type { Spot } from '../core/saidSizes.ts';
import { beginSession, clashes, elsewhere, placeWords, ROUND_SPOTS, settled } from '../core/session.ts';
import type { Units } from '../core/units.ts';

/** What stands in the form. `chosen`: for a pick that could be several tiles, by its words, the one that was pressed. */
export type Brief = { spot: Spot; sizes: string; words: string; picks: string[]; chosen: Record<string, string>; /** Sizes and parts that were put right by hand. */ understood: Right; units?: Units; name: string };
export type Ask = { n: number; brief: Brief; /** Lay the designs, and do not only read. */ lay: boolean; /** Sent when it is new. */ catalog?: Catalog; mine?: Material[] };
/** What was understood of it. `goes`: where a pick may be laid here, by its maker. */
export type Understood = { units: Units; now: SpaceNow; /** The changes by hand that are in it, as text. */ right: string; read: string[]; /** Colors, metal, grout and tile. */ heard: string; assumed: string[]; unused: string[]; ask: string[]; spoken: string[]; elsewhere: string | null; picks: (Picked & { goes: string })[]; clash: string[] };
export type Answer = { n: number; understood: Understood } | { n: number; /** The first design, while the others are laid. */ first: Pick<Draft, 'name' | 'why' | 'job'> } | { n: number; done: Job; count: number; /** Tile they picked that is in none of the designs. */ unusedPicks: string[] } | { n: number; failed: string };

export const tileKey = (t: Picked['tiles'][number]): string => `${t.product}/${t.item}`;
let catalog: Catalog | null = null, newest = 0;
self.onmessage = async ({ data: a }: MessageEvent<Ask>) => {
  const { n, brief: { chosen, ...said } } = a, say = (x: Answer) => self.postMessage(x); newest = n; if (a.catalog) catalog = withLooks(a.catalog, a.mine ?? []);
  await new Promise(r => setTimeout(r)); if (n !== newest || !catalog) return; // only the newest words are read
  try {
    const { job: begun, sizes, spoken, heard, now } = beginSession(catalog, said), wishes = begun.wishes!, picks = wishes.picks.map(p => { const t = p.state === 'open' && p.tiles.find(t => tileKey(t) === chosen[p.said]); return t ? settled(p, t) : p; }), job: Job = { ...begun, wishes: { ...wishes, picks } }, walls = (ROUND_SPOTS as readonly string[]).includes(said.spot);
    if (!a.lay) { say({ n, understood: { units: job.units, now, right: JSON.stringify(said.understood), read: sizes.read, heard, assumed: sizes.assumed, unused: sizes.unused, ask: sizes.ask, spoken, elsewhere: walls ? elsewhere(said.words) : null, picks: picks.map(p => ({ ...p, goes: p.state === 'sure' ? placeWords(job, catalog!, p) : '' })), clash: clashes(catalog, picks) } }); return; }
    const unused = (laid: Set<string>) => picks.filter(p => p.state === 'sure' && !p.tiles.some(t => laid.has(tileKey(t)))).map(p => p.said), none = 'Nothing in the catalog fits all of this. Take a color or a tile out of the wish, and try again.';
    if (!walls) { // floors, patios, fireplaces and steps go by rules of their own
      const { ideas } = otherRound(job, catalog); if (!ideas.length) throw new Error(none);
      say({ n, done: withOthers(job, ideas).job, count: ideas.length, unusedPicks: unused(new Set(ideas.flatMap(i => i.chosen.flatMap(x => [x.tile, x.second].map(m => m ? `${m.product}/${m.sku}` : ''))))) }); return;
    }
    // The first one alone takes a part of the time and is the same as in the whole round, so there is something to look at early.
    const [one] = firstRound(job, catalog, { count: 1 }).drafts; if (one) say({ n, first: { name: one.name, why: one.why, job: one.job } });
    const { drafts } = firstRound(job, catalog); if (!drafts.length) throw new Error(none);
    const laid = new Set(drafts.flatMap(d => d.places.flatMap(p => p.tile.map(m => `${m.product}/${m.sku}`))));
    say({ n, done: withRound(job, drafts).job, count: drafts.length, unusedPicks: unused(laid) });
  } catch (x) { say({ n, failed: (x as Error).message }); }
};
