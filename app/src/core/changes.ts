// Says in words what differs between two versions of a job: for the change history, and for what changed since an approval.
import { designs, ownLines } from './choices.ts';
import { bounds, type Ring } from './geometry.ts';
import { SURFACES, type Surface } from './finishes.ts';
import { newRecords, type Job, type Layer, type Material, type Mix, type MosaicLayer, type Print, type Thing } from './job.ts';
import { newWork } from './making.ts';
import { RUNS } from './shades.ts';
import { KINDS } from './things.ts';
import { formatCut, formatLength } from './units.ts';
import { KIND_WORDS, money, perWords, SYSTEM_NAMES } from './words.ts';

type Show = (v: any, job: Job) => string;
/** What to call a field, and how to write its value. Without a way to write it, only the fact that it changed is told. */
type Fields = Record<string, [string, Show?]>;

const len: Show = (v, job) => formatLength(v, job.units), text: Show = v => v === '' ? 'nothing' : `“${v}”`, plain: Show = v => String(v), percent: Show = v => `${+v.toFixed(2)}%`, yes: Show = v => v ? 'yes' : 'no', degrees: Show = v => `${+v.toFixed(2)}°`;
const size: Show = (v: [number, number], job) => `${len(v[0], job)} × ${len(v[1], job)}`;
const material: Show = (id, job) => id === null ? 'none' : job.materials.find(m => m.id === id)?.name ?? id;
const box: Show = (r: Ring | null, job) => { if (!r) return 'the whole surface'; const b = bounds([r]); return size([b.x1 - b.x0, b.y1 - b.y0], job); };
const spot: Show = (p: [number, number], job) => `${len(p[0], job)} across, ${len(p[1], job)} up`;

const mixWords: Show = (v: Mix | null, job) => !v ? 'nothing' : v.type === 'scatter' ? `${v.shares.map(s => `${+s.percent.toFixed(1)}% ${material(s.material, job)}`).join(', ')}, scattered (${v.seed})`
  : v.type === 'flowers' ? `flowers of ${material(v.material, job)}${v.middle ? ` round ${material(v.middle, job)}` : ''}, ${v.apart} tiles apart` : v.type === 'alternate' ? `${material(v.material, job)}, every other tile` : `${material(v.material, job)}, one in ${v.across} across and ${v.up} up, from ${v.first.join(', ')}`;

const MATERIAL: Fields = {
  name: ['name', text], maker: ['brand and product', text], type: ['kind', v => KIND_WORDS[v as Material['type']]], shape: ['shape', plain], size: ['size', size], point: ['length of the points', len], thickness: ['thickness', len], color: ['color', plain], finish: ['finish', plain],
  variation: ['light-to-dark variation', percent], veins: ['veins'], relief: ['relief'], marks: ['kind of markings', v => v ?? 'veins'], bumps: ['kind of relief', v => v ?? 'uneven'], surface: ['surface', v => v ? SURFACES[v as Surface].name.toLowerCase() : 'by its finish'], edge: ['sides', v => v ?? 'not known'], finishWords: ['maker’s words for the finish', text], wetAreas: ['suits wet areas', plain], floors: ['suits floors', plain], exterior: ['suits outdoors', plain], dcof: ['wet slip resistance', v => v === null ? 'not known' : String(v)],
  spread: ['how much tiles differ', (v, job) => `${v.size === null ? 'size not known' : `${len(v.size, job)} in size`}, ${v.bow === null ? 'flatness not known' : `${len(v.bow, job)} out of flat`}`],
  sheet: ['sheets', (v, job) => v === null ? 'none' : `${v.across} × ${v.up} tiles, ${len(v.joint, job)} joints${v.offset ? `, rows moved ${+(v.offset * 100).toFixed(1)}%` : ''}`],
  clay: ['making it in clay', (v, job) => v === null ? 'no' : v.along === null || v.across === null ? 'yes, shrinkage not measured' : `yes, ${len(v.mark, job)} shrinks to ${len(v.along, job)} along and ${len(v.across, job)} across`],
  grain: ['veins in an inlay run', plain], motif: ['pattern on its face', v => v ? `${v.kind} in ${v.colors.join(', ')}` : 'none'], verified: ['checked', yes], source: ['source', text], pack: ['pack'], sku: ['item number', text], product: ['product of the catalog', text], packFor: ['coverage is for', text], showerFloor: ['listed for shower floors', plain], joints: ['joints it may fill', (v, job) => `${len(v[0], job)} to ${len(v[1], job)}`],
  price: ['price', (v, job) => v === null ? 'not entered' : `${money(v.amount, job.currency)} per ${perWords({ pack: { kind: 'pack' } } as unknown as Material, v.per)}`],
};
const SURFACE: Fields = {
  name: ['name', text], type: ['kind', plain], outline: ['outline', box], place: ['position in the room'], color: ['bare color', plain], wet: ['gets wet', yes], outdoors: ['outdoors', yes], substrate: ['tile is set on', text],
  waterproofing: ['waterproofing', material], edges: ['sealant, trim or corners along the edges'], movementJoints: ['movement joints'],
};
const OPENING: Fields = { name: ['name', text], type: ['kind', plain], outline: ['size', box], ready: ['ready-made niche', v => v ? v.item : 'none, built on site'] };
const LAYER: Fields = {
  name: ['name', text], surface: ['surface', (id, job) => job.surfaces.find(s => s.id === id)?.name ?? id], region: ['area', box], material: ['tile', material], grout: ['grout', material], mortar: ['mortar', material], bed: ['mortar thickness', len],
  pattern: ['pattern', (v, job) => v.type === 'running-bond' ? `running bond, ${+(v.offset * 100).toFixed(1)}%` : `${v.type.replace('-', ' ')}${v.type === 'chevron' ? `, ${+v.angleDeg.toFixed(1)}°` : ''}${v.type === 'random-bond' ? `, rows moved ${+(v.least * 100).toFixed(1)} to ${+(v.most * 100).toFixed(1)}% (${v.seed})` : ''}${v.others ? ` with ${v.others.map((id: string) => material(id, job)).join(', ')}` : ''}${v.offset ? `, rows moved ${+(v.offset * 100).toFixed(1)}%` : ''}`],
  mix: ['mixed in', mixWords], soldAs: ['bought as', (id, job) => id === null ? 'single tiles' : material(id, job)], swaps: ['single tiles changed by hand', v => String(v.length)], turns: ['tiles that are turned', v => String(v?.length ?? 0)], kept: ['tiles left out, for an edge along tile outlines', v => String(v?.omit.length ?? 0)], joint: ['joint', len], edgeJoint: ['edge gap', len], trim: ['trim where the tile stops', (v, job) => v === null ? 'none' : `${material(v.strip, job)}, showing ${len(v.shows, job)}`], groutRecess: ['grout set back', len], origin: ['start', spot], rotationDeg: ['rotation', degrees],
  design: ['drawing'], scale: ['size of the drawing', v => percent(v * 100, {} as Job)], center: ['place', spot], stones: ['stones'], shades: ['shades of stone', (v: MosaicLayer['shades'], job) => v.length ? v.map(s => `${s.code}: ${s.steps.map(x => `${+x.percent.toFixed(1)}% ${material(x.material, job)}`).join(', ')}, ${RUNS[s.run].toLowerCase()}${s.run === 'scatter' ? ` (${s.seed})` : ''}`).join('; ') : 'none'], minWidth: ['least width of a piece', len], maxPiece: ['longest piece', len], chip: ['size of the chips', len], minChip: ['narrowest chip', len], rows: ['rows of the background that follow the drawing', v => v === null ? 'all' : String(v)], section: ['size of the sections', len], strip: ['straight strip', (v, job) => v ? `${v.upright ? 'upright' : 'level'}, ${len(v.at, job)} ${v.upright ? 'from the left' : 'up'}, ${v.span ? `${len(v.span[0], job)} to ${len(v.span[1], job)}` : 'from edge to edge'}` : 'none'], inset: ['distance from the edge', len], width: ['width', len], fill: ['tile or drawing'],
};
const RULES: Fields = {
  minPiece: ['flag cuts under', len], wastePercent: ['waste', percent], minFall: ['least fall', percent], cutGap: ['space between pieces on a slab', len], cutMargin: ['space at the edge of a slab', len],
  jointSpacing: ['most tile without a joint, dry', len], jointSpacingExposed: ['most tile without a joint, wet or outdoors', len], minDcof: ['least wet slip resistance', plain],
  jointPerSpread: ['least joint, as times the difference in size', plain], longTile: ['tile counts as long over', len], longOffset: ['most offset of long tile', v => `${+(v * 100).toFixed(1)}%`], maxStep: ['most step between tiles', len],
  flatGap: ['most out of flat in 10 ft', len], flatGapLong: ['most out of flat in 10 ft, long tile', len], flatNear: ['most out of flat close by', len],
};
const TOOLING: Fields = {
  way: ['formed with', v => v === 'cutters' ? 'printed cutters' : 'a machine that cuts a slab'], bed: ['printer', size], wall: ['wall of a cutter', len], plate: ['plate of a cutter', len], vent: ['air holes', len], slab: ['clay slab', size], gap: ['space between tiles on it', len],
  bit: ['bit', len], spares: ['spare tiles', percent], least: ['name tiles narrower than', len], longest: ['name tiles longer than', len], slender: ['name tiles longer for their width than', plain],
};
const STOCK: Fields = { name: ['name', text], material: ['material', material], size: ['size', size], count: ['how many', plain] };
const PART: Fields = { name: ['name', text], maker: ['maker', text], sku: ['item number', text], product: ['product of the catalog', text], count: ['how many', plain], unit: ['unit', plain], note: ['note', text], price: ['price', (v, job) => v === null ? 'not entered' : money(v, job.currency)], source: ['source', text], verified: ['checked', yes], role: ['place in the build-up'], fixture: ['what its sheet asks for'], counts: ['how it is counted'], dry: ['what it keeps dry'], heat: ['floor it warms', (id, job) => job.surfaces.find(s => s.id === id)?.name ?? id] };
const THING: Fields = { name: ['name', text], kind: ['kind', v => KINDS[v as Thing['kind']]], at: ['place'], size: ['size', (v, job) => v.map((n: number) => len(n, job)).join(' × ')], turnDeg: ['turned', degrees], color: ['color', plain], finish: ['finish', plain], part: ['real product'], metal: ['color of the metal', plain] };
const PRINT: Fields = { name: ['name', text], art: ['picture'], layers: ['where it lies'], lies: ['one picture or one on each tile', plain], at: ['place', spot], size: ['size', (v, job) => v.map((n: number) => len(n, job)).join(' × ')], turnDeg: ['turned', degrees], crop: ['part that is used'], repeat: ['repeat', plain], joints: ['at the joints', v => v === 'hide' ? 'lost behind the grout' : 'spread'], tiles: ['tiles', v => v === null ? 'all' : String(v.length)], turns: ['turns'], method: ['how it is made'], firings: ['firings'], work: ['what it takes to make the tile'] };
const JOB: Fields = { name: ['name', text], client: ['client', text], po: ['PO number', text], notes: ['notes'], units: ['units', plain], currency: ['currency', plain] };
const OFFER: Fields = { intro: ['introduction'], showPrice: ['shows the price', yes], materials: ['includes materials', yes], markupPercent: ['added to materials', percent], lines: ['lines of the price'] };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
type Named = { id: string };

/** Between two jobs with choices: what became of the choices, and the design that `after` has to be compared with, which is the same one as it was before. */
function choiceChanges(before: Job, after: Job): { said: string[]; was: Job } {
  if (same(before.choices, after.choices) && before.openChoice === after.openChoice) return { said: [], was: before };
  const [a, b] = [before, after].map(j => j.choices ? designs(j) : []), called = (d: { letter: string; name: string }) => `Choice ${d.letter}, ${d.name}`, said: string[] = [];
  if (!a.length && b.length) said.push('The job has several designs to choose from now');
  for (const d of a) if (!b.some(x => x.id === d.id) && b.length) said.push(`${called(d)}: removed`);
  if (a.length && !b.length) said.push('The job has one design again');
  for (const d of b) {
    const old = a.find(x => x.id === d.id), [x, y] = [before.choices?.find(c => c.id === d.id), after.choices!.find(c => c.id === d.id)!];
    if (!old) { if (a.length || d.open) said.push(`${called(d)}: added`); continue; } // the one that is added is open, too
    if (x!.name !== y.name) said.push(`${called(d)}: was called ${old.name}`);
    if (x!.note !== y.note) said.push(`${called(d)}: note for the client changed`);
    if (x!.shown !== y.shown) said.push(`${called(d)}: ${y.shown ? 'on' : 'off'} the proposal`);
    if (!same(x!.lines, y.lines)) said.push(`${called(d)}: amounts of its own changed`);
    if (x!.design && y.design && x!.design !== y.design) said.push(`${called(d)}: changed`);
  }
  if (after.openChoice && before.openChoice !== after.openChoice && a.some(x => x.id === after.openChoice)) { const d = b.find(x => x.open)!; said.push(`${called(d)}: opened`); }
  const alike = (j: Job) => same(j.surfaces, after.surfaces) && same(j.layers, after.layers) && same(j.materials, after.materials);
  return { said, was: before.openChoice === after.openChoice || !a.length ? before : after.openChoice ? a.find(x => x.id === after.openChoice)?.job ?? before : a.find(x => alike(x.job))?.job ?? before };
}

export function describeChanges(first: Job, after: Job): string[] {
  const { said: out, was: before } = choiceChanges(first, after);
  const fields = (where: string, a: object, b: object, known: Fields, skip: string[] = []) => {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const [x, y] = [(a as any)[k], (b as any)[k]];
      if (k === 'id' || skip.includes(k) || same(x, y)) continue;
      const [words, show] = known[k] ?? [k], from = show && x !== undefined && show(x, before), to = show && y !== undefined && show(y, after);
      out.push(`${where}: ${words} ${from && to && from !== to ? `${from} → ${to}` : 'changed'}`);
    }
  };
  /** Items taken out, added and changed, in that order. Items that changed are handed to `inside`. */
  const lists = <T extends Named>(a: T[], b: T[], nameOf: (x: T, job: Job) => string, inside: (x: T, y: T) => void) => {
    for (const x of a) if (!b.some(y => y.id === x.id)) out.push(`${nameOf(x, before)}: removed`);
    for (const y of b) { const x = a.find(z => z.id === y.id); if (!x) out.push(`${nameOf(y, after)}: added`); else if (!same(x, y)) inside(x, y); }
  };
  fields('Job', Object.fromEntries(Object.keys(JOB).map(k => [k, (before as any)[k]])), Object.fromEntries(Object.keys(JOB).map(k => [k, (after as any)[k]])), JOB);
  lists(before.surfaces, after.surfaces, s => s.name, (x, y) => {
    fields(y.name, x, y, SURFACE, ['openings']);
    lists(x.openings, y.openings, o => `${y.name}, ${o.name}`, (p, q) => {
      const [a, b] = [p, q].map(o => bounds([o.outline])), moved = same([a.x1 - a.x0, a.y1 - a.y0].map(v => v.toFixed(3)), [b.x1 - b.x0, b.y1 - b.y0].map(v => v.toFixed(3)));
      if (moved && !same(p.outline, q.outline)) out.push(`${y.name}, ${q.name}: moved from ${spot([a.x0, a.y0], before)} to ${spot([b.x0, b.y0], after)}`);
      fields(`${y.name}, ${q.name}`, p, q, OPENING, moved ? ['outline'] : []);
    });
  });
  const on = (l: Layer, job: Job) => `${job.surfaces.find(s => s.id === l.surface)?.name ?? l.surface}, ${l.name}`;
  const painted = new Set(after.composed?.flatMap(r => [...r.surfaces, ...r.along ?? []])); // there the composition gives each tile its color, and no hand
  lists<Layer>(before.layers, after.layers, on, (x, y) => fields(on(y, after), x, y, painted.has(y.surface) ? { ...LAYER, swaps: ['tiles colored one by one by the composition', LAYER.swaps[1]] } : LAYER, ['type']));
  for (const s of after.surfaces) { // layers that were there before and still are, in another order
    const order = (one: Job, other: Job) => one.layers.filter(l => l.surface === s.id && other.layers.some(m => m.id === l.id && m.surface === s.id)).map(l => l.id);
    if (!same(order(before, after), order(after, before))) out.push(`${s.name}: order of the layers changed`);
  }
  lists(before.materials, after.materials, m => `Material ${m.name}`, (x, y) => fields(`Material ${y.name}`, x, y, MATERIAL));
  lists(before.stock, after.stock, s => `Stone on hand, ${s.name}`, (x, y) => fields(`Stone on hand, ${y.name}`, x, y, STOCK));
  lists(before.onHand.map(x => ({ ...x, id: x.material })), after.onHand.map(x => ({ ...x, id: x.material })), (x, job) => `On hand, ${material(x.id, job)}`, (x, y) => out.push(`On hand, ${material(y.id, after)}: ${x.count} → ${y.count}`));
  lists(before.parts, after.parts, p => `Part ${p.name}`, (x, y) => fields(`Part ${y.name}`, x, y, PART));
  if (!same(before.build, after.build)) out.push(`Build-up behind the tile: ${after.build ? before.build && before.build.system !== after.build.system ? `${SYSTEM_NAMES[before.build.system]} → ${SYSTEM_NAMES[after.build.system]}` : before.build ? 'changed' : SYSTEM_NAMES[after.build.system] : 'removed'}`);
  for (const id of new Set([...before.heat ?? [], ...after.heat ?? []].map(h => h.surface))) { const [x, y] = [before, after].map(j => j.heat?.find(h => h.surface === id)); if (!same(x, y)) out.push(`Floor warming of ${[...after.surfaces, ...before.surfaces].find(s => s.id === id)?.name ?? id}: ${!y ? 'removed' : !same(x?.cables, y.cables) ? y.cables.map(c => c.sku).join(' and ') || 'no cable fits' : 'changed'}`); }
  if (!same(before.wishes, after.wishes)) out.push(`What the customer picked and wished: ${!after.wishes ? 'removed' : !before.wishes ? 'written down' : 'changed'}`);
  if (!same(before.plan, after.plan)) out.push(`Work plan: ${!after.plan ? 'removed' : !before.plan ? 'started' : before.plan.start !== after.plan.start ? `starts ${after.plan.start ?? 'on a day that is not set'}` : 'changed'}`);
  for (const id of new Set([...before.prep ?? [], ...after.prep ?? []].map(h => h.surface))) { const [x, y] = [before, after].map(j => j.prep?.find(h => h.surface === id)); if (!same(x, y)) out.push(`Floor under the tile, ${[...after.surfaces, ...before.surfaces].find(s => s.id === id)?.name ?? id}: ${!y ? 'removed' : !same(x?.pour, y.pour) ? y.pour ? 'self-leveler' : 'no self-leveler' : !same(x?.readings, y.readings) ? `${y.readings.length} heights` : 'changed'}`); }
  if (!same(before.entry, after.entry)) out.push(`Entrance of the shower without a curb: ${after.entry ? 'changed' : 'open again'}`);
  if (!same(before.stairs, after.stairs)) out.push(`Steps, floors at both ends and limits: ${after.stairs ? 'changed' : 'removed'}`);
  if (!same(before.tearout, after.tearout)) out.push(`Taking out the old: ${!after.tearout ? 'removed' : !before.tearout ? 'started' : 'changed'}`);
  if (!same(before.access, after.access)) out.push(`Accessible bathroom: ${!after.access ? 'no longer asked for' : !before.access ? 'asked for' : 'another kind of shower'}`);
  if (!same(before.glass, after.glass)) out.push(`Glass made to measure: ${!after.glass ? 'removed' : !before.glass ? 'started' : 'changed'}`);
  // The recipe says how the tiles got where they are: worth a word only where no tile tells.
  if (!same(before.composed, after.composed) && same(before.layers, after.layers)) out.push(`Recipe of the composed walls: ${!after.composed?.length ? 'removed' : 'changed'}`);
  for (const s of after.scans ?? []) { const was = before.scans?.find(x => x.id === s.id); if (!was) out.push(`${s.name}: sizes from a scan`); else { for (const k of s.taped) if ((!was.taped.includes(k) || was[k] !== s[k]) && !(was.board && !s.board)) out.push(`${s.name}: ${k} by tape, ${len(s[k], after)}`); if (JSON.stringify(was.board) !== JSON.stringify(s.board)) out.unshift(s.board ? `${s.name}: drawn to the new board, ${formatCut(s.width, after.units)} wide and ${formatCut(s.depth, after.units)} deep` : `${s.name}: drawn to the old tile again`); } }
  fields('Tiles made in clay', before.clay, after.clay, TOOLING);
  fields('Limits', before.rules, after.rules, RULES);
  lists(before.views, after.views, v => `View ${v.name}`, (_, y) => out.push(`View ${y.name}: changed`));
  lists(before.artworks ?? [], after.artworks ?? [], a => `Picture for tile, ${a.name}`, (_, y) => out.push(`Picture for tile, ${y.name}: changed`));
  lists(before.prints ?? [], after.prints ?? [], p => `On the tile, ${p.name}`, (x, y) => fields(`On the tile, ${y.name}`, x, y, PRINT));
  if (!same(before.lighting, after.lighting)) out.push('Light in the 3D view: changed');
  if (!same(before.room, after.room)) out.push('Paint, floor, ceiling or furniture round the job in the 3D view: changed');
  lists(before.things, after.things, t => `In the room, ${t.name}`, (x, y) => fields(`In the room, ${y.name}`, x, y, THING));
  lists(before.pictures, after.pictures, p => `Picture ${p.name}`, (_, y) => out.push(`Picture ${y.name}: made again`));
  fields('Presentation', before.offer, after.offer, OFFER);
  lists(before.approvals.map(a => ({ ...a, name: a.by })), after.approvals.map(a => ({ ...a, name: a.by })), a => `Approval by ${a.name}, ${a.on}`, (_, y) => out.push(`Approval by ${y.name}: changed`));
  for (const o of after.orders ?? []) { const was = before.orders?.find(x => x.id === o.id), name = `Change order ${o.number}`; if (!was) out.push(`${name}: written`); else if (was.state !== o.state) out.push(`${name}: ${o.state === 'waiting' ? 'open again' : `${o.state} by ${o.settled?.by ?? 'the client'}, ${o.settled?.on ?? o.on}`}`); else if (!same(was, o)) out.push(`${name}: changed`); }
  for (const o of before.orders ?? []) if (!after.orders?.some(x => x.id === o.id)) out.push(`Change order ${o.number}: taken back`);
  for (const b of after.bills ?? []) { const was = before.bills?.find(x => x.id === b.id), paid = (x: typeof b) => x.paid.reduce((n, p) => n + p.amount, 0), name = `Invoice ${b.name}`; if (!was) out.push(`${name}: written, ${money(b.amount, after.currency)}`); else if (paid(b) !== paid(was)) out.push(`${name}: ${money(paid(b), after.currency)} paid`); else if (!same(was, b)) out.push(`${name}: changed`); }
  for (const b of before.bills ?? []) if (!after.bills?.some(x => x.id === b.id)) out.push(`Invoice ${b.name}: removed`);
  for (const o of after.supply ?? []) { const was = before.supply?.find(x => x.id === o.id), came = (x: typeof o) => x.lines.reduce((n, l) => n + l.came.length, 0), back = (x: typeof o) => x.back?.length ?? 0, paid = (x: typeof o) => (x.back ?? []).filter(b => b.credit).length, name = `Order ${o.number} to ${o.to}`; if (!was) out.push(`${name}: written`); else if (came(o) !== came(was)) out.push(`${name}: a delivery written down`); else if (back(o) > back(was)) out.push(`${name}: a return written down`); else if (back(o) === back(was) && paid(o) > paid(was)) out.push(`${name}: a credit came`); else if (!was.sent && o.sent) out.push(`${name}: sent on ${o.sent}`); else if (!same(was, o)) out.push(`${name}: changed`); }
  for (const o of before.supply ?? []) if (!after.supply?.some(x => x.id === o.id)) out.push(`Order ${o.number} to ${o.to}: removed`);
  if (!same(before.spent, after.spent)) out.push('Hours, receipts and leftovers: changed');
  for (const [k, words] of [['sizes', 'sizes measured on site'], ['work', 'work done'], ['lots', 'lot numbers'], ['punch', 'punch list'], ['level', 'flatness and steps'], ['photos', 'photos'], ['tests', 'water tests'], ['spare', 'what was left with the client'], ['closing', 'end of the job']] as const) if (!same(before.site[k], after.site[k])) out.push(`Site record: ${words} changed`);
  return out;
}

/** Hours, rates and what a shop asks are the contractor's own. Only blanks for tests and spares count for the design, because they are on the buying list. */
const withoutPrivate = ({ work, ...p }: Print): Print => !work || work.tests === null && work.spare === null ? p : { ...p, work: { ...newWork(work.by), tests: work.tests, spare: work.spare } };
/** The job without its pictures, frames of a video, approvals, change orders, invoices, orders to suppliers, hours and receipts, site records and history, without what the customer wished, and without the designs that are not open: what is kept with an approval. The offer stays, for its
 *  price, with the amounts that only this design has. */
export const designOnly = ({ choices, openChoice, orders: _, bills: __, supply: _s, spent: ___, wishes: _w, gone: _g, left: _l, po: _p, ...job }: Job): Job => ({ ...job, ...newRecords(), ...job.prints?.some(p => p.work) ? { prints: job.prints.map(withoutPrivate) } : {}, views: job.views.map(({ before, ...v }) => v), offer: choices ? { ...job.offer, lines: [...job.offer.lines, ...ownLines({ ...job, choices, openChoice })] } : job.offer });
