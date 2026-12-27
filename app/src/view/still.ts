// Realistic still pictures: follows light paths through the same scene the live view shows, on this PC's graphics card.
import { NeutralToneMapping, PerspectiveCamera, WebGPURenderer } from 'three/webgpu';
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { initUNetFromURL } from 'oidn-webgpu';
import type { Job } from '../core/job.ts';
import { photograph, type Look } from './camera.ts';
import { type BufferGeometry, Frustum, Matrix4, Mesh, type MeshPhysicalMaterial, type RectAreaLight, type Scene, SpotLight, Vector3 } from 'three';
import { buildBeside } from './beside.ts';
import { closedIn, innerFace, inPicture, openTowards, type Built } from './scene.ts';
import { addGlare, balance, brightest, develop, type Exposed, glareOf, readLight, sharesOf, SHORTER } from './develop.ts';
import { exposure, fixtures, hoodLamps, SPILLS } from './light.ts';
import { dim, frost, tileOf, undarken, unveil } from './finish.ts';
import { litFor } from './moods.ts';
import { FINE } from './slab.ts';

export type StillOptions = { width: number; height: number; /** Light paths per pixel: more is smoother and slower. */ samples: number;
  /** Take the grain out at the end with Open Image Denoise, so far fewer paths do. It is told the color and slope of every point, which keeps joints
   *  and veins sharp. */ smooth: boolean;
  /** Develop it like another picture, and tell how it was developed. */ as?: Exposed; told?: (e: Exposed) => void };

/** The trained weights of Open Image Denoise, kept with the app (Apache 2.0, see the license beside them). */
const WEIGHTS = `${import.meta.env.BASE_URL}oidn/rt_hdr_alb_nrm.tza`;

/** How much longer the exposure is under a ceiling. Judged by eye, so that a picture is about as light as the live view. */
const INDOORS = 1.6;

/** A photographer turns a filter before the lens until the glass of a shower hardly mirrors the window, or a white sheet of it lies over the tile. This much of the mirroring is left: with four times as much a window stood in the door as a gray sheet, brighter than a deep color behind it. */
const FILTERED = 0.06;
/** How much of the light of a whole window gets past its sash and out of its recess. By comparing pictures with those where the panes themselves gave the light. */
const PAST_SASH = 0.73;
/** One path brings at most this much light to a point from a lamp (white is about 1). The mirror of a glaze is so sharp that hardly any path meets a lamp in it, and one that did left a white dot: the lamp itself is mirrored by its lens. */
const BRIGHTEST = 25;
/** The picture is measured on a copy this many pixels wide. */
const MEASURED = 300;

export const canRender = () => 'gpu' in navigator;

/** Light for a camera set below this (kelvin) is meant to be warm, as in the evening, and some of that stays in the picture. */
const WARM = 3400;
/** With more daylight than this (lux) that does not come in at the windows, the room is lit through the walls that are left out. */
const OPEN = 300;

/** Draws into `canvas` as it goes and returns the finished PNG, or null when stopped. */
export async function renderStill(given: Job, look: Look, options: StillOptions, surroundings: boolean, canvas: HTMLCanvasElement,
  onProgress: (part: number) => void, signal: AbortSignal): Promise<Blob | null> {
  if (!canRender()) throw new Error('Realistic pictures need WebGPU, which this browser does not have. Use a current Edge or Chrome.');
  const { width, height, samples, smooth } = options, job = surroundings ? litFor(given) : given;
  // Smoothing holds the whole picture in one buffer, which at 4K is more than a graphics card gives without asking.
  const most = smooth ? (await navigator.gpu.requestAdapter())?.limits : undefined, holds = width * height * 16;
  if (most && holds > most.maxStorageBufferBindingSize) throw new Error('This graphics card cannot smooth a picture of this size. Choose another quality, or a smaller size.');
  const renderer = new WebGPURenderer({ canvas, antialias: false, ...most ? { requiredLimits: { maxStorageBufferBindingSize: most.maxStorageBufferBindingSize, maxBufferSize: most.maxBufferSize } } : {} });
  let built: Built | null = null, tracer: WebGPUPathTracer | null = null, smoother: OIDNDenoiser | null = null;
  try {
    await renderer.init();
    const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; device: GPUDevice };
    if (!backend.isWebGPUBackend) throw new Error('Realistic pictures need WebGPU, and it could not start on this graphics card.');
    let lost = '', failed = '';
    backend.device.lost.then(info => { lost = info.message || 'the graphics card stopped responding'; });
    if (Math.max(width, height) > backend.device.limits.maxTextureDimension2D) throw new Error(`This graphics card can make pictures up to ${backend.device.limits.maxTextureDimension2D} pixels wide.`);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.toneMapping = NeutralToneMapping;
    built = await buildBeside(job, surroundings, FINE, () => signal.aborted); // with all its stone painted
    if (!built) return null;
    openTowards(built.scene, job, look.from); // as in the live view
    const camera = new PerspectiveCamera();
    photograph(camera, look, width / height);
    // Paint that is out of the picture is taken away, as a photographer would like to, so daylight comes in from there. Where daylight comes in at the windows
    // the room stays shut, if the camera stands in it, and no other light gets in. A wall left out inside the room, as the side of a shower, opens nothing.
    const shut = (built.scene.userData.windows as unknown[]).length > 0 && closedIn(built.scene);
    const seen = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // A mirror in the picture shows what lies behind the camera. With walls taken away that was the void, black in the evening. There they stand again, for all but the camera, and the room is lit by its own lamps and windows.
    const mirrored = ((built.scene.userData.windows as unknown[]).length > 0 || job.lighting.lamps.length > 0 && job.lighting.daylight < OPEN) && !!built.scene.userData.shell && built.scene.children.some(o => o instanceof Mesh && o.visible && o.material.name === 'mirror' && inPicture(o, seen));
    if (mirrored) built.scene.add(...built.scene.children.flatMap(o => { const face = o instanceof Mesh && !o.visible && !/^(cut:|thing:)/.test(o.name) ? innerFace(o) : null; return face ? [face] : []; }));
    else for (const o of built.scene.children) if (!shut && o instanceof Mesh && /^room-|\/plain-/.test(o.name) && !inPicture(o, seen)) o.visible = false;
    for (const o of [...built.scene.children]) if (o instanceof Mesh && !o.visible) { built.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    // Daylight comes from a lamp in each window that the camera does not see: it looks past it at the view outside, which would be burnt out if it had to light the room.
    // A window in a wall that is left out goes on lighting the room by it too. Where its wall stands, sash and casing take a part away.
    const there = new Set(built.scene.children.map(o => o.name));
    for (const l of built.scene.userData.windows as (RectAreaLight & { visibleToCameraRays?: boolean })[]) { l.visibleToCameraRays = false; if (there.has(l.userData.pane)) l.intensity *= PAST_SASH; built.scene.add(...softened(l)); }
    // Light for judging color has nothing in it that glaze could mirror: its panels are only drawn out wide and faint.
    if (built.scene.userData.soft) for (const l of built.scene.children.filter((o): o is RectAreaLight => 'isRectAreaLight' in o)) { built.scene.remove(l); built.scene.add(...softened(l, WIDE_SHEETS)); }
    spill(built.scene);
    if (built.scene.userData.shell) built.scene.add(...fixtures({ ...job.lighting, lamps: hoodLamps(job, built.scene.userData.stood) }));
    for (const o of built.scene.children) if (o instanceof Mesh && o.name.startsWith('thing:') && o.material.transparent) o.material.opacity *= FILTERED;
    for (const o of built.scene.children) if (o instanceof Mesh) { const color = tileOf(job, o.name); if (color) { unveil(o.material, color); if (built.scene.userData.soft) dim(o.material); } undarken(o, job); } // each has a look of its own
    if (shut || mirrored) built.scene.environment = null; else if ((built.scene.userData.windows as unknown[]).length) built.scene.environmentIntensity = 0.3;
    // A room with its ceiling on lets in less daylight than the open one. The camera is set for it, as on any photograph indoors.
    renderer.toneMappingExposure = exposure(job.lighting) * (built.scene.getObjectByName('room-ceiling/plaster') ? INDOORS : 1);
    tracer = new WebGPUPathTracer(renderer);
    tracer.maxBounces = 8;
    tracer.clampDirect = BRIGHTEST;
    tracer.maxSamples = samples;
    tracer.dynamicLowRes = false;
    tracer.fadeDuration = 0;
    tracer.targetFrameTime = 60; // longer steps than for a live view, short enough to keep Windows responsive
    const paths = smooth ? 0.8 : 1; // about how much of the time goes into light paths
    if (smooth) {
      smoother = new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: WEIGHTS });
      smoother.addEventListener('error', e => { failed = `it could not be smoothed: ${e.error.message}`; });
      tracer.setDenoiser(smoother);
    } else tracer.setDenoiser(untouched()); // it changes nothing, but with it the true colors are kept, which the light is read from
    tracer.addEventListener('progress', e => { if (e.stage === 'rendering' && e.progress !== null) onProgress(Math.min(1, e.progress) * paths); else if (e.stage === 'denoising' && e.progress !== null) onProgress(paths + (1 - paths) * e.progress); });
    await tracer.setScene(built.scene, camera);
    while (!signal.aborted) {
      tracer.renderSample();
      // The picture must be read in the same turn it was drawn in: the browser clears it afterwards.
      if (tracer.complete) return await developed(renderer, tracer, canvas, !!built.scene.userData.shell && job.lighting.whiteBalance >= WARM, job.lighting.brightness, options);
      await backend.device.queue.onSubmittedWorkDone(); // also keeps going when the window is hidden
      await new Promise(next => setTimeout(next));
      if (failed) throw new Error(`The picture was stopped: ${failed}.`);
      if (lost) throw new Error(`The picture was stopped: ${lost}. Try a smaller size.`);
    }
    return null;
  } finally {
    tracer?.dispose();
    smoother?.dispose();
    built?.dispose();
    renderer.dispose();
  }
}

/** How wide each of the sheets of light is that stand for one window in a picture, as a share of it. */
const SHEETS = [1.2, 1.05, 0.9, 0.75, 0.6];
/** The same for a panel at the ceiling where the light is to be even, far past its own size. */
const WIDE_SHEETS = [1.6, 1.5, 1.4, 1.3, 1.2, 1.1, 1, 0.9, 0.8, 0.65, 0.5, 0.3];
/** A window as light that fades toward its edge, as much of it as before: as one even sheet it was mirrored in glaze like a piece of white paper with a cut edge. */
function softened(l: RectAreaLight, sheets = SHEETS): RectAreaLight[] {
  const all = sheets.reduce((t, s) => t + s * s, 0);
  return sheets.map((s, i) => { const one = l.clone() as RectAreaLight & { visibleToCameraRays?: boolean }; one.width *= s; one.height *= s; one.intensity /= all; one.translateZ(-0.001 * i); one.visibleToCameraRays = false; return one; });
}

/** Lets the lens of each lamp shine beside its beam as bright as its lamp makes it: that is what glaze mirrors at eye level, and what lights the wall above the beam. What it spills is taken from the beam, so that no light is made up; a lens that fades or is capped gives back a little less. */
function spill(scene: Scene): void {
  const lenses = scene.children.filter((o): o is Mesh<BufferGeometry, MeshPhysicalMaterial> => o instanceof Mesh && o.name === 'room-ceiling/lens'), at = new Vector3();
  for (const l of scene.children) if (l instanceof SpotLight) {
    const lens = lenses.find(o => { at.setFromMatrixPosition(o.matrix); return Math.hypot(at.x - l.position.x, at.z - l.position.z) < 0.01; }), r = (l as { radius?: number }).radius; if (!lens || !r) continue;
    lens.material.emissive.copy(l.color); lens.material.emissiveIntensity = Math.max(4, SPILLS * l.intensity / (Math.PI * r * r)); lens.material.emissiveIntensity = Math.min(GLARES, lens.material.emissiveIntensity); frost(lens, r);
    const half = (1 + Math.cos(l.angle)) / 2; l.intensity *= 1 - Math.min(0.5, SPILLS / 2 / (1 - half));
  }
}

/** No lens is brighter than this (white is 1): a strong lamp in the evening was still white from edge to edge in a glaze, which sends back about a twentieth of it. By eye. */
const GLARES = 55;

/** Stands in for a denoiser where the grain is to stay. */
const untouched = () => Object.assign(new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: WEIGHTS }), { update: () => null, _complete: true, reset: () => {} });

/** The finished picture as a PNG, set for white and brightness by what stands in it (develop.ts). */
async function developed(renderer: WebGPURenderer, tracer: WebGPUPathTracer, canvas: HTMLCanvasElement, plain: boolean, brightness: number, { as, told }: StillOptions): Promise<Blob> {
  const { width, height } = canvas, small = [Math.min(width, MEASURED), Math.max(1, Math.round(height * Math.min(1, MEASURED / width)))] as const;
  const copy = (w: number, h: number) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), pen = c.getContext('2d', { willReadFrequently: true })!; pen.imageSmoothingQuality = 'high'; pen.drawImage(canvas, 0, 0, w, h); return { c, pen, image: pen.getImageData(0, 0, w, h) }; };
  // Each is drawn and read in the same turn.
  const picture = copy(...small).image.data; tracer.renderAuxBuffer('albedo'); const colors = copy(...small).image.data;
  const share = sharesOf(width, height), own = develop(readLight(picture, colors), { plain, bright: brightest(picture, colors, share.sparks), third: brightest(picture, colors, share.third) });
  const longer = as ? as.light / brightness : own.longer, white = as?.white ?? own.white; told?.({ light: longer * brightness, white });
  renderer.toneMappingExposure *= longer * SHORTER; tracer.renderTo(null); const glare = glareOf(copy(width, height).image.data, width, height);
  renderer.toneMappingExposure /= SHORTER; tracer.renderTo(null);
  const { c, pen, image } = copy(width, height);
  if (glare) addGlare(image.data, width, glare);
  balance(image.data, width, white); pen.putImageData(image, 0, 0);
  return await new Promise((done, fail) => c.toBlob(b => b ? done(b) : fail(new Error('The browser could not make the PNG.')), 'image/png'));
}
