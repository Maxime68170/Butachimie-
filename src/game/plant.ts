import {
  CanvasTexture,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { Batcher } from './batcher';
import { createCheckpoints, type CheckDef, type CheckpointSystem } from './checkpoints';
import { createCollision, type Collision } from './collision';
import { createFx } from './fx';
import {
  basicSign,
  doorMaterial,
  logoMaterial,
  mats,
  lampMat,
  signTextures,
  stripeMaterial,
  windowMaterial,
} from './materials';
import { createControlRoom } from './controlroom';
import { createLab } from './lab';
import { createPicket } from './picket';
import { buildSite } from './site';
import { buildProcess } from './process';
import { outsideDist, terrainHeight, terrainMesh } from './terrain';

export type Spot = { x: number; y: number; z: number; yaw: number };

export type World = {
  group: Group;
  collision: Collision;
  checkpoints: CheckpointSystem;
  spots: { spawn: Spot; stair: Spot; wall: Spot };
  update: (dt: number, night: number) => void;
  simulate: (dt: number, px: number, pz: number) => void;
};

const RISE = 0.18;
const TREAD = 0.3;
const PLANE = new PlaneGeometry(1, 1);

export function buildWorld(): World {
  const group = new Group();
  const batch = new Batcher();
  const col = createCollision();
  const signs = new Group();
  const decals = new Group();
  const checks: CheckDef[] = [];
  const lamps: { x: number; y: number; z: number }[] = [];
  const textures = signTextures();
  const windows = windowMaterial();
  const doors = doorMaterial();
  const stripes = stripeMaterial();
  const logo = logoMaterial(textures.logo);
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const m = new Matrix4();
  const up = new Vector3(0, 1, 0);

  const cp = (id: string, name: string, x: number, y: number, z: number, yaw = 0) => {
    checks.push({ id, name, x, y, z, yaw });
  };

  const plane = (mat: Material, x: number, y: number, z: number, w: number, h: number, yaw: number) => {
    q.setFromAxisAngle(up, yaw);
    m.compose(p.set(x, y, z), q, s.set(w, h, 1));
    batch.add(PLANE, mat, m, 'none');
  };

  const sign = (tex: CanvasTexture, x: number, y: number, z: number, w: number, h: number, yaw: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), basicSign(tex));
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    signs.add(mesh);
  };

  const mark = (x: number, y: number, z: number, yaw: number, w = 2.4, h = 0.6) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), logo);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    decals.add(mesh);
  };

  function slab(x0: number, x1: number, z0: number, z1: number, y: number, mat = mats.steelDark, thick = 0.12) {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    batch.box(mat, cx, y - thick / 2, cz, x1 - x0, thick, z1 - z0, 'receive');
    col.addBox(x0, x1, y - thick, y, z0, z1);
    col.addFloor(x0, x1, z0, z1, y);
  }

  function rail(x0: number, z0: number, x1: number, z1: number, y: number) {
    batch.beam(mats.lineYellow, x0, y + 1.05, z0, x1, y + 1.05, z1, 0.05, 0.05, 'none');
    const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
    const end = 0.06;
    const side = 0.32;
    col.addBox(
      Math.min(x0, x1) - (alongX ? end : side),
      Math.max(x0, x1) + (alongX ? end : side),
      y + 0.5,
      y + 1.25,
      Math.min(z0, z1) - (alongX ? side : end),
      Math.max(z0, z1) + (alongX ? side : end),
    );
  }

  function stairs(
    dir: 'px' | 'nx' | 'pz' | 'nz',
    x: number,
    y: number,
    z: number,
    steps: number,
    width = 1.25,
  ) {
    const alongX = dir === 'px' || dir === 'nx';
    const sign = dir === 'px' || dir === 'pz' ? 1 : -1;
    for (let i = 0; i < steps; i++) {
      const top = y + RISE * (i + 1);
      const along = sign * (TREAD * i + TREAD / 2);
      const cx = alongX ? x + along : x;
      const cz = alongX ? z : z + along;
      if (alongX) {
        batch.box(mats.concrete, cx, top - RISE / 2, cz, TREAD, RISE, width, 'receive');
        batch.box(mats.lineYellow, x + sign * (TREAD * (i + 1) - 0.02), top + 0.012, cz, 0.045, 0.018, width * 0.92, 'none');
        col.addBox(cx - TREAD / 2, cx + TREAD / 2, top - RISE, top, cz - width / 2, cz + width / 2);
        col.addFloor(cx - TREAD / 2, cx + TREAD / 2, cz - width / 2, cz + width / 2, top);
      } else {
        batch.box(mats.concrete, cx, top - RISE / 2, cz, width, RISE, TREAD, 'receive');
        batch.box(mats.lineYellow, cx, top + 0.012, z + sign * (TREAD * (i + 1) - 0.02), width * 0.92, 0.018, 0.045, 'none');
        col.addBox(cx - width / 2, cx + width / 2, top - RISE, top, cz - TREAD / 2, cz + TREAD / 2);
        col.addFloor(cx - width / 2, cx + width / 2, cz - TREAD / 2, cz + TREAD / 2, top);
      }
    }
    const topY = y + RISE * steps;
    const span = sign * TREAD * steps;
    const topX = alongX ? x + span : x;
    const topZ = alongX ? z : z + span;
    const side = width / 2 - 0.02;
    for (const sideSign of [-1, 1]) {
      const x0 = alongX ? x : x + sideSign * side;
      const z0 = alongX ? z + sideSign * side : z;
      const x1 = alongX ? topX : x + sideSign * side;
      const z1 = alongX ? z + sideSign * side : topZ;
      batch.beam(mats.lineYellow, x0, y + 0.95, z0, x1, topY + 0.95, z1, 0.045, 0.045, 'none');
      const inner = side - 0.02;
      const outer = side + 0.16;
      const lo = Math.min(inner, outer);
      const hi = Math.max(inner, outer);
      if (alongX) {
        col.addBox(
          Math.min(x, topX) - 0.04,
          Math.max(x, topX) + 0.04,
          y + 0.42,
          topY + 1.15,
          Math.min(z + sideSign * lo, z + sideSign * hi),
          Math.max(z + sideSign * lo, z + sideSign * hi),
        );
      } else {
        col.addBox(
          Math.min(x + sideSign * lo, x + sideSign * hi),
          Math.max(x + sideSign * lo, x + sideSign * hi),
          y + 0.42,
          topY + 1.15,
          Math.min(z, topZ) - 0.04,
          Math.max(z, topZ) + 0.04,
        );
      }
      for (let i = 0; i <= steps; i += 5) {
        const a = sign * TREAD * i;
        const px = alongX ? x + a : x + sideSign * side;
        const pz = alongX ? z + sideSign * side : z + a;
        batch.box(mats.steelDark, px, y + RISE * i + 0.48, pz, 0.04, 0.96, 0.04, 'none');
      }
    }
    return {
      topX,
      topY,
      topZ,
      footX: alongX ? x - sign * 0.95 : x,
      footZ: alongX ? z : z - sign * 0.95,
    };
  }

  group.add(terrainMesh());

  const road = (x0: number, x1: number, z0: number, z1: number) => {
    batch.box(mats.asphalt, (x0 + x1) / 2, 0.03, (z0 + z1) / 2, x1 - x0, 0.04, z1 - z0, 'receive');
  };
  road(-5.2, 5.2, -84, 124);
  road(-102, -5.2, 3.5, 12.5);
  road(5.2, 102, 3.5, 12.5);
  road(-102, -5.2, -82.5, -75.5);
  road(5.2, 102, -82.5, -75.5);
  road(-102, -5.2, 75.5, 82.5);
  road(5.2, 102, 75.5, 82.5);
  road(-102.5, -95.5, -75.5, 3.5);
  road(-102.5, -95.5, 12.5, 75.5);
  road(95.5, 102.5, -75.5, 3.5);
  road(95.5, 102.5, 12.5, 75.5);
  batch.box(mats.lineYellow, -4.85, 0.055, 20, 0.1, 0.012, 200, 'none');
  batch.box(mats.lineYellow, 4.85, 0.055, 20, 0.1, 0.012, 200, 'none');
  batch.box(mats.lineYellow, -48, 0.055, 3.7, 100, 0.012, 0.1, 'none');
  batch.box(mats.lineYellow, 48, 0.055, 12.3, 100, 0.012, 0.1, 'none');
  for (let z = -78; z <= 118; z += 4.2) {
    batch.box(mats.lineWhite, 0, 0.058, z, 0.16, 0.012, 1.8, 'none');
  }
  for (let i = -4; i <= 4; i++) {
    batch.box(mats.lineWhite, i * 1.05, 0.06, 93, 0.48, 0.015, 2.4, 'none');
    batch.box(mats.lineWhite, i * 1.05, 0.06, 84, 0.48, 0.015, 2.4, 'none');
  }

  const fenceY = 1.15;
  const post = (x: number, z: number) => {
    batch.box(mats.steelDark, x, fenceY, z, 0.12, 2.3, 0.12, 'none');
  };
  const runFence = (x0: number, z0: number, x1: number, z1: number, gate = false) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.round(len / 5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      if (gate && Math.abs(x) < 6.2) continue;
      post(x, z);
    }
    if (!gate) {
      batch.beam(mats.steel, x0, 0.7, z0, x1, 0.7, z1, 0.04, 2.0, 'none');
      batch.beam(mats.steel, x0, 1.7, z0, x1, 1.7, z1, 0.04, 0.08, 'none');
    }
  };
  runFence(-110, 90, 110, 90, true);
  runFence(-110, -90, 110, -90);
  runFence(-110, -90, -110, 90);
  runFence(110, -90, 110, 90);
  batch.beam(mats.steel, -110, 0.7, 90, -6.4, 0.7, 90, 0.04, 2.0, 'none');
  batch.beam(mats.steel, 6.4, 0.7, 90, 110, 0.7, 90, 0.04, 2.0, 'none');
  col.addBox(-110, -6.3, 0, 2.35, 89.8, 90.2);
  col.addBox(6.3, 110, 0, 2.35, 89.8, 90.2);
  col.addBox(-110, 110, 0, 2.35, -90.2, -89.8);
  col.addBox(-110.2, -109.8, 0, 2.35, -90, 90);
  col.addBox(109.8, 110.2, 0, 2.35, -90, 90);

  batch.box(mats.steelDark, -6.7, 1.7, 90, 0.45, 3.4, 0.45, 'both');
  batch.box(mats.steelDark, 6.7, 1.7, 90, 0.45, 3.4, 0.45, 'both');
  col.addBox(-7, -6.4, 0, 3.4, 89.7, 90.3);
  col.addBox(6.4, 7, 0, 3.4, 89.7, 90.3);
  batch.box(mats.steelDark, 0, 4.55, 90, 14.2, 0.28, 0.35, 'none');
  sign(textures.gate, 0, 5.55, 90.28, 12.5, 2.3, 0);
  batch.box(mats.concrete, 14, 1.5, 99, 5.5, 3, 4.2, 'both');
  col.addBox(11.2, 16.8, 0, 3, 96.8, 101.2);
  plane(windows, 14, 1.7, 96.85, 4.2, 1.3, Math.PI);
  sign(textures.epi, 18, 2.4, 96, 2.2, 0.8, -Math.PI / 2);

  const addLamp = (x: number, z: number) => {
    batch.cyl(mats.steelDark, x, 2.6, z, 0.07, 5.2, 6, 'none');
    batch.box(lampMat, x, 5.25, z, 0.55, 0.12, 0.28, 'none');
    col.addCyl(x, z, 0.08, 0, 5.2);
    lamps.push({ x, y: 5.35, z });
  };
  for (let z = -72; z <= 112; z += 18) {
    addLamp(-8.2, z);
    addLamp(8.2, z);
  }

  const rackZ = -26;
  const deckY = 6.5;
  const rack0 = -86;
  const rack1 = 24;
  slab(rack0, rack1, rackZ - 0.95, rackZ + 0.95, deckY, mats.steelDark, 0.1);
  rail(rack0, rackZ - 1.15, rack1, rackZ - 1.15, deckY);
  rail(rack0, rackZ + 1.15, -71.3, rackZ + 1.15, deckY);
  rail(-68.7, rackZ + 1.15, 14.7, rackZ + 1.15, deckY);
  rail(17.3, rackZ + 1.15, rack1, rackZ + 1.15, deckY);
  rail(rack0, rackZ - 1.15, rack0, rackZ + 1.15, deckY);
  rail(rack1, rackZ - 1.15, rack1, rackZ + 1.15, deckY);
  for (let x = rack0; x <= rack1; x += 8) {
    if (Math.abs(x) < 7.5) continue;
    for (const side of [-1, 1]) {
      const z = rackZ + side * 1.6;
      batch.cyl(mats.steelDark, x, deckY / 2, z, 0.14, deckY, 6, 'both');
      col.addCyl(x, z, 0.16, 0, deckY);
    }
  }
  for (const side of [-1, 1]) {
    const z = rackZ + side * 1.8;
    batch.cyl(mats.pipeOrange, (rack0 + rack1) / 2, 5.15, z - 0.18, 0.16, rack1 - rack0, 6, 'none', 'x');
    batch.cyl(mats.pipeWhite, (rack0 + rack1) / 2, 5.15, z + 0.2, 0.11, rack1 - rack0, 6, 'none', 'x');
    batch.cyl(mats.pipeGreen, (rack0 + rack1) / 2, 7.55, z - 0.12, 0.13, rack1 - rack0, 6, 'none', 'x');
    batch.cyl(mats.pipeYellow, (rack0 + rack1) / 2, 7.95, z + 0.18, 0.1, rack1 - rack0, 6, 'none', 'x');
  }
  const deckSteps = Math.ceil(deckY / RISE);
  const stairMain = stairs('nz', -70, 0, rackZ + 0.95 + deckSteps * TREAD, deckSteps);
  stairs('nz', 16, 0, rackZ + 0.95 + deckSteps * TREAD, deckSteps);

  slab(-64.95, -63.05, rackZ, -42, deckY);
  rail(-65.15, rackZ - 0.2, -65.15, -42, deckY);
  rail(-62.85, rackZ - 0.2, -62.85, -43.2, deckY);

  const columns = [
    { x: -64, z: -56, r: 2.15, h: 26, name: 'C-101' },
    { x: -48, z: -50, r: 1.7, h: 18, name: 'C-102' },
    { x: -34, z: -58, r: 1.9, h: 22, name: 'C-103' },
    { x: -22, z: -44, r: 1.5, h: 15, name: 'C-104' },
  ];
  for (const column of columns) {
    batch.cyl(mats.steel, column.x, column.h / 2, column.z, column.r, column.h, 10, 'both');
    batch.cyl(mats.concreteDark, column.x, 1.1, column.z, column.r + 0.45, 2.2, 10, 'both');
    batch.cyl(mats.tankBlue, column.x, column.h * 0.55, column.z, column.r + 0.05, 0.45, 10, 'none');
    batch.cyl(mats.lineYellow, column.x, 2.3, column.z, column.r + 0.08, 0.28, 10, 'none');
    col.addCyl(column.x, column.z, column.r, 0, column.h);
    batch.cyl(mats.steel, column.x, column.h + 0.35, column.z, column.r * 0.55, 0.7, 8, 'none');
  }
  const platY = 12;
  slab(-68.6, -59.2, -60.6, -51.4, platY);
  rail(-68.6, -60.6, -59.2, -60.6, platY);
  rail(-68.6, -51.4, -64.9, -51.4, platY);
  rail(-63.1, -51.4, -59.2, -51.4, platY);
  rail(-68.6, -60.6, -68.6, -51.4, platY);
  rail(-59.2, -60.6, -59.2, -51.4, platY);
  const upSteps = Math.ceil((platY - deckY) / RISE);
  stairs('nz', -64, deckY, -51.4 + upSteps * TREAD, upSteps);

  const tanks = [
    { x: 42, z: -62, r: 6, h: 11 },
    { x: 60, z: -66, r: 5, h: 9.5 },
    { x: 48, z: -44, r: 4.6, h: 8 },
    { x: 63, z: -48, r: 4.1, h: 10 },
  ];
  batch.box(mats.gravel, 58, 0.02, -52, 56, 0.03, 36, 'receive');
  for (const tank of tanks) {
    batch.cyl(mats.tank, tank.x, tank.h / 2, tank.z, tank.r, tank.h, 14, 'both');
    batch.cyl(mats.tankBlue, tank.x, tank.h * 0.62, tank.z, tank.r + 0.05, 0.7, 14, 'none');
    batch.cyl(mats.steel, tank.x, tank.h + 0.25, tank.z, 0.5, 0.5, 8, 'none');
    col.addCyl(tank.x, tank.z, tank.r, 0, tank.h);
    mark(tank.x - tank.r - 0.05, tank.h * 0.45, tank.z, -Math.PI / 2, 3.6, 0.48);
  }
  col.addBox(30, 34.2, 0, 0.9, -74, -20);
  col.addBox(34, 96, 0, 0.9, -74, -70.2);
  col.addBox(92, 96, 0, 0.9, -70, -20);
  batch.box(mats.concrete, 32.1, 0.45, -47, 0.35, 0.9, 54, 'both');
  batch.box(mats.concrete, 63, 0.45, -72.1, 62, 0.9, 0.35, 'both');
  batch.box(mats.concrete, 94, 0.45, -47, 0.35, 0.9, 50, 'both');

  const sphere = { x: 82, z: -38, r: 4.7, cy: 7.7 };
  const sphereGeo = new SphereGeometry(sphere.r, 18, 14);
  m.makeTranslation(sphere.x, sphere.cy, sphere.z);
  batch.add(sphereGeo, mats.tank, m, 'both');
  batch.cyl(mats.tankBlue, sphere.x, sphere.cy, sphere.z, sphere.r + 0.04, 0.35, 16, 'none');
  col.addCyl(sphere.x, sphere.z, sphere.r * 0.96, sphere.cy - sphere.r, sphere.cy + sphere.r);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const lx = sphere.x + Math.cos(a) * 1.8;
    const lz = sphere.z + Math.sin(a) * 1.8;
    batch.cyl(mats.steelDark, lx, 1.7, lz, 0.16, 3.4, 6, 'both');
    col.addCyl(lx, lz, 0.18, 0, 3.3);
  }
  const eq = sphere.cy;
  slab(sphere.x - 6.4, sphere.x + 6.4, sphere.z - 6.4, sphere.z + 6.4, eq, mats.steelDark, 0.12);
  rail(sphere.x - 6.4, sphere.z - 6.4, sphere.x + 6.4, sphere.z - 6.4, eq);
  rail(sphere.x - 6.4, sphere.z + 6.4, sphere.x - 1.2, sphere.z + 6.4, eq);
  rail(sphere.x + 1.2, sphere.z + 6.4, sphere.x + 6.4, sphere.z + 6.4, eq);
  rail(sphere.x - 6.4, sphere.z - 6.4, sphere.x - 6.4, sphere.z + 6.4, eq);
  rail(sphere.x + 6.4, sphere.z - 6.4, sphere.x + 6.4, sphere.z + 6.4, eq);
  const sphereSteps = Math.ceil(eq / RISE);
  stairs('nz', sphere.x, 0, sphere.z + 6.4 + sphereSteps * TREAD, sphereSteps);
  const small = new SphereGeometry(3.6, 14, 12);
  m.makeTranslation(34, 6.2, -30);
  batch.add(small, mats.tank, m, 'both');
  col.addCyl(34, -30, 3.45, 2.4, 10);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    batch.cyl(mats.steelDark, 34 + Math.cos(a) * 1.4, 1.4, -30 + Math.sin(a) * 1.4, 0.14, 2.8, 5, 'none');
  }

  const towerA = { x: -20, z: -60, base: 7, top: 4.1, h: 22 };
  const towerB = { x: 18, z: -58, base: 5.4, top: 3.2, h: 16 };
  for (const tower of [towerA, towerB]) {
    const pts = [
      new Vector2(tower.base, 0),
      new Vector2(tower.base * 0.94, tower.h * 0.08),
      new Vector2(tower.base * 0.68, tower.h * 0.32),
      new Vector2(tower.base * 0.52, tower.h * 0.52),
      new Vector2(tower.base * 0.58, tower.h * 0.74),
      new Vector2(tower.top * 1.05, tower.h * 0.9),
      new Vector2(tower.top, tower.h),
    ];
    const geo = new LatheGeometry(pts, 12);
    m.makeTranslation(tower.x, 0, tower.z);
    batch.add(geo, mats.concrete, m, 'both');
    col.addCyl(tower.x, tower.z, tower.base * 0.86, 0, 4.8);
  }
  const coolY = 3;
  slab(towerA.x - 8.6, towerA.x + 8.6, towerA.z - 8.6, towerA.z + 8.6, coolY, mats.steelDark, 0.12);
  rail(towerA.x - 8.6, towerA.z - 8.6, towerA.x + 8.6, towerA.z - 8.6, coolY);
  rail(towerA.x - 8.6, towerA.z - 8.6, towerA.x - 8.6, towerA.z + 8.6, coolY);
  rail(towerA.x + 8.6, towerA.z - 8.6, towerA.x + 8.6, towerA.z + 8.6, coolY);
  rail(towerA.x - 8.6, towerA.z + 8.6, towerA.x - 0.9, towerA.z + 8.6, coolY);
  rail(towerA.x + 0.9, towerA.z + 8.6, towerA.x + 8.6, towerA.z + 8.6, coolY);
  const coolSteps = Math.ceil(coolY / RISE);
  stairs('nz', towerA.x, 0, towerA.z + 8.6 + coolSteps * TREAD, coolSteps, 1.3);
  const water = (x: number, z: number, w: number, d: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, d), mats.water);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.1, z);
    decals.add(mesh);
  };
  water(-21, -62, 16, 14);
  water(18, -59, 12, 11);

  const flare = { x: 86, z: -6, h: 32 };
  batch.cyl(mats.steelDark, flare.x, 1.2, flare.z, 2.4, 2.4, 8, 'both');
  batch.cyl(mats.steel, flare.x, flare.h / 2, flare.z, 0.55, flare.h, 8, 'both');
  batch.cyl(mats.lineYellow, flare.x, flare.h - 1.2, flare.z, 0.7, 0.8, 8, 'none');
  col.addCyl(flare.x, flare.z, 0.7, 0, flare.h);
  sign(textures.flare, flare.x - 6, 2.2, flare.z + 2, 2.4, 0.9, Math.PI);
  const stack = { x: 70, z: 20, h: 24 };
  batch.cyl(mats.concreteDark, stack.x, stack.h / 2, stack.z, 1.15, stack.h, 10, 'both');
  batch.cyl(mats.red, stack.x, stack.h - 1.2, stack.z, 1.22, 1.1, 10, 'none');
  batch.cyl(mats.whitePaint, stack.x, stack.h - 2.5, stack.z, 1.22, 1.1, 10, 'none');
  col.addCyl(stack.x, stack.z, 1.2, 0, stack.h);


  const wx0 = 24;
  const wx1 = 62;
  const wz0 = 30;
  const wz1 = 50;
  const wh = 7;
  batch.box(mats.steel, (wx0 + wx1) / 2, wh / 2, (wz0 + wz1) / 2, wx1 - wx0, wh, wz1 - wz0, 'both');
  col.addBox(wx0, wx1, 0, wh, wz0, wz1);
  m.makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0.45, 0.28).normalize(), new Vector3(0, -0.28, 0.45).normalize());
  m.setPosition((wx0 + wx1) / 2, wh + 0.9, (wz0 + wz1) / 2 + 2);
  m.scale(s.set(wx1 - wx0 + 1, 8, 0.3));
  batch.add(new PlaneGeometry(1, 1), mats.rust, m, 'none');
  slab(30, 56, 50, 56.2, 1.05, mats.concrete, 0.2);
  const dockSteps = Math.ceil(1.05 / RISE);
  stairs('nz', 40, 0, 56.2 + dockSteps * TREAD, dockSteps, 2.2);
  plane(doors, (wx0 + wx1) / 2, 2.4, wz1 + 0.08, 16, 4.2, 0);
  sign(textures.dock, 50, 3.2, 56.4, 2.6, 0.8, 0);

  const truck = (x: number, z: number, cab: number) => {
    batch.box(mats.steelDark, x, 0.85, z + 0.4, 2.35, 0.35, 7.4, 'both');
    batch.cyl(cab === 0 ? mats.whitePaint : mats.tankBlue, x, 2.05, z + 1.1, 1.15, 4.6, 10, 'both', 'z');
    batch.cyl(mats.red, x, 2.05, z + 1.1, 1.2, 0.28, 10, 'none', 'z');
    batch.box(mats.whitePaint, x, 1.7, z - 2.5, 2.15, 1.7, 1.9, 'both');
    plane(windows, x, 2.05, z - 3.4, 1.7, 0.7, Math.PI);
    for (const wz of [-2.3, 0.4, 2.6]) {
      batch.cyl(mats.rubber, x - 1.15, 0.48, z + wz, 0.42, 0.28, 8, 'none', 'x');
      batch.cyl(mats.rubber, x + 1.15, 0.48, z + wz, 0.42, 0.28, 8, 'none', 'x');
    }
    col.addBox(x - 1.4, x + 1.4, 0, 2.6, z - 3.6, z + 3.8);
    mark(x - 1.25, 2.05, z + 1.1, -Math.PI / 2, 2.4, 0.32);
  };
  truck(30, 63, 0);
  truck(54, 63, 1);

  const forklift = (x: number, z: number) => {
    batch.box(mats.lineYellow, x, 0.8, z, 1.1, 1.1, 2.1, 'both');
    batch.box(mats.black, x, 1.55, z - 0.2, 1.05, 0.7, 1.1, 'none');
    batch.box(mats.steel, x, 0.35, z + 1.3, 0.9, 0.08, 1.2, 'none');
    batch.cyl(mats.rubber, x - 0.55, 0.32, z - 0.55, 0.32, 0.2, 8, 'none', 'x');
    batch.cyl(mats.rubber, x + 0.55, 0.32, z - 0.55, 0.32, 0.2, 8, 'none', 'x');
    batch.cyl(mats.rubber, x - 0.5, 0.28, z + 0.7, 0.26, 0.18, 8, 'none', 'x');
    batch.cyl(mats.rubber, x + 0.5, 0.28, z + 0.7, 0.26, 0.18, 8, 'none', 'x');
    col.addBox(x - 0.7, x + 0.7, 0, 1.6, z - 1.1, z + 1.5);
  };
  forklift(36, 57);

  batch.box(mats.gravel, 48, 0.025, 72, 70, 0.04, 6, 'receive');
  batch.box(mats.rust, 48, 0.12, 72, 62, 0.08, 1.3, 'receive');
  batch.box(mats.steel, 48, 0.28, 71.55, 64, 0.08, 0.08, 'none');
  batch.box(mats.steel, 48, 0.28, 72.45, 64, 0.08, 0.08, 'none');
  for (let i = 0; i < 4; i++) {
    const x = 24 + i * 12;
    batch.box(mats.steelDark, x, 0.7, 72, 8.5, 0.4, 2.1, 'both');
    batch.cyl(mats.tank, x, 1.7, 72, 1.25, 7.2, 10, 'both', 'x');
    batch.cyl(mats.pipeOrange, x, 1.7, 72, 1.32, 0.35, 10, 'none', 'x');
    batch.cyl(mats.steel, x, 2.7, 72, 0.35, 0.45, 8, 'none');
    col.addBox(x - 4.3, x + 4.3, 0, 2.5, 70.5, 73.5);
  }
  sign(textures.danger, 18, 2.1, 68, 1.8, 0.8, Math.PI / 2);
  sign(textures.atex, 78, 2.1, -20, 1.6, 0.7, Math.PI);
  sign(textures.smoke, -30, 2.2, 16, 1.8, 0.7, 0);

  for (let i = 0; i < 18; i++) {
    const x = 66 + (i % 6) * 0.8;
    const z = 40 + Math.floor(i / 6) * 0.9;
    batch.cyl(i % 2 ? mats.tankBlue : mats.rust, x, 0.45, z, 0.28, 0.9, 8, 'none');
  }
  for (let i = 0; i < 7; i++) {
    batch.cyl(mats.lineYellow, -16 + i * 0.7, 0.35, rackZ + 6, 0.16, 0.55, 7, 'none');
  }
  batch.box(stripes, -12, 0.45, 14, 0.4, 0.9, 2.2, 'none');
  batch.box(stripes, 12, 0.45, 14, 0.4, 0.9, 2.2, 'none');

  const trunk = new InstancedMesh(new CylinderGeometry(0.18, 0.26, 1, 5), mats.trunk, 28);
  const crown = new InstancedMesh(new IcosahedronGeometry(1.1, 0), mats.foliage, 28);
  const grassGeo = new PlaneGeometry(0.5, 0.6);
  grassGeo.translate(0, 0.3, 0);
  const g2 = grassGeo.clone();
  g2.rotateY(Math.PI / 3);
  const g3 = grassGeo.clone();
  g3.rotateY(-Math.PI / 3);
  const tuft = new InstancedMesh(
    // merged below if available — three planes via a group would be extra draws, so use one plane
    grassGeo,
    mats.grass,
    80,
  );
  trunk.frustumCulled = false;
  crown.frustumCulled = false;
  tuft.frustumCulled = false;
  let trees = 0;
  const rand = mulberry(11);
  const dummy = new Object3D();
  for (let i = 0; i < 80 && trees < 28; i++) {
    const x = (rand() * 2 - 1) * 230;
    const z = (rand() * 2 - 1) * 200;
    if (outsideDist(x, z) < 10 || outsideDist(x, z) > 78) continue;
    if (Math.abs(x) < 16 && z > 80) continue;
    const y = terrainHeight(x, z);
    const h = 2.4 + rand() * 2.2;
    dummy.position.set(x, y + h / 2, z);
    dummy.scale.set(1, h, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunk.setMatrixAt(trees, dummy.matrix);
    dummy.position.set(x, y + h + 0.7, z);
    dummy.scale.setScalar(1.3 + rand() * 0.8);
    dummy.updateMatrix();
    crown.setMatrixAt(trees, dummy.matrix);
    trees++;
  }
  trunk.count = trees;
  crown.count = trees;
  group.add(trunk, crown);

  let blades = 0;
  for (let i = 0; i < 80; i++) {
    const x = (rand() * 2 - 1) * 18;
    const z = 96 + rand() * 28;
    if (Math.abs(x) < 6) continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.setScalar(0.8 + rand() * 0.7);
    dummy.updateMatrix();
    tuft.setMatrixAt(blades, dummy.matrix);
    blades++;
  }
  tuft.count = blades;
  (tuft.material as MeshStandardMaterial).side = DoubleSide;
  group.add(tuft);

  const rocks = new DodecahedronGeometry(1, 0);
  for (let i = 0; i < 12; i++) {
    const x = (rand() * 2 - 1) * 200;
    const z = (rand() * 2 - 1) * 180;
    if (outsideDist(x, z) < 14) continue;
    const y = terrainHeight(x, z);
    const sc = 0.5 + rand() * 1.1;
    m.compose(p.set(x, y + sc * 0.3, z), q.setFromAxisAngle(up, rand() * 6), s.set(sc, sc * 0.7, sc));
    batch.add(rocks, mats.rock, m, 'none');
  }

  const site = buildSite(batch, col, group);
  const processLights = buildProcess(batch, col);
  batch.build(group);
  group.add(processLights);
  const valves: Array<[string, number, number, number]> = [
    ['v1', 17.2, 0, 84.4],
    ['v2', -13.2, 0, 75.8],
    ['v3', 26, 0, -48],
    ['v4', 76, 0, -30],
    ['v5', 50, 0, -70],
    ['v6', -40, 6.5, -26],
    ['v7', 8, 6.5, -26],
    ['v8', -64, 6.5, -34],
    ['v9', -61.2, 12, -56.5],
    ['v10', 86.2, 7.7, -33.8],
  ];
  for (const [id, x, y, z] of valves) cp(id, 'Vanne', x, y, z, 0);
  const checkpoints = createCheckpoints(checks);
  const fx = createFx({
    steam: [
      { x: towerA.x, y: towerA.h + 0.4, z: towerA.z },
      { x: towerB.x, y: towerB.h + 0.3, z: towerB.z },
    ],
    smoke: { x: stack.x, y: stack.h + 0.4, z: stack.z },
    flame: { x: flare.x, y: flare.h + 0.4, z: flare.z },
    lamps,
  });
  const room = createControlRoom(col);
  const lab = createLab(col);
  const picket = createPicket(col);
  group.add(signs, decals, checkpoints.object, fx.object, room.object, lab.object, picket.object);

  return {
    group,
    collision: col,
    checkpoints,
    spots: {
      spawn: { x: 0, y: 0, z: 108, yaw: Math.PI },
      stair: { x: stairMain.footX, y: 0, z: stairMain.footZ, yaw: 0 },
      wall: { x: 42, y: 0, z: -62 + 6 + 3.2, yaw: 0 },
    },
    update(dt, night) {
      checkpoints.update(dt);
      fx.update(dt, night);
      room.update(dt);
      lab.update(dt);
      picket.update(dt);
      site.update(dt);
    },
    simulate(dt, px, pz) {
      site.simulate(dt, px, pz);
    },
  };
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

