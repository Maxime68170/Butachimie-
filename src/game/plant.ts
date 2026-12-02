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
import { createControlRoom, SDC_DOORS } from './controlroom';
import { createEntrance, FIRE_SPOTS, GATE } from './entrance';
import { Kit } from './equipment';
import { fenceRun } from './fence';
import { createFx } from './fx';
import { buildUnits } from './units';
import {
  column55b,
  columns55aNorth,
  columns55aSouth,
  FENCE,
  pads,
  roads,
  spawn,
  valves,
  zones,
  type Rect,
} from './layout';
import { rect } from './layout';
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
    bosses: Array<{ x: number; z: number; turn: (px: number, pz: number) => void }>;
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
    slab(batch, mats.asphaltWorn, pad, 0.18, 0.1, 'receive');
    col.addFloor(pad.minX, pad.maxX, pad.minZ, pad.maxZ, 0.19);
  }
  // parking bays west of the LEC: white lines between the three cars
  for (let k = 0; k < 4; k++) {
    const lz = zones.sdc.minZ + 1.75 + k * 3.7;
    batch.box(mats.lineWhite, -55, 0.2, lz, 6.4, 0.012, 0.12, 'none');
  }
  batch.box(mats.lineWhite, -51.8, 0.2, zones.sdc.minZ + 7.3, 0.12, 0.012, 11.1, 'none');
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
  for (const i of [0, 2, 5, 3]) centerline(batch, roads[i]);

  const sdc = createControlRoom(batch, col);
  group.add(sdc.object);
  const entrance = createEntrance(batch, col);
  group.add(entrance.object);

  // perimeter fence (the south run, with the gate, is built by entrance.ts)
  fenceRun(batch, col, FENCE.minX, FENCE.minZ, FENCE.maxX, FENCE.minZ);
  fenceRun(batch, col, FENCE.minX, FENCE.minZ, FENCE.minX, FENCE.maxZ);
  fenceRun(batch, col, FENCE.maxX, FENCE.minZ, FENCE.maxX, FENCE.maxZ);

  // lab sample store: the tall narrow block of the sketch is the visitable lab
  // (visits.ts, north part) plus this closed annex on its south side
  hall(batch, col, rect('Réserve labo', zones.labo.minX, zones.labo.maxX, zones.labo.maxZ - 12, zones.labo.maxZ), 4.2, 'e');

  // flare stack and tank farm on the free ground west of the pit
  const stack = { x: -40, z: -58, h: 26 };
  batch.cyl(mats.concreteDark, stack.x, 0.4, stack.z, 2.2, 0.8, 8, 'receive');
  batch.cyl(mats.steelDark, stack.x, stack.h / 2, stack.z, 0.9, stack.h, 8, 'cast');
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    batch.beam(mats.steelDark, stack.x + Math.cos(a) * 2.8, 0.2, stack.z + Math.sin(a) * 2.8, stack.x + Math.cos(a) * 0.7, stack.h * 0.6, stack.z + Math.sin(a) * 0.7, 0.18, 0.18, 'cast');
    col.addCyl(stack.x + Math.cos(a) * 2.8, stack.z + Math.sin(a) * 2.8, 0.3, 0, 3);
  }
  col.addCyl(stack.x, stack.z, 1.4, 0, stack.h);
  slab(batch, mats.asphaltWorn, rect('Parc bacs', -54, -26, -50, -34), 0.18, 0.1, 'receive');
  col.addFloor(-54, -26, -50, -34, 0.19);
  tank(batch, col, -47, -42, 4.2, 7.5, mats.tank);
  tank(batch, col, -34, -42, 4.2, 7.5, mats.tankBlue);
  railLoop(batch, col, -54, -26, -50, -34, true);

  buildPit(batch, col, zones.pit);
  const kit = new Kit();
  signGroup.add(buildUnits(batch, kit, col));

  // building signs, fixed on the facades: LEC (south wall, above the airlock door) and the Fosse pump house
  facadeSign(signGroup, 'LEC', 'Salle de contrôle', SDC_DOORS.s.x, 3.75, zones.sdc.maxZ, 0, 6);
  fossePumpHouse(batch, col, signGroup);
  for (const pt of lampPoints()) lamp(batch, pt.x, pt.z);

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
      bosses: sdc.spots.bosses,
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

function buildPit(batch: Batcher, col: Collision, rect: Rect): void {
  const depth = PIT_DEPTH;
  const waterY = -1.15;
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
  // filled with water almost up to the rim (rétention profonde remplie d'eau);
  // the surface is a thin transparent slab, the deep walls and floor stay visible underneath
  batch.box(
    mats.water,
    (rect.minX + rect.maxX) / 2,
    waterY,
    (rect.minZ + rect.maxZ) / 2,
    rect.maxX - rect.minX - 1.9,
    0.35,
    rect.maxZ - rect.minZ - 1.9,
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
  // service ladder on the east wall, with a hooped top
  {
    const lx = rect.maxX - t - 0.14;
    const lz = (rect.minZ + rect.maxZ) / 2;
    for (const dz of [-0.24, 0.24]) batch.box(mats.lineYellow, lx, -depth / 2 + 0.6, lz + dz, 0.06, depth + 1.2, 0.06, 'none');
    for (let y = -depth + 0.9; y < 1.0; y += 0.3) batch.box(mats.steelDark, lx, y, lz, 0.04, 0.04, 0.48, 'none');
    for (let y = 0.3; y < 1.3; y += 0.4) batch.box(mats.lineYellow, lx - 0.4, y, lz, 0.05, 0.05, 0.7, 'none');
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

function railLoop(batch: Batcher, col: Collision, x0: number, x1: number, z0: number, z1: number, openSouth = false): void {
  const y = 1.05;
  const seg = (ax: number, az: number, bx: number, bz: number) => {
    batch.beam(mats.lineYellow, ax, y, az, bx, y, bz, 0.08, 0.08, 'none');
    batch.beam(mats.steelDark, ax, y * 0.45, az, bx, y * 0.45, bz, 0.05, 0.05, 'none');
    col.addBox(Math.min(ax, bx) - 0.2, Math.max(ax, bx) + 0.2, 0.4, 1.3, Math.min(az, bz) - 0.2, Math.max(az, bz) + 0.2);
  };
  seg(x0, z0, x1, z0);
  if (openSouth) {
    const m = (x0 + x1) / 2;
    seg(x0, z1, m - 1.6, z1);
    seg(m + 1.6, z1, x1, z1);
  } else seg(x0, z1, x1, z1);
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
  const avenue = roads[0];
  const cx = (avenue.minX + avenue.maxX) / 2;
  return [
    { x: cx + 1.4, y: 0.11, z: 18, w: 1.5, d: 0.8 },
    { x: cx - 1.1, y: 0.11, z: -40, w: 1.2, d: 1.6 },
    { x: -40.6, y: 0.11, z: 52, w: 1.6, d: 1.0 },
    { x: -63.2, y: 0.11, z: -30, w: 1.0, d: 1.7 },
    { x: zones.mixte.minX + 8, y: 0.21, z: zones.mixte.maxZ - 3, w: 1.4, d: 0.9 },
    { x: zones.distillation.minX + 10, y: 0.21, z: zones.distillation.maxZ - 3, w: 1.8, d: 0.9 },
    { x: zones.synthese.minX + 12, y: 0.21, z: zones.synthese.maxZ - 2, w: 1.5, d: 1 },
  ];
}

function drains(): { x: number; z: number }[] {
  const road = roads[2];
  const cz = (road.minZ + road.maxZ) / 2;
  return [
    { x: road.minX + 12, z: cz },
    { x: (road.minX + road.maxX) / 2, z: cz },
    { x: road.maxX - 14, z: cz },
    { x: 23, z: -20 },
    { x: -63, z: 20 },
  ];
}

/** Street lamps: along the central avenue, the south street and the west lane. */
function lampPoints(): { x: number; y: number; z: number }[] {
  const list: { x: number; y: number; z: number }[] = [];
  const avenue = roads[0];
  for (let i = 0; i < 8; i++) list.push({ x: avenue.minX - 0.6, y: 4.5, z: avenue.minZ + 4 + ((avenue.maxZ - avenue.minZ - 8) * i) / 7 });
  const south = roads[2];
  for (let i = 0; i < 7; i++) list.push({ x: south.minX + 10 + ((south.maxX - south.minX - 20) * i) / 6, y: 4.5, z: south.minZ - 0.6 });
  const west = roads[4];
  for (let i = 0; i < 5; i++) list.push({ x: west.maxX + 0.6, y: 4.5, z: west.minZ + 6 + ((west.maxZ - west.minZ - 18) * i) / 4 });
  return list.filter((p) => !blockedByValve(p.x, p.z, 2));
}

function blockedByValve(x: number, z: number, reach: number): boolean {
  for (const valve of valves) {
    const dx = valve.x - x;
    const dz = valve.z - z;
    if (dx * dx + dz * dz < reach * reach) return true;
  }
  return false;
}

/** Sign fixed flat on a facade (plane just off the wall, with a thin frame behind it). */
function facadeSign(parent: Group, title: string, sub: string, x: number, y: number, z: number, yaw: number, w: number): void {
  const h = w / 3.05;
  const mesh = new Mesh(new PlaneGeometry(w, h), labelMaterial(title, sub));
  mesh.position.set(x + Math.sin(yaw) * 0.09, y, z + Math.cos(yaw) * 0.09);
  mesh.rotation.y = yaw;
  parent.add(mesh);
  const frame = new Mesh(new BoxGeometry(w + 0.16, h + 0.16, 0.06), new MeshStandardMaterial({ color: 0x5c656e, roughness: 0.5, metalness: 0.35 }));
  frame.position.set(x + Math.sin(yaw) * 0.02, y, z + Math.cos(yaw) * 0.02);
  frame.rotation.y = yaw;
  parent.add(frame);
}

/** Small pump house south of the Fosse 6000: carries the Fosse sign on its two long faces. */
function fossePumpHouse(batch: Batcher, col: Collision, parent: Group): void {
  const x0 = -7;
  const x1 = 7;
  const z0 = -13.8;
  const z1 = -9.6;
  const h = 4.4;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  batch.box(mats.concrete, cx, 0.1, cz, x1 - x0 + 0.6, 0.2, z1 - z0 + 0.6, 'receive');
  batch.box(mats.whitePaint, cx, h / 2, cz, x1 - x0, h, z1 - z0, 'both');
  batch.box(mats.steelDark, cx, h + 0.1, cz, x1 - x0 + 0.4, 0.2, z1 - z0 + 0.4, 'cast');
  batch.box(mats.navy, cx, 0.55, cz, x1 - x0 + 0.04, 1.0, z1 - z0 + 0.04, 'none');
  batch.box(mats.steelDark, cx + 4.2, 1.15, z1 + 0.03, 1.2, 2.1, 0.06, 'none');
  batch.box(mats.steelDark, cx - 4.2, 1.15, z1 + 0.03, 1.2, 2.1, 0.06, 'none');
  col.addBox(x0, x1, 0, h + 0.2, z0, z1);
  facadeSign(parent, 'Fosse 6000', 'Rétention', cx, 3.1, z1, 0, 7.4);
  facadeSign(parent, 'Fosse 6000', 'Rétention', cx, 3.1, z0, Math.PI, 7.4);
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
