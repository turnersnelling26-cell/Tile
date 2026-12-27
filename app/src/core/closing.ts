// The end of a job: what is still missing before it can be handed over, how the makers want each surface looked after, and what the closing file is made from.
// Nothing here is guessed: what was not recorded is said to be missing, and care is only what a maker's page says, with its link.
import { groutCare, RIAD_CARE, riadKind } from './careGrout.ts';
import { methodOf, placeOfAll } from './decorPlace.ts';
import { madePrints } from './making.ts';
import { hasWet, wetPlan } from './wet.ts';
import { isTile, PHOTO_STAGES, type Job, type Material, type Site } from './job.ts';
import type { Catalog } from './products.ts';
import { productOf, usedIn, warranties, whyNone, type Judged } from './warranty.ts';

export type PhotoStage = typeof PHOTO_STAGES[number];
export const STAGE_WORDS: Record<PhotoStage, string> = { before: 'Before the work', framing: 'Framing, pipes and wires', boards: 'Backer board', waterproofing: 'Waterproofing', test: 'Water test', floor: 'Floor under the tile', setting: 'Setting tile', finished: 'Finished' };
export type WaterTest = NonNullable<Site['tests']>[number];

/** What the closing file still lacks. `go` names the part of the screen where it is filled in. */
export type Point = { id: string; text: string; why: string; done: boolean; go: 'made' | 'photos' | 'test' | 'spare' | 'end' | 'punch' | 'warranty' };
export function closingPoints(job: Job): Point[] {
  const { site } = job, used = usedIn(job), named = (m: Material) => site.lots.some(l => l.material === m.id && l.lot.trim()), tests = site.tests ?? [], wet = hasWet(wetPlan(job)), shown = (s: PhotoStage) => site.photos.some(p => p.stage === s), tight = (surface: string | null) => { const last = tests.filter(t => t.surface === surface).toSorted((a, b) => a.on < b.on ? -1 : 1).at(-1); return !last || last.tight; };
  const lotted = used.filter(m => ['tile', 'stone', 'glass', 'set', 'grout', 'mortar', 'waterproofing'].includes(m.type)), without = lotted.filter(m => !named(m)), open = site.punch.filter(p => p.done === null), leaks = [...new Set(tests.map(t => t.surface))].filter(s => !tight(s));
  const out: Point[] = [];
  if (lotted.length) out.push({ id: 'lots', go: 'made', done: !without.length, text: without.length ? `Lot or shade number missing for ${without.length === 1 ? without[0].name : `${without.length} of ${lotted.length} materials`}` : 'Lot and shade numbers are written down', why: 'A repair years later needs the same shade, and a maker may ask what was used.' });
  if (wet) {
    out.push({ id: 'test', go: 'test', done: tests.length > 0 && !leaks.length, text: !tests.length ? 'No water test is recorded' : leaks.length ? 'The last water test lost water' : 'The water test held', why: 'It is the only proof that the waterproofing was tight before it was covered.' });
    out.push({ id: 'photo-wet', go: 'photos', done: shown('waterproofing'), text: shown('waterproofing') ? 'The waterproofing is photographed' : 'No photo of the waterproofing', why: 'Once the tile is on, nobody can see corners, seams and seals again.' });
  }
  out.push({ id: 'photo-end', go: 'photos', done: shown('finished'), text: shown('finished') ? 'The finished work is photographed' : 'No photo of the finished work', why: 'It shows how the work was handed over.' });
  out.push({ id: 'spare', go: 'spare', done: !!site.spare?.length, text: site.spare?.length ? 'Tile left for repairs is written down' : 'No spare tile is written down', why: 'The same shade can seldom be bought again. Leave some, and say where it is.' });
  out.push({ id: 'punch', go: 'punch', done: !open.length, text: open.length ? `${open.length === 1 ? '1 point is' : `${open.length} points are`} still open on the punch list` : 'Nothing is open on the punch list', why: 'The client signs that the work is finished.' });
  out.push({ id: 'finished', go: 'end', done: !!site.closing?.finished, text: site.closing?.finished ? 'The day the work was finished is written down' : 'The day the work was finished is missing', why: 'Several warranties count from the end of the work, and your own does too.' });
  return out;
}

// ---- Looking after it ----
export type Care = { /** What it is about. */ what: string; /** Names of the materials it is for. */ on: string[]; clean: string[]; never: string[]; seal: string; source: { title: string; url: string } | null };
const DALTILE = 'https://www.daltile.com/how-to/how-to-care-for-and-maintain-tile/how-to-care-for-and-maintain-', PAGES = {
  tile: { title: 'Daltile, care of ceramic and porcelain tile', url: `${DALTILE}ceramic-and-porcelain-tile` }, stone: { title: 'Daltile, care of natural stone', url: `${DALTILE}natural-stone` }, glass: { title: 'Daltile, care of glass and metal tile', url: `${DALTILE}glass-and-metal-tile` },
  grout: { title: 'Custom Building Products, Polyblend Plus data sheet TDS-360', url: 'https://www.custombuildingproducts.com/wp-content/uploads/Polyblend-Plus-TDS-8-14-26.pdf' },
};
/** What the makers' pages say about each kind of surface in this job, read on 2026-12-25. */
export function careOf(job: Job, catalog: Catalog): Care[] {
  const used = usedIn(job), tile = used.filter(isTile), names = (list: Material[]) => [...new Set(list.map(m => m.name))], out: Care[] = [], put = (what: string, list: Material[], c: Omit<Care, 'what' | 'on'>) => { if (list.length) out.push({ what, on: names(list), ...c }); };
  const body = (m: Material) => productOf(catalog, m)?.body || (m.type === 'stone' ? 'stone' : m.type === 'glass' ? 'glass' : 'fired'), metal = (m: Material) => body(m) === 'metal' || isTile(m) && m.surface === 'metallic', glass = (m: Material) => !metal(m) && body(m) === 'glass', stone = (m: Material) => !metal(m) && ['stone', 'cement'].includes(body(m));
  const riad = (m: Material) => riadKind(productOf(catalog, m)), kinds = [...new Set(tile.flatMap(m => riad(m) ?? []))];
  const fired = tile.filter(m => !riad(m) && !metal(m) && !glass(m) && !stone(m)), polished = fired.filter(m => m.surface === 'polished');
  put('Tile', fired, { source: PAGES.tile, clean: ['Sweep or vacuum loose dirt away before mopping.', 'Use a cleaner that is sold as safe for ceramic tile and its grout, then rinse with clean water and take the water up.', ...polished.length ? ['Polished tile shows fine scratches and stains sooner: keep dust and sand off it, and wipe spills up at once.'] : []],
    never: ['Cleaners with fluorine compounds: they damage ceramic, glass and stone.', 'Cleaners that say they need no rinsing.', ...polished.length ? ['Acid or solvents on polished porcelain.'] : []], seal: '' });
  for (const k of kinds) { const { what, ...care } = RIAD_CARE[k]; put(what, tile.filter(m => riad(m) === k), care); }
  put('Natural stone', tile.filter(m => !riad(m) && stone(m)), { source: PAGES.stone, clean: ['Use a neutral cleaner made for stone, mixed as its label says, and buff it dry.', 'Wipe spills up as soon as possible.'], never: ['Acid of any kind, and that includes vinegar and water: it etches many stones.', 'Bleach.'], seal: 'The page strongly recommends sealing all stone, and again every couple of years; go by the label of the sealer.' });
  put('Glass and metal tile', tile.filter(m => glass(m) || metal(m)), { source: PAGES.glass, clean: ['Use a cleaner without abrasives that is made for glass or tile. Try it on a small spot first.'], never: ['Scouring pads, steel wool, sandpaper or anything else that scratches.', ...tile.some(metal) ? ['Ammonia or bleach on metal.'] : []], seal: '' });
  for (const m of used.filter(m => m.type === 'grout')) {
    const p = productOf(catalog, m), fact = (label: string) => p?.facts.find(f => f.label === label)?.value ?? '', from = p?.proof.find(x => /seal/i.test(x.says)) ?? p?.proof.find(x => x.for.includes('facts')) ?? p?.proof[0], page = from && catalog.sources.get(from.source), cement = p?.id.startsWith('custom-polyblend-plus');
    const own = groutCare(p?.id), beside = tile.some(stone) ? ['Nothing goes on the joints that the stone or cement tile beside them must not have. That is our own advice.'] : [];
    if (own) { put(`Grout: ${m.name}`, [m], { source: own.source, clean: [...own.clean, ...beside], never: own.never, seal: own.seal ?? 'Its maker says it does not need to be sealed.' }); continue; }
    const seal = fact('Sealer'), joints = fact('Seal joints after'), wait = fact('Household cleaners after');
    put(`Grout: ${m.name}`, [m], { source: cement ? PAGES.grout : page ? { title: page.title, url: page.url } : null, clean: [cement ? 'Use a pH-neutral cleaner.' : wait ? `Keep household cleaners off it for the first ${wait}.` : 'Ask its maker how to clean it before using anything strong: the pages read do not say.'], never: [],
      seal: cement ? 'A sealer is a choice, for extra protection: its sheet names penetrating sealers.' : /^(not|never)/.test(seal) ? 'Its maker says it does not need to be sealed.' : joints ? `Seal the joints ${joints} after grouting.` : 'Whether it needs a sealer was not found: look in its data sheet, or ask its maker.' });
  }
  for (const p of madePrints(job)) { const m = methodOf(p), at = placeOfAll(job, p); if (!m) continue;
    const says = m.limits.filter(l => l.about === 'cleaners' || l.about === 'wear' && (at.floor || !m.under) || l.about === 'water' && (at.wet || at.outdoors)), from = says.find(l => l.source)?.source;
    out.push({ what: `Decorated tile: ${p.name}`, on: [m.name], clean: [...says.map(l => l.says), ...m.under ? [] : ['The picture lies on top of the glaze: no scouring powder and no rough pads. That is our own advice.']], never: [], seal: '', source: from ? { title: m.sources.find(s => s.url === from)?.title ?? 'The page it was read on', url: from } : null }); }
  const seals = used.filter(m => m.type === 'sealant');
  if (seals.length) out.push({ what: 'Sealant in corners', on: names(seals), clean: ['It is there to move. When it opens or comes loose, have it renewed. That is our own advice; no care page of its maker was read.'], never: [], seal: '', source: null });
  return out;
}

/** The same as lines to read out, for whoever is asked “how do I keep it clean?” while the tile is still being chosen. */
export const careLines = (care: Care[]): string[] => care.flatMap(c => [`- ${c.what}${c.on.length && !c.on.every(n => c.what.includes(n)) ? ` (${c.on.slice(0, 4).join(', ')}${c.on.length > 4 ? ` and ${c.on.length - 4} more` : ''})` : ''}: ${[...c.clean, ...c.never.map(n => `Never: ${n}`), c.seal].filter(Boolean).join(' ')} ${c.source ? `(${c.source.title}: ${c.source.url})` : '(No page of its maker was read on this.)'}`]);

export type Closing = { points: Point[]; warranties: Judged[]; /** Why no warranty is named, where none is. */ none: string; care: Care[] };
export const closingOf = (job: Job, catalog: Catalog): Closing => ({ points: closingPoints(job), warranties: warranties(job, catalog), none: whyNone(job, catalog), care: careOf(job, catalog) });

/** Water tests in the order they were done. */
export const testsOf = (job: Job): WaterTest[] => (job.site.tests ?? []).toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0);
/** Writes the lot of a material: over the first one there, or as the first. An empty one takes it out when it has no note. */
export function withLot(site: Site, material: string, lot: string, id: (taken: string[]) => string): Site {
  const mine = site.lots.find(l => l.material === material);
  return { ...site, lots: mine ? lot.trim() || mine.note ? site.lots.map(l => l === mine ? { ...l, lot: lot.trim() } : l) : site.lots.filter(l => l !== mine) : lot.trim() ? [...site.lots, { id: id(site.lots.map(l => l.id)), material, lot: lot.trim(), note: '' }] : site.lots };
}
