import { useEffect, useState } from 'react';
import type { Design } from '../core/choices.ts';
import { sceneMark } from '../core/marks.ts';

/** A picture for each design: the realistic one kept for the client when it still shows the design, or else one from the 3D view, which comes a moment later. `failed` says why there is none. */
export function useShots(list: Pick<Design, 'id' | 'job'>[]): { of: Record<string, string>; failed: string } {
  const [taken, setTaken] = useState<Record<string, string>>({}), [failed, setFailed] = useState(''), marks = list.map(d => sceneMark(d.job));
  const kept = list.map((d, i) => d.job.pictures.find(p => p.made === marks[i])?.jpeg);
  useEffect(() => {
    let on = true;
    const wait = setTimeout(async () => { // not for every step of something that is being dragged
      for (const [i, d] of list.entries()) if (!kept[i] && d.job.surfaces.length) {
        try { const { quickPicture } = await import('../view/quick.ts'), url = await quickPicture(d.job); if (!on) return; setTaken(t => ({ ...t, [marks[i]]: url })); }
        catch (e) { if (on) setFailed((e as Error).message); return; }
      }
    }, 150);
    return () => { on = false; clearTimeout(wait); };
  }, [marks.join()]);
  return { of: Object.fromEntries(list.flatMap((d, i) => { const url = kept[i] ?? taken[marks[i]]; return url ? [[d.id, url]] : []; })), failed };
}
