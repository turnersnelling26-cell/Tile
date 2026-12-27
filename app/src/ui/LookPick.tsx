// A material chosen by how it looks: beside the list with the names stands a small picture of what is chosen, and pressed it opens pictures of everything
// in the list, with real tile of the same face from the catalog below. The list stays for whoever types or knows the name.
import { useId, useMemo, useState, type ReactNode } from 'react';
import { isTile, type Job, type Material } from '../core/job.ts';
import { asMaterial, calledSize, findProducts, itemName, materialType, tileSeries, useProduct, type Catalog } from '../core/products.ts';
import type { Item, Product } from '../core/catalog.ts';
import { bounds } from '../core/geometry.ts';
import { sameFace } from '../core/mix.ts';
import { faceRing, faceWords } from '../core/tileShape.ts';
import { formatLength, type Units } from '../core/units.ts';
import { trimFits } from '../core/trimFits.ts';
import { colorGap } from '../core/wear.ts';
import { useCatalog } from './catalog.ts';
import { MotifFills, useFace } from './Face.tsx';
import { Choice } from './fields.tsx';
import { KindArt } from './ProductArt.tsx';
import './look-pick.css';

const W = 72, H = 44;
/** Tile in its own outline and stone. Large tile is drawn larger than small, but not by as much as it is, or a mosaic chip would be a dot. */
function TileFace({ m }: { m: Material }) {
  const id = useId(), face = useFace(m, 256), ring = faceRing(m), b = bounds([ring]), w = b.x1 - b.x0, h = b.y1 - b.y0;
  const k = Math.min((W - 6) / w, (H - 6) / h) * Math.min(1, Math.max(0.6, (Math.max(w, h) / 450) ** 0.2)), d = `M${ring.map(([x, y]) => `${(W / 2 + (x - (b.x0 + b.x1) / 2) * k).toFixed(2)} ${(H / 2 - (y - (b.y0 + b.y1) / 2) * k).toFixed(2)}`).join('L')}Z`;
  // The slab at least as large as in the drawing: finer veins than a pixel are only gray.
  const world = face ? Math.max(face.world * k, 40) : 0;
  return <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">{face && <defs><pattern id={id} patternUnits="userSpaceOnUse" width={world} height={world}><image href={face.url} width={world} height={world} preserveAspectRatio="none" /></pattern></defs>}
    <path d={d} fill={m.color} />{face && <path d={d} fill={`url(#${id})`} />}{m.motif && <g transform={`translate(${W / 2 - (b.x0 + b.x1) / 2 * k} ${H / 2 + (b.y0 + b.y1) / 2 * k}) scale(${k})`}><MotifFills m={m} pieces={[{ whole: ring, shape: { outer: ring, holes: [] }, cut: false }]} /></g>}<path d={d} className="rim" /></svg>;
}
/** Grout between the tile it goes with: alone, no color of grout can be judged. */
function GroutFace({ m, beside }: { m: Material; beside: string }) {
  return <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><rect width={W} height={H} fill={m.color} />{[[-20, 0], [28, 0], [4, 1], [52, 1], [-44, 1]].map(([x, r]) => <rect key={`${x}/${r}`} x={x} y={r ? 25 : -4} width="43" height="24" fill={beside} />)}<rect x="0.5" y="0.5" width={W - 1} height={H - 1} className="rim" /></svg>;
}
/** How a material looks, small. `beside`: the color of the tile that a grout goes with. */
export const Look = ({ m, beside = '#e9e6df' }: { m: Material; beside?: string }) => <i className="look-face">{isTile(m) ? <TileFace m={m} /> : m.type === 'grout' ? <GroutFace m={m} beside={beside} />
  : m.type === 'strip' ? <KindArt kind={/\b(band|tape|membrane)\b/i.test(m.name) ? 'band' : /bullnose|pencil|quarter|chair|liner/i.test(m.name) ? 'tile-trim' : 'edge-profile'} name={m.name} color={m.color} /> : <b style={{ background: m.color }} />}</i>;

/** Real tile that could stand where `like` stands: its own product first, then its series, then its maker's, each from the nearest color on. */
export function shelfLike(catalog: Catalog, job: Job, like: Material, most = 24): { m: Material; p: Product; i: Item }[] {
  const had = new Set(job.materials.map(m => `${m.product}/${m.sku ?? ''}/${m.name}`)), own = catalog.products.find(p => p.id === like.product), series = own ? tileSeries(own) : null;
  const near = (p: Product) => p === own ? 0 : series && p.maker === own!.maker && tileSeries(p) === series ? 1 : own && p.maker === own.maker ? 2 : 3;
  return findProducts(catalog, { text: '', shelf: 'tile' }).filter(f => f.product.kind !== 'tile-trim').flatMap(({ product: p, items }) => items.flatMap(i => {
    if (!i.color || !materialType(p, i)) return [];
    const m = asMaterial(catalog, p, i, `shelf-${p.id}-${i.sku ?? i.name}`);
    return !sameFace(m, like) || had.has(`${m.product}/${m.sku ?? ''}/${m.name}`) ? [] : [{ m, p, i, by: near(p) }];
  })).sort((a, b) => a.by - b.by || colorGap(a.m.color, like.color) - colorGap(b.m.color, like.color)).slice(0, most);
}
function Shelf({ job, like, onTake }: { job: Job; like: Material; onTake: (id: string, added: Material[]) => void }) {
  const { catalog, problem } = useCatalog(), list = useMemo(() => catalog ? shelfLike(catalog, job, like) : [], [catalog, job.materials, like]);
  if (!catalog) return <p className="hint">{problem || 'Looking in the catalog …'}</p>;
  return list.length ? <><h4>Real tile of this size, from the catalog</h4><ul aria-label="From the catalog">{list.map(({ m, p, i }) => <li key={m.id}><button title={`${p.maker} ${itemName(p, i)}`} onClick={() => {
    const { job: next, id } = useProduct(job, catalog, p, i); onTake(id, next.materials.filter(x => !job.materials.some(y => y.id === x.id)));
  }}><Look m={m} /><span>{i.name}<small>{p.maker} {tileSeries(p)}, {m.finish}</small></span></button></li>)}</ul></> : <p className="hint">The catalog has no other tile of exactly this size.</p>;
}

/** Trims shown at once. */
const TRIMS = 24;
/** Real edge trim in the height of the tile. */
function Trims({ job, thick, floor, onTake }: { job: Job; thick: number; floor: boolean; onTake: (id: string, added: Material[]) => void }) {
  const { catalog, problem } = useCatalog(), [words, setWords] = useState(''), had = new Set(job.materials.map(m => `${m.product}/${m.sku ?? ''}`)), list = useMemo(() => catalog ? trimFits(catalog, thick, floor, words) : [], [catalog, thick, floor, words]).filter(x => !had.has(`${x.p.id}/${x.i.sku ?? ''}`));
  if (!thick) return <p className="hint">Lay the tile first: its thickness decides the height of the trim.</p>;
  if (!catalog) return <p className="hint">{problem || 'Looking in the catalog …'}</p>;
  return <><h4>Real trim for tile {formatLength(thick, job.units)} thick</h4><input type="search" aria-label="Search trim" placeholder="Black, brass, QUADEC" value={words} onChange={e => setWords(e.target.value)} />
    {list.length ? <ul aria-label="From the catalog">{list.slice(0, TRIMS).map(({ p, i, high }) => <li key={`${p.id}/${i.sku ?? i.name}`}><button type="button" title={`${p.maker} ${itemName(p, i)}${i.sku ? `, item ${i.sku}` : ''}`} onClick={() => {
      const { job: next, id } = useProduct(job, catalog, p, i); onTake(id, next.materials.filter(x => !job.materials.some(y => y.id === x.id)));
    }}><i className="look-face"><KindArt kind="edge-profile" name={p.name} color={i.color ?? '#b9bcbd'} /></i><span>{p.name.split(', ')[0]}<small>{i.name.split(', ')[0]}, {formatLength(high, job.units)} high</small></span></button></li>)}</ul> : <p className="hint">{words ? 'Nothing in this height says that.' : 'The catalog has no edge trim in this height.'}</p>}
    {list.length > TRIMS && <p className="hint">{list.length - TRIMS} more: type a finish or a name.</p>}</>;
}

/** A row of the panel. `options` as for a list; one that is no material of the job, such as "None", is shown in words. */
export function LookRow<T extends string>({ label, name = label, value, options, onChange, job, beside, like, onTake, trim, before, inTable }: {
  label: string; /** What the list is called for who cannot see it. */ name?: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; job: Job;
  /** The tile a grout goes with. */ beside?: Material; /** The tile whose size new ones must have; offers the catalog. */ like?: Material; onTake?: (id: string, added: Material[]) => void; /** Offers real edge trim for tile this thick. */ trim?: { thick: number; floor: boolean };
  /** Stands in the picture where nothing is chosen. */ before?: ReactNode; /** In a table, which has the label already. */ inTable?: boolean;
}) {
  const [open, setOpen] = useState(false), id = useId(), units: Units = job.units, find = (v: string) => job.materials.find(m => m.id === v), now = find(value), color = beside?.color;
  const say = (m: Material) => isTile(m) ? m.product && calledSize({ name: m.name } as Item) || faceWords(m, n => formatLength(n, units).replace(/ (in|mm)$/, '').replace('≈ ', '')).replace(' × ', ' x ') : m.maker;
  const picks = <span className="with-look"><Choice label={name} value={value} options={options} onChange={onChange} />
    <button type="button" className="look-now" aria-label="See the choices as pictures" aria-describedby={id} aria-expanded={open} title="See the choices as pictures" onClick={e => { e.preventDefault(); setOpen(!open); }}>{now ? <Look m={now} beside={color} /> : before ?? <i className="look-face none" />}</button></span>;
  return <>{inTable ? <span id={id}>{picks}</span> : <label className="row"><span id={id}>{label}</span>{picks}</label>}
    {open && <div className="look-list"><ul aria-label="Pictures to choose from">{options.map(([v, text]) => { const m = find(v); return <li key={v} className={m ? undefined : 'words'}><button type="button" aria-pressed={v === value} onClick={() => { onChange(v); setOpen(false); }}>{m && <Look m={m} beside={color} />}<span>{m ? m.name : text}{m && <small>{[!m.name.includes(say(m)) && say(m), !m.verified && 'not checked'].filter(Boolean).join(', ')}</small>}</span></button></li>; })}</ul>
      {like && onTake && <Shelf job={job} like={like} onTake={(taken, added) => { onTake(taken, added); setOpen(false); }} />}
      {trim && onTake && <Trims job={job} {...trim} onTake={(taken, added) => { onTake(taken, added); setOpen(false); }} />}</div>}</>;
}
