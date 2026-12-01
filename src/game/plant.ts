import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { Batcher } from './batcher';
import { createCheckpoints, type CheckDef, type CheckpointSystem } from './checkpoints';
import { createCollision, type Collision } from './collision';
import { createControlRoom } from './controlroom';
import { createEntrance, FIRE_SPOTS, GATE } from './entrance';
import { addColumn, addFlash, addMixer, addReactor, Kit } from './equipment';
import { createFx } from './fx';
import {
  column55b,
  columns55aNorth,
  columns55aSouth,
  flashes55b,
  mixers,
  pads,
  reactors53,
  reactors55b,
  roads,
  signs,
  spawn,
  valves,
  zones,
  type Rect,
} from './layout';
import { mats } from './materials';
import { terrainMesh } from './terrain';

export type Spot = { x: number; y: number; z: number; yaw: number };

export type World = {
  group: Group;
  collision: Collision;
  checkpoints: CheckpointSystem;
  spots: { spawn: Spot; stair: Spot; wall: Spot };
  /** Anchors for the local scenes (see life.ts). */
  life: {
    gate: { x: number; z: number };
    fires: Array<{ x: number; z: number }>;
    coffee: { x: number; z: number };
    sleeper: { x: number; z: number };
    operators: Array<{ x: number; z: number }>;
  };
  update: (dt: number, night: number) => void;
  simulate: (dt: number, px: number, pz: number) => void;
};

const PIT_DEPTH = 8;

export function buildWorld(): World {
  const group = new Group();
  const batch = new Batcher();
  const col = createCollision();
  const signGroup = new Group();
  const checks: CheckDef[] = valves.map((valve) => ({
    id: valve.id,
    name: valve.name,
    x: valve.x,
    y: valve.y,
    z: valve.z,
    yaw: 0,
  }));

  for (const pad of pads) {
    slab(batch, mats.concrete, pad, 0.18, 0.1, 'receive');
    col.addFloor(pad.minX, pad.maxX, pad.minZ, pad.maxZ, 0.19);
  }
  for (const road of roads) {
    slab(batch, mats.asphalt, road, 0.08, 0.05, 'receive');
    col.addFloor(road.minX, road.maxX, road.minZ, road.maxZ, 0.09);
  }
  for (const spot of puddles()) {
    batch.box(mats.wet, spot.x, spot.y, spot.z, spot.w, 0.015, spot.d, 'none');
  }
  for (const grate of drains()) {
    batch.box(mats.steelDark, grate.x, 0.2, grate.z, 0.7, 0.04, 1.4, 'none');
  }
  centerline(batch, roads[0]);
  centerline(batch, roads[2]);

  const sdc = createControlRoom(batch, col);
  group.add(sdc.object);
  const entrance = createEntrance(batch, col);
  group.add(entrance.object);
  hall(batch, col, zones.vestiaires, 3.6, 'e');
  hall(batch, col, zones.unit58b, 6.4, 's');
  hall(batch, col, zones.chaufferie, 11, 's');
  const stack = {
    x: (zones.chaufferie.minX + zones.chaufferie.maxX) / 2,
    z: zones.chaufferie.minZ + 4,
    h: 22,
  };
  batch.cyl(mats.steelDark, stack.x, stack.h / 2, stack.z, 1.15, stack.h, 8, 'cast');
  col.addCyl(stack.x, stack.z, 1.15, 0, stack.h);
  tank(batch, col, zones.chaufferie.minX + 4, zones.chaufferie.maxZ + 3.2, 2.4, 5.5, mats.tank);
  tank(batch, col, zones.chaufferie.maxX - 4, zones.chaufferie.maxZ + 3.2, 2.4, 5.5, mats.tankBlue);
  vessel(batch, col, zones.colonne, 2.3);

  buildPit(batch, col, zones.pit);
  const kit = new Kit();
  for (const gear of mixers) addMixer(kit, col, gear);
  for (const gear of reactors53) addReactor(kit, col, gear);
  for (const row of [columns55aSouth, columns55aNorth]) {
    for (const gear of row) addColumn(kit, col, gear);
    for (let i = 0; i < row.length - 1; i++) {
      const a = row[i];
      const b = row[i + 1];
      kit.cyl(mats.pipeOrange, (a.x + b.x) / 2, 10, a.z, 0.22, Math.abs(b.x - a.x) - 3.2, 'x');
    }
  }
  for (const gear of reactors55b) addReactor(kit, col, gear);
  for (const gear of flashes55b) addFlash(kit, col, gear);
  addColumn(kit, col, column55b, 18);
  hall(batch, col, zones.poste53b, 4.2, 'w');
  hall(batch, col, {
    name: 'poste',
    minX: zones.postes.minX,
    maxX: zones.postes.minX + 6,
    minZ: zones.postes.minZ,
    maxZ: zones.postes.maxZ,
  }, 3.4, 's');
  hall(batch, col, {
    name: 'poste-2',
    minX: zones.postes.maxX - 7,
    maxX: zones.postes.maxX,
    minZ: zones.postes.minZ + 1,
    maxZ: zones.postes.maxZ - 1,
  }, 3.4, 's');

  for (const label of signs) placeSign(signGroup, label);
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    lamp(batch, roads[0].minX + (roads[0].maxX - roads[0].minX) / 2 - 3.2, roads[0].minZ + (roads[0].maxZ - roads[0].minZ) * t);
  }

  batch.build(group);
  kit.build(group);
  group.add(terrainMesh());
  const checkpoints = createCheckpoints(checks);
  const steamColumn = { x: column55b.x, z: column55b.z, h: 18 };
  const fx = createFx({
    steam: [
      { x: steamColumn.x, y: steamColumn.h, z: steamColumn.z },
      { x: columns55aSouth[0].x, y: 22, z: columns55aSouth[0].z },
      { x: columns55aSouth[4].x, y: 22, z: columns55aSouth[4].z },
      { x: columns55aNorth[1].x, y: 22, z: columns55aNorth[1].z },
      { x: columns55aNorth[4].x, y: 22, z: columns55aNorth[4].z },
    ],
    smoke: { x: stack.x, y: stack.h, z: stack.z },
    flame: { x: stack.x, y: stack.h, z: stack.z },
    lamps: lampPoints(),
  });
  group.add(signGroup, checkpoints.object, fx.object);

  const pit = zones.pit;
  return {
    group,
    collision: col,
    checkpoints,
    life: {
      gate: GATE,
      fires: FIRE_SPOTS,
      coffee: sdc.spots.coffee,
      sleeper: sdc.spots.sleeper,
      operators: sdc.spots.operators,
    },
    spots: {
      spawn,
      stair: { x: (pit.minX + pit.maxX) / 2, y: 0, z: pit.maxZ + 2.4, yaw: Math.PI },
      wall: { x: (zones.distillation.minX + zones.distillation.maxX) / 2, y: 0, z: zones.distillation.maxZ - 4, yaw: Math.PI },
    },
    update(dt, night) {
      sdc.update(dt);
      entrance.update(dt);
      checkpoints.update(dt);
      fx.update(dt, night);
    },
    simulate(_dt, px, pz) {
      sdc.simulate(px, pz);
      entrance.simulate(px, pz);
    },
  };
}

function slab(
  batch: Batcher,
  mat: typeof mats.concrete,
  rect: Rect,
  thick: number,
  y: number,
  mode: 'receive' | 'none',
): void {
  const w = rect.maxX - rect.minX;
  const d = rect.maxZ - rect.minZ;
  if (w < 0.4 || d < 0.4) return;
  batch.box(mat, (rect.minX + rect.maxX) / 2, y, (rect.minZ + rect.maxZ) / 2, w, thick, d, mode);
}

function centerline(batch: Batcher, rect: Rect): void {
  const alongZ = rect.maxZ - rect.minZ >= rect.maxX - rect.minX;
  const cx = (rect.minX + rect.maxX) / 2;
  const cz = (rect.minZ + rect.maxZ) / 2;
  if (alongZ) batch.box(mats.lineYellow, cx, 0.09, cz, 0.16, 0.02, (rect.maxZ - rect.minZ) * 0.92, 'none');
  else batch.box(mats.lineYellow, cx, 0.09, cz, (rect.maxX - rect.minX) * 0.92, 0.02, 0.16, 'none');
}

function hall(batch: Batcher, col: Collision, rect: Rect, height: number, door: 'n' | 's' | 'e' | 'w'): void {
  const t = 0.42;
  const doorW = 4.2;
  const midX = (rect.minX + rect.maxX) / 2;
  const midZ = (rect.minZ + rect.maxZ) / 2;
  wall(batch, col, rect.minX, rect.maxX, rect.minZ, rect.minZ + t, height, door === 'n' ? midX : null, doorW);
  wall(batch, col, rect.minX, rect.maxX, rect.maxZ - t, rect.maxZ, height, door === 's' ? midX : null, doorW);
  wall(batch, col, rect.minX, rect.minX + t, rect.minZ, rect.maxZ, height, door === 'w' ? midZ : null, doorW, true);
  wall(batch, col, rect.maxX - t, rect.maxX, rect.minZ, rect.maxZ, height, door === 'e' ? midZ : null, doorW, true);
  batch.box(
    mats.steelDark,
    midX,
    height + 0.08,
    midZ,
    rect.maxX - rect.minX,
    0.16,
    rect.maxZ - rect.minZ,
    'cast',
  );
  col.addFloor(rect.minX, rect.maxX, rect.minZ, rect.maxZ, height);
}

function wall(
  batch: Batcher,
  col: Collision,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  height: number,
  gap: number | null,
  doorW: number,
  gapOnZ = false,
): void {
  const place = (ax0: number, ax1: number, az0: number, az1: number) => {
    if (ax1 - ax0 < 0.25 || az1 - az0 < 0.25) return;
    batch.box(mats.concreteDark, (ax0 + ax1) / 2, height / 2, (az0 + az1) / 2, ax1 - ax0, height, az1 - az0, 'cast');
    col.addBox(ax0, ax1, 0, height, az0, az1);
  };
  if (gap === null) {
    place(x0, x1, z0, z1);
    return;
  }
  const g0 = gap - doorW / 2;
  const g1 = gap + doorW / 2;
  if (gapOnZ) {
    place(x0, x1, z0, Math.min(z1, g0));
    place(x0, x1, Math.max(z0, g1), z1);
  } else {
    place(x0, Math.min(x1, g0), z0, z1);
    place(Math.max(x0, g1), x1, z0, z1);
  }
}

function tank(
  batch: Batcher,
  col: Collision,
  x: number,
  z: number,
  radius: number,
  height: number,
  mat: typeof mats.tank,
): void {
  if (blockedByValve(x, z, radius + 1.4)) return;
  batch.cyl(mat, x, height / 2, z, radius, height, 8, 'cast');
  col.addCyl(x, z, radius, 0, height);
}

function vessel(batch: Batcher, col: Collision, rect: Rect, radius: number): void {
  const x = (rect.minX + rect.maxX) / 2;
  const z = (rect.minZ + rect.maxZ) / 2;
  const length = Math.max(4, rect.maxZ - rect.minZ - 1);
  batch.cyl(mats.steel, x, radius + 0.4, z, radius, length, 8, 'cast', 'z');
  col.addBox(x - radius, x + radius, 0, radius * 2 + 0.4, z - length / 2, z + length / 2);
}

function buildPit(batch: Batcher, col: Collision, rect: Rect): void {
  const depth = PIT_DEPTH;
  batch.box(
    mats.concreteDark,
    (rect.minX + rect.maxX) / 2,
    -depth + 0.15,
    (rect.minZ + rect.maxZ) / 2,
    rect.maxX - rect.minX - 1,
    0.3,
    rect.maxZ - rect.minZ - 1,
    'receive',
  );
  batch.box(
    mats.water,
    (rect.minX + rect.maxX) / 2,
    -depth + 0.7,
    (rect.minZ + rect.maxZ) / 2,
    rect.maxX - rect.minX - 2.4,
    0.2,
    rect.maxZ - rect.minZ - 2.4,
    'none',
  );
  const t = 0.8;
  const wallY = -depth / 2;
  boxWall(batch, col, rect.minX, rect.maxX, rect.minZ, rect.minZ + t, wallY, depth);
  boxWall(batch, col, rect.minX, rect.maxX, rect.maxZ - t, rect.maxZ, wallY, depth);
  boxWall(batch, col, rect.minX, rect.minX + t, rect.minZ, rect.maxZ, wallY, depth);
  boxWall(batch, col, rect.maxX - t, rect.maxX, rect.minZ, rect.maxZ, wallY, depth);
  for (let i = 0; i < 5; i++) {
    const step = i / 5;
    const z1 = rect.maxZ - t - step * 6;
    const z0 = z1 - 1.3;
    const y = -depth * (0.18 + step * 0.7);
    batch.box(mats.concrete, (rect.minX + rect.maxX) / 2, y, (z0 + z1) / 2, rect.maxX - rect.minX - 2, 0.35, z1 - z0, 'none');
  }
  railLoop(batch, col, rect.minX - 0.4, rect.maxX + 0.4, rect.minZ - 0.4, rect.maxZ + 0.4);
  col.addBox(rect.minX + 0.6, rect.maxX - 0.6, 0.2, 2.5, rect.minZ + 0.6, rect.maxZ - 0.6);
}

function boxWall(
  batch: Batcher,
  col: Collision,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  depth: number,
): void {
  batch.box(mats.concrete, (x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, depth, z1 - z0, 'cast');
  col.addBox(x0, x1, -depth, 0.4, z0, z1);
}

function railLoop(batch: Batcher, col: Collision, x0: number, x1: number, z0: number, z1: number): void {
  const y = 1.05;
  const seg = (ax: number, az: number, bx: number, bz: number) => {
    batch.beam(mats.lineYellow, ax, y, az, bx, y, bz, 0.08, 0.08, 'none');
    batch.beam(mats.steelDark, ax, y * 0.45, az, bx, y * 0.45, bz, 0.05, 0.05, 'none');
    col.addBox(Math.min(ax, bx) - 0.2, Math.max(ax, bx) + 0.2, 0.4, 1.3, Math.min(az, bz) - 0.2, Math.max(az, bz) + 0.2);
  };
  seg(x0, z0, x1, z0);
  seg(x0, z1, x1, z1);
  seg(x0, z0, x0, z1);
  seg(x1, z0, x1, z1);
  const posts = 6;
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    batch.cyl(mats.steelDark, x0 + (x1 - x0) * t, 0.55, z0, 0.08, 1.1, 5, 'none');
    batch.cyl(mats.steelDark, x0 + (x1 - x0) * t, 0.55, z1, 0.08, 1.1, 5, 'none');
  }
}

function lamp(batch: Batcher, x: number, z: number): void {
  batch.cyl(mats.steelDark, x, 2.2, z, 0.08, 4.4, 5, 'none');
  batch.box(mats.mustard, x, 4.5, z, 0.55, 0.16, 0.28, 'none');
}

function puddles(): { x: number; y: number; z: number; w: number; d: number }[] {
  const road = roads[0];
  const cx = (road.minX + road.maxX) / 2;
  return [
    { x: cx + 1.4, y: 0.11, z: 18, w: 1.5, d: 0.8 },
    { x: cx - 1.1, y: 0.11, z: 52, w: 1.2, d: 1.6 },
    { x: zones.mixte.minX + 8, y: 0.21, z: zones.mixte.minZ + 6, w: 1.4, d: 0.9 },
    { x: zones.distillation.minX + 10, y: 0.21, z: zones.distillation.maxZ - 3, w: 1.8, d: 0.9 },
    { x: zones.synthese.minX + 12, y: 0.21, z: zones.synthese.maxZ - 4, w: 1.5, d: 1 },
    { x: (zones.chaufferie.minX + zones.chaufferie.maxX) / 2 + 2, y: 0.21, z: zones.chaufferie.maxZ - 2, w: 1.6, d: 0.8 },
  ];
}

function drains(): { x: number; z: number }[] {
  const road = roads[2];
  const cz = (road.minZ + road.maxZ) / 2;
  return [
    { x: road.minX + 12, z: cz },
    { x: (road.minX + road.maxX) / 2, z: cz },
    { x: road.maxX - 14, z: cz },
  ];
}

function lampPoints(): { x: number; y: number; z: number }[] {
  const list: { x: number; y: number; z: number }[] = [];
  const avenue = roads[0];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    list.push({
      x: avenue.minX + (avenue.maxX - avenue.minX) / 2 - 3.2,
      y: 4.5,
      z: avenue.minZ + (avenue.maxZ - avenue.minZ) * t,
    });
  }
  return list;
}

function blockedByValve(x: number, z: number, reach: number): boolean {
  for (const valve of valves) {
    const dx = valve.x - x;
    const dz = valve.z - z;
    if (dx * dx + dz * dz < reach * reach) return true;
  }
  return false;
}

function placeSign(parent: Group, label: { title: string; sub: string; x: number; z: number; yaw: number; w: number; h: number; y: number }): void {
  const mesh = new Mesh(new PlaneGeometry(label.w, label.h), labelMaterial(label.title, label.sub));
  mesh.position.set(label.x, label.y, label.z);
  mesh.rotation.y = label.yaw;
  parent.add(mesh);
  const poleH = Math.max(0.4, label.y - label.h / 2);
  const pole = new Mesh(new BoxGeometry(0.18, poleH, 0.18), new MeshStandardMaterial({ color: 0x5c656e, roughness: 0.5, metalness: 0.35 }));
  pole.position.set(label.x, poleH / 2, label.z);
  parent.add(pole);
}

function labelMaterial(title: string, sub: string): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 168;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (ctx) {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 512, 168);
    ctx.strokeStyle = '#faca30';
    ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, 496, 152);
    ctx.fillStyle = '#faca30';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 52px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText(title, 256, sub ? 62 : 84);
    if (sub) {
      ctx.fillStyle = '#f4f1ea';
      ctx.font = '600 34px Barlow, sans-serif';
      ctx.fillText(sub, 256, 118);
    }
  }
  return new MeshBasicMaterial({ map: texture, side: DoubleSide });
}
