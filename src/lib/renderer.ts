import * as THREE from "three";
import { weak } from "./perf";

// Browsers drop 3D contexts when a page holds several. So there is ONE WebGL renderer,
// and each section copies its picture onto an ordinary 2D canvas.
let shared: THREE.WebGLRenderer | null = null;
function gl() {
  if (!shared) {
    shared = new THREE.WebGLRenderer({ antialias: !weak(), alpha: true });
    shared.setPixelRatio(1);
    shared.domElement.addEventListener("webglcontextlost", (e) =>
      e.preventDefault(),
    );
  }
  return shared;
}

export class View {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;
  private ratio = 1;
  localClippingEnabled = false;
  shadowMap = { enabled: false };

  constructor({
    canvas,
  }: {
    canvas: HTMLCanvasElement;
    alpha?: boolean;
    antialias?: boolean;
    preserveDrawingBuffer?: boolean;
  }) {
    gl(); // throws when WebGL is missing, so each section can show its fallback
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }
  setPixelRatio(r: number) {
    this.ratio = r;
  }
  getPixelRatio() {
    return this.ratio;
  }
  setSize(w: number, h: number, _style?: boolean) {
    this.canvas.width = Math.floor(w * this.ratio);
    this.canvas.height = Math.floor(h * this.ratio);
  }
  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = gl(),
      { width: w, height: h } = this.canvas;
    if (!w || !h) return;
    const el = r.domElement;
    if (el.width < w || el.height < h)
      r.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.setClearColor(0x000000, 0); // see-through unless the scene has its own background
    r.localClippingEnabled = this.localClippingEnabled;
    r.render(scene, camera);
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
  }
  dispose() {} // the shared renderer lives as long as the page
  forceContextLoss() {}
}
