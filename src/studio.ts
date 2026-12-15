import {
  CanvasTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  HemisphereLight,
  SRGBColorSpace,
  type Scene,
  type Group,
} from "three/webgpu";

export type Study = {
  control: string;
  // The parameter is normalized to [0, 1], initially 0.5.
  update: (seconds: number, parameter: number) => void;
  dispose?: () => void;
};

export type Example = {
  id: string;
  title: string;
  accent: string;
  technique: string;
  create: (group: Group) => Study;
};

// A procedural studio panorama. Alternating dark flags and bright softboxes
// give polished surfaces readable contours without an external HDR file.
export function studio(scene: Scene) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  for (const [y, color] of [
    [0, "#f6faff"],
    [0.19, "#919fb7"],
    [0.39, "#262633"],
    [0.51, "#080917"],
    [0.52, "#a5aabd"],
    [0.72, "#eef1f8"],
    [1, "#515567"],
  ] as const)
    sky.addColorStop(y, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);
  for (const [x, y, w, h] of [
    [32, 58, 225, 162],
    [310, 80, 26, 157],
    [462, 72, 150, 82],
    [720, 100, 58, 240],
    [790, 100, 12, 240],
    [900, 48, 65, 183],
    [74, 273, 260, 12],
  ]) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, w, h);
  }
  const map = new CanvasTexture(canvas);
  map.mapping = EquirectangularReflectionMapping;
  map.colorSpace = SRGBColorSpace;
  scene.environment = map;
  scene.environmentIntensity = 1.25;

  const key = new DirectionalLight(0xfffaff, 2.4);
  key.name = "Key";
  key.position.set(-4, 6, 4);
  const rim = new DirectionalLight(0xd5ebff, 3.4);
  rim.name = "Rim";
  rim.position.set(3, 4, -3);
  const fill = new HemisphereLight(0xf0f6ff, 0xb1a1c6, 0.85);
  fill.name = "Fill";
  scene.add(key, rim, fill);
}
