// The gallery: large pictures of the user's own designs and of the samples, by room. One is shown over the whole window, to go through with a customer.
// Which tile it wears is said beside it; who it was made for is not.
import { useEffect, useMemo, useRef, useState } from 'react';
import { galleryTile, hide, readHidden, ROOMS as KINDS, sampleKey, tileWords, writeHidden, type GalleryTile, type RoomKind } from '../core/gallery.ts';
import type { Job } from '../core/job.ts';
import { plural } from '../core/words.ts';
import type { Opened } from './files.ts';
import './gallery-view.css';
import { finishedUrl, hear, listGallery, openKept, pictureUrl, type Hung, type Listed } from './home.ts';
import { Icon, Mark } from './icons.tsx';
import { ROOMS, sampleJob, SAMPLES } from './samples.ts';
import { shared } from './shared.ts';
import { switchTheme } from './theme.ts';

const hidden = shared<string[]>('gallery', 'tile-gallery', () => [], readHidden, writeHidden, (here, brought) => [...new Set([...here, ...brought])]);

type Shown = { url: string; name: string; old: boolean };
type Piece = { key: string; own: boolean; name: string; words: string; /** Not known yet for a sample that nobody looked at. */ room: RoomKind | null; tile: GalleryTile[] | null; ratio: number; /** Finished pictures, or the one of its card. */ pictures: Shown[]; /** Only the small drawing of its card is there. */ small: boolean; job: () => Promise<Opened> };

/** So many quick pictures are made by themselves; `view/quick.ts` keeps as many. */
const QUICK = 12;
const larger = async (job: Job) => (await import('../view/quick.ts')).quickPicture(job);
/** The room of each sample, so that thirty jobs need not be read to sort them. `tests/gallery.test.ts` compares it with the samples. */
export const SAMPLE_ROOMS: Record<string, RoomKind> = {
  'emerald-shower': 'shower', 'white-star-tub': 'tub', 'green-to-white-shower': 'shower', 'green-kitchen': 'kitchen', 'deep-water-shower': 'shower', 'herringbone-shower': 'shower', 'hill-country-shower': 'shower', 'marble-bathroom': 'shower',
  'painted-kitchen': 'kitchen', 'corner-shower': 'shower', 'restaurant-bar': 'wall', 'rose-wall-bath': 'tub', 'mural-wall': 'wall', 'walk-in-shower': 'shower', entryway: 'floor', 'kitchen-backsplash': 'kitchen', 'mosaic-panel': 'wall',
  'golden-string-bar': 'wall', 'cube-kitchen': 'kitchen', 'star-entry': 'floor', 'curtain-powder-room': 'wall', 'tree-ring-tub': 'tub',
};

const ofJob = (h: Hung): Piece => {
  const card = pictureUrl({ id: h.id, picture: h.picture } as Listed);
  return { key: h.id, own: true, name: h.name, words: tileWords(h.tile), room: h.room, tile: h.tile, ratio: h.pictures[0] ? h.pictures[0].width / h.pictures[0].height : 1.5, small: h.drawn,
    pictures: h.pictures.length ? h.pictures.map(p => ({ url: finishedUrl(h.id, p.id, h.at), name: p.name, old: p.old })) : card ? [{ url: card, name: h.name, old: false }] : [], job: () => openKept(h.id) };
};
const ofSample = (home: boolean) => (s: (typeof SAMPLES)[number]): Piece => ({ key: sampleKey(s.file), own: false, name: s.name, words: s.words, room: SAMPLE_ROOMS[s.file] ?? null, tile: null, ratio: 1.5, small: false, pictures: [{ url: s.picture, name: s.name, old: false }],
  job: async () => ({ job: await sampleJob(s.file), file: null, saved: false, ...home ? { kept: null } : {} }) });

export function GalleryView({ home, onClose, onOpen }: { home: boolean; onClose: () => void; onOpen: (o: Opened) => void }) {
  const [hung, setHung] = useState<Hung[] | null>(home ? null : []), [out, setOut] = useState<string[]>([]), [room, setRoom] = useState<RoomKind | null>(null), [whose, setWhose] = useState<'all' | 'own' | 'samples'>('all'), [away, setAway] = useState(false), [at, setAt] = useState<string | null>(null), [error, setError] = useState('');
  const fail = (e: unknown) => setError((e as Error).message);
  useEffect(() => {
    let on = true;
    const jobs = () => { if (home) listGallery().then(h => { if (on) setHung(h); }, e => { if (on) { setHung([]); fail(e); } }); }, list = () => void hidden.read().then(l => { if (on) setOut(l); }, fail);
    jobs(); list();
    const stop = hidden.hear(list), deaf = home ? hear(t => { if (t.type === 'job' || t.type === 'removed' || t.type === 'back') jobs(); }) : () => {};
    return () => { on = false; stop(); deaf(); };
  }, []);
  const all = useMemo(() => [...(hung ?? []).map(ofJob), ...[...ROOMS, ...SAMPLES].map(ofSample(home))], [hung]);
  const own = all.some(p => p.own), mine = (p: Piece) => !own || whose === 'all' || p.own === (whose === 'own'), there = all.filter(p => mine(p) && !out.includes(p.key)), gone = all.filter(p => mine(p) && out.includes(p.key));
  const from = away ? gone : there, kinds = (Object.keys(KINDS) as RoomKind[]).map(k => [k, from.filter(p => p.room === k).length] as const).filter(([, n]) => n), pick = kinds.some(([k]) => k === room) ? room : null, shown = from.filter(p => !pick || p.room === pick);
  // Where nobody took a picture, the live 3D view makes one, one after the other. They are shown, not kept.
  const [quick, setQuick] = useState<Record<string, string>>({}), bare = there.filter(p => p.small).slice(0, QUICK).map(p => p.key).join(' ');
  useEffect(() => {
    let on = true;
    const wait = setTimeout(async () => {
      for (const p of all.filter(p => bare.split(' ').includes(p.key))) { if (!on) return; if (quick[p.key]) continue; try { const jpeg = await larger((await p.job()).job); if (on) setQuick(q => ({ ...q, [p.key]: jpeg })); } catch { /* its drawing stays */ } }
    }, 600);
    return () => { on = false; clearTimeout(wait); };
  }, [bare, hung]);
  const move = (p: Piece, on: boolean) => { setError(''); setOut(o => hide(o, p.key, on)); if (!on && gone.length === 1) setAway(false); void hidden.change(l => hide(l, p.key, on)).then(setOut, e => { fail(e); void hidden.read().then(setOut, () => {}); }); };
  const open = (p: Piece) => p.job().then(onOpen, e => { setAt(null); fail(e); }), i = shown.findIndex(p => p.key === at);
  return <main className="gallery-view">
    <header><button className="bare" onClick={onClose}><Icon name="back" />Start page</button><h1>Gallery</h1>
      {own && <div className="switch" role="group" aria-label="Whose designs">{([['all', 'All'], ['own', 'Yours'], ['samples', 'Samples']] as const).map(([k, words]) => <button key={k} aria-pressed={whose === k} onClick={() => setWhose(k)}>{words}</button>)}</div>}
      <button className="bare theme" aria-label="Light or dark" title="Light or dark" onClick={switchTheme}><Icon name="light" /><Icon name="dark" /></button></header>
    <div className="rooms" role="group" aria-label="Rooms"><button aria-pressed={!pick} onClick={() => setRoom(null)}>All rooms <b>{from.length}</b></button>{kinds.map(([k, n]) => <button key={k} aria-pressed={pick === k} onClick={() => setRoom(pick === k ? null : k)}>{KINDS[k]} <b>{n}</b></button>)}
      {(gone.length > 0 || away) && <button className="bare away" aria-pressed={away} onClick={() => { setAway(!away); setRoom(null); }}>{away ? 'Back to the gallery' : `Taken out (${gone.length})`}</button>}</div>
    {error && <p className="problem" role="alert">{error}</p>}
    {away && <p className="hint">These do not hang in the gallery. The jobs themselves are as they were.</p>}
    {hung === null ? <p className="hint" role="status">Hanging the pictures…</p> : !shown.length ? <p className="hint">{away ? 'Nothing is taken out.' : 'Nothing hangs here.'}</p>
      : <ul className="hung">{shown.map(p => <Framed key={p.key} piece={p} quick={quick[p.key]} away={away} onShow={() => setAt(p.key)} onMove={() => move(p, !away)} />)}<li className="rest" aria-hidden="true" /></ul>}
    {i >= 0 && <Large key={shown[i].key} piece={shown[i]} place={`${i + 1} of ${shown.length}`} onStep={shown.length > 1 ? by => setAt(shown[(i + by + shown.length) % shown.length].key) : null} onOpen={() => void open(shown[i])} onClose={() => setAt(null)} />}
  </main>;
}

/** Pictures keep their own shape; those of a row share its height. */
function Framed({ piece: p, quick, away, onShow, onMove }: { piece: Piece; quick?: string; away: boolean; onShow: () => void; onMove: () => void }) {
  const [ratio, setRatio] = useState(p.ratio), [first] = p.pictures;
  return <li style={{ '--ratio': Math.max(0.7, Math.min(2.2, ratio)) } as React.CSSProperties}>
    <button className="frame" aria-label={`Show ${p.name} large`} data-piece={p.key} onClick={onShow}>{first ? <img src={quick ?? first.url} alt="" loading="lazy" onLoad={e => { if (!p.tile) return; setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight); }} /> : <span className="none"><Mark /></span>}
      <span className="label"><b>{p.name}</b><small>{p.words}</small>{p.pictures.length > 1 && <small className="many">{plural(p.pictures.length, 'picture')}</small>}</span></button>
    <button className="take" aria-label={`${away ? 'Put back' : 'Take out'} ${p.name}`} title={away ? 'Hang it in the gallery again' : 'Take it out of the gallery. The job stays.'} onClick={onMove}>{away ? 'Put back' : 'Take out'}</button></li>;
}

/** One design over the whole window. Arrow keys go on, Escape goes back. */
function Large({ piece: p, place, onStep, onOpen, onClose }: { piece: Piece; place: string; onStep: ((by: 1 | -1) => void) | null; onOpen: () => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [n, setN] = useState(0), [tile, setTile] = useState(p.tile), [quick, setQuick] = useState<string | null>(null), [making, setMaking] = useState(false), picture = p.pictures[n], swipe = useRef<number | null>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  // A sample says its tile once it is looked at. A job with only a small picture gets a larger one from the live 3D view; it is shown, not kept.
  useEffect(() => {
    let on = true;
    const make = async (job: Job) => { setMaking(true); try { const jpeg = await larger(job); if (on) setQuick(jpeg); } catch { /* the small one stays */ } finally { if (on) setMaking(false); } };
    const wait = setTimeout(() => { if (p.small || !p.tile) void p.job().then(o => { if (!on) return; setTile(galleryTile(o.job)); if (p.small) void make(o.job); }, () => {}); }, 250);
    return () => { on = false; clearTimeout(wait); };
  }, []);
  const url = quick ?? picture?.url;
  return <dialog ref={box} className="gallery-large" aria-label={p.name} onClose={onClose} onKeyDown={e => { if (onStep && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); onStep(e.key === 'ArrowRight' ? 1 : -1); } }}
    onPointerDown={e => { swipe.current = e.pointerType === 'mouse' ? null : e.clientX; }} onPointerUp={e => { const by = swipe.current === null ? 0 : e.clientX - swipe.current; swipe.current = null; if (onStep && Math.abs(by) > 60) onStep(by < 0 ? 1 : -1); }}>
    <div className="scene">{url ? <img src={url} alt={`${p.name}: ${p.words}`} draggable={false} /> : <span className="none"><Mark /></span>}
      {onStep && <><button className="step" aria-label="Design before" onClick={() => onStep(-1)}><Icon name="back" /></button><button className="step next" aria-label="Next design" onClick={() => onStep(1)}><Icon name="back" /></button></>}
      {making && <span className="making" role="status">Making a larger picture…</span>}</div>
    <footer><div><h2>{p.name}</h2><p>{picture?.old ? 'Taken before the design was last changed. ' : ''}{tile?.length ? '' : p.words}</p>
      {!!tile?.length && <ul className="tiles" aria-label="Tile">{tile.map(t => <li key={`${t.name} ${t.maker}`}><i style={{ background: t.color }} />{t.name}{t.maker && <small>{t.maker}</small>}</li>)}</ul>}</div>
      {p.pictures.length > 1 && <div className="others" role="group" aria-label="Pictures of this design">{p.pictures.map((x, i) => <button key={x.url} aria-pressed={i === n} aria-label={x.name} title={x.name} onClick={() => setN(i)}><img src={x.url} alt="" /></button>)}</div>}
      <div className="does"><small>{place}</small><button onClick={() => box.current?.close()}>Back to the gallery</button><button className="main" onClick={onOpen}>Open this design</button></div></footer>
  </dialog>;
}
