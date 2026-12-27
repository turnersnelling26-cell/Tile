// Tiled walls seen at a slant, for the live view. A glaze mirrors far more along its face than straight on, and what the side wall of a shower really mirrors there is the wall beside it, in the
// same tile. The live view knows only the sky to mirror, so deep green side walls came out pale gray beside a deep green back wall, and white ones gray. The realistic picture follows the light and needs none of this.
import { Mesh, type MeshPhysicalMaterial, type Object3D } from 'three/webgpu';
import { float, materialColor, normalViewGeometry, positionViewDirection, smoothstep } from 'three/tsl';
import type { Job } from '../core/job.ts';

/** How squarely a wall is looked at (cosine) where its mirror is turned all the way down, and from where on it is whole. */
const ALONG = 0.3, FACING = 0.75;
/** How much of the mirror is left along a wall, and how much lighter its own color gets for the tile it would have mirrored. By eye and by measure, beside realistic pictures of the same showers. */
const LEFT = 0.15, BESIDE = 0.22;
/** How much of the mirror is left on a wall looked at squarely in a room without a window: what it shows then is a window that is not there, which turned a third of a deep green wall gray. By eye. */
export const NO_WINDOW = 0.5;
/** And how much lighter the color of the tile gets for it, on every wall alike, so that white stays as white as it was. */
const INSTEAD = 0.07;
/** A face duller than this mirrors nothing to speak of. */
const DULL = 0.4;
/** What a renderer that works with nodes takes from a material, if it is there. */
type Noded = MeshPhysicalMaterial & { clearcoatNode?: unknown; specularIntensityNode?: unknown; colorNode?: unknown };

/** Lets upright tile keep its mirror toward the camera, and along the wall show its own color instead of the sky. Floors stay as they are: they do mirror the room. */
export function calmAlong(scene: Object3D, job: Pick<Job, 'surfaces'>, mirror = 1): void {
  const walls = new Set(job.surfaces.filter(s => s.type !== 'floor').map(s => s.id)), facing = smoothstep(ALONG, FACING, normalViewGeometry.dot(positionViewDirection).abs()), share = float(LEFT).add(facing.mul(1 - LEFT)).mul(mirror), lit = mirror < 1 ? float(1 + INSTEAD) : facing.oneMinus().mul(BESIDE).add(1);
  for (const o of scene.children) if (o instanceof Mesh) {
    const [surface, , what] = o.name.split('/'), look = o.material as Noded;
    if (what !== 'tile' || !walls.has(surface) || !look.isMeshPhysicalMaterial || look.metalness > 0.5) continue;
    if (look.clearcoat) look.clearcoatNode = share.mul(look.clearcoat);
    else if (look.roughness > DULL) continue;
    look.specularIntensityNode = share.mul(look.specularIntensity); look.colorNode = materialColor.mul(lit);
  }
}
