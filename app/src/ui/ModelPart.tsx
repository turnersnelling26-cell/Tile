// The room as a 3D file for someone else's program.
import { useState } from 'react';
import type { Job } from '../core/job.ts';
import { plural } from '../core/words.ts';
import { download } from './files.ts';

export const modelName = (job: Job) => `${job.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'room'}.glb`;
/** `aspect` of its cameras. */
export default function ModelPart({ job, aspect }: { job: Job; aspect: () => number }) {
  const [state, setState] = useState<{ said: string; bad?: boolean } | 'working' | null>(null);
  const save = async () => {
    setState('working');
    try {
      const { modelOf } = await import('../view/glb.ts'), m = await modelOf(job, aspect()), name = modelName(job);
      download(new Uint8Array(m.data), name, 'model/gltf-binary');
      setState({ said: `${name}, ${(m.data.byteLength / 1e6).toFixed(1)} MB: ${plural(m.meshes, 'part')}, ${plural(m.cameras, 'saved view')} as cameras.${m.failed.length ? ` Left out, because it cannot be laid: ${m.failed.join(', ')}.` : ''}`, bad: m.failed.length > 0 });
    } catch (e) { setState({ said: `The 3D file was not made: ${(e as Error).message}`, bad: true }); }
  };
  return <details><summary>3D file for others</summary>
    <button disabled={state === 'working' || !job.surfaces.length} onClick={() => void save()}>{state === 'working' ? 'Making the file …' : 'Save 3D file (GLB)'}</button>
    {state && state !== 'working' && <p className={state.bad ? 'problem' : 'hint'} role="status">{state.said}</p>}
    <p className="hint">The whole room at its true size, for an architect’s, a designer’s or a client’s own program, such as Blender. Tile, grout and fixtures are parts with names. To look at, not to cut from.</p></details>;
}
