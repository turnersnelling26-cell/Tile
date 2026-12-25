// A picture of the room for the front of a presentation that has none: taken from the 3D view where a photographer would stand, a moment after the page opens.
// It is not put into the job unless the user keeps it, so it always shows the design as it is.
import { useEffect, useState } from 'react';
import type { Job, Picture } from '../core/job.ts';
import { sceneMark } from '../core/marks.ts';

export type RoomPicture = { picture: Picture | null; working: boolean };
export function useRoomPicture(job: Job): RoomPicture {
  const wanted = !job.pictures.length && job.layers.length > 0, made = wanted ? sceneMark(job) : '', [taken, setTaken] = useState<{ made: string; picture: Picture | null } | null>(null), here = taken?.made === made ? taken : null;
  useEffect(() => {
    if (!made || here) return;
    let on = true;
    const wait = setTimeout(async () => {
      let picture: Picture | null = null;
      try {
        const [{ quickPicture }, { photo, wholeRoom }] = await Promise.all([import('../view/quick.ts'), import('../view/camera.ts')]), view = job.views[0], { from, to, fovDeg } = view ?? photo(job, 'front', 1.5) ?? wholeRoom(job, 1.5);
        const jpeg = await quickPicture({ ...job, views: [{ id: 'front', name: 'Front', from, to, fovDeg }] }), image = await createImageBitmap(await (await fetch(jpeg)).blob());
        picture = { id: 'room', name: view?.name ?? 'The design', from: { ...from }, to: { ...to }, fovDeg, width: image.width, height: image.height, surroundings: true, made, jpeg }; image.close();
      } catch { /* the presentation then starts with the drawings, as before */ }
      if (on) setTaken({ made, picture });
    }, 300);
    return () => { on = false; clearTimeout(wait); };
  }, [made, here]);
  return { picture: wanted ? here?.picture ?? null : null, working: wanted && !here };
}
