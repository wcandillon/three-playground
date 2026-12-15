import { name, version } from "../package.json";
import { REVISION, type WebGPURenderer, type Scene, type PerspectiveCamera } from "three/webgpu";
import type { DebugSession } from "@retine/sdk/debug";
import { init } from "@retine/sdk";
import { observeThree } from "@retine/sdk/three";

// Attach once to the live renderer. Scene changes keep the same scene and camera.
export async function monitor(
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
  const stop = observeThree(retine, renderer, { revision: REVISION });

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

  document.querySelector<HTMLAnchorElement>("#telemetry")!.hidden = false;
  return {
    frame(ms: number) {
      retine.recordTiming("frameMs", ms);
    },
    dispose() {
      inspector?.stop();
      stop();
    },
  };
}
