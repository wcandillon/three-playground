import {
  BufferAttribute,
  InstancedMesh,
  MeshPhysicalMaterial,
  Object3D,
  Vector3,
  Color,
  Matrix4,
} from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Example } from "../studio";

export const cobalt: Example = {
  id: "cobalt",
  title: "Cobalt Twist",
  accent: "#274cf3",
  technique: "Instanced geometry",
  create(group) {
    const count = 198;
    const geometry = new RoundedBoxGeometry(1.34, 1.34, 0.076, 3, 0.035);
    // Round the square profile independently from the bevel on each edge.
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const shades = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i);
      const r = Math.max(Math.abs(x), Math.abs(y));
      const scale = r / Math.pow(x ** 6 + y ** 6, 1 / 6);
      position.setXY(i, x * scale, y * scale);
      const n = new Vector3(normal.getX(i), normal.getY(i), normal.getZ(i));
      // The plates obscure each other's broad faces. Keep the edges bright.
      const light = 0.095 + 0.905 * (1 - Math.abs(n.z) ** 0.65);
      shades.fill(light, i * 3, i * 3 + 3);
      const magnitude = Math.hypot(n.x, n.y);
      if (magnitude) {
        const a = Math.atan2(y ** 5, x ** 5);
        normal.setXY(i, Math.cos(a) * magnitude, Math.sin(a) * magnitude);
      }
    }
    geometry.setAttribute("color", new BufferAttribute(shades, 3));
    const material = new MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.24,
      metalness: 0.76,
      clearcoat: 0.17,
      clearcoatRoughness: 0.17,
      envMapIntensity: 0.76,
    });
    const fins = new InstancedMesh(geometry, material, count);
    fins.name = "Anodized plates";
    group.add(fins);

    const plate = new Object3D();
    const matrix = new Matrix4();
    const color = new Color();
    const path = (a: number) =>
      new Vector3(2.18 * Math.cos(a), 1.15 * Math.sin(2 * a), 1.14 * Math.sin(a));
    const frames = Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const center = path(a);
      const tangent = path(a + 0.001)
        .sub(path(a - 0.001))
        .normalize();
      const basis = new Matrix4().lookAt(tangent, new Vector3(), new Vector3(0, 0, 1));
      color.set("#0714bc").lerp(new Color("#126cff"), 0.5 + 0.5 * Math.sin(a * 3 + 1));
      fins.setColorAt(i, color);
      return { a, basis: basis.setPosition(center) };
    });
    return {
      control: "Twist",
      update(t, value) {
        frames.forEach(({ a, basis }, i) => {
          plate.rotation.z = a * 1.5 + t * 0.33 + Math.cos(3 * a - t * 0.45) * value * 1.35;
          plate.updateMatrix();
          fins.setMatrixAt(i, matrix.multiplyMatrices(basis, plate.matrix));
        });
        fins.instanceMatrix.needsUpdate = true;
        fins.rotation.set(
          0.49 + 0.21 * Math.sin(t * 0.35),
          -0.18 + 0.24 * Math.sin(t * 0.26),
          0.43,
        );
      },
    };
  },
};
