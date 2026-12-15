import { name, version } from "../package.json";
import {
  CanvasTarget,
  PerspectiveCamera,
  REVISION,
  type Scene,
  type WebGPURenderer,
} from "three/webgpu";
import type { DebugSession } from "@retine/sdk/debug";
import { init } from "@retine/sdk";
import { observeThree } from "@retine/sdk/three";

export type GPU = { adapter: GPUAdapter; device: GPUDevice };

// Three.js discards the adapter it requests, and a device only exposes its own
// negotiated limits. Open the device here, the way Three.js would, so Retine can
// report what the adapter supports. Without one, Three.js falls back to WebGL 2.
export async function openGPU(): Promise<GPU | undefined> {
  try {
    const adapter = await navigator.gpu?.requestAdapter({ featureLevel: "compatibility" });
    if (!adapter) return;
    const requiredFeatures = [...adapter.features] as GPUFeatureName[];
    return { adapter, device: await adapter.requestDevice({ requiredFeatures }) };
  } catch (error) {
    console.warn("Couldn’t open a WebGPU device.", error);
  }
}

// The SDK keeps 16 samples of each timing. Skip startup so they describe steady playback.
const WARMUP = 60;
const SAMPLES = 16;

// Attach once to the live renderer. Scene changes keep the same scene and camera.
export async function monitor(
  gpu: GPU | undefined,
  renderer: WebGPURenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  page: () => string,
) {
  const retine = init({
    projectId: "o2emjAaxOILxeEj9Bjlw",
    key: "EXa4X9e2VBP9SJo8uG0D4kCmYk7EtNci",
    endpoint: "https://retine.dev/api/ingest",
    app: { name, version },
    performance: true,
    development: import.meta.env.DEV,
    page,
  });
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
    if (ms) retine.recordTiming("gpuPassMs", ms);
    if (--passes === 0) backend.trackTimestamp = false;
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
      if (++frames <= WARMUP) return;
      retine.recordTiming("frameMs", ms);
      if (passes === 0) return;
      if (backend.trackTimestamp && !resolving) void timePass();
      backend.trackTimestamp = true;
    },
    needsCapture: (label: string) =>
      gpu !== undefined && (retine.enabled || retine.development) && !captured.has(label),
    capture(label: string) {
      captured.add(label);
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
