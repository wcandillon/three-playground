import { IcosahedronGeometry, Mesh, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import {
  cross,
  normalize,
  positionGeometry,
  sin,
  uniform,
  vec3,
  transformNormalToView,
  vertexStage,
} from "three/tsl";
import type { Example } from "../studio";

export const mercury: Example = {
  id: "mercury",
  title: "Liquid Metal",
  accent: "#5d5784",
  technique: "TSL displacement",
  create(group) {
    const time = uniform(0),
      amount = uniform(0.5);
    const material = new MeshStandardNodeMaterial({
      color: 0xece8ff,
      roughness: 0.12,
      metalness: 1,
    });
    const deform = (p: Node<"vec3">) => {
      const q = p.mul(3.3);
      const w = sin(q.x.add(time))
        .mul(sin(q.y.add(q.z.mul(0.5))))
        .add(
          sin(q.z.sub(time))
            .mul(sin(q.x.sub(q.y).add(time)))
            .mul(0.65),
        );
      return p.mul(w.mul(amount.mul(0.6).add(0.18)).add(1.87));
    };
    const p = positionGeometry;
    const displaced = deform(p);
    material.positionNode = displaced;
    // Finite differences on the unit sphere keep the reflections attached
    // to the deformed surface as it moves.
    const tangent = normalize(cross(p, vec3(0.001, 1, 0.002)));
    const bitangent = cross(p, tangent);
    const a = deform(normalize(p.add(tangent.mul(0.004)))).sub(displaced);
    const b = deform(normalize(p.add(bitangent.mul(0.004)))).sub(displaced);
    material.normalNode = normalize(vertexStage(transformNormalToView(normalize(cross(a, b)))));
    const drop = new Mesh(new IcosahedronGeometry(1, 90), material);
    drop.name = "Mercury";
    group.add(drop);
    return {
      control: "Distortion",
      update(t, value) {
        time.value = t * 0.68;
        amount.value = value;
        drop.rotation.set(t * 0.12, t * 0.15, 0.32);
      },
    };
  },
};
