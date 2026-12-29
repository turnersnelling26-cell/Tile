// A picture the client likes: a tap on its wall and on its floor gives the colors real tile is looked for in. The picture is only looked at here; it is not kept in the job.
import { WEB } from './home.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { colorAt, firstSpots, inNeutral, type Pixels, type Role, type Spot } from '../core/pictureColors.ts';
import { MADE_OF, type Like, type MadeOf } from '../core/suggest.ts';
import { shrink } from './photo.ts';

type Mark = Role | 'white';
type Picture = { src: string; pixels: Pixels };
export async function pictureOf(file: File): Promise<Picture> {
  const { width, height, jpeg } = await shrink(file), image = new Image(); image.src = jpeg; await image.decode();
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!; pen.drawImage(image, 0, 0);
  return { src: jpeg, pixels: pen.getImageData(0, 0, width, height) };
}

export function PictureLike({ picture, roles, onLike, onOther, onClose }: { picture: Picture; /** What can get new tile here, and what it is called. */ roles: [Role, string][]; onLike: (like: Like) => void; onOther: () => void; onClose: () => void }) {
  const [spots, setSpots] = useState<Partial<Record<Mark, Spot>>>(() => firstSpots(picture.pixels, roles.map(([r]) => r))), [made, setMade] = useState<Partial<Record<Role, MadeOf>>>({}), [now, setNow] = useState<Mark>(roles[0][0]), [held, setHeld] = useState(false), frame = useRef<HTMLDivElement>(null);
  const seen = (m: Mark): string | null => spots[m] ? colorAt(picture.pixels, spots[m]) : null, white = seen('white'), color = (r: Role) => { const c = seen(r); return c && inNeutral(c, white); };
  const like = useMemo(() => Object.fromEntries(roles.flatMap(([r]) => { const c = color(r); return c ? [[r, { color: c, ...made[r] ? { made: made[r] } : {} }]] : []; })) as Like, [spots, made, picture, roles.map(([r]) => r).join()]);
  // Laying four designs takes a second or two, so they wait until the finger lets go.
  useEffect(() => { if (!held) onLike(like); }, [JSON.stringify(like), held]);
  const marks: [Mark, string][] = [...roles, ['white', 'Something white']], name = (m: Mark) => marks.find(x => x[0] === m)![1];
  const put = (m: Mark, x: number, y: number) => setSpots(s => ({ ...s, [m]: { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } }));
  const at = (e: React.PointerEvent) => { const b = frame.current!.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height] as const; };
  const nudge = (e: React.KeyboardEvent) => { const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (!by) return; e.preventDefault(); const s = spots[now] ?? { x: 0.5, y: 0.5 }; put(now, s.x + by[0] * 0.02, s.y + by[1] * 0.02); };
  return <section className="picture-like" aria-label="Colors from your picture">
    <div className="frame" ref={frame} tabIndex={0} role="application" aria-label={`Your picture. Tap where the ${name(now).toLowerCase()} is, or move the mark with the arrow keys`} onKeyDown={nudge}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); put(now, ...at(e)); }} onPointerMove={e => { if (held) put(now, ...at(e)); }} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}>
      <img src={picture.src} alt="The picture you brought" draggable={false} />
      {marks.map(([m, words]) => spots[m] && <span key={m} className={`mark${m === now ? ' now' : ''}${spots[m].x > 0.72 ? ' right' : ''}`} style={{ left: `${spots[m].x * 100}%`, top: `${spots[m].y * 100}%` }}><i style={{ background: seen(m)! }} /><b>{words}</b></span>)}
    </div>
    <div className="wells">
      <p>Press a place, then tap it in the picture.</p>
      {marks.map(([m, words]) => { const c = m === 'white' ? white : color(m); return <div key={m} className={m === now ? 'well now' : 'well'}>
        <button className="pick" aria-pressed={m === now} onClick={() => setNow(m)}><i style={c ? { background: c } : undefined} className={c ? '' : 'none'} /><span><b>{words}</b><small>{m === 'white' ? c ? 'The light in the picture is taken out' : 'A tub, towel or trim. Takes yellow or blue light out' : c ? 'Color to look for' : 'Not shown: goes with the rest'}</small></span></button>
        {m !== 'white' && c && <select aria-label={`${words}: made of`} value={made[m] ?? ''} onChange={e => setMade(x => ({ ...x, [m]: (e.target.value || undefined) as MadeOf | undefined }))}><option value="">Any look</option>{(Object.keys(MADE_OF) as MadeOf[]).map(k => <option key={k} value={k}>{MADE_OF[k][0]}</option>)}</select>}
        {c && (m === 'white' || Object.keys(like).length > 1) && <button className="quiet" aria-label={`Leave out: ${words}`} title="Leave out" onClick={() => setSpots(s => { const { [m]: _, ...rest } = s; return rest; })}>×</button>}
      </div>; })}
      <div className="actions"><button onClick={onOther}>Another picture</button><button onClick={onClose}>Without a picture</button></div>
      <p className="hint">Only the colors are used. The picture stays {WEB ? 'in this browser' : 'on this PC'} and is not kept in the job.</p>
    </div>
  </section>;
}
