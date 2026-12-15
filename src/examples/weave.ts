import {
  Color,
  InstancedMesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  type Node,
} from "three/webgpu";
import {
  cos,
  cross,
  instanceIndex,
  normalize,
  sin,
  transformNormalToView,
  uniform,
  uv,
  vec3,
  vertexStage,
} from "three/tsl";
import type { Example } from "../studio";

export const weave: Example = {
  id: "weave",
  title: "Amber Weave",
  accent: "#a74707",
  technique: "Swept curves",
  create(group) {
    const time = uniform(0);
    const radius = uniform(0.755);
    const strands = 42;
    const tau = Math.PI * 2;
    const offset = instanceIndex.toFloat().mul(tau / strands);
    const u = uv().x.mul(tau);

    // Each strand circles the axis once, weaving over the other two bundles.
    const bundle = offset.mul(3);
    const center = (a: Node<"float">) => {
      const phase = a.mul(4).add(offset).add(time);
      const distance = radius.add(cos(bundle).mul(0.25));
      const r = cos(phase).mul(distance).add(1.58);
      return vec3(r.mul(cos(a)), r.mul(sin(a)), sin(phase).mul(distance));
    };
    // Sweep the same circular cross-section along all the paths on the GPU.
    const tangent = normalize(center(u.add(0.001)).sub(center(u.sub(0.001))));
    const normal = normalize(cross(tangent, vec3(0, 0, 1)));
    const binormal = cross(normal, tangent);
    const v = uv().y.mul(tau);
    const outward = normal.mul(cos(v)).add(binormal.mul(sin(v)));
    const material = new MeshStandardNodeMaterial({ metalness: 0.83, roughness: 0.23 });
    material.positionNode = center(u).add(outward.mul(0.047));
    material.normalNode = normalize(vertexStage(transformNormalToView(outward)));

    const wires = new InstancedMesh(new PlaneGeometry(1, 1, 384, 10), material, strands);
    wires.name = "Copper filaments";
    wires.frustumCulled = false;
    const copper = new Color("#ac3409"),
      gold = new Color("#ffb32c");
    for (let i = 0; i < strands; i++) {
      const mix = 0.5 + 0.5 * Math.cos((i * tau * 3) / strands);
      wires.setColorAt(i, copper.clone().lerp(gold, mix ** 2));
    }
    group.add(wires);
    return {
      control: "Spread",
      update(t, value) {
        time.value = t * 0.55;
        radius.value = 0.43 + 0.65 * value;
        wires.rotation.set(0.53 + 0.22 * Math.sin(t * 0.45), 0.33 * Math.cos(t * 0.35), 0.12 * t);
      },
    };
  },
};
