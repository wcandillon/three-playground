import { DoubleSide, Mesh, MeshPhysicalNodeMaterial, PlaneGeometry, type Node } from "three/webgpu";
import {
  abs,
  cos,
  cross,
  float,
  mix,
  normalize,
  sin,
  smoothstep,
  transformNormalToView,
  uniform,
  uv,
  vec3,
  vertexStage,
} from "three/tsl";
import type { Example } from "../studio";

export const silk: Example = {
  id: "silk",
  title: "Silk Wave",
  accent: "#b41b6f",
  technique: "Sheen shading",
  create(group) {
    const time = uniform(0);
    const amount = uniform(0.5);
    const u = uv().x.sub(0.5);
    const v = uv().y.sub(0.5);
    // Bias-cut fabric. Traveling folds tighten towards one corner and
    // stretch into larger waves along the opposite edge.
    const fold = (x: Node<"float">, y: Node<"float">) => {
      const a = x
        .mul(11)
        .add(y.mul(4.5))
        .add(cos(y.mul(6).add(time)).mul(0.7))
        .sub(time);
      const b = y.mul(7).sub(x.mul(2)).add(sin(a).mul(0.58)).add(time.mul(0.65));
      const pleats = sin(a.mul(2.2).add(b))
        .mul(0.14)
        .add(sin(a.mul(3.1).sub(b)).mul(0.076));
      const z = sin(a).mul(0.52).add(cos(b).mul(0.49)).add(pleats).mul(amount.add(0.52));
      return vec3(x.mul(4.12).add(sin(b).mul(0.32)), y.mul(3.58).add(cos(a).mul(0.18)), z);
    };
    const p = fold(u, v);
    const x = fold(u.add(0.001), v).sub(p);
    const y = fold(u, v.add(0.001)).sub(p);
    const material = new MeshPhysicalNodeMaterial({
      side: DoubleSide,
      roughness: 0.48,
      metalness: 0.26,
      sheen: 1,
      sheenColor: 0xff7aba,
      sheenRoughness: 0.48,
      envMapIntensity: 0.42,
    });
    material.positionNode = p;
    material.normalNode = normalize(vertexStage(transformNormalToView(normalize(cross(x, y)))));
    // Two woven pinstripes follow the edge even at the deepest folds.
    const seam = float(0.5).sub(abs(u).max(abs(v)));
    const hem = smoothstep(0.001, 0.003, abs(seam.sub(0.018))).mul(
      smoothstep(0.0005, 0.0025, abs(seam.sub(0.03))),
    );
    const gradient = mix(vec3(0.09, 0.0005, 0.15), vec3(0.74, 0.009, 0.17), u.add(0.5));
    const shadow = smoothstep(-0.8, 0.35, p.z).mul(0.69).add(0.31);
    material.colorNode = mix(vec3(0.98, 0.59, 0.3), gradient, hem).mul(shadow);
    const cloth = new Mesh(new PlaneGeometry(1, 1, 220, 180), material);
    cloth.name = "Silk";
    group.add(cloth);
    return {
      control: "Billow",
      update(t, value) {
        time.value = 1.1 + t * 0.82;
        amount.value = value;
        cloth.rotation.set(
          -0.52 + 0.14 * Math.sin(t * 0.35),
          -0.39 + 0.16 * Math.cos(t * 0.34),
          -0.41,
        );
      },
    };
  },
};
