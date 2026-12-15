import {
  Mesh,
  SphereGeometry,
  BufferAttribute,
  Color,
  DoubleSide,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three/webgpu";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import type { Example } from "../studio";

export const bloom: Example = {
  id: "bloom",
  title: "Paper Bloom",
  accent: "#c12e3b",
  technique: "Parametric surfaces",
  create(group) {
    // A single curled petal, repeated at the golden angle.
    const geometry = new ParametricGeometry(
      (u: number, v: number, out: Vector3) => {
        const w = 2 * u - 1;
        const taper = 0.025 + Math.sin(Math.PI * v) ** 0.65;
        out.set(
          0.54 * w * taper,
          2 * v,
          0.35 * w * w * taper + 0.43 * Math.sin(v * Math.PI) + 0.045 * Math.cos(w * 12) * v,
        );
      },
      36,
      36,
    );
    // Occlusion grows towards the base, under the next row of petals.
    const shades = new Float32Array(geometry.attributes.uv.count * 3);
    for (let i = 0; i < geometry.attributes.uv.count; i++) {
      const v = geometry.attributes.uv.getY(i);
      const light = 0.018 + 0.97 * Math.pow(v, 3);
      shades.set([light, light ** 1.5, light ** 1.85], i * 3);
    }
    geometry.setAttribute("color", new BufferAttribute(shades, 3));
    const material = new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.84,
      metalness: 0.1,
      envMapIntensity: 0.12,
    });
    const count = 86;
    const petals = new InstancedMesh(geometry, material, count);
    petals.name = "Curled petals";
    petals.position.y = 0.15;
    const core = new Mesh(new SphereGeometry(0.45), new MeshStandardMaterial({ color: 0x7c0c06 }));
    core.name = "Center";
    core.position.z = 0.57;
    petals.add(core);
    group.add(petals);
    const petal = new Object3D(),
      shade = new Color();
    for (let i = 0; i < count; ++i) {
      const u = i / count;
      shade.set("#9e022b").lerp(new Color("#ff2946"), Math.min(1, u * 2.5));
      shade.lerp(new Color("#ff9b69"), u ** 3);
      petals.setColorAt(i, shade);
    }
    return {
      control: "Opening",
      update(t, value) {
        for (let i = 0; i < count; ++i) {
          const u = i / count;
          const a = i * Math.PI * (3 - Math.sqrt(5));
          const radius = 0.07 + u * 0.97;
          petal.position.set(radius * Math.cos(a), radius * Math.sin(a), 0.93 - u * 1.65);
          petal.rotation.set(
            1.03 - u * (1.18 + 0.67 * value) + 0.14 * Math.sin(t + u * 3),
            0.36,
            a - Math.PI * 0.5,
            "ZXY",
          );
          petal.scale.setScalar(0.19 + 0.77 * Math.sqrt(u));
          petal.updateMatrix();
          petals.setMatrixAt(i, petal.matrix);
        }
        petals.instanceMatrix.needsUpdate = true;
        petals.rotation.set(-0.37 + Math.sin(t * 0.32) * 0.18, 0.17, t * 0.12);
      },
    };
  },
};
