// The room as a GLB file at its real size, for an architect's, a designer's or a client's own program: every surface, piece and fixture by its name, the
// markings of the tile as pictures, and the saved views as cameras. The file is made here from the same scene as the 3D view; nothing is sent anywhere.
import { DataTexture, Mesh, PerspectiveCamera, Scene, type Material as Stuff, type Object3D, type Texture } from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Job } from '../core/job.ts';
import { aim } from './camera.ts';
import { buildScene, openTowards } from './scene.ts';

/** Pixels of a slab in the file: sharp enough beside a tile, small enough to send by mail. */
const SLAB = 512;
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap'] as const;
export type Model = { /** The file. */ data: ArrayBuffer; meshes: number; cameras: number; failed: string[] };
/** The exporter draws maps onto one another, which it cannot do with bare numbers. */
function drawn(t: DataTexture): HTMLCanvasElement {
  const { data, width, height } = t.image, c = document.createElement('canvas'); c.width = width; c.height = height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data as Uint8Array), width, height), 0, 0); return c;
}
/** `aspect` of the cameras. */
export async function modelOf(job: Job, aspect = 1.5): Promise<Model> {
  const built = buildScene(job, true, SLAB), scene = new Scene(), hung: Mesh[] = [], cameras: PerspectiveCamera[] = []; scene.name = job.name;
  try {
    let meshes = 0; const seen = new Set<Texture>(), ownStuff = new Set<Stuff>();
    for (const o of [...built.scene.children] as Object3D[]) {
      if (!(o instanceof Mesh) || !o.visible || !o.geometry.getAttribute('position')?.count) continue;
      for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as Stuff[]) if (!ownStuff.has(m)) {
        ownStuff.add(m); m.name ||= o.name.split('/').at(-1) ?? '';
        for (const k of MAPS) { const t = (m as unknown as Record<string, Texture | null>)[k]; if (t instanceof DataTexture && !seen.has(t)) { seen.add(t); t.image = drawn(t) as never; } }
      }
      hung.push(o); meshes++;
    }
    for (const v of job.views) {
      // The app leaves out a wall that is seen from behind; in the file it stands, so the camera says which one to hide.
      openTowards(built.scene, job, v.from); const gone = [...new Set(hung.filter(o => !o.visible).map(o => o.name.split('/')[0]).filter(id => id.startsWith('room-') || job.surfaces.some(s => s.id === id)))];
      const c = new PerspectiveCamera(); aim(c, v, aspect); c.name = gone.length ? `${v.name} (hide ${gone.join(', ')})` : v.name; cameras.push(c);
    }
    for (const o of hung) { o.visible = true; scene.add(o); } for (const c of cameras) scene.add(c);
    scene.updateMatrixWorld(true);
    const data = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: true, maxTextureSize: 1024 }) as ArrayBuffer;
    return { data, meshes, cameras: job.views.length, failed: built.failed };
  } finally { built.scene.add(...hung); built.dispose(); }
}
