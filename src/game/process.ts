import {
  Color,
  Group,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { Batcher } from './batcher';
import type { Collision } from './collision';
import { detectTier } from './graphics';
import { mats } from './materials';

const cream = new MeshStandardMaterial({
  color: 0xe7d8c4,
  roughness: 0.78,
  metalness: 0.22,
  envMapIntensity: 0.4,
});
const silver = new MeshStandardMaterial({
  color: 0xd5dbdf,
  roughness: 0.34,
  metalness: 0.78,
  envMapIntensity: 0.85,
});
const blue = new MeshStandardMaterial({
  color: 0x1c4e86,
  roughness: 0.46,
  metalness: 0.58,
  envMapIntensity: 0.55,
});
const lampHead = new MeshStandardMaterial({
  color: 0xfff1d6,
  emissive: 0xffe2b0,
  emissiveIntensity: 0.9,
  roughness: 0.35,
});

cream.userData.uvScale = 0.28;
silver.userData.uvScale = 0.7;
blue.userData.uvScale = 0.45;

function shareMaps(): void {
  if (mats.steel.normalMap) cream.normalMap = mats.steel.normalMap;
  if (mats.steel.roughnessMap) cream.roughnessMap = mats.steel.roughnessMap;
  if (mats.steel.map) silver.map = mats.steel.map;
  if (mats.steel.normalMap) silver.normalMap = mats.steel.normalMap;
  if (mats.steel.roughnessMap) silver.roughnessMap = mats.steel.roughnessMap;
  if (mats.tank.normalMap) blue.normalMap = mats.tank.normalMap;
  if (mats.tank.roughnessMap) blue.roughnessMap = mats.tank.roughnessMap;
}

export function buildProcess(batch: Batcher, col: Collision): Group {
  shareMaps();
  const tier = detectTier();
  const rich = tier === 'ultra';
  const mid = tier !== 'bas';
  const lights = new Group();
  const dome = new SphereGeometry(1, rich ? 18 : 12, rich ? 10 : 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = new Matrix4();
  const step = rich ? 6 : mid ? 9 : 14;

  batch.box(mats.concrete, 62, 0.05, -48, 78, 0.06, 52, 'receive');
  for (const edge of [-74, -22]) {
    batch.box(mats.concreteDark, 62, 0.14, edge, 78, 0.16, 0.28, 'none');
  }
  for (const edge of [24, 100]) {
    batch.box(mats.concreteDark, edge, 0.14, -48, 0.28, 0.16, 52, 'none');
  }
  for (let x = 30; x <= 94; x += rich ? 8 : 14) {
    batch.box(mats.steelDark, x, 0.09, -48, 0.18, 0.02, 46, 'none');
  }

  const vessels: Array<[number, number, number, number]> = [
    [34, -58, 3.1, 12],
    [46, -64, 2.6, 16],
    [58, -56, 3.4, 11],
    [72, -62, 2.8, 18],
    [84, -54, 3.2, 13],
    [40, -42, 2.2, 9],
    [66, -40, 2.4, 10],
    [90, -40, 2.1, 8],
  ];
  for (const [x, z, r, h] of vessels) {
    batch.cyl(cream, x, h / 2, z, r, h, rich ? 18 : 12, 'both');
    m.compose(new Vector3(x, h, z), new Quaternion(), new Vector3(r, r * 0.72, r));
    batch.add(dome, cream, m, 'both');
    batch.cyl(mats.steelDark, x, h * 0.22, z, r + 0.03, 0.12, 12, 'none');
    batch.cyl(mats.lineYellow, x, 1.15, z, r + 0.05, 0.18, 12, 'none');
    if (mid) {
      batch.cyl(silver, x, h * 0.55, z, 0.22, r * 1.6, 8, 'none', 'x');
      batch.cyl(silver, x + r * 0.7, h * 0.55, z, 0.28, 0.08, 8, 'none', 'x');
    }
    col.addCyl(x, z, r, 0, h + r * 0.6);
    if (rich) cage(batch, x + r + 0.45, z, Math.min(h, 12));
  }

  batch.cyl(mats.concreteDark, 96, 14, -68, 1.3, 28, 10, 'both');
  batch.cyl(mats.red, 96, 26.2, -68, 1.38, 1.2, 10, 'none');
  batch.cyl(mats.whitePaint, 96, 24.6, -68, 1.38, 1.2, 10, 'none');
  col.addCyl(96, -68, 1.4, 0, 28);
  batch.cyl(mats.steelDark, 28, 11, -46, 0.7, 22, 8, 'both');
  col.addCyl(28, -46, 0.8, 0, 22);

  pipeRun(batch, 26, 98, -30, 1.15, 0.55, step);
  pipeRun(batch, 26, 98, -33.2, 2.15, 0.38, step);
  pipeRun(batch, 26, 98, -36.4, 3.35, 0.42, step);
  if (mid) pipeRun(batch, 32, 90, -46, 6.2, 0.28, step * 1.4);
  pipeRun(batch, 30, 92, -42, 5.1, 0.22, step * 1.2);
  frame(batch, 36, -50, 5, 8, rich);
  stairs(batch, col, 70, -24, 5);

  frame(batch, 52, -48, 8, 7, rich);
  frame(batch, 78, -46, 6, 9, rich);
  stairs(batch, col, 50, -28, 4.2);

  const floods: Array<[number, number, number]> = [
    [32, 7.5, -28],
    [55, 8.2, -38],
    [74, 7.2, -34],
    [88, 6.8, -44],
  ];
  for (const [x, y, z] of floods) {
    batch.cyl(blue, x, y / 2, z, 0.08, y, 6, 'none');
    batch.box(lampHead, x, y, z - 0.35, 0.55, 0.16, 0.28, 'none');
    batch.box(mats.steelDark, x, y - 0.05, z - 0.15, 0.08, 0.08, 0.35, 'none');
    if (tier === 'ultra' || (tier === 'moyen' && x === 55)) {
      const light = new PointLight(new Color(0xffe0b8), tier === 'ultra' ? 8 : 4, 18, 2);
      light.position.set(x, y - 0.2, z - 0.6);
      lights.add(light);
    }
  }

  return lights;
}

function pipeRun(batch: Batcher, x0: number, x1: number, z: number, y: number, radius: number, flangeEvery: number): void {
  batch.cyl(silver, (x0 + x1) / 2, y, z, radius, x1 - x0, 12, 'both', 'x');
  for (let x = x0; x <= x1; x += flangeEvery) {
    batch.cyl(mats.steelDark, x, y, z, radius + 0.08, 0.08, 10, 'none', 'x');
    batch.cyl(blue, x, y / 2, z, 0.06, y, 5, 'none');
    batch.box(blue, x, y, z, 0.12, 0.08, 0.5, 'none');
  }
}

function frame(batch: Batcher, x: number, z: number, w: number, h: number, rich: boolean): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      batch.box(blue, x + sx * w * 0.5, h / 2, z + sz * w * 0.35, 0.14, h, 0.14, 'both');
    }
  }
  batch.beam(mats.lineYellow, x - w * 0.5, h, z - w * 0.35, x + w * 0.5, h, z - w * 0.35, 0.05, 0.05, 'none');
  batch.beam(mats.lineYellow, x - w * 0.5, h, z + w * 0.35, x + w * 0.5, h, z + w * 0.35, 0.05, 0.05, 'none');
  batch.beam(blue, x - w * 0.5, h * 0.55, z - w * 0.35, x + w * 0.5, h * 0.55, z + w * 0.35, 0.08, 0.08, 'none');
  if (rich) {
    for (let y = 1.2; y < h; y += 1.4) {
      batch.beam(mats.lineYellow, x - w * 0.5, y, z - w * 0.35, x - w * 0.5, y, z + w * 0.35, 0.04, 0.04, 'none');
    }
  }
}

function cage(batch: Batcher, x: number, z: number, h: number): void {
  batch.cyl(blue, x, h / 2, z, 0.035, h, 5, 'none');
  batch.cyl(blue, x + 0.32, h / 2, z, 0.03, h, 5, 'none');
  const hoops = Math.max(3, Math.round(h / 1.6));
  for (let i = 1; i <= hoops; i++) {
    const y = (h * i) / (hoops + 1);
    batch.cyl(blue, x + 0.16, y, z, 0.2, 0.025, 8, 'none');
    batch.box(mats.lineYellow, x + 0.16, y, z + 0.12, 0.22, 0.02, 0.04, 'none');
  }
}

function stairs(batch: Batcher, col: Collision, x: number, z: number, h: number): void {
  const rise = 0.18;
  const steps = Math.max(4, Math.ceil(h / rise));
  const tread = 0.3;
  const half = 0.55;
  for (let i = 0; i < steps; i++) {
    const sz = z + i * tread;
    const topY = rise * (i + 1);
    batch.box(mats.concrete, x, topY - rise / 2, sz, half * 2, rise, tread, 'both');
    col.addBox(x - half, x + half, topY - rise, topY, sz - tread / 2, sz + tread / 2);
    col.addFloor(x - half, x + half, sz - tread / 2, sz + tread / 2, topY);
  }
  const top = z + steps * tread;
  const topY = rise * steps;
  for (const side of [-1, 1]) {
    batch.beam(mats.lineYellow, x + side * half, 1.05, z, x + side * half, topY + 1.05, top, 0.04, 0.04, 'none');
    const x0 = x + side * (half - 0.02);
    const x1 = x + side * (half + 0.16);
    col.addBox(Math.min(x0, x1), Math.max(x0, x1), 0.42, topY + 1.15, Math.min(z, top) - 0.04, Math.max(z, top) + 0.04);
  }
  batch.box(blue, x, topY / 2, z - 0.2, 0.1, topY, 0.1, 'none');
  batch.box(blue, x, topY / 2, top + 0.2, 0.1, topY, 0.1, 'none');
}
