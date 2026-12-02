/**
 * Christmas tree: trunk and pot, three green tiers, coloured baubles, three strings of
 * twinkling fairy lights and a star. Instanced and emissive (no point lights), so it stays cheap.
 */
import {
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
} from 'three';

const green = new MeshStandardMaterial({ color: 0x1d6a33, roughness: 0.85, flatShading: true });
const greenDark = new MeshStandardMaterial({ color: 0x14522a, roughness: 0.9, flatShading: true });
const wood = new MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.9 });
const pot = new MeshStandardMaterial({ color: 0xb4322a, roughness: 0.5, metalness: 0.1 });
const gold = new MeshBasicMaterial({ color: new Color(1.6, 1.3, 0.35) });
const BAUBLES = [0xd7263d, 0xf4c430, 0x2a6fdb, 0xe8e8ee, 0xc0392b, 0x8e44ad];

export type XmasTree = { object: Group; radius: number; update: (t: number) => void };

export function createXmasTree(height = 3.2): XmasTree {
  const object = new Group();
  const trunkH = height * 0.12;
  const potH = height * 0.1;
  const trunk = new Mesh(new CylinderGeometry(0.07, 0.09, trunkH + potH, 8), wood);
  trunk.position.y = (trunkH + potH) / 2;
  object.add(trunk);
  const potMesh = new Mesh(new CylinderGeometry(0.3 * height / 3.2 + 0.1, 0.22 * height / 3.2 + 0.1, potH, 14), pot);
  potMesh.position.y = potH / 2;
  object.add(potMesh);
  // three overlapping tiers
  const base = potH + trunkH * 0.5;
  const span = height - base - 0.25;
  const tiers = [
    { r: 0.62 * height / 3.2 + 0.28, y0: 0, h: span * 0.46 },
    { r: 0.46 * height / 3.2 + 0.2, y0: span * 0.3, h: span * 0.4 },
    { r: 0.3 * height / 3.2 + 0.14, y0: span * 0.58, h: span * 0.42 },
  ];
  tiers.forEach((t, i) => {
    const cone = new Mesh(new ConeGeometry(t.r, t.h, 12), i % 2 ? greenDark : green);
    cone.position.y = base + t.y0 + t.h / 2;
    cone.castShadow = false;
    object.add(cone);
  });
  const radiusAt = (y: number): number => {
    let r = 0;
    for (const t of tiers) {
      const y0 = base + t.y0;
      if (y >= y0 && y <= y0 + t.h) r = Math.max(r, t.r * (1 - (y - y0) / t.h));
    }
    return r;
  };
  const top = base + span;
  // baubles on a spiral
  const ballGeo = new SphereGeometry(0.065, 8, 6);
  const ballMat = new MeshStandardMaterial({ roughness: 0.25, metalness: 0.6 });
  const balls = new InstancedMesh(ballGeo, ballMat, 34);
  const m = new Matrix4();
  const col = new Color();
  for (let i = 0; i < 34; i++) {
    const y = base + 0.12 + ((i * 0.618) % 1) * (span - 0.35);
    const a = i * 2.4;
    const r = radiusAt(y) * 0.93 + 0.02;
    m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
    balls.setMatrixAt(i, m);
    balls.setColorAt(i, col.setHex(BAUBLES[i % BAUBLES.length]));
  }
  object.add(balls);
  // fairy lights: three colour groups that twinkle out of phase
  const bulbGeo = new SphereGeometry(0.035, 6, 4);
  const strings = [
    { mat: new MeshBasicMaterial({ color: 0xffd98a }), phase: 0 },
    { mat: new MeshBasicMaterial({ color: 0xff5a4d }), phase: 2.1 },
    { mat: new MeshBasicMaterial({ color: 0x6fb6ff }), phase: 4.2 },
  ];
  strings.forEach((s, k) => {
    const n = 22;
    const mesh = new InstancedMesh(bulbGeo, s.mat, n);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const y = base + 0.1 + f * (span - 0.3);
      const a = f * Math.PI * 2 * 5.5 + (k * Math.PI * 2) / 3;
      const r = radiusAt(y) * 0.98 + 0.03;
      m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r);
      mesh.setMatrixAt(i, m);
    }
    object.add(mesh);
  });
  const star = new Mesh(new OctahedronGeometry(0.16, 0), gold);
  star.position.y = top + 0.08;
  star.scale.set(1, 1.35, 1);
  object.add(star);
  object.traverse((o) => {
    o.frustumCulled = true;
  });
  return {
    object,
    radius: tiers[0].r,
    update(t) {
      for (const s of strings) {
        const v = 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(t * 3.2 + s.phase));
        s.mat.color.setScalar(1).multiplyScalar(v);
        const hue = s === strings[0] ? [1, 0.85, 0.54] : s === strings[1] ? [1, 0.35, 0.3] : [0.43, 0.71, 1];
        s.mat.color.setRGB(hue[0] * v * 1.4, hue[1] * v * 1.4, hue[2] * v * 1.4);
      }
      star.rotation.y = t * 0.8;
    },
  };
}
