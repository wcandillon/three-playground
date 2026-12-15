import { Color, InstancedMesh, MeshStandardMaterial, Object3D } from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Example } from "../studio";

export const tide: Example = {
  id: "tide",
  title: "Jade Tide",
  accent: "#00755a",
  technique: "Wave interference",
  create(group) {
    const side = 46;
    const mesh = new InstancedMesh(
      new RoundedBoxGeometry(0.087, 1, 0.087, 1, 0.01),
      new MeshStandardMaterial({ roughness: 0.28, metalness: 0.38 }),
      side * side,
    );
    mesh.name = "Wave field";
    mesh.position.y = 0.32;
    group.add(mesh);
    const cell = new Object3D();
    const color = new Color(),
      crest = new Color("#d3ff6c"),
      shore = new Color("#05b692");
    return {
      control: "Amplitude",
      update(t, value) {
        for (let i = 0; i < mesh.count; ++i) {
          const x = ((i % side) - (side - 1) / 2) / 10;
          const z = (Math.floor(i / side) - (side - 1) / 2) / 10;
          const sum =
            Math.sin(Math.hypot(x - 0.6, z - 0.8) * 3.2 - 2 * t) +
            0.63 * Math.sin(3 * x + 1.9 * z + t * 1.3) +
            0.47 * Math.sin(x - z * 2.7 + t);
          const peak = 0.5 + sum / 4.2;
          const h = 0.18 + (0.65 + value * 2.2) * peak ** 1.6;
          cell.position.set(x, h / 2 - 0.78, z);
          cell.scale.y = h;
          cell.updateMatrix();
          mesh.setMatrixAt(i, cell.matrix);
          color
            .set("#002c49")
            .lerp(shore, peak ** 2)
            .lerp(crest, peak ** 5);
          mesh.setColorAt(i, color);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
        mesh.rotation.set(0.53, -0.68 + 0.3 * Math.sin(t * 0.28), 0);
      },
    };
  },
};
