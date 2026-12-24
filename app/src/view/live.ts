// The live 3D view: orbit, zoom, and redraw only when something changed.
import { NeutralToneMapping, PerspectiveCamera, RectAreaLightNode, WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import type { Job } from '../core/job.ts';
import { aim, fromScene, toScene, type Look } from './camera.ts';
import { buildScene, openTowards, type Built } from './scene.ts';

export class LiveView {
  readonly canvas: HTMLCanvasElement;
  #renderer: WebGPURenderer;
  #camera = new PerspectiveCamera();
  #controls: OrbitControls;
  #built: Built | null = null;
  #job: Job | null = null;
  #ready = false;
  #closed = false;
  #frame = 0;
  #resize: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, onError: (e: Error) => void) {
    this.canvas = canvas;
    RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
    // Uses WebGL by itself when the browser has no WebGPU.
    this.#renderer = new WebGPURenderer({ canvas, antialias: true });
    this.#renderer.toneMapping = NeutralToneMapping; // made for showing product colors as they are
    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.addEventListener('change', () => this.draw());
    this.#resize = new ResizeObserver(() => this.#fit());
    this.#renderer.init().then(() => {
      if (this.#closed) { this.#renderer.dispose(); return; }
      this.#ready = true;
      this.#resize.observe(canvas);
      this.#fit();
    }, onError);
  }

  get aspect() { return (this.canvas.clientWidth || 1) / (this.canvas.clientHeight || 1); }

  #fit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.#renderer.setPixelRatio(devicePixelRatio);
    this.#renderer.setSize(w, h, false);
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    this.draw();
  }

  /** Shows a job; the camera stays where it is. Returns the names of surfaces that could not be laid out. */
  show(job: Job, surroundings: boolean): string[] {
    const old = this.#built;
    this.#built = buildScene(job, surroundings);
    this.#job = job;
    old?.dispose();
    this.draw();
    return this.#built.failed;
  }

  look(l: Look) {
    aim(this.#camera, l, this.aspect);
    this.#controls.target.copy(toScene([l.to.x, l.to.y, l.to.z]));
    this.#controls.update();
    this.draw();
  }

  /** Where the camera is now. */
  current(): Look {
    return { from: fromScene(this.#camera.position), to: fromScene(this.#controls.target), fovDeg: this.#camera.fov };
  }

  draw() {
    if (this.#frame) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0;
      if (!this.#ready || this.#closed || !this.#built) return;
      openTowards(this.#built.scene, this.#job!, fromScene(this.#camera.position));
      this.#renderer.render(this.#built.scene, this.#camera);
      this.canvas.dataset.drawn = String(Number(this.canvas.dataset.drawn ?? 0) + 1); // for tests
    });
  }

  close() {
    this.#closed = true;
    cancelAnimationFrame(this.#frame);
    this.#resize.disconnect();
    this.#controls.dispose();
    this.#built?.dispose();
    if (this.#ready) this.#renderer.dispose();
  }
}
