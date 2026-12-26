// The design library as a wall of pictures: what is drawn by rule for the size of the surface, and the inlay project's drawings, sorted by what they show.
import { useEffect, useMemo, useRef, useState } from 'react';
import { drawingFits, fillOf, lineOf, MADE_ART, madeFits, madeKind, madeShelf, MOST_MADE, shelfOf, SHELVES, spokenName, waysOf, type MadeArt, type Shelf } from '../core/artShelf.ts';
import { colorWaysOf, inWay, wayWithTile, type Among } from '../core/colorWays.ts';
import { MAT } from '../core/inlay-engine.js';
import { smallestRect } from '../core/geometry.ts';
import { designSize, readDesigns, type InlayDesign } from '../core/inlayDesign.ts';
import type { Surface } from '../core/job.ts';
import type { Rating } from '../core/ratings.ts';
import { readFavorites, starred, writeFavorites } from '../core/favorites.ts';
import { NOT_STONE } from '../core/printed.ts';
import { newInlay } from '../core/starter.ts';
import { shared } from './shared.ts';
import { formatLength, inches, type Units } from '../core/units.ts';
import { plural } from '../core/words.ts';
import type { StonePiece } from '../view/stones.ts';
import { useDrawn } from './artDrawing.ts';
import { ColorWays, ringsOf } from './ColorWays.tsx';
import { OwnFace, PictureStone } from './PictureStone.tsx';
import { DesignPicture, loadGroups, type Group } from './designs.tsx';
import { LengthInput } from './fields.tsx';
import { openText } from './files.ts';
import { StoneFaces } from './Stones.tsx';
import './art.css';

// Made by tools/design-pictures.ts, so that the wall is there at once. Blooms and vines take seconds to draw, so they have one too, made at 48 x 48 in with tools/stone-sheet.ts; the chosen one is drawn to size.
const PICTURES = Object.fromEntries(Object.entries(import.meta.glob<string>('../assets/designs/*.webp', { eager: true, import: 'default' })).map(([path, url]) => [path.split('/').at(-1)!.slice(0, -5), url]));
type Entry = { id: string; name: string; shelf: Shelf; words: string; made?: MadeArt; design?: InlayDesign; rating?: Rating | null; from: string };
/** Kept beside the jobs, where the assistant sees them too. */
const favorites = shared<string[]>('favorites', 'tile-liked-designs', () => [], readFavorites, writeFavorites, (here, brought) => [...new Set([...here, ...brought])]);

/** A drawing whose parts are all plain shapes, as those made by rule are: shown at once, without cutting it. */
export function PlainPicture({ design, className, most = 420 }: { design: InlayDesign; className?: string; /** Pixels of its stone on the long side. */ most?: number }) {
  const made = MADE_ART.find(g => g.id === design.id), line = made && lineOf(made) === 'dark' ? '#6b6764' : made && lineOf(made) === 'pale' ? '#e9e5da' : '#8f8b84';
  const [w, h] = designSize(design), pieces = useMemo((): StonePiece[] => {
    const { layer, materials } = newInlay('art', '', '', design, [0, 0], [1, 1], [], ''), of = new Map(layer.stones.map(s => [s.code, materials.find(m => m.id === s.material)!]));
    return design.parts.flatMap((p, i) => { if (p.t !== 'shape') return []; const up = (r: [number, number][]) => r.map(([x, y]): [number, number] => [inches(x), -inches(y)]), outer = up(p.p as [number, number][]); return [{ tile: `P${i + 1}`, material: of.get(p.s)!, whole: smallestRect(outer), shape: { outer, holes: ((p as { holes?: [number, number][][] }).holes ?? []).map(up) } }]; });
  }, [design]);
  return <svg className={className} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true"><rect x={-w / 2} y={-h / 2} width={w} height={h} fill={MAT[design.stones[design.ground]]?.c ?? '#999'} />
    {design.parts.map((p, i) => p.t === 'shape' && <path key={i} fill={MAT[design.stones[p.s]]?.c ?? '#999'} stroke="#8f8b84" strokeWidth={0.07} fillRule="evenodd" d={ringsOf(p)} />)}
    <g transform={`scale(${1 / inches(1)})`}><StoneFaces layer="art" pieces={pieces} most={most} slab={512} /></g>
    <path fill="none" stroke={line} strokeWidth={Math.max(0.09, Math.max(w, h) / 420)} strokeLinejoin="round" d={design.parts.map(ringsOf).join('')} /></svg>;
}
/** Draws when it comes into view: a wall full of them at the size of a floor takes a moment. */
function Made({ of, size }: { of: MadeArt; size: [number, number] }) {
  const box = useRef<HTMLSpanElement>(null), [drawn, setDrawn] = useState<InlayDesign | null>(null);
  useEffect(() => {
    let wait = 0;
    const look = new IntersectionObserver(all => { if (all.some(e => e.isIntersecting)) { look.disconnect(); wait = window.setTimeout(() => { try { setDrawn(of.make(...size)); } catch { /* the name stays */ } }, 10); } }, { rootMargin: '200px' });
    look.observe(box.current!);
    return () => { look.disconnect(); clearTimeout(wait); };
  }, [of, size[0], size[1]]);
  return <span ref={box} className="art-face">{drawn && <PlainPicture design={drawn} />}</span>;
}

/** A thumbnail need not be as big as a hall: the same proportions, large enough to read. */
const thumb = (g: MadeArt, [w, h]: [number, number]): [number, number] => {
  const k = Math.min(1, 72 / Math.max(w, h)), a = w * k, b = h * k, up = Math.max(1, g.least[0] / a, g.least[1] / b);
  return [Math.min(MOST_MADE, a * up), Math.min(MOST_MADE, b * up)];
};

export function ArtGallery({ surface, among, pan, units, as, onPick, onNew, onClose }: { surface: Surface; among: Among; /** The free floor in front of a drain. */ pan: { size: [number, number] } | null; units: Units; as: 'inlay' | 'mosaic'; onPick: (d: InlayDesign, printed: boolean) => void; onNew: () => void; onClose: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]), [own, setOwn] = useState<Entry[]>([]), [error, setError] = useState(''), [shelf, setShelf] = useState<Shelf | 'all' | 'liked'>('all'), [find, setFind] = useState(''), [fits, setFits] = useState(false), [rejected, setRejected] = useState(false);
  const [way, setWay] = useState(1), [color, setColor] = useState<string | null>(null), [liked, setLiked] = useState<string[]>([]), [chosenId, setChosenId] = useState(''), [bringing, setBringing] = useState(false), [printed, setPrinted] = useState(false), fill = useMemo(() => fillOf(surface, pan), [surface, pan]), [size, setSize] = useState<[number, number]>(() => fill.map(n => Math.min(n, MOST_MADE)) as [number, number]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { let here = true; loadGroups().then(g => { if (here) setGroups(g); }, e => { if (here) setError(`The designs could not be read. ${(e as Error).message}`); }); return () => { here = false; }; }, []);
  const all = useMemo((): Entry[] => [...own, ...MADE_ART.map((g): Entry => ({ id: g.id, name: g.name, shelf: madeShelf(g), words: g.words, made: g, from: `${madeKind(g)}, drawn to size` })),
    ...groups.flatMap(g => g.designs.map(({ design, rating }): Entry => ({ id: design.id, name: spokenName(design.id), shelf: shelfOf(design.id), words: design.request ?? '', design, rating, from: '' })))
      // What the owner turned down comes last.
      .sort((a, b) => Number(a.rating?.verdict === 'reject') - Number(b.rating?.verdict === 'reject'))], [own, groups]);
  const canLie = (e: Entry) => e.made ? madeFits(e.made, fill) : drawingFits(e.design!, fill), word = find.trim().toLowerCase();
  const base = all.filter(e => (rejected || e.rating?.verdict !== 'reject') && (!fits || canLie(e)) && (!word || `${e.name} ${e.id} ${e.words} ${e.from} ${SHELVES[e.shelf]}`.toLowerCase().includes(word)));
  const list = base.filter(e => shelf === 'all' || (shelf === 'liked' ? liked.includes(e.id) : e.shelf === shelf)), chosen = all.find(e => e.id === chosenId) ?? null;
  const made = useDrawn(chosen?.made ? chosen.id : null, size, way), drawn = chosen?.design ? { design: chosen.design, problem: '' } : made, drawing = !!chosen && !drawn;
  // While it is drawn the last drawing of the same design stays, dimmed; for one just chosen its small picture stands there.
  const last = useRef<{ id: string; design: InlayDesign } | null>(null); if (chosen?.made && made?.design) last.current = { id: chosen.id, design: made.design };
  const plain = drawn?.design ?? (drawing && last.current?.id === chosen.id ? last.current.design : null), recolored = color && chosen?.made ? [wayWithTile(chosen.id, among), ...colorWaysOf(chosen.id)].find(w => w?.id === color) : undefined;
  const shown = useMemo(() => plain && recolored ? inWay(plain, recolored.id, among) : plain, [plain, recolored?.id, among]);
  useEffect(() => { let on = true; const read = () => void favorites.read().then(l => { if (on) setLiked(l); }, e => { if (on) setError((e as Error).message); }); read(); const stop = favorites.hear(read); return () => { on = false; stop(); }; }, []);
  const like = (id: string) => { const on = !liked.includes(id); setLiked(starred(liked, id, on)); void favorites.change(l => starred(l, id, on)).then(setLiked, e => setError((e as Error).message)); };
  const read = async () => {
    try {
      const file = await openText();
      if (!file) return;
      const more = readDesigns(file.text).map((design): Entry => ({ id: design.id, name: design.id, shelf: 'other', words: design.request ?? '', design, from: 'From your file' }));
      setError(''); setOwn(now => [...more, ...now.filter(x => !more.some(m => m.id === x.id))]); setShelf('all'); setFind(''); setColor(null); setChosenId(more[0].id);
    } catch (e) { setError(`That file could not be used. ${(e as Error).message}`); }
  };
  const count = (k: Shelf | 'all' | 'liked') => base.filter(e => k === 'all' || (k === 'liked' ? liked.includes(e.id) : e.shelf === k)).length, [w, h] = drawn?.design ? designSize(drawn.design).map(inches) : [0, 0];
  return <dialog ref={dialog} className="gallery" aria-label="Design library" onClose={onClose} onClick={e => { if (e.target === dialog.current) onClose(); }}><div>
    <header><h1>{bringing ? 'A picture into cut stone' : 'Design library'}</h1>{bringing ? <><span /><button onClick={() => setBringing(false)}>Back to the library</button></> : <><input type="search" aria-label="Search designs" placeholder="Search: star, wave, gardenia" value={find} onChange={e => setFind(e.target.value)} />
      <label><input type="checkbox" checked={fits} onChange={e => setFits(e.target.checked)} />Fits {surface.name}</label><span />
      <button onClick={read}>Open a design file</button><button onClick={onNew}>Start a new drawing</button></>}<button onClick={onClose}>Cancel</button></header>
    {bringing ? <PictureStone fill={fill} units={units} as={as} show={d => <PlainPicture design={d} most={1000} />} onPick={d => onPick(d, false)} /> : <div className="gallery-body">
      <nav aria-label="Kinds of designs">{([['all', 'All'], ['liked', 'Favorites'], ...Object.entries(SHELVES)] as [Shelf | 'all' | 'liked', string][]).filter(([k]) => k === 'all' || k === 'liked' || shelf === k || all.some(e => e.shelf === k && (rejected || e.rating?.verdict !== 'reject'))).map(([k, n]) => <button key={k} aria-pressed={shelf === k} onClick={() => setShelf(k)}>{n}<small>{count(k)}</small></button>)}
        <label><input type="checkbox" checked={rejected} onChange={e => setRejected(e.target.checked)} />Show those you rejected</label></nav>
      <div className="gallery-wall">{shelf === 'all' && !word && <button className="own-entry" onClick={() => setBringing(true)}><OwnFace /><span><b>Bring your own picture</b><small>A sketch, a logo or a flat illustration becomes pieces of stone that can be cut.</small></span></button>}{error && <p className="problem" role="alert">{error}</p>}
        {!list.length ? <p className="empty">{shelf === 'liked' && !liked.length ? 'No favorites yet. Press the star on a design to keep it here.' : 'No design matches. Try another word, another kind, or take off “Fits”.'}</p>
          : <ul>{list.map(e => <li key={e.id}><button className="art-card" data-design={e.id} aria-pressed={chosenId === e.id} onClick={() => { if (e.id !== chosenId) { setWay(1); setColor(null); } setChosenId(e.id); }}>
            {e.made && !PICTURES[e.id] ? <Made of={e.made} size={thumb(e.made, size)} /> : <span className="art-face">{PICTURES[e.id] ? <img src={PICTURES[e.id]} alt="" loading="lazy" /> : <DesignPicture design={e.design!} />}</span>}
            <b>{e.name}</b><small>{e.from || designSize(e.design!).map(n => formatLength(inches(n), units)).join(' × ')}{e.rating && ` (${e.rating.verdict})`}</small></button>
            <button className="art-star" aria-label={`Favorite: ${e.name}`} aria-pressed={liked.includes(e.id)} onClick={() => like(e.id)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.6l2.3 4.7 5.2.7-3.8 3.6.9 5.1L10 14.3l-4.6 2.4.9-5.1L2.5 8l5.2-.7z" /></svg></button></li>)}</ul>}</div>
      {chosen && <section aria-label="Chosen design"><div className="art-large" aria-busy={drawing}>{shown ? chosen.made ? <PlainPicture design={shown} most={1000} /> : <DesignPicture key={chosen.id} design={shown} /> : drawing && PICTURES[chosen.id] ? <img src={PICTURES[chosen.id]} alt="" /> : null}{drawing && <p className="cutting-note" role="status">Drawing…</p>}</div>
        <h2>{chosen.name}</h2>{chosen.words && <p>{recolored ? `The same drawing in other stones: ${recolored.words}.` : chosen.words}</p>}
        {drawn?.problem && <p className="problem">{drawn.problem}</p>}
        {chosen.made ? <><p className="hint">Drawn by rule for the size you give, so that every edge ends on purpose. Starts as large as {surface.name}.</p>
          <div className="art-size"><label>Width<LengthInput label="Design width" units={units} min={inches(12)} max={inches(MOST_MADE)} value={inches(size[0])} onChange={mm => setSize([mm / inches(1), size[1]])} /></label>
            <label>Height<LengthInput label="Design height" units={units} min={inches(12)} max={inches(MOST_MADE)} value={inches(size[1])} onChange={mm => setSize([size[0], mm / inches(1)])} /></label></div>
          {waysOf(chosen.made) > 1 && <p className="art-ways"><button onClick={() => setWay(way % waysOf(chosen.made!) + 1)}>Draw it another way</button><small>{drawing ? '' : `${way} of ${waysOf(chosen.made)}`}</small></p>}
          {plain && <ColorWays design={plain} among={among} way={color} onPick={setColor} />}
          {drawn?.design && <p className="hint">About {plural(drawn.design.parts.length, 'piece')} of stone{as === 'mosaic' ? ' as drawn, laid in chips' : ''}. {surface.outline.length !== 4 || surface.openings.length ? 'It is cut off at openings and slanted edges of the surface.' : ''}</p>}</>
          : <p className="hint">{formatLength(w, units)} × {formatLength(h, units)}. {canLie(chosen) ? 'It is made smaller if the surface is smaller, and can be sized afterwards.' : 'That is more than twice the size of this surface, so its small pieces will be too thin.'}</p>}
        <p className="art-made"><label>Made as <select value={printed ? 'printed' : 'cut'} onChange={e => setPrinted(e.target.value === 'printed')}><option value="cut">{as === 'mosaic' ? 'Cut stone chips' : 'Cut stone'}</option><option value="printed">Printed tile</option></select></label></p>
        {printed && <p className="hint">{NOT_STONE} You can change it to cut stone later, and back.</p>}
        <button className="main" disabled={!drawn?.design || !shown} onClick={() => onPick(shown!, printed)}>Place it</button></section>}
    </div>}</div></dialog>;
}
