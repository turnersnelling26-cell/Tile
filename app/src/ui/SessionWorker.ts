// Reads what a customer said and lays their six designs beside the screen (SessionForm.tsx), so that nothing stops while the catalog is searched. The rules are those the AI works by: core/session.ts and core/firstRound.ts.
import { firstRound, withRound, type Draft } from '../core/firstRound.ts';
import type { Job, Material, Picked } from '../core/job.ts';
import { withLooks, type Catalog } from '../core/products.ts';
import { beginSession, clashes, elsewhere, placeWords, settled, type RoundSpot } from '../core/session.ts';
import type { Units } from '../core/units.ts';

/** What stands in the form. `chosen`: for a pick that could be several tiles, by its words, the one that was pressed. */
export type Brief = { spot: RoundSpot; sizes: string; words: string; picks: string[]; chosen: Record<string, string>; units?: Units; name: string };
export type Ask = { n: number; brief: Brief; /** Lay the designs, and do not only read. */ lay: boolean; /** Sent when it is new. */ catalog?: Catalog; mine?: Material[] };
/** What was understood of it. `goes`: where a pick may be laid here, by its maker. */
export type Understood = { read: string[]; assumed: string[]; unused: string[]; ask: string[]; spoken: string[]; elsewhere: string | null; picks: (Picked & { goes: string })[]; clash: string[] };
export type Answer = { n: number; understood: Understood } | { n: number; /** The first design, while the others are laid. */ first: Pick<Draft, 'name' | 'why' | 'job'> } | { n: number; done: Job; count: number; /** Tile they picked that is in none of the designs. */ unusedPicks: string[] } | { n: number; failed: string };

export const tileKey = (t: Picked['tiles'][number]): string => `${t.product}/${t.item}`;
let catalog: Catalog | null = null, newest = 0;
self.onmessage = async ({ data: a }: MessageEvent<Ask>) => {
  const { n, brief: { chosen, ...said } } = a, say = (x: Answer) => self.postMessage(x); newest = n; if (a.catalog) catalog = withLooks(a.catalog, a.mine ?? []);
  await new Promise(r => setTimeout(r)); if (n !== newest || !catalog) return; // only the newest words are read
  try {
    const { job: begun, sizes, spoken } = beginSession(catalog, said), wishes = begun.wishes!, picks = wishes.picks.map(p => { const t = p.state === 'open' && p.tiles.find(t => tileKey(t) === chosen[p.said]); return t ? settled(p, t) : p; }), job: Job = { ...begun, wishes: { ...wishes, picks } };
    if (!a.lay) { say({ n, understood: { read: sizes.read, assumed: sizes.assumed, unused: sizes.unused, ask: sizes.ask, spoken, elsewhere: elsewhere(said.words), picks: picks.map(p => ({ ...p, goes: p.state === 'sure' ? placeWords(job, catalog!, p) : '' })), clash: clashes(catalog, picks) } }); return; }
    // The first one alone takes a part of the time and is the same as in the whole round, so there is something to look at early.
    const [one] = firstRound(job, catalog, { count: 1 }).drafts; if (one) say({ n, first: { name: one.name, why: one.why, job: one.job } });
    const { drafts } = firstRound(job, catalog); if (!drafts.length) throw new Error('Nothing in the catalog fits all of this. Take a color or a tile out of the wish, and try again.');
    const laid = new Set(drafts.flatMap(d => d.places.flatMap(p => p.tile.map(m => `${m.product}/${m.sku}`))));
    say({ n, done: withRound(job, drafts).job, count: drafts.length, unusedPicks: picks.filter(p => p.state === 'sure' && !p.tiles.some(t => laid.has(tileKey(t)))).map(p => p.said) });
  } catch (x) { say({ n, failed: (x as Error).message }); }
};
