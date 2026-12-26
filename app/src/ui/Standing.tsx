// What is decided and what is still missing, in one row of tiles at the head of a step. Setting and Install both open with it.
import { useMemo, useRef, type ReactNode } from 'react';
import { openSides } from '../core/edges.ts';
import { bareDoors, doorsOf } from '../core/doorways.ts';
import type { Job, Surface } from '../core/job.ts';
import { jointed } from '../core/joints.ts';
import { keptDry } from '../core/amounts.ts';
import { wetPlan } from '../core/wet.ts';
import { corners, edgeAt, meetings, openLap, outsides, type Corner } from '../core/sides.ts';
import { plural } from '../core/words.ts';
import { CutAway, LAYER_COLORS, type Slab } from './BuildView.tsx';
import { Icon } from './icons.tsx';
import './standing.css';

export type Stand = { id: string; /** good: decided; open: something is missing; none: not needed here, or nobody has to. */ state: 'good' | 'open' | 'none'; title: string; says: string; onGo?: () => void };
/** One tile for each, laid with narrow joints. Pressing one goes to where it is decided. */
export const Standing = ({ label, list, children }: { label: string; list: Stand[]; children?: ReactNode }) => <section className="standing" aria-label={label}>
  {children}<ul>{list.map(x => { const inside = <><i aria-hidden="true">{x.state === 'none' ? null : <Icon name={x.state === 'good' ? 'good' : 'warn'} />}</i><span><b>{x.title}</b><small>{x.says}</small></span></>;
    return <li key={x.id} className={`is-${x.state}`}>{x.onGo ? <button onClick={x.onGo}>{inside}</button> : <div>{inside}</div>}</li>; })}</ul></section>;

type Where = 'whole' | 'surface' | 'edges' | 'doors' | 'joints';
/** How far the job is behind and around the tile. Each names the surface to look at first. */
export function settingStands(job: Job, chosen: Surface): (Omit<Stand, 'onGo'> & { surface?: string; where: Where })[] {
  const all = meetings(job), tiled = job.surfaces.filter(s => job.layers.some(l => l.surface === s.id)); if (!tiled.length) return [];
  const bare = job.layers.filter(l => !l.mortar), ready = keptDry(job), faces = wetPlan(job).faces, wet = [...new Set(faces.flatMap(f => f.face.surfaces))], dry = [...new Set(faces.filter(f => f.how === 'open').flatMap(f => f.face.surfaces))].filter(s => !s.waterproofing && !ready.has(s)), first = (list: Surface[]) => (list.includes(chosen) ? chosen : list[0])?.id;
  const one = (c: Pick<Corner, 'one' | 'other'>) => [c.one, c.other].map(x => `${x.surface.id}/${x.opening?.id ?? ''}/${x.side}`).sort().join(' '), once = <T extends Pick<Corner, 'one' | 'other'>>(list: T[]) => [...new Map(list.map(c => [one(c), c])).values()];
  const meet = once([...corners(job, all), ...outsides(job, all).filter(c => c.square)]), left = once([...corners(job, all).filter(c => !edgeAt(c.one).against && !edgeAt(c.other).against), ...outsides(job, all).filter(openLap)]);
  const gaping = tiled.filter(s => openSides(job, s, all).length), long = jointed(job), unjointed = long.filter(s => !s.movementJoints.length), doors = job.surfaces.reduce((n, s) => n + doorsOf(s).length, 0), strips = bareDoors(job).length, doorway = job.surfaces.filter(s => doorsOf(s).length);
  const kinds = (ids: (string | null)[]) => { const names = [...new Set(ids)].flatMap(id => job.materials.find(m => m.id === id)?.name ?? []); return names.length === 1 ? names[0] : plural(names.length, 'product'); };
  return [
    { id: 'mortar', where: bare.length > 1 ? 'whole' : 'surface', surface: first(tiled.filter(s => bare.some(l => l.surface === s.id))), title: 'Mortar', state: bare.length ? 'open' : 'good', says: bare.length ? bare.length === job.layers.length ? 'Not chosen yet' : `Missing under ${bare.length} of ${job.layers.length}` : kinds(job.layers.map(l => l.mortar)) },
    { id: 'water', where: dry.length > 1 ? 'whole' : 'surface', surface: first(dry), title: 'Waterproofing', state: !wet.length ? 'none' : dry.length ? 'open' : 'good', says: !wet.length ? 'Nothing here gets wet' : dry.length ? `Missing on ${dry.length} of ${wet.length}` : wet.every(s => ready.has(s)) ? 'Tight board, tray and curb' : `On all ${wet.length} that get wet` },
    { id: 'corners', where: left.length > 1 ? 'whole' : 'edges', surface: left[0]?.one.surface.id, title: 'Tile in corners', state: !meet.length ? 'none' : left.length ? 'open' : 'good', says: !meet.length ? 'No tile meets in a corner' : left.length ? `${left.length} of ${meet.length} not decided` : `All ${meet.length} decided` },
    { id: 'sealant', where: gaping.length > 1 ? 'whole' : 'edges', surface: first(gaping), title: 'Sealant', state: gaping.length ? 'open' : 'good', says: gaping.length ? `Edges open on ${plural(gaping.length, 'surface')}` : 'Every edge that needs it' },
    { id: 'joints', where: 'joints', title: 'Movement joints', state: unjointed.length ? 'open' : long.length ? 'good' : 'none', says: unjointed.length ? `Missing on ${plural(unjointed.length, 'surface')}` : long.length ? 'Where tile runs long' : 'No run is long enough' },
    ...doors ? [{ id: 'doors', where: 'doors' as const, surface: first(doorway), title: 'Doorways', state: strips ? 'open' as const : 'good' as const, says: strips ? `${strips} of ${doors} without a strip` : `${plural(doors, 'doorway')} settled` }] : [],
  ];
}

/** The color the trade knows a product by, from its name. */
const colorOf = (name: string) => { const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^(?=kerdi|ditra)/, 'schluter-'); return LAYER_COLORS.find(([re]) => re.test(id))?.[1]; };
const missing = (name: string): Slab => ({ name, color: '#d9a441', look: 'unknown' });
/** What lies under the tile of one surface, as the job says it now. What nobody has chosen is hatched. */
function under(job: Job, s: Surface): Slab[] {
  const tight = keptDry(job).has(s);
  const layer = job.layers.find(l => l.surface === s.id), named = (id: string | null | undefined) => job.materials.find(m => m.id === id), said = s.substrate.split(/, then /i).filter(x => x.trim());
  const base = said.flatMap((x): Slab[] => { const on = /^(.+?) on (?:wood |steel |metal )?studs$/i.exec(x); return [...on ? [{ name: 'Studs', color: '#d3b283', look: 'studs' as const }] : [], { name: on ? on[1] : x, color: colorOf(x) ?? (/drywall|gypsum/i.test(x) ? '#dcd9d1' : /plywood|osb|wood/i.test(x) ? '#cdaa78' : /studs/i.test(x) ? '#d3b283' : '#aaaca9'), look: /plywood|osb|wood/i.test(x) ? 'wood' : /studs/i.test(x) ? 'studs' : /ditra|mat$/i.test(x) ? 'mat' : 'solid' }]; });
  const water = named(s.waterproofing), again = water && said.some(x => { const word = x.trim().split(/[\s,]/)[0].toLowerCase(); return word.length > 3 && water.name.toLowerCase().includes(word); }), mortar = named(layer?.mortar), tile = layer && named('material' in layer ? layer.material as string : null);
  return [...base.length ? base : [missing('What the tile is set on')], ...water && !again ? [{ name: water.name, color: colorOf(water.product ?? water.name) ?? water.color, look: 'solid' as const }] : !water && s.wet && !tight ? [missing('Waterproofing')] : [],
    ...!layer ? [] : mortar ? [{ name: mortar.name, color: /white/i.test(mortar.name) ? '#ecebe7' : '#9c9d9b', look: 'combed' as const }] : [missing('Mortar')], ...layer ? [{ name: layer.type === 'field' && tile ? tile.name : layer.name, color: tile?.color ?? '#cfcac0', look: 'tile' as const, straight: layer.type === 'field' && (layer.pattern.type === 'grid' || layer.pattern.type === 'running-bond' && layer.pattern.offset % 1 === 0) }] : [missing('Tile')]];
}
export function Under({ job, surface }: { job: Job; surface: Surface }) {
  const list = useMemo(() => under(job, surface), [job, surface]);
  return <figure className="under"><CutAway list={list} title={`Under the tile of ${surface.name}`} /><figcaption><ol>{list.map((x, i) => <li key={i} className={x.look === 'unknown' ? 'caution' : undefined}>{x.name}{x.look === 'unknown' ? ': not chosen yet' : ''}</li>)}</ol></figcaption></figure>;
}

/** The head of the Setting step. */
export function SettingStanding({ job, surface, onSurface }: { job: Job; surface: Surface; onSurface: (id: string) => void }) {
  const list = useMemo(() => settingStands(job, surface), [job, surface]), at = useRef<HTMLDivElement>(null), open = list.filter(x => x.state === 'open').length;
  if (!list.length) return null;
  const go = (where: Where, id?: string) => { if (id && id !== surface.id) onSurface(id); requestAnimationFrame(() => at.current?.closest('.setting')?.querySelector(`[data-part="${where}"]`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  return <div ref={at}><Standing label="What is decided" list={list.map(({ where, surface: id, ...x }) => ({ ...x, onGo: () => go(where, id) }))}>
    <h2 className={open ? 'caution' : 'good'}>{open ? `${plural(open, 'thing')} still to decide behind and around the tile` : 'Everything behind and around the tile is decided'}</h2></Standing></div>;
}
