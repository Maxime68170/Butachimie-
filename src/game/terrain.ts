import { BufferAttribute, Color, PlaneGeometry } from 'three';
import { bounds, pitDepth } from './layout';
import { mats } from './materials';
import { Mesh } from 'three';
import { smoothstep } from './math';

export const PAD = { minX: bounds.minX, maxX: bounds.maxX, minZ: bounds.minZ, maxZ: Math.max(bounds.maxZ, 100) };

function hash(ix: number, iz: number): number {
  let n = ix * 374761393 + iz * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const tz = z - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = hash(x0, z0);
  const b = hash(x0 + 1, z0);
  const c = hash(x0, z0 + 1);
  const d = hash(x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x: number, z: number): number {
  return valueNoise(x, z) * 0.65 + valueNoise(x * 2.1 + 4, z * 2.1) * 0.35;
}

export function outsideDist(x: number, z: number): number {
  const dx = x < PAD.minX ? PAD.minX - x : x > PAD.maxX ? x - PAD.maxX : 0;
  const dz = z < PAD.minZ ? PAD.minZ - z : z > PAD.maxZ ? z - PAD.maxZ : 0;
  return Math.hypot(dx, dz);
}

export function terrainHeight(x: number, z: number): number {
  const dist = outsideDist(x, z);
  if (dist <= 0) return 0;
  const blend = smoothstep(0, 18, dist);
  const n = fbm(x * 0.012, z * 0.012);
  return blend * Math.max(0, n - 0.35) * 14;
}

export function terrainMesh(): Mesh {
  const geo = new PlaneGeometry(520, 520, 120, 120);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new Color();
  const concrete = new Color(0x8e949c);
  const dry = new Color(0x6d6848);
  const rock = new Color(0x8b8378);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const drop = pitDepth(x, z);
    const h = terrainHeight(x, z) - drop;
    pos.setY(i, h);
    const n = valueNoise(x * 0.08, z * 0.08);
    if (drop > 1) {
      color.setRGB(0.08, 0.22, 0.26).lerp(concrete, Math.max(0, 1 - drop / 8));
    } else if (outsideDist(x, z) <= 0) {
      color.copy(concrete).multiplyScalar(0.92 + n * 0.1);
    } else if (h < 1.4) {
      color.setRGB(0.82, 0.9, 0.72).lerp(dry, n * 0.15);
    } else if (h < 4.5) {
      color.copy(dry).lerp(rock, (h - 1.4) / 5);
    } else {
      color.copy(rock);
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.22, pos.getZ(i) * 0.22);
  geo.computeVertexNormals();
  const mesh = new Mesh(geo, mats.terrain);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
