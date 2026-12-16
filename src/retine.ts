import { name, version } from "../package.json";
import {
  CanvasTarget,
  PerspectiveCamera,
  REVISION,
  setConsoleFunction,
  type Scene,
  type WebGPURenderer,
} from "three/webgpu";
import type { DebugSession } from "@retine/sdk/debug";
import { init, type Retine, type RetineOptions } from "@retine/sdk";
import { observeThree } from "@retine/sdk/three";

export type GPU = { adapter: GPUAdapter; device: GPUDevice };

// Create the client before touching the GPU, so failures during startup are reported too.
export function connect(options: Pick<RetineOptions, "page" | "state">) {
  const retine = init({
    projectId: "o2emjAaxOILxeEj9Bjlw",
    key: "EXa4X9e2VBP9SJo8uG0D4kCmYk7EtNci",
    endpoint: "https://retine.dev/api/ingest",
    app: { name, version },
    performance: true,
    development: import.meta.env.DEV,
    // Sessions where WebGPU failed are not reported by the Three.js observer.
    platform: { libraries: { three: REVISION } },
    ...options,
  });
  addEventListener("error", ({ error }) => error && retine.captureError(error));
  addEventListener("unhandledrejection", ({ reason }) => retine.captureError(reason));
  // Three.js catches pipeline errors and only logs them. Leave out what the SDK
  // already observes on the device: uncaptured errors, device loss, shader messages
  // and pipelines created asynchronously.
  const observed = /Uncaptured WebGPU|WebGPU Device Lost|WebGPURenderer \[|Async \w+ pipeline/;
  setConsoleFunction((type, message, ...params) => {
    console[type](message, ...params);
    if (type !== "error" || observed.test(message)) return;
    const pipeline = message.includes("pipeline creation failed");
    retine.captureError(message, { type: pipeline ? "pipeline" : "exception", source: "Three.js" });
  });
  return retine;
}

// Three.js discards the adapter it requests, and a device only exposes its own
// negotiated limits. Open the device here, the way Three.js would, so Retine can
// report what the adapter supports, or why there is none. Without a device,
// Three.js falls back to WebGL 2.
export async function openGPU(retine: Retine): Promise<GPU | undefined> {
  const options: GPURequestAdapterOptions = { featureLevel: "compatibility" };
  let adapter: GPUAdapter | null;
  try {
    adapter = (await navigator.gpu?.requestAdapter(options)) ?? null;
  } catch (error) {
    console.warn("Couldn’t request a WebGPU adapter.", error);
    void retine.reportAdapterError(error, options);
    return;
  }
  if (!adapter) {
    void retine.reportAdapter(null, options);
    return;
  }
  try {
    const requiredFeatures = [...adapter.features] as GPUFeatureName[];
    return { adapter, device: await adapter.requestDevice({ requiredFeatures }) };
  } catch (error) {
    console.warn("Couldn’t open a WebGPU device.", error);
    void retine.reportAdapter(adapter, options);
    retine.captureError(error, { type: "request-device", source: "Three.js" });
  }
}

// The SDK keeps 16 samples of each timing. Skip startup and space them out, so they
// describe several seconds of steady playback instead of a fraction of one.
const WARMUP = 60;
const SAMPLES = 16;
const STRIDE = 15;

// Attach once to the live renderer. Scene changes keep the same scene and camera.
export async function monitor(
  retine: Retine,
  gpu: GPU | undefined,
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
) {
  const stop = observeThree(retine, renderer, { adapter: gpu?.adapter, revision: REVISION });

  let inspector: DebugSession | undefined;
  if (import.meta.env.DEV) {
    const { debug } = await import("@retine/sdk/debug");
    const main = document.querySelector("main")!;
    inspector = debug(retine, {
      url: "https://retine.dev/debug",
      three: { renderer, scene, camera },
      onDockResize({ left, bottom }) {
        main.style.left = left + "px";
        main.style.bottom = bottom + "px";
      },
    });
    const button = document.querySelector<HTMLButtonElement>("#debug")!;
    button.hidden = false;
    button.onclick = () => inspector?.dock(innerWidth > 860 ? "left" : "bottom");
    if (innerWidth > 860) inspector.dock("left");
    else inspector.dock("bottom");
  }

  // Timestamp queries stay off except while sampling.
  const backend = renderer.backend as typeof renderer.backend & { trackTimestamp: boolean };
  const reporting = retine.enabled && !retine.development;
  let passes = reporting && backend.trackTimestamp ? SAMPLES : 0;
  backend.trackTimestamp = false;
  let frames = 0;
  let resolving = false;

  async function timePass() {
    resolving = true;
    const ms = await renderer.resolveTimestampsAsync();
    resolving = false;
    if (!ms) return;
    retine.recordTiming("gpuPassMs", ms);
    passes--;
  }

  // Retine groups captures by their exact bytes, so each scene is drawn once at
  // a fixed size and view, away from the visitor's window and orbit.
  const view = new PerspectiveCamera(34, 512 / 300, 0.1, 100);
  view.position.z = 10.2;
  // Development reloads often, so it captures each scene once per tab instead.
  const captured = new Set<string>(
    retine.development ? JSON.parse(sessionStorage.getItem("captured") ?? "[]") : [],
  );

  document.querySelector<HTMLAnchorElement>("#telemetry")!.hidden = false;
  return {
    // Call after rendering, with the time since the previous frame.
    frame(ms: number) {
      if (backend.trackTimestamp && !resolving) void timePass();
      const sample = ++frames > WARMUP && frames % STRIDE === 0;
      if (sample) retine.recordTiming("frameMs", ms);
      // Time the next render.
      backend.trackTimestamp = sample && passes > 0;
    },
    // Call once the first frame is on screen.
    shown() {
      if (!("isWebGPUBackend" in renderer.backend)) retine.reportFallback("webgl2");
    },
    needsCapture: (label: string) =>
      gpu !== undefined && (retine.enabled || retine.development) && !captured.has(label),
    capture(label: string) {
      captured.add(label);
      backend.trackTimestamp = false;
      if (retine.development) sessionStorage.setItem("captured", JSON.stringify([...captured]));
      const live = renderer.getCanvasTarget();
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 300;
      const target = new CanvasTarget(canvas);
      try {
        renderer.setCanvasTarget(target);
        renderer.render(scene, view);
        // Copies the canvas synchronously, before its frame is presented.
        void retine.captureCanvas(canvas, { label });
      } finally {
        renderer.setCanvasTarget(live);
        target.dispose();
      }
    },
    dispose() {
      inspector?.stop();
      stop();
    },
  };
}
