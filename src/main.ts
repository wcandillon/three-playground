import {
  Group,
  InstancedMesh,
  Mesh,
  PerspectiveCamera,
  Points,
  REVISION,
  Scene,
  WebGPURenderer,
} from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { examples } from "./examples";
import { studio, type Study } from "./studio";
import { monitor } from "./retine";

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = document.querySelector("canvas")!;
const gallery = document.querySelector(".gallery")!;
const loading = get("loading");
const settings = get("settings");
const tune = get("tune");
const play = get("play");
const expand = get("expand");
const parameter = get<HTMLInputElement>("parameter");
const speed = get<HTMLInputElement>("speed");
const list = get("list");
const fps = get("fps");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const number = (i: number) => String(i + 1).padStart(2, "0");
const selected = () =>
  Math.max(
    0,
    examples.findIndex((e) => location.hash === "#" + e.id),
  );

let index = selected();
let elapsed = 0;
let playing = !reduced;
let dirty = true;
let study: Study | undefined;
let previous = 0;
let interval = 0;
let frames = 0;

const renderer = new WebGPURenderer({ canvas, antialias: true, alpha: true });
const scene = new Scene();
const group = new Group();
scene.add(group);
const camera = new PerspectiveCamera(34, 1, 0.1, 100);
camera.name = "Orbit camera";
camera.position.z = 10.2;
const orbit = new OrbitControls(camera, canvas);
orbit.enablePan = false;
orbit.minDistance = 4.6;
orbit.maxDistance = 25;
orbit.addEventListener("change", () => {
  dirty = true;
});

const links = examples.map((example, i) => {
  const a = document.createElement("a");
  a.className = "example";
  a.href = "#" + example.id;
  a.innerHTML = `<img alt="" src="./previews/${example.id}.webp">
    <span><small>${number(i)}</small>${example.title}</span>`;
  list.append(a);
  return a;
});
get("version").textContent = "Three.js r" + REVISION;

// Keep the artwork clear of the controls even with the debugger docked.
function resize() {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  const expanded = gallery.classList.contains("expanded");
  const compact = (width <= 820 || camera.aspect < 1.2) && height > 420;
  const offset = expanded ? 0 : compact ? -44 : -height * 0.024;
  const margin = compact ? 215 : 100;
  const fit = Math.min(0.86, ((height - margin) / height) * 1.06);
  camera.zoom = Math.min(camera.aspect * 0.86, expanded ? 1 : fit);
  orbit.zoom0 = camera.zoom;
  camera.setViewOffset(width, height, 0, -offset, width, height);
  get("shadow").style.top = height * (0.5 + 0.455 * camera.zoom) + offset + "px";
  dirty = true;
}

function clearScene() {
  study?.dispose?.();
  const resources = new Set<{ dispose(): void }>();
  group.traverse((object) => {
    if (object instanceof Mesh || object instanceof Points) {
      resources.add(object.geometry);
      for (const material of [object.material].flat()) resources.add(material);
      if (object instanceof InstancedMesh) resources.add(object);
    }
  });
  for (const resource of resources) resource.dispose();
  group.clear();
}

function showExample() {
  clearScene();
  index = selected();
  const example = examples[index];
  group.name = example.title;
  document.title = example.title + " · Three Playground";
  get("number").textContent = number(index);
  get("technique").textContent = example.technique;
  document.querySelector("h1")!.textContent = example.title;
  get<HTMLAnchorElement>("code").href =
    "https://github.com/wcandillon/three-playground/blob/main/src/examples/" + example.id + ".ts";
  links.forEach((link) => link.removeAttribute("aria-current"));
  links[index].setAttribute("aria-current", "page");
  links[index].scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: reduced ? "instant" : "smooth",
  });
  study = example.create(group);
  get("control").textContent = study.control;
  reset();
}

function values() {
  get("value").textContent = parameter.value + "%";
  get("rate").textContent = speed.value + "×";
  dirty = true;
}

function reset() {
  speed.value = "1";
  parameter.value = "50";
  elapsed = 0;
  previous = interval = frames = 0;
  orbit.reset();
  values();
}

function playback() {
  play.title = (playing ? "Pause" : "Play") + " (space)";
  play.setAttribute("aria-label", playing ? "Pause" : "Play");
  play
    .querySelector("path")!
    .setAttribute("d", playing ? "M5.5 4h4v16h-4zm9 0h4v16h-4z" : "M6 3 21 12 6 21Z");
  previous = interval = frames = 0;
  fps.textContent = playing ? "— FPS" : "Paused";
}

function toggleSettings(open: boolean) {
  settings.hidden = !open;
  tune.setAttribute("aria-expanded", String(open));
}

function toggleSize() {
  const expanded = gallery.classList.toggle("expanded");
  const label = expanded ? "Exit expanded view" : "Expand scene";
  expand.title = label + " (F)";
  expand.setAttribute("aria-label", label);
  expand
    .querySelector("path")!
    .setAttribute(
      "d",
      expanded
        ? "M10 4v6H4m10-6v6h6m-6 10v-6h6m-10 6v-6H4"
        : "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
    );
}

function shortcut(event: KeyboardEvent) {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === "Escape") {
    if (!settings.hidden) toggleSettings(false);
    else if (gallery.classList.contains("expanded")) toggleSize();
    return;
  }
  if (event.target instanceof HTMLInputElement) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    const step = event.key === "ArrowLeft" ? -1 : 1;
    links[(index + step + links.length) % links.length].click();
  }
  if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    play.click();
  }
  if (event.code === "KeyR") reset();
  if (event.code === "KeyF") toggleSize();
}

async function start() {
  await renderer.init();
  const observer = await monitor(
    renderer,
    scene,
    camera,
    () => "/three-playground/" + examples[index].id,
  );
  get("backend").textContent = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();
  studio(scene);
  showExample();
  playback();
  parameter.oninput = speed.oninput = values;
  play.onclick = () => {
    playing = !playing;
    playback();
  };
  get("reset").onclick = reset;
  tune.onclick = () => toggleSettings(!!settings.hidden);
  canvas.addEventListener("pointerdown", () => toggleSettings(false));
  expand.onclick = toggleSize;
  window.onhashchange = showExample;
  window.onkeydown = shortcut;
  document.onvisibilitychange = () => {
    previous = interval = frames = 0;
  };

  await renderer.setAnimationLoop((now) => {
    if (!study || (!playing && !dirty)) return;
    if (previous && playing) {
      const delta = now - previous;
      elapsed += Math.min(0.06, delta / 1000) * speed.valueAsNumber;
      observer.frame(delta);
      interval += delta;
      frames++;
      if (interval > 500) {
        fps.textContent = Math.round((frames * 1000) / interval) + " FPS";
        interval = frames = 0;
      }
    }
    previous = now;
    study.update(elapsed, parameter.valueAsNumber / 100);
    renderer.render(scene, camera);
    loading.hidden = true;
    dirty = false;
  });

  function dispose() {
    void renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    orbit.dispose();
    observer.dispose();
    clearScene();
    scene.environment?.dispose();
    void renderer.dispose();
  }
  import.meta.hot?.dispose(dispose);
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) dispose();
  });
}

start().catch((error) => {
  console.error(error);
  loading.textContent =
    "Couldn’t start the renderer. Try a browser with WebGPU or WebGL 2 enabled.";
  get("backend").textContent = "Unavailable";
  get("tools").hidden = true;
  get("caption").hidden = true;
});
