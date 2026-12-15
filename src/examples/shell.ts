import {
  Color,
  ExtrudeGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  Vector3,
} from "three/webgpu";
import type { Example } from "../studio";

export const shell: Example = {
  id: "shell",
  title: "Ice Shell",
  accent: "#00789f",
  technique: "Geodesic tiling",
  create(group) {
    // Each triangle of a subdivided icosahedron supplies a local coordinate
    // system for a single beveled ceramic tile.
    const sphere = new IcosahedronGeometry(1.96, 3);
    const positions = sphere.attributes.position;
    const triangle = new Shape();
    triangle.moveTo(-1 / 3, -1 / 3);
    triangle.lineTo(2 / 3, -1 / 3);
    triangle.lineTo(-1 / 3, 2 / 3);
    triangle.closePath();
    const geometry = new ExtrudeGeometry(triangle, {
      depth: 0.145,
      bevelSegments: 3,
      bevelSize: 0.018,
      bevelThickness: 0.012,
    });
    const tiles = new InstancedMesh(
      geometry,
      new MeshPhysicalMaterial({
        roughness: 0.26,
        metalness: 0.35,
        clearcoat: 0.72,
        clearcoatRoughness: 0.22,
      }),
      positions.count / 3,
    );
    tiles.name = "Porcelain tiles";
    const azure = new Color("#0082b6"),
      frost = new Color("#c5fcff");
    const faces = Array.from({ length: tiles.count }, (_, i) => {
      const a = new Vector3().fromBufferAttribute(positions, i * 3);
      const b = new Vector3().fromBufferAttribute(positions, i * 3 + 1);
      const c = new Vector3().fromBufferAttribute(positions, i * 3 + 2);
      const middle = a.clone().add(b).add(c).divideScalar(3);
      const x = b.sub(a).multiplyScalar(0.86);
      const y = c.sub(a).multiplyScalar(0.86);
      const normal = new Vector3().crossVectors(x, y).normalize();
      const basis = new Matrix4().makeBasis(x, y, normal);
      const tone = 0.5 + normal.y * 0.29 + 0.19 * Math.sin(i * 702.14);
      tiles.setColorAt(i, azure.clone().lerp(frost, tone ** 2));
      return { basis, middle, normal };
    });
    sphere.dispose();
    const core = new Mesh(
      new SphereGeometry(1.82, 80, 56),
      new MeshStandardMaterial({ color: 0x003859, metalness: 0.82, roughness: 0.24 }),
    );
    core.name = "Blue steel core";
    group.add(tiles, core);
    const position = new Vector3();
    return {
      control: "Separation",
      update(t, value) {
        faces.forEach(({ basis, middle, normal }, i) => {
          const front = normal.x * 0.6 + normal.y * 0.8;
          const wave = 0.5 + 0.5 * Math.cos(front * 7 - t * 1.65);
          const lift = value * (0.06 + 0.89 * wave ** 3);
          position.copy(middle).addScaledVector(normal, lift);
          tiles.setMatrixAt(i, basis.setPosition(position));
        });
        tiles.instanceMatrix.needsUpdate = true;
        tiles.rotation.set(0.14 + t * 0.09, t * 0.19 - 0.32, -0.23);
      },
    };
  },
};
