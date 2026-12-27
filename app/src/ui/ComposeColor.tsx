// Tile by color in the composer (ComposeWall.tsx): a color by swatch, by word or freely, then the nearest real tile as it would lie on the wall. The swatches are those of the catalog screen too.
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { withPattern } from '../core/companions.ts';
import type { Job, Material } from '../core/job.ts';
import { wantedColor } from '../core/nearColor.ts';
import type { Catalog } from '../core/products.ts';
import type { Family } from '../core/readyCompositions.ts';
import { lab } from '../core/wear.ts';
import { newField } from '../core/starter.ts';
import { tilesByColor, type ColorTile } from './ComposeByColor.ts';
import { Icon } from './icons.tsx';
import { LaidPicture } from './LaidPicture.tsx';
import './ComposeColor.css';

/** Colors people name most for tile, to begin from. Any other comes from the color field beside them. */
const BEGIN = [['White', '#f1efe9'], ['Cream', '#e6dac0'], ['Sand', '#cdb796'], ['Clay', '#b5714f'], ['Rust', '#8c4a30'], ['Ochre', '#c08a3c'], ['Blush', '#d9b3a6'], ['Sage', '#a3ac91'], ['Forest', '#2f4a3a'], ['Teal', '#2f6f75'], ['Sky', '#a5bfcd'], ['Navy', '#26364f'], ['Grey', '#9a9a96'], ['Black', '#26272a']] as const;
/** Pressed again, a swatch lets go of its color (''). */
export const ColorSwatches = ({ color, onColor, named = false }: { color: string; onColor: (hex: string) => void; /** With the name written out. */ named?: boolean }) => <>
  {BEGIN.map(([name, hex]) => <button key={hex} className="bare swatch" title={name} aria-label={name} aria-pressed={color === hex} style={{ background: hex }} onClick={() => onColor(color === hex ? '' : hex)}>{named && <span data-dark={lab(hex)[0] < 56 ? '' : undefined}>{name}</span>}</button>)}
  <label className="any" title="Any color"><input type="color" aria-label="Any color" value={color || '#8a9a7b'} onChange={e => onColor(e.target.value)} />Any color</label></>;

/** What was looked for: it stays while one tile after another is tried on. */
export type Search = { color: string; words: string; /** How far the tiles were scrolled. */ at: number };
export const NO_SEARCH: Search = { color: '', words: '', at: 0 };

const GROUT = { id: 'grout', type: 'grout', color: '#d3cec4' } as Material;
/** Its tile laid the way it would lie on the wall. */
const AsLaid = memo(function AsLaid({ t }: { t: ColorTile }) {
  const { job, layer } = useMemo(() => { const job = { materials: [t.m, GROUT], layers: [], surfaces: [], units: 'in' } as unknown as Job, l = { ...newField('field', 'Field tile', 'picture', t.m.id, GROUT.id), rotationDeg: t.family.turned }; return { job, layer: withPattern(job, l, t.family.pattern)?.layer ?? l }; }, [t]);
  return <LaidPicture job={job} layer={layer} />;
});
/** Arrow keys go from picture to picture, as they lie. */
export const arrows = (e: KeyboardEvent<HTMLElement>) => {
  const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key], here = (e.target as HTMLElement).closest('button'); if (!d || !here) return; e.preventDefault();
  const a = here.getBoundingClientRect(), far = (b: DOMRect) => { const [x, y] = [b.left + b.width / 2 - a.left - a.width / 2, b.top + b.height / 2 - a.top - a.height / 2], on = x * d[0] + y * d[1], off = Math.abs(x * d[1]) + Math.abs(y * d[0]); return on > 4 ? on + 4 * off : Infinity; };
  const [next] = [...e.currentTarget.querySelectorAll('button')].map(b => ({ b, n: far(b.getBoundingClientRect()) })).filter(x => x.n < Infinity).sort((p, q) => p.n - q.n); next?.b.focus();
};

export function TileByColor({ catalog, wet, search, chosen, onPick, onDone }: { catalog: Catalog; wet: boolean; search: RefObject<Search>; /** The one that is tried on. */ chosen: Family | null; onPick: (f: Family) => void; /** To the pictures it can make. Null while there is no tile yet. */ onDone: (() => void) | null }) {
  const [{ color, words }, setSearch] = useState(search.current), wanted = useDeferredValue(color), tiles = useMemo(() => wanted ? tilesByColor(catalog, wanted, wet) : [], [catalog, wanted, wet]), list = useRef<HTMLUListElement>(null), field = useRef<HTMLInputElement>(null);
  const to = (s: Partial<Search>) => { search.current = { ...search.current, at: 0, ...s }; setSearch(search.current); if (list.current) list.current.scrollTo(0, 0); }, unknown = words.trim().length > 2 && !wantedColor(words);
  // The tray is made anew for every tile: the pictures stand where they stood, and the keyboard goes on from the one that was pressed.
  useEffect(() => { const ul = list.current, own = ul?.querySelector<HTMLElement>('[aria-pressed=true]'); if (ul) { ul.scrollTop = search.current.at; ul.scrollLeft = search.current.at; } if (own) own.focus({ preventScroll: true }); else if (!matchMedia('(pointer: coarse)').matches) field.current?.focus({ preventScroll: true }); }, []);
  return <div className="compose-color" data-open={color ? undefined : ''}>
    <div className="color-ask">
      <h3>{onDone && <button className="bare" aria-label="Back to the pictures" title="Back to the pictures" onClick={onDone}><Icon name="back" /></button>}<span>Which color?</span></h3>
      <input ref={field} type="search" aria-label="A color in words" placeholder="Sage, dusty rose, terracotta" value={words} onChange={e => { const said = wantedColor(e.target.value); to({ words: e.target.value, ...said ? { color: said.color } : {} }); }} />
      <div className="color-swatches" role="group" aria-label="Colors"><ColorSwatches color={color} named onColor={c => to({ color: c, words: '' })} /></div>
      {unknown && <p role="status">No color goes by that name here. Try “dark moss” or press one.</p>}
      {chosen && onDone && <button className="color-next" onClick={onDone}><span>Choose the picture</span><Icon name="back" /></button>}
    </div>
    {color && <ul ref={list} className="color-tiles" aria-label="Tile near this color" onKeyDown={arrows} onScroll={e => { search.current.at = Math.max(e.currentTarget.scrollTop, e.currentTarget.scrollLeft); }}>
      {tiles.map(t => <li key={t.family.id}><button aria-pressed={chosen?.id === t.family.id} title={`${t.family.tile}. In ${t.family.tones.length} tones that go together`} onClick={() => onPick(t.family)}>
        <AsLaid t={t} /><i className="color-tones" aria-hidden="true">{t.family.tones.map(([n, c]) => <i key={n} style={{ background: c }} />)}</i>
        <span><b>{t.family.name}</b><small>{t.family.tile}</small><small>{t.near[0].toUpperCase() + t.near.slice(1)}</small></span></button></li>)}
      {!tiles.length && wanted === color && <li className="empty">No tile near this color comes in several tones.</li>}</ul>}
  </div>;
}
