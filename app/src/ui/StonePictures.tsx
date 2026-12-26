// Stones chosen by how they look: the stones of a drawing as a row of small pictures, and all the stones there are as a sheet of them, light to dark.
import { useMemo, useState } from 'react';
import { MAT } from '../core/inlay-engine.js';
import { inlayStone } from '../core/starter.ts';
import { useFace } from './Face.tsx';
import { Icon } from './icons.tsx';

export const stoneName = (stone: string) => MAT[stone]?.n ?? stone;
const light = (hex: string) => [1, 3, 5].reduce((n, i, k) => n + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0);
const ALL = Object.keys(MAT).sort((a, b) => light(MAT[b].c) - light(MAT[a].c));
/** mm of the slab in one picture, so that veins show as they would in a piece the size of a hand. */
const SEEN = 260;

/** The stone with its veins. `color`: of the material that lies behind it in the job, where that is another one. */
function StoneFace({ stone, color }: { stone: string; color?: string }) {
  const known = MAT[stone], own = !!known && (!color || color.toLowerCase() === known.c.toLowerCase()), m = useMemo(() => own ? inlayStone(stone, []) : null, [stone, own]), face = useFace(m, 256);
  return <i className="stone-face" style={{ backgroundColor: color ?? known?.c ?? '#b9b4aa', ...face && { backgroundImage: `url(${face.url})`, backgroundSize: `${face.world / SEEN * 100}%` } }} />;
}

type Own = { code: string; stone: string; color: string };
/** One of the stones of the drawing. */
export const StoneOf = ({ title, label = title, stones, value, onPick }: { title: string; label?: string; stones: Own[]; /** None while several parts with different stones are chosen. */ value: string | null; onPick: (code: string) => void }) => {
  const now = stones.find(s => s.code === value);
  return <div className="stone-of" role="group" aria-label={label}><span>{title}{now && <b>{stoneName(now.stone)}</b>}</span>
    <div>{stones.map(s => <button key={s.code} aria-label={`${stoneName(s.stone)} (${s.code})`} title={stoneName(s.stone)} aria-pressed={s.code === value} onClick={() => onPick(s.code)}><StoneFace stone={s.stone} color={s.color} /></button>)}</div></div>;
};

/** A stone of the drawing with its name; pressed, it opens all stones to put another in its place. */
export function StoneSwap({ own, onPick, children }: { own: Own; onPick: (stone: string) => void; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="stone-swap"><div><button aria-label={`Stone ${own.code}`} aria-expanded={open} title="Choose another stone from pictures" onClick={() => setOpen(!open)}><StoneFace stone={own.stone} color={own.color} /><b>{stoneName(own.stone)}</b><Icon name={open ? 'up' : 'down'} /></button>{children}</div>
    {open && <ul aria-label={`Stones to choose for ${own.code}`}>{ALL.map(s => <li key={s}><button aria-pressed={s === own.stone} onClick={() => { onPick(s); setOpen(false); }}><StoneFace stone={s} /><span>{stoneName(s)}</span></button></li>)}</ul>}</div>;
}
