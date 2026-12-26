// The same drawing in other stones, each as a small picture: in the design library, and beside the stones of a design that is laid.
import { useMemo } from 'react';
import { lineOf, MADE_ART } from '../core/artShelf.ts';
import { otherWays, type Among } from '../core/colorWays.ts';
import { MAT } from '../core/inlay-engine.js';
import { designSize, type InlayDesign } from '../core/inlayDesign.ts';
import './art.css';

export const ringsOf = (p: InlayDesign['parts'][number]): string => p.t !== 'shape' ? '' : [p.p, ...(p as { holes?: [number, number][][] }).holes ?? []].map(r => 'M' + r.map(q => q.join(' ')).join('L') + 'Z').join('');
/** A small picture in plain color of the middle of a drawing: enough to tell one color way from another, and there at once. */
function ColorPicture({ design }: { design: InlayDesign }) {
  const [w, h] = designSize(design), side = Math.min(w, h, 40), made = MADE_ART.find(g => g.id === design.id), line = made && lineOf(made) === 'dark' ? '#6b6764' : '#e9e5da';
  // One path for each stone, and only of the pieces that are seen.
  const paths = useMemo(() => {
    const by = new Map<string, string>(); for (const p of design.parts) if (p.t === 'shape' && p.p.some(([x, y]) => Math.abs(x) < side * 0.6 && Math.abs(y) < side * 0.6)) by.set(design.stones[p.s], (by.get(design.stones[p.s]) ?? '') + ringsOf(p));
    return [...by];
  }, [design, side]);
  return <svg viewBox={`${-side / 2} ${-side / 2} ${side} ${side}`} aria-hidden="true"><rect x={-side / 2} y={-side / 2} width={side} height={side} fill={MAT[design.stones[design.ground]]?.c ?? '#999'} />{paths.map(([stone, d]) => <path key={stone} d={d} fill={MAT[stone]?.c ?? '#999'} stroke={line} strokeWidth={side / 160} fillRule="evenodd" />)}</svg>;
}
/** The same drawing in other stones, each as a picture. */
export function ColorWays({ design, among, way, onPick, own = 'As drawn' }: { design: InlayDesign; /** The tile of the job, for stones that go with it. */ among: Among; /** Null as it is drawn. */ way: string | null; onPick: (way: string | null) => void; /** What the first one is called. */ own?: string }) {
  // One whose stones were changed by hand may not be told apart any more: then there is nothing to offer.
  const others = useMemo(() => { try { return otherWays(design, among); } catch { return []; } }, [design, among]); if (!others.length) return null;
  const all = [{ id: null, name: own, words: 'the stones it has', design, best: false }, ...others], now = all.find(w => w.id === way) ?? all[0];
  return <div className="color-ways" role="group" aria-label="Stone colors"><b>Stone colors</b>{!now.id && <small>Press one to see it in other stones.</small>}
    <ul>{all.map(w => <li key={w.id ?? 'own'}><button aria-pressed={w === now} title={w.words} onClick={() => onPick(w.id)}><ColorPicture design={w.design} />{w.name}{w.best && <small>nearest to your tile</small>}</button></li>)}</ul></div>;
}
