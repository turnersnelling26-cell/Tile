import { useEffect, useState } from 'react';
import { covers, ComposeError, driftedFrom, recompose } from '../core/compose.ts';
import type { FieldLayer, Job } from '../core/job.ts';

/** A wall whose tiles were chosen one by one from a recipe (core/compose.ts). When the wall or its tile changed since, the picture is worked out again with one press. */
export function ComposedPart({ job, layer, onJob }: { job: Job; layer: FieldLayer; onJob: (job: Job, said: string) => void }) {
  const mine = job.composed?.filter(r => covers(r).includes(layer.surface)) ?? [], [state, setState] = useState<{ of: Job['layers']; drifted: ReturnType<typeof driftedFrom> } | null>(null), [problem, setProblem] = useState('');
  const { layers, surfaces, composed, materials } = job;
  // Worked out a moment after the last change, so that dragging tile stays quick.
  useEffect(() => { setProblem(''); if (!mine.length) return; const t = setTimeout(() => setState({ of: layers, drifted: driftedFrom(job) }), 350); return () => clearTimeout(t); }, [layers, surfaces, composed, materials]);
  if (!mine.length) return null;
  const drifted = state?.of === layers && state.drifted?.surfaces.includes(layer.surface) ? state.drifted : null, walls = new Set(mine.flatMap(covers)).size;
  const again = () => { try { onJob(recompose(job).job, 'Worked out again.'); } catch (e) { if (!(e instanceof ComposeError)) throw e; setProblem(e.message); } };
  return <div className="composed" data-drifted={drifted ? '' : undefined}>
    <p className="hint">{walls > 1 ? `One picture over ${walls} surfaces, chosen tile by tile.` : 'One picture, chosen tile by tile.'}{drifted && !drifted.why && ' The tile, the wall or single tiles changed since.'}</p>
    {drifted?.why || problem ? <p className="problem">{drifted?.why || problem}</p> : drifted && <button title="Every tile gets the color and turn its place asks for. Single tiles changed by hand go back too. Undo brings all back." onClick={again}>Work it out again</button>}
  </div>;
}
