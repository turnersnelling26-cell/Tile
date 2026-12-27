import { useEffect, useRef, useState } from 'react';
import { covers, ComposeError, driftedFrom, recompose } from '../core/compose.ts';
import type { FieldLayer, Job } from '../core/job.ts';

/** A wall whose tiles were chosen one by one from a recipe (core/compose.ts). When the wall or its tile changed since, the picture is worked out again with one press. */
export function ComposedPart({ job, layer, composing, elsewhere = false, resting, onRest, onCompose, onJob }: { job: Job; layer: FieldLayer; /** It is open in the tray (ComposeWall.tsx). */ composing: boolean; /** The button to change the picture stands on the 3D view (PictureLine), so not here too. */ elsewhere?: boolean; /** The rest of the room is offered under the drawing (CarryPart.tsx). */ resting: boolean; /** Null where nothing round the picture is left to lay. */ onRest: (() => void) | null; onCompose: () => void; onJob: (job: Job, said: string) => void }) {
  const mine = job.composed?.filter(r => covers(r).includes(layer.surface)) ?? [], [state, setState] = useState<{ of: Job['layers']; drifted: ReturnType<typeof driftedFrom> } | null>(null), [problem, setProblem] = useState('');
  const { layers, surfaces, composed, materials } = job, button = useRef<HTMLButtonElement>(null), was = useRef(composing);
  // Closed again, the keyboard is back where it was opened.
  useEffect(() => { if (was.current && !composing && document.activeElement === document.body) button.current?.focus({ preventScroll: true }); was.current = composing; }, [composing]);
  // Worked out a moment after the last change, so that dragging tile stays quick.
  useEffect(() => { setProblem(''); if (!mine.length) return; const t = setTimeout(() => setState({ of: layers, drifted: driftedFrom(job) }), 350); return () => clearTimeout(t); }, [layers, surfaces, composed, materials]);
  const type = job.surfaces.find(s => s.id === layer.surface)?.type, open = <button ref={button} aria-expanded={composing} title="One picture made of several colors of this tile" onClick={onCompose}>{mine.length ? 'Change the picture' : `Compose this ${type === 'wall' || type === 'floor' ? type : 'surface'}`}</button>;
  if (!mine.length) return <div className="composed">{open}</div>;
  const drifted = state?.of === layers && state.drifted?.surfaces.includes(layer.surface) ? state.drifted : null, walls = new Set(mine.flatMap(covers)).size;
  const again = () => { try { onJob(recompose(job).job, 'Worked out again.'); } catch (e) { if (!(e instanceof ComposeError)) throw e; setProblem(e.message); } };
  return <div className="composed" data-drifted={drifted ? '' : undefined}>
    <p className="hint">{walls > 1 ? `One picture over ${walls} surfaces, chosen tile by tile.` : 'One picture, chosen tile by tile.'}{drifted && !drifted.why && ' The tile, the wall or single tiles changed since.'}</p>
    {drifted?.why || problem ? <p className="problem">{drifted?.why || problem}</p> : drifted && <button title="Every tile gets the color and turn its place asks for. Single tiles changed by hand go back too. Undo brings all back." onClick={again}>Work it out again</button>}
    {!elsewhere && open}
    {onRest && <button aria-expanded={resting} title="Floor, niche, curb and bench to go with this wall, in three ways" onClick={onRest}>The rest of the room</button>}
  </div>;
}

/** The way back to a picture that is kept, under the 3D view: there the settings beside it may be out of sight. */
export function PictureLine({ job, looked, kept, back, onOpen }: { job: Job; /** The surface that is open. */ looked: string | null; /** It was kept a moment ago. */ kept: boolean; /** The composer was opened here and is closed again: the keyboard goes on from the button. */ back: boolean; onOpen: (layer: FieldLayer) => void }) {
  const button = useRef<HTMLButtonElement>(null), field = (id: string) => job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region) ?? job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id);
  useEffect(() => { if (back && document.activeElement === document.body) button.current?.focus({ preventScroll: true }); }, []);
  const recipe = job.composed?.findLast(r => looked && covers(r).includes(looked)) ?? job.composed?.at(-1), layer = recipe && [looked, ...recipe.surfaces].filter(id => !!id && covers(recipe).includes(id)).map(id => field(id!)).find(l => !!l); if (!layer) return null;
  // Counted as in the panel: every surface the picture runs over, also the inside of a niche.
  const over = new Set((job.composed ?? []).filter(r => covers(r).includes(layer.surface)).flatMap(covers)).size;
  return <div className="picture-line"><p role="status" data-kept={kept ? '' : undefined}>{kept ? 'Kept' : over > 1 ? `One picture over ${over} surfaces` : 'One picture'}</p><button ref={button} onClick={() => onOpen(layer)}>Change the picture</button></div>;
}
