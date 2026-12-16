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
import { connect, monitor, openGPU } from "./retine";

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = document.querySelector("canvas")!;
const gallery = document.querySelector<HTMLElement>(".gallery")!;
const loading = get("loading");
const settings = get("settings");
const tune = get("tune");
const play = get("play");
const expand = get("expand");
const parameter = get<HTMLInputElement>("parameter");
const speed = get<HTMLInputElement>("speed");
const list = get("list");
const fps = get("fps");
const shadow = get("shadow");
const previousScene = get("previous");
const nextScene = get("next");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const twoDigits = (value: number) => String(value).padStart(2, "0");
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

let renderer: WebGPURenderer;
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
  const zoom = orbit.position0.length() / orbit.getDistance();
  shadow.style.setProperty("--scale", String(Math.min(1.6, zoom)));
  dirty = true;
});

const links = examples.map((example, i) => {
  const a = document.createElement("a");
  a.className = "example";
  a.href = "#" + example.id;
  a.setAttribute("aria-label", example.title);
  a.style.setProperty("--accent", example.accent);
  a.innerHTML = `<img alt="" src="./previews/${example.id}.webp">
    <span><small>${twoDigits(i + 1)}</small>${example.title}</span>`;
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
  const compact = (width <= 820 || camera.aspect < 1.25) && height > 420;
  const offset = expanded ? 0 : compact ? -44 : -height * 0.024;
  const margin = compact ? 215 : 100;
  const fit = Math.min(0.86, ((height - margin) / height) * 1.06);
  const shift = !expanded && !compact ? Math.max(0, 1.82 - camera.aspect) * width * 0.1 : 0;
  camera.zoom = Math.min(camera.aspect * 0.86, expanded ? 1 : fit);
  orbit.zoom0 = camera.zoom;
  camera.setViewOffset(width, height, -shift, -offset, width, height);
  shadow.style.left = width / 2 + shift + "px";
  shadow.style.top = height * (0.5 + 0.455 * camera.zoom) + offset + "px";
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

function navigate(step: number) {
  const id = examples[(index + step + examples.length) % examples.length].id;
  location.hash = id;
}

function showExample() {
  const changing = study !== undefined;
  clearScene();
  index = selected();
  const example = examples[index];
  group.name = example.title;
  gallery.style.setProperty("--highlight", example.accent);
  get("position").textContent = twoDigits(index + 1) + " / " + twoDigits(examples.length);
  document.title = example.title + " · Three Playground";
  get("number").textContent = twoDigits(index + 1);
  get("technique").textContent = example.technique;
  document.querySelector("h1")!.textContent = example.title;
  get<HTMLAnchorElement>("code").href =
    "https://github.com/wcandillon/three-playground/blob/main/src/examples/" + example.id + ".ts";
  links.forEach((link) => link.removeAttribute("aria-current"));
  links[index].setAttribute("aria-current", "page");
  revealSelection();
  study = example.create(group);
  get("control").textContent = study.control;
  reset();
  if (changing && !reduced) {
    canvas.animate(
      [
        { opacity: 0, transform: "translateY(8px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 280, easing: "cubic-bezier(.18,.8,.3,1)" },
    );
    get("caption").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
}

// Scroll the strip on its own so a docked inspector never shifts the stage.
function revealSelection() {
  if (list.clientWidth === 0) return;
  const link = links[index];
  const left = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2;
  list.scrollTo({ left, behavior: reduced ? "instant" : "smooth" });
}

function values() {
  get("value").textContent = parameter.value + "%";
  get("rate").textContent = speed.value + "×";
  for (const slider of [parameter, speed]) {
    const percent =
      (slider.valueAsNumber - Number(slider.min)) /
      (Number(slider.max || 100) - Number(slider.min));
    slider.style.setProperty("--fill", percent * 100 + "%");
  }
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
  if (!open && settings.contains(document.activeElement)) tune.focus();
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
    navigate(event.key === "ArrowLeft" ? -1 : 1);
  }
  if (event.code === "Space" && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    play.click();
  }
  if (event.code === "KeyR") reset();
  if (event.code === "KeyF") toggleSize();
}

// Sent with each error, to tell what the visitor was looking at.
const retine = connect({
  page: () => "/three-playground/" + examples[index].id,
  state: () => ({
    backend: get("backend").textContent,
    canvas: canvas.width + "x" + canvas.height,
    expanded: gallery.classList.contains("expanded"),
    playing,
    elapsed: Math.round(elapsed),
    parameter: parameter.valueAsNumber,
    speed: speed.valueAsNumber,
    uptime: Math.round(performance.now() / 1000),
  }),
});

async function start() {
  const gpu = await openGPU(retine);
  renderer = new WebGPURenderer({
    canvas,
    antialias: true,
    alpha: true,
    device: gpu?.device,
    trackTimestamp: gpu?.device.features.has("timestamp-query"),
  });
  await renderer.init();
  const observer = await monitor(retine, gpu, renderer, scene, camera);
  get("backend").textContent = "isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL 2";
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const stripObserver = new ResizeObserver(() => {
    gallery.classList.toggle("scrollable", list.scrollWidth > list.clientWidth);
    revealSelection();
  });
  stripObserver.observe(list);
  resize();
  studio(scene);
  showExample();
  // Pipelines created asynchronously can be timed, and do not block the page.
  await renderer.compileAsync(scene, camera);
  playback();
  parameter.oninput = speed.oninput = values;
  play.onclick = () => {
    playing = !playing;
    playback();
  };
  get("reset").onclick = reset;
  tune.onclick = (event) => {
    toggleSettings(!!settings.hidden);
    if (event.detail === 0 && !settings.hidden) parameter.focus();
  };
  canvas.addEventListener("pointerdown", () => toggleSettings(false));
  expand.onclick = toggleSize;
  previousScene.onclick = () => navigate(-1);
  nextScene.onclick = () => navigate(1);
  window.onhashchange = showExample;
  window.onkeydown = shortcut;
  document.onvisibilitychange = () => {
    previous = interval = frames = 0;
  };

  await renderer.setAnimationLoop((now) => {
    if (!study) return;
    // Once the scene is on screen, spend one tick on its reference frame. Skip the
    // live render in that tick: Three.js uploads instance matrices once per tick.
    const { id } = examples[index];
    if (!dirty && observer.needsCapture(id)) {
      study.update(0, 0.5);
      observer.capture(id);
      previous = 0;
      dirty = true;
      return;
    }
    if (!playing && !dirty) return;
    const delta = previous && playing ? now - previous : 0;
    if (delta) {
      elapsed += Math.min(0.06, delta / 1000) * speed.valueAsNumber;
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
    if (delta) observer.frame(delta);
    if (!loading.hidden) observer.shown();
    loading.hidden = true;
    dirty = false;
  });

  function dispose() {
    void renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    stripObserver.disconnect();
    orbit.dispose();
    observer.dispose();
    clearScene();
    scene.environment?.dispose();
    // Three.js leaves a device it did not create to its owner.
    void renderer.dispose().then(() => gpu?.device.destroy());
  }
  import.meta.hot?.dispose(dispose);
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) dispose();
  });
}

start().catch((error) => {
  console.error(error);
  retine.captureError(error);
  retine.reportFallback("message");
  loading.textContent =
    "Couldn’t start the renderer. Try a browser with WebGPU or WebGL 2 enabled.";
  get("backend").textContent = "Unavailable";
  get("tools").hidden = true;
  get("caption").hidden = true;
});
