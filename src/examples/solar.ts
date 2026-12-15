import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Points,
  PointsNodeMaterial,
  SphereGeometry,
} from "three/webgpu";
import { attribute, cos, sin, uniform, vec3 } from "three/tsl";
import type { Example } from "../studio";

export const solar: Example = {
  id: "solar",
  title: "Solar Drift",
  accent: "#aa5808",
  technique: "GPU particles",
  create(group) {
    // Store orbits, not Cartesian positions. TSL moves every particle on
    // the GPU, with the inside of the disk orbiting faster than the rim.
    const count = 115000;
    const orbits = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const random = MathUtils.seededRandom;
    random(84);
    const color = new Color();
    const gold = new Color("#ffbd00");
    const ember = new Color("#b84803");
    const umber = new Color("#351509");
    for (let i = 0; i < count; i++) {
      const arm = i % 5;
      const d = random() ** 1.8;
      const r = 0.97 + d * 2.2;
      const phase = (arm + random() ** 2) * Math.PI * 0.4 + r * 2.6;
      const width = (random() - 0.5) * (random() - 0.5) * (random() < 0.9 ? 0.75 : 3);
      orbits.set([r, phase, width], i * 3);
      color
        .copy(ember)
        .lerp(gold, (1 - d) ** 4)
        .lerp(umber, random() ** 2);
      if (i % 14 === 0) color.set("#fff0a8");
      color.toArray(colors, i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(orbits, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    const time = uniform(0),
      warp = uniform(0.5);
    const orbit = attribute("position", "vec3");
    const r = orbit.x;
    const angle = orbit.y.add(time.mul(1.7).div(r.pow(1.5)));
    const y = orbit.z.add(
      sin(angle.mul(2).add(r.mul(1.5)).add(time))
        .mul(r)
        .mul(warp)
        .mul(0.35),
    );
    const material = new PointsNodeMaterial({
      vertexColors: true,
    });
    material.positionNode = vec3(cos(angle).mul(r), y, sin(angle).mul(r));
    const particles = new Points(geometry, material);
    particles.frustumCulled = false;
    particles.name = "Accretion disk";
    const center = new Mesh(
      new SphereGeometry(0.927, 96, 64),
      new MeshStandardMaterial({ color: 0x562407, roughness: 0.26, metalness: 0.89 }),
    );
    center.name = "Event horizon";
    group.add(particles, center);
    return {
      control: "Warp",
      update(t, value) {
        time.value = t;
        warp.value = value;
        particles.rotation.set(
          0.46 + 0.22 * Math.sin(t * 0.33),
          0.14,
          0.34 + 0.1 * Math.sin(t * 0.21),
          "ZXY",
        );
      },
    };
  },
};
