// Realistic still pictures: follows light paths through the same scene the live view shows, on this PC's graphics card.
import { NeutralToneMapping, PerspectiveCamera, WebGPURenderer } from 'three/webgpu';
import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import type { Job } from '../core/job.ts';
import { aim, type Look } from './camera.ts';
import { buildScene } from './scene.ts';
import { FINE } from './slab.ts';

export type StillOptions = { width: number; height: number; /** Light paths per pixel: more is smoother and slower. */ samples: number };

export const canRender = () => 'gpu' in navigator;

/** Draws into `canvas` as it goes and returns the finished PNG, or null when stopped. */
export async function renderStill(job: Job, look: Look, options: StillOptions, surroundings: boolean, canvas: HTMLCanvasElement,
  onProgress: (part: number) => void, signal: AbortSignal): Promise<Blob | null> {
  if (!canRender()) throw new Error('Realistic pictures need WebGPU, which this browser does not have. Use a current Edge or Chrome.');
  const { width, height, samples } = options;
  const renderer = new WebGPURenderer({ canvas, antialias: false });
  let built: ReturnType<typeof buildScene> | null = null, tracer: WebGPUPathTracer | null = null;
  try {
    await renderer.init();
    const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; device: GPUDevice };
    if (!backend.isWebGPUBackend) throw new Error('Realistic pictures need WebGPU, and it could not start on this graphics card.');
    let lost = '';
    backend.device.lost.then(info => { lost = info.message || 'the graphics card stopped responding'; });
    if (Math.max(width, height) > backend.device.limits.maxTextureDimension2D) throw new Error(`This graphics card can make pictures up to ${backend.device.limits.maxTextureDimension2D} pixels wide.`);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.toneMapping = NeutralToneMapping;
    built = buildScene(job, surroundings, FINE);
    const camera = new PerspectiveCamera();
    aim(camera, look, width / height);
    tracer = new WebGPUPathTracer(renderer);
    tracer.maxBounces = 8;
    tracer.maxSamples = samples;
    tracer.dynamicLowRes = false;
    tracer.fadeDuration = 0;
    tracer.targetFrameTime = 60; // longer steps than for a live view, short enough to keep Windows responsive
    tracer.addEventListener('progress', e => { if (e.stage === 'rendering' && e.progress !== null) onProgress(Math.min(1, e.progress)); });
    await tracer.setScene(built.scene, camera);
    while (!signal.aborted) {
      tracer.renderSample();
      // The picture must be read in the same turn it was drawn in: the browser clears it afterwards.
      if (tracer.complete) return await new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('The browser could not make the PNG.')), 'image/png'));
      await backend.device.queue.onSubmittedWorkDone(); // also keeps going when the window is hidden
      await new Promise(next => setTimeout(next));
      if (lost) throw new Error(`The picture was stopped: ${lost}. Try a smaller size.`);
    }
    return null;
  } finally {
    tracer?.dispose();
    built?.dispose();
    renderer.dispose();
  }
}
