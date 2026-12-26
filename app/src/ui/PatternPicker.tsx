// The library of our own patterns for decorated tile, with their other drawings and colors, seen as a small wall before one is chosen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FIELDS_OF_OURS, MANNERS, patternCard, secondChoice, type PatternAsk } from '../core/patternLay.ts';
import { svgUrl } from '../core/prints.ts';
import type { TilePattern } from '../core/tilePatterns.ts';
import { plural } from '../core/words.ts';
import type { Sketch } from '../core/tileSketch.ts';
import { TileSketch } from './TileSketch.tsx';
import './art.css';

const cards = new Map<string, string>();
const cardOf = (t: TilePattern): string => { let c = cards.get(t.id); if (!c) cards.set(t.id, c = svgUrl(patternCard(t))); return c; };
export function PatternPicker({ start, border: had, drawn, onPick, onDraw, onClose }: { start: PatternAsk | null; border: boolean; /** The tile the user drew that lies there now, to be changed. */ drawn?: { sketch: Sketch; name: string } | null; onPick: (ask: PatternAsk, border: boolean) => void; /** A tile the user drew: its SVG, how the tiles are turned, and its name. */ onDraw?: (svg: string, turns: number[][], name: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), [manner, setManner] = useState<TilePattern['manner'] | 'all'>('all'), [ask, setAsk] = useState<PatternAsk | null>(start), [border, setBorder] = useState(had), [drawing, setDrawing] = useState<'new' | 'again' | null>(null), [more, setMore] = useState(!!start && secondChoice(start.id));
  useEffect(() => { dialog.current?.showModal(); }, []);
  // What critics thought less of waits behind “More patterns”; a kind that has nothing else shows it at once.
  const all = FIELDS_OF_OURS.filter(t => manner === 'all' || t.manner === manner), first = all.filter(t => !secondChoice(t.id)), list = first.length ? first : all, second = first.length ? all.filter(t => secondChoice(t.id)) : [], t = FIELDS_OF_OURS.find(t => t.id === ask?.id), large = useMemo(() => t && ask ? svgUrl(patternCard(t, ask.way, ask.colors, 6)) : '', [t, ask]);
  const colorOf = (key: string, hex: string) => ask?.colors[key] ?? hex, set = (patch: Partial<PatternAsk>) => setAsk(a => a && { ...a, ...patch });
  const card = (t: TilePattern) => <li key={t.id}><button className="art-card" data-pattern={t.id} aria-pressed={ask?.id === t.id} onClick={() => setAsk({ id: t.id, way: 0, colors: {} })}><span className="art-face"><img src={cardOf(t)} alt="" loading="lazy" /></span><b>{t.name}</b><small>{MANNERS[t.manner]}</small></button></li>;
  return <><dialog ref={dialog} className="gallery patterns" aria-label="Tile patterns" onClose={onClose} onClick={e => { if (e.target === dialog.current) onClose(); }}><div>
    <header><h1>Tile patterns</h1><span />{onDraw && drawn && <button className="draw-own" onClick={() => setDrawing('again')}>Change the drawing</button>}{onDraw && <button className="draw-own" onClick={() => setDrawing('new')}>Draw your own tile</button>}<button onClick={onClose}>Cancel</button></header>
    <div className="gallery-body">
      <nav aria-label="Kinds of patterns">{([['all', 'All'], ...Object.entries(MANNERS)] as [TilePattern['manner'] | 'all', string][]).map(([k, words]) => <button key={k} aria-pressed={manner === k} onClick={() => setManner(k)}>{words}<small>{FIELDS_OF_OURS.filter(t => k === 'all' || t.manner === k).length}</small></button>)}</nav>
      <div className="gallery-wall"><ul>{list.map(card)}</ul>{second.length > 0 && <><button className="more-patterns" aria-expanded={more} onClick={() => setMore(m => !m)}>{more ? 'Fewer patterns' : `More patterns (${second.length})`}</button>{more && <ul>{second.map(card)}</ul>}</>}</div>
      {t && ask && <section aria-label="Chosen pattern"><div className="art-large"><img src={large} alt={`${t.name} on a small wall`} /></div>
        <h2>{t.name}</h2><p>{t.about}</p>
        {t.ways > 1 && <p className="art-ways"><button onClick={() => set({ way: (ask.way + 1) % t.ways })}>Draw it another way</button><small>{ask.way + 1} of {t.ways}</small></p>}
        <div className="order"><button aria-pressed={!Object.keys(ask.colors).length} onClick={() => set({ colors: {} })}>As drawn</button>{t.colorWays.map(w => <button key={w.id} aria-pressed={Object.entries(w.colors).every(([k, v]) => ask.colors[k] === v)} onClick={() => set({ colors: w.colors })}>{w.name}</button>)}</div>
        <div className="tile-colors">{t.colors.map(c => <label key={c.key}><input type="color" aria-label={`Color: ${c.name}`} value={colorOf(c.key, c.hex)} onChange={e => set({ colors: { ...ask.colors, [c.key]: e.target.value } })} />{c.name}</label>)}</div>
        {t.border && <label className="tick"><input type="checkbox" checked={border} onChange={e => setBorder(e.target.checked)} />With its border and corners round the field</label>}
        <p className="hint">Drawn by this app, so you may use it. {plural(t.colors.length, 'color')}. Screens and glazes differ: fire a test tile of each.</p>
        <button className="main" onClick={() => onPick(ask, border && !!t.border)}>Put it on the tile</button></section>}
    </div></div></dialog>{drawing && onDraw && <TileSketch start={drawing === 'again' ? drawn : null} onClose={() => setDrawing(null)} onDone={onDraw} />}</>;
}
