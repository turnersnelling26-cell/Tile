// Works out what goes with a tile beside the screen (GoesWith.tsx): the first answer reads the whole catalog, which takes about a second.
import { AT, canLie, goesWith, leadFrom, mayLie, type At, type Role } from '../core/goesWith.ts';
import type { Metal } from '../core/metals.ts';
import type { Catalog } from '../core/products.ts';

/** An item of the catalog by where it stands in it: whole products need not be copied back. */
export type Ref = { p: string; n: number };
export type Round = { at: At; /** Where its maker lets it lie. */ may: At[]; color: string; mates: (Ref & { role: Role; color: string | null; guessed: boolean; why: string; /** Of the second set. */ other?: true })[]; similar: (Ref & { color: string; guessed: boolean; why: string })[]; metals: Metal[]; warnings: string[]; none: string[] };
export type Ask = { n: number; /** Sent when it is new. */ catalog?: Catalog; lead: Ref; /** Null: where it may lie, the shower first. */ at: At | null };
export type Answer = { n: number; round: Round } | { n: number; failed: string };

let catalog: Catalog | null = null, newest = 0;
self.onmessage = async ({ data: a }: MessageEvent<Ask>) => {
  newest = a.n; if (a.catalog) catalog = a.catalog;
  await new Promise(r => setTimeout(r)); if (a.n !== newest || !catalog) return; // only the newest tile
  try {
    const p = catalog.products.find(p => p.id === a.lead.p)!, lead = leadFrom(catalog, p, p.items[a.lead.n]), may = (Object.keys(AT) as At[]).filter(at => at !== 'tub' && mayLie(lead, canLie(at)));
    const at = a.at ?? (['shower', 'floor', 'wall', 'outdoors'] as const).find(k => may.includes(k)) ?? may[0] ?? 'shower', set = goesWith(catalog, lead, at, { similar: 6 }), ref = (x: { p: { id: string; items: unknown[] }; i: unknown }): Ref => ({ p: x.p.id, n: x.p.items.indexOf(x.i) });
    self.postMessage({ n: a.n, round: { at, may, color: lead.color, mates: set.mates.map(m => ({ ...ref(m), role: m.role, color: m.color, guessed: m.guessed, why: m.why, other: m.other })), similar: set.similar.map(s => ({ ...ref(s), color: s.color, guessed: s.guessed, why: s.why })), metals: set.metals, warnings: set.warnings, none: set.none } } satisfies Answer);
  } catch (x) { self.postMessage({ n: a.n, failed: (x as Error).message } satisfies Answer); }
};
