// Several designs of one space, for the client to choose from: another tile, layout, system or set of fixtures, each with its own price and picture.
//
// One choice is open, and it is the job itself, so everything else in the app works on it without knowing of the others. The others are kept whole, as the
// text of a job file. The paint of the walls goes with the design; the room itself (its floor, ceiling, house) is one. What belongs to the job and not to a design is there once: client, rates and conditions, limits, views, light, pictures, approvals,
// change orders, invoices and the site record. What a product costs is the same in all of them.
import { area, bounds } from './geometry.ts';
import { checkJob, cutFrom, newId, newOffer, newRecords, newSite, readJob, USUAL_PAINT, type Choice, type Job, type Material, type Part, type Site, type Surface } from './job.ts';
import { sceneMark } from './marks.ts';
import { FormatError } from './schema.ts';
import { kindOf, lookOf } from './taste.ts';
import { patternWords, SYSTEM_NAMES } from './words.ts';

/** What a design is made of. The rest belongs to the job. */
const DESIGN = ['surfaces', 'materials', 'layers', 'stock', 'onHand', 'parts', 'things', 'build', 'heat', 'prep', 'stairs', 'entry', 'scans', 'glass', 'artworks', 'prints', 'composed'] as const;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const letterOf = (i: number): string => (i > 25 ? letterOf(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
const numberOf = (c: { id: string }): number => Number(/^choice-(\d+)$/.exec(c.id)?.[1] ?? 0);
/** The letter of each design, by its id. Customers answer by letter, so it comes from the number a design was added with and stays when another is taken away. Older jobs have a few ids such as choice-7-2, whose number was given twice: that is G2. */
export function letters(choices: readonly { id: string }[]): Map<string, string> {
  return new Map(choices.map((c, i) => { const twice = /^choice-(\d+)-(\d+)$/.exec(c.id), n = numberOf(c); return [c.id, twice ? letterOf(Number(twice[1]) - 1) + twice[2] : letterOf((n || i + 1) - 1)]; }));
}

/** The text that keeps the design of a job while another is open, with the part of the site record that goes with it alone. */
const keep = (job: Job, site: Site = newSite()): string => JSON.stringify(checkJob({ ...job, ...newRecords(), site, offer: newOffer(), notes: '', views: [], orders: undefined, bills: undefined, supply: undefined, spent: undefined, wishes: undefined, choices: undefined, openChoice: undefined, gone: undefined, left: undefined }));

// ---- What a product costs ----
/** Two designs mean the same product by the same item number, or, where there is none, by the same id, name and maker: a stand-in can become another product under its old id. */
const productKey = (x: Material | Part) => x.sku ? `${x.maker}/${x.sku}` : `${x.id}/${x.name}/${x.maker}`;
/** The design with the prices, and what a pack holds, that were entered in another one. */
function withPrices(to: Job, from: Job): Job {
  const materials = new Map(from.materials.filter(m => m.price).map(m => [productKey(m), m])), parts = new Map(from.parts.filter(p => p.price !== null).map(p => [productKey(p), p]));
  return { ...to, materials: to.materials.map(m => { const w = materials.get(productKey(m)); return w && !(same(w.price, m.price) && same(w.pack, m.pack)) ? { ...m, price: w.price, pack: w.pack } : m; }),
    parts: to.parts.map(p => { const w = parts.get(productKey(p)); return w && w.price !== p.price ? { ...p, price: w.price } : p; }) };
}

// ---- The site record ----
/** What was recorded on site, in two parts: what still has its surface and material in another design, and what has to wait for this one to be opened again. */
function splitSite(site: Site, to: Job): { goes: Site; stays: Site } {
  const surfaces = new Set(to.surfaces.map(s => s.id)), materials = new Set(to.materials.map(m => m.id)), goes = newSite(), stays = newSite();
  const share = <T>(items: T[], fits: (x: T) => boolean, a: T[], b: T[]) => { for (const x of items) (fits(x) ? a : b).push(x); }, on = (x: { surface: string | null }) => x.surface === null || surfaces.has(x.surface);
  share(site.sizes, on, goes.sizes, stays.sizes); share(site.work, on, goes.work, stays.work); share(site.punch, on, goes.punch, stays.punch); share(site.level, on, goes.level, stays.level); share(site.photos, on, goes.photos, stays.photos);
  share(site.lots, x => materials.has(x.material), goes.lots, stays.lots);
  if (site.tests) share(site.tests, on, goes.tests = [], stays.tests = []);
  if (site.spare) share(site.spare, x => materials.has(x.material), goes.spare = [], stays.spare = []);
  if (site.closing) goes.closing = site.closing; // the end of the job is the same for every design
  return { goes, stays };
}
function joinSite(a: Site, b: Site): Site {
  const more = <T extends { id: string }>(x: T[], y: T[]) => [...x, ...y.filter(i => !x.some(j => j.id === i.id))], sizeKey = (s: Site['sizes'][number]) => `${s.surface}/${s.check}`;
  const tests = more(a.tests ?? [], b.tests ?? []), spare = more(a.spare ?? [], b.spare ?? []), closing = a.closing ?? b.closing;
  return { ...tests.length ? { tests } : {}, ...spare.length ? { spare } : {}, ...closing ? { closing } : {}, sizes: [...a.sizes, ...b.sizes.filter(s => !a.sizes.some(t => sizeKey(t) === sizeKey(s)))], work: more(a.work, b.work), lots: more(a.lots, b.lots), punch: more(a.punch, b.punch), level: more(a.level, b.level), photos: more(a.photos, b.photos) };
}

/** The same change to the space made in every design that has it, not only the open one. Throws what the open one throws; another design in which it cannot be done stays as it is. */
export function designJob(job: Job, change: (design: Job) => Job, has: (design: Job) => boolean, /** Told of each one that stays, with the reason. */ stays: (name: string, why: string) => void = () => {}): Job {
  const next = change(job);
  if (!job.choices) return next;
  return { ...next, choices: job.choices.map(c => {
    if (c.id === job.openChoice) return c;
    const was = readJob(c.design); if (!has(was)) return c;
    try { return { ...c, design: keep(change(was), was.site) }; } catch (e) { stays(`${letters(job.choices!).get(c.id)}. “${c.name.trim() || nameOfTile(was)}”`, (e as Error).message); return c; }
  }) };
}

/** The room round the job as it is, in the paint of another design: a paint is chosen beside the tile. */
function paintedFor(now: Job['room'], design: Job['room']): Job['room'] {
  const paint = design?.paint ?? USUAL_PAINT; return paint === (now?.paint ?? USUAL_PAINT) ? now : { ...(now ?? design!), paint };
}

// ---- Opening, adding, taking away ----
const find = (job: Job, id: string): Choice => { const c = job.choices?.find(c => c.id === id); if (!c) throw new FormatError(`There is no choice “${id}”. ${job.choices ? `There are: ${job.choices.map(c => c.id).join(', ')}.` : 'This job has one design only.'}`); return c; };

/** The job with another of its designs open. Fields that the other design has not are there as undefined, so that the result can be laid over a job. */
export function openChoice(job: Job, id: string): Job {
  const to = find(job, id);
  if (id === job.openChoice) return job;
  const design = withPrices(readJob(to.design), job), { goes, stays } = splitSite(job.site, design), own = Object.fromEntries(DESIGN.map(k => [k, design[k]])) as Pick<Job, typeof DESIGN[number]>;
  return { ...job, ...own, room: paintedFor(job.room, design.room), site: joinSite(goes, design.site), openChoice: id, choices: job.choices!.map(c => {
    if (c.id === id) return { ...c, design: '' };
    if (c.id === job.openChoice) return { ...c, design: keep(job, stays) };
    const was = readJob(c.design), now = withPrices(was, job); // a price entered here must not be forgotten there
    return same(was, now) ? c : { ...c, design: keep(now, was.site) };
  }) };
}
/** Adds a design, to be changed: a copy of the one that is open, or of `from`. It is open afterwards. The first time, the design that is there becomes a choice too. A `from` that is named is kept with it. */
export function addChoice(job: Job, name = '', from?: string): Job {
  const was = from && from !== (job.openChoice ?? job.left?.id) ? openChoice(job, from) : job, list = was.choices ?? [{ id: 'choice-1', name: '', note: '', ...was.left, shown: true, lines: [], design: '' }], open = was.openChoice ?? list[0].id, ever = [...list, ...was.gone ?? []] /* no letter is given twice, for the customer still knows the old one */, id = newId(`choice ${Math.max(list.length, ...ever.map(numberOf)) + 1}`, ever.map(c => c.id));
  const old = list.find(c => c.id === open)!;
  // Records stay with the job: the copy has every surface and material they are about.
  return { ...was, left: undefined, openChoice: id, choices: [...list.map(c => c === old ? { ...c, design: keep(was) } : c), { id, name, note: '', shown: true, lines: structuredClone(old.lines), design: '', ...from ? { from } : {} }] };
}
/** Takes a design away. What was said of it stays in the job. With one left there is no choice any more: it is the job, and amounts it had for itself go to the price of the job. */
export function removeChoice(job: Job, id: string): Job {
  const c = find(job, id), was = c.design ? readJob(c.design) : job, gone = [...job.gone ?? [], { id, name: c.name.trim() || nameOfTile(was), kind: kindOf(was), look: lookOf(was), ...c.said ? { said: c.said } : {} }];
  const next = job.choices!.find(c => c.id !== id)!.id, now = id === job.openChoice ? openChoice(job, next) : job, all = now.choices!, i = all.findIndex(c => c.id === id), asked = all[i].asked;
  // What the customer asked for after this design stands after the one before it from now on.
  const choices = all.map((c, k) => { const { from, ...rest } = c, before = c.asked; return { ...rest, ...from && from !== id ? { from } : {}, ...asked && k === i - 1 ? { asked: { ...asked, words: [before?.words, asked.words].filter(Boolean).join('; ') } } : {} }; }).filter(c => c.id !== id);
  if (choices.length > 1) return { ...now, gone, choices };
  const [last] = choices; return { ...now, gone, left: { id: last.id, name: last.name, note: last.note, ...last.said ? { said: last.said } : {}, ...last.asked ? { asked: last.asked } : {} }, offer: { ...now.offer, lines: [...now.offer.lines, ...ownLines(now)] }, choices: undefined, openChoice: undefined };
}
export const changeChoice = (job: Job, id: string, patch: Partial<Pick<Choice, 'name' | 'note' | 'shown' | 'lines'>>): Job => { const c = find(job, id); return { ...job, choices: job.choices!.map(x => x === c ? { ...x, ...patch } : x) }; };
/** The one the client took: it is open, and the only one on the proposal. The others are kept. */
export const settleOn = (job: Job, id: string): Job => { const now = openChoice(job, id); return { ...now, choices: now.choices!.map(c => ({ ...c, shown: c.id === id })) }; };

/** Amounts of the open design alone, as lines of the offer. */
export function ownLines(job: Job): Job['offer']['lines'] {
  const taken = job.offer.lines.map(l => l.id);
  return (job.choices?.find(c => c.id === job.openChoice)?.lines ?? []).map(l => { const id = newId(`own-${l.id}`, taken); taken.push(id); return { ...l, id, optional: false }; });
}

// ---- Telling them apart ----
/** The tile of a job, what covers most first. */
export function tilesByCover(job: Job): { tile: Material; covers: number }[] {
  const sum = new Map<string, number>();
  for (const l of job.layers) { const s = job.surfaces.find(s => s.id === l.surface)!, id = l.type === 'field' ? l.material : cutFrom(l)[0]; if (id) sum.set(id, (sum.get(id) ?? 0) + coversOf(l, s)); }
  return [...sum].sort((a, b) => b[1] - a[1]).map(([id, covers]) => ({ tile: job.materials.find(m => m.id === id)!, covers }));
}
/** The tile that covers most, which a design is called after. */
export const mainTile = (job: Job): Material | null => tilesByCover(job)[0]?.tile ?? null;
/** Its name as somebody would say it, series and color, where the catalog gives finish, form and size with it: “Zellige Neo, Petrolio”. */
export function spokenName(tile: Pick<Material, 'name' | 'product'>): string {
  if (!tile.product) return tile.name;
  const [series, ...rest] = tile.name.split(', '), color = rest.filter(w => !/\d|\b(?:mosaic|matte|gloss|glossy|polished|satin|honed|glazed|unglazed|handcrafted|textured|undulated|fluted|for (?:floors|walls|shower))\b/i.test(w)).at(-1);
  return color ? `${series}, ${color}` : series;
}
const nameOfTile = (job: Job): string => { const t = mainTile(job); return t ? spokenName(t) : 'Nothing laid yet'; };
/** About how much of a surface a layer covers, without laying it out. */
function coversOf(l: Job['layers'][number], s: Surface): number {
  if (l.type === 'field') return area([{ outer: l.region ?? s.outline, holes: [] }]);
  const b = bounds([s.outline]);
  return l.type === 'border' ? l.width * 2 * (b.x1 - b.x0 + b.y1 - b.y0) : 0;
}
export type Design = { id: string; /** What the client can say. It stays with the design. */ letter: string; name: string; note: string; shown: boolean; open: boolean; /** 1 for the designs shown first, one more for those made each time the customer asked for more. */ round: number; /** The design of an earlier round it began as. */ from: { letter: string; name: string } | null; /** The whole job with this design open. */ job: Job };
/** Every design of the job, in order. A job without choices is one design. */
export function designs(job: Job): Design[] {
  const name = (j: Job, c?: Choice) => c?.name.trim() || nameOfTile(j);
  if (!job.choices) return [{ id: '', letter: 'A', name: name(job), note: '', shown: true, open: true, round: 1, from: null, job }];
  let round = 1; const out: Design[] = [], letter = letters(job.choices);
  for (const c of job.choices) { const open = c.id === job.openChoice, j = open ? job : openChoice(job, c.id), from = out.find(d => d.id === c.from && d.round < round); out.push({ id: c.id, letter: letter.get(c.id)!, name: name(j, c), note: c.note, shown: c.shown, open, round, from: from ? { letter: from.letter, name: from.name } : null, job: j }); if (c.asked) round++; }
  return out;
}
/** What the open design is called, for the bar at the top. */
export const openName = (job: Job): { letter: string; name: string } | null => { const c = job.choices?.find(c => c.id === job.openChoice); return !c ? null : { letter: letters(job.choices!).get(c.id)!, name: c.name.trim() || nameOfTile(job) }; };
/** Pictures of the job that show a design other than the open one: the mark each was made with, and the letter and name of that design. */
export const otherPictures = (job: Job): Map<string, string> => new Map(job.pictures.length && job.choices ? designs(job).filter(d => !d.open).map(d => [sceneMark(d.job), `${d.letter}. ${d.name}`]) : []);

export type Trait = { what: string; is: string };
/** What a client would name when comparing: the tile of every place, grout, trim, the system behind it and the fixtures. */
export function traits(job: Job): Trait[] {
  const places = new Map<string, Map<string, { size: number; /** Each way it is laid, with how much of it. */ how: Map<string, number> }>>(), nameOf = (id: string) => job.materials.find(m => m.id === id)?.name ?? id;
  for (const l of job.layers) {
    const s = job.surfaces.find(s => s.id === l.surface)!, flat = Math.abs(s.place.tiltDeg) < 45, place = !flat ? 'Walls' : s.type !== 'floor' ? 'Benches, curbs and sills' : s.wet ? 'Shower floor' : 'Floor', size = coversOf(l, s);
    const name = l.type === 'field' ? nameOf(l.material) : l.type === 'border' ? `Border of ${nameOf(cutFrom(l)[0])}` : `${l.type === 'inlay' ? 'Inlay' : 'Mosaic'} “${l.name}”`, all = places.get(place) ?? places.set(place, new Map()).get(place)!, was = all.get(name) ?? all.set(name, { size: 0, how: new Map() }).get(name)!, how = l.type === 'field' ? patternWords(l.pattern) : '';
    was.size += size; if (how && !name.toLowerCase().includes(how)) was.how.set(how, (was.how.get(how) ?? 0) + size);
  }
  const few = (names: string[], most = 3) => names.length > most ? `${names.slice(0, most).join('; ')}; and ${names.length - most} more` : names.join('; ');
  const out: Trait[] = ['Walls', 'Shower floor', 'Floor', 'Benches, curbs and sills'].flatMap(what => { const all = places.get(what); return all ? [{ what, is: few([...all].sort((a, b) => b[1].size - a[1].size).map(([n, x]) => [n, [...x.how].sort((a, b) => b[1] - a[1]).map(([h]) => h).join(' and ')].filter(Boolean).join(', '))) }] : []; });
  const grouts = [...new Set(job.layers.map(l => nameOf(l.grout)))], trims = [...new Set([...job.surfaces.flatMap(s => s.edges.filter(e => e.free || typeof e.laps === 'number' || e.opening !== null).flatMap(e => e.strips)), ...job.layers.flatMap(l => l.type === 'field' && l.trim ? [l.trim.strip] : [])].map(nameOf))];
  if (grouts.length) out.push({ what: 'Grout', is: few(grouts) });
  if (trims.length) out.push({ what: 'Trim', is: few(trims) });
  if (job.build) out.push({ what: 'Behind the tile', is: `${SYSTEM_NAMES[job.build.system]} system` });
  const fixtures = job.parts.filter(p => p.fixture?.finish && p.count > 0), seen = [...new Set(fixtures.map(p => `${p.maker}, ${p.fixture!.finish}`))];
  if (seen.length) out.push({ what: 'Fixtures and glass', is: few(seen, 2) });
  return out;
}

// ---- The same space ----
const spaceOf = (s: Surface) => [s.type, s.outline, s.openings.map(o => [o.id, o.type, o.outline]), s.place, s.wet, s.outdoors];
/** Names of the surfaces that another design has in another size or place than the open one, or not at all. That can be meant, or a wall was measured again since. */
export const sizesApart = (job: Job, other: Job): string[] => [...job.surfaces.filter(s => { const o = other.surfaces.find(x => x.id === s.id); return !o || !same(spaceOf(s), spaceOf(o)); }), ...other.surfaces.filter(o => !job.surfaces.some(s => s.id === o.id))].map(s => s.name);
/** Gives another design the sizes, openings and places of the open one. Its tile stays as it is and is cut to them; a surface it did not have comes without tile, and one that only it has stays. */
export function takeSizes(job: Job, id: string): Job {
  const c = find(job, id);
  if (id === job.openChoice) return job;
  const was = readJob(c.design), known = was.surfaces.map(o => {
    const s = job.surfaces.find(s => s.id === o.id);
    if (!s) return o;
    const sides = (opening: string | null) => (opening === null ? s.outline : s.openings.find(x => x.id === opening)?.outline)?.length ?? 0;
    return { ...o, type: s.type, outline: s.outline, openings: s.openings, place: s.place, wet: s.wet, outdoors: s.outdoors, edges: o.edges.filter(e => e.side < sides(e.opening)) };
  });
  const surfaces = [...known, ...job.surfaces.filter(s => !was.surfaces.some(o => o.id === s.id)).map(s => ({ ...s, waterproofing: null, edges: [], movementJoints: [] }))];
  return { ...job, choices: job.choices!.map(x => x === c ? { ...x, design: keep({ ...was, surfaces }, was.site) } : x) };
}
