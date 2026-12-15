import {
  Group,
  MathUtils,
  Mesh,
  MeshPhysicalNodeMaterial,
  SphereGeometry,
  Vector3,
} from "three/webgpu";
import {
  cos,
  dot,
  float,
  mix,
  normalView,
  positionViewDirection,
  sin,
  uniform,
  vec3,
} from "three/tsl";
import type { Example } from "../studio";

export const prism: Example = {
  id: "prism",
  title: "Thin Film",
  accent: "#8240cb",
  technique: "Fresnel shading",
  create(group) {
    const phase = uniform(0);
    const density = uniform(0.5);
    const n = normalView;
    const facing = dot(n, positionViewDirection).abs();
    const film = facing
      .mul(density.mul(12).add(5))
      .add(sin(n.y.mul(4).add(phase)).mul(1.6))
      .add(sin(n.x.mul(3).add(n.y.mul(3))).mul(1.9));
    const spectrum = cos(vec3(0, 2.1, 4.2).add(film))
      .mul(0.5)
      .add(0.5)
      .pow(2);
    const edge = float(1).sub(facing).pow(1.5);
    const material = new MeshPhysicalNodeMaterial({
      roughness: 0.15,
      metalness: 0.63,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      depthWrite: false,
    });
    const interference = spectrum.mul(vec3(0.53, 0.34, 0.58)).add(vec3(0.07, 0.015, 0.37));
    material.colorNode = mix(vec3(0.15, 0.03, 0.59), interference, edge.add(0.59));
    material.opacityNode = edge.mul(0.88).add(0.68).clamp();
    const geometry = new SphereGeometry(1, 64, 48);
    const cluster = new Group();
    cluster.name = "Iridescent cluster";
    const random = MathUtils.seededRandom;
    random(48);
    // Rejection sample the satellites so they don't intersect.
    const spheres: Mesh[] = [];
    for (let i = 0; i < 500 && spheres.length < 58; i++) {
      const r = i === 0 ? 1.22 : 0.07 + 0.84 * random() ** 2;
      const p = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5)
        .normalize()
        .multiplyScalar(i === 0 ? 0 : 1.38 + random() * 1.04);
      if (spheres.some((s) => p.distanceTo(s.position) < s.scale.x + r + 0.035)) continue;
      const bubble = new Mesh(geometry, material);
      bubble.name = "Bubble " + (spheres.length + 1);
      bubble.scale.setScalar(r);
      bubble.position.copy(p);
      cluster.add(bubble);
      spheres.push(bubble);
    }
    group.add(cluster);
    return {
      control: "Film thickness",
      update(t, value) {
        phase.value = t * 0.6;
        density.value = value;
        cluster.rotation.set(0.23 * Math.sin(t * 0.37), t * 0.18, 0.18 * Math.sin(t * 0.29));
      },
    };
  },
};
