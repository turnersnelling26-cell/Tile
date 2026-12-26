// Two to four tiles, patterns or grouts beside each other over the whole window, for a contractor who stands with a client: each laid as it would be, all to
// one scale, or each in the room, seen from the same place. One press lays the one that was chosen. What is marked is kept while the job is open.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { bounds } from '../core/geometry.ts';
import { isTile, type FieldLayer, type Job, type Surface } from '../core/job.ts';
import { faceArea } from '../core/tileShape.ts';
import { formatCut, formatLength } from '../core/units.ts';
import { Icon } from './icons.tsx';
import { Laid, laidPaths } from './LaidPicture.tsx';

/** More than this and the pictures are too small to judge. */
export const MOST = 4;
export type Side = { key: string; title: string; sub: string; note: string; bad: boolean; /** Laid already. */ now: boolean; /** What to know of it, in a few words each. */ facts: (readonly [name: string, says: string])[];
  /** How it is laid; the job holds all the layer names. */ job: Job; layer: FieldLayer; /** The whole job with it. */ worn: () => Job };

/** mm across each picture: enough to see how the largest tile runs, but no more of a small one than can be drawn at once. */
function scaleOf(sides: Side[], tall: number, close: boolean): number {
  const tiles = sides.flatMap(s => s.job.materials.filter(m => m.id === s.layer.material && isTile(m))), long = Math.max(...tiles.map(m => Math.max(...m.size))), small = Math.min(...tiles.map(faceArea));
  return Math.min(Math.max(long * (close ? 0.75 : 2.1), close ? 200 : 420), Math.sqrt(2500 * small / tall));
}

const Drawn = ({ side, wide, tall }: { side: Side; wide: number; tall: number }) => {
  const laid = useMemo(() => laidPaths(side.job, side.layer, wide, tall), [side.key, side.job.materials, JSON.stringify(side.layer), wide, tall]), grout = side.job.materials.find(m => m.id === side.layer.grout)?.color ?? '#cfcfcb';
  return laid ? <Laid {...laid} grout={grout} detail={512} /> : <span className="laid" />;
};

/** The room with it, from where the surface is seen best. The place is the same for all, or they could not be compared. */
function InRoom({ side, surface, tall }: { side: Side; surface: Surface; tall: number }) {
  const [made, setMade] = useState<string | null>(null), [wrong, setWrong] = useState('');
  useEffect(() => {
    let on = true; setMade(null); setWrong('');
    void (async () => {
      const [{ quickPicture }, { photo, straightOn, wholeRoom }] = await Promise.all([import('../view/quick.ts'), import('../view/camera.ts')]);
      const job = side.worn(), b = bounds([surface.outline]), large = (b.x1 - b.x0) * (b.y1 - b.y0) > 1.5e6, look = surface.type === 'floor' ? photo({ ...job, layers: job.layers.filter(l => l.surface === surface.id || job.surfaces.find(s => s.id === l.surface)?.type !== 'floor') } /* this floor, not all of them */, 'floor', 1 / tall) ?? straightOn(surface, 1 / tall) : large || surface.name.includes('iche') ? photo(job, 'front', 1 / tall) ?? wholeRoom(job, 1 / tall) : straightOn(surface, 1 / tall);
      const url = await quickPicture({ ...job, views: [{ id: 'side', name: 'side', ...look }] }); if (on) setMade(url);
    })().catch(e => { if (on) setWrong((e as Error).message); });
    return () => { on = false; };
  }, [side.key, surface.id]);
  return made ? <img src={made} alt="" /> : <span className="waiting">{wrong || 'Taking the picture'}</span>;
}

export function SideBySide({ what, sides, surface, onUse, onDrop, onClose }: { what: string; sides: Side[]; surface: Surface; onUse: (key: string) => void; /** Takes one away; null where it cannot be. */ onDrop: (key: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), row = useRef<HTMLUListElement>(null), [tall, setTall] = useState(0), [room, setRoom] = useState(false), units = sides[0].job.units;
  useEffect(() => { box.current!.showModal(); }, []);
  useEffect(() => { if (!box.current!.contains(document.activeElement)) box.current!.focus(); }, [sides.length]); // the button that took one away is gone, and keys would land outside
  // The pictures take what room there is, so their height is only known once they stand there.
  useLayoutEffect(() => {
    const see = () => { const p = row.current?.querySelector('.side-picture')?.getBoundingClientRect(); if (p?.width) setTall(Math.max(0.3, Math.round(p.height / p.width * 10) / 10)); };
    see(); const watch = new ResizeObserver(see); watch.observe(row.current!); return () => watch.disconnect();
  }, [sides.length]);
  const wide = tall ? scaleOf(sides, tall, what === 'grout') : 0;
  // Keys stay in here: outside they open steps and undo.
  return <dialog ref={box} className="lineup" tabIndex={-1} aria-label={`Compare ${what} side by side`} onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); onClose(); }}>
    <header><h2>Which {what}?</h2><p>{surface.name}{room ? '' : wide ? `. All to one scale: each picture is about ${formatLength(units === 'in' ? Math.round(wide / 25.4) * 25.4 : Math.round(wide / 10) * 10, units)} across` : ''}</p>
      <div className="tabs" role="group" aria-label="How to see them"><button aria-pressed={!room} onClick={() => setRoom(false)}>Up close</button><button aria-pressed={room} onClick={() => setRoom(true)}>In the room</button></div>
      <button className="bare" aria-label="Close the comparison" title="Close (Esc)" onClick={onClose}>×</button></header>
    <ul ref={row} data-count={sides.length}>{sides.map(s => <li key={s.key} aria-label={s.title} data-now={s.now || undefined}>
      <div className="side-picture">{!tall ? null : room ? <InRoom side={s} surface={surface} tall={tall} /> : <Drawn side={s} wide={wide} tall={tall} />}</div>
      <div className="side-name"><b>{s.title}</b><small>{s.sub}</small></div>
      <dl>{s.facts.map(([name, says]) => <div key={name}><dt>{name}</dt><dd>{says}</dd></div>)}{s.note && <div className={s.bad ? 'problem' : 'caution'}><dt>Check</dt><dd>{s.note}</dd></div>}</dl>
      <div className="side-take">{s.now ? <span><Icon name="good" />Laid now</span> : <button className="main" onClick={() => onUse(s.key)}>Use this {what}</button>}
        {sides.length > 2 && <button className="bare" aria-label={`Take ${s.title} away`} title="Take it away" onClick={() => onDrop(s.key)}>×</button>}</div></li>)}</ul>
    <p className="hint">Drawn by the app, not the maker’s picture. Hold a real sample to the light of the room before you order.</p>
  </dialog>;
}

export const jointWords = (l: FieldLayer, job: Job) => { const g = job.materials.find(m => m.id === l.grout); return `${g ? `${g.product ? g.name.split(', ').find(x => x.startsWith('#')) ?? g.name : g.name}, ` : ''}${formatCut(l.joint, job.units)}`; };
