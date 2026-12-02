import {
  BoxGeometry,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Object3D,
  type Material,
  type Object3D as ThreeObject,
} from 'three';
import type { Collision } from './collision';
import type { GearPoint } from './layout';
import { mats } from './materials';

const BOX = new BoxGeometry(1, 1, 1);
const CYL = new CylinderGeometry(1, 1, 1, 8);

type Bucket = { geo: BoxGeometry | CylinderGeometry; mat: Material; shadow: boolean; items: Matrix4[] };

export class Kit {
  private readonly dummy = new Object3D();
  private readonly lists = new Map<string, Bucket>();

  box(mat: Material, x: number, y: number, z: number, w: number, h: number, d: number, shadow = false, ry = 0): void {
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, ry, 0);
    this.dummy.scale.set(w, h, d);
    this.dummy.updateMatrix();
    this.push(`box:${mat.uuid}:${shadow ? 1 : 0}`, BOX, mat, shadow, this.dummy.matrix);
  }

  cyl(mat: Material, x: number, y: number, z: number, radius: number, height: number, axis: 'x' | 'y' | 'z' = 'y', shadow = false): void {
    const rx = axis === 'z' ? Math.PI / 2 : 0;
    const rz = axis === 'x' ? Math.PI / 2 : 0;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(rx, 0, rz);
    this.dummy.scale.set(radius, height, radius);
    this.dummy.updateMatrix();
    this.push(`cyl:${mat.uuid}:${shadow ? 1 : 0}`, CYL, mat, shadow, this.dummy.matrix);
  }

  build(parent: ThreeObject): void {
    for (const bucket of this.lists.values()) {
      const mesh = new InstancedMesh(bucket.geo, bucket.mat, bucket.items.length);
      bucket.items.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.castShadow = bucket.shadow;
      mesh.receiveShadow = bucket.shadow;
      mesh.frustumCulled = true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
  }

  private push(key: string, geo: BoxGeometry | CylinderGeometry, mat: Material, shadow: boolean, matrix: Matrix4): void {
    let bucket = this.lists.get(key);
    if (!bucket) {
      bucket = { geo, mat, shadow, items: [] };
      this.lists.set(key, bucket);
    }
    bucket.items.push(matrix.clone());
  }
}

/**
 * Mélangeur vertical. Le décanteur, même famille de cuve mais allongé,
 * est à l'ouest : c'est la face rencontrée en venant de la SDC.
 */
export function addMixer(kit: Kit, col: Collision, gear: GearPoint): void {
  const { x, z } = gear;
  const settlerX = x - 6.6;
  kit.cyl(mats.tank, settlerX, 2.05, z, 1.65, 11.5, 'z', true);
  col.addBox(settlerX - 1.65, settlerX + 1.65, 0.35, 3.7, z - 5.75, z + 5.75);
  kit.box(mats.concreteDark, settlerX, 0.35, z - 3.4, 2.8, 0.7, 0.7);
  kit.box(mats.concreteDark, settlerX, 0.35, z + 3.4, 2.8, 0.7, 0.7);
  kit.box(mats.navy, settlerX, 3.15, z, 1.3, 0.55, 1.3);
  kit.box(mats.steelDark, settlerX, 2.1, z - 5.5, 2.9, 2.2, 0.4);
  kit.cyl(mats.pipeGreen, (settlerX + x) / 2, 1.7, z, 0.22, x - settlerX - 3.4, 'x');

  kit.cyl(mats.tankBlue, x, 2.7, z, 2.05, 5.2, 'y', true);
  col.addCyl(x, z, 2.05, 0, 5.2);
  kit.box(mats.navy, x, 5.65, z, 1.5, 0.7, 1.5);
  kit.cyl(mats.steelDark, x, 3.4, z, 0.12, 3.2);
  kit.cyl(mats.steel, x, 1.35, z, 1.15, 0.16);
}

/** Cuve à double enveloppe, agitateur, échelle et passerelle. */
export function addReactor(kit: Kit, col: Collision, gear: GearPoint, r = 3.15, h = 11): void {
  const { x, z } = gear;
  kit.cyl(mats.tank, x, h / 2, z, r, h, 'y', true);
  kit.cyl(mats.stainless, x, h * 0.48, z, r + 0.38, h * 0.62, 'y', true);
  col.addCyl(x, z, r + 0.38, 0, h * 0.8);
  kit.box(mats.navy, x, h + 0.55, z, 1.8, 0.9, 1.8);
  kit.cyl(mats.steelDark, x, h * 0.55, z, 0.14, h * 0.85);
  kit.cyl(mats.steel, x, 1.6, z, r * 0.72, 0.18);
  kit.cyl(mats.pipeOrange, x + r + 0.5, h * 0.55, z, 0.22, 1.6, 'x');
  ladder(kit, x + r + 0.55, z, h * 0.72);
  platform(kit, x, z, h * 0.68, r + 0.9);
}

/** Colonne à distiller : virole, échelles, passerelles, condenseur en tête. */
export function addColumn(kit: Kit, col: Collision, gear: GearPoint, height = 22, r = 1.55): void {
  const { x, z } = gear;
  kit.cyl(mats.whitePaint, x, height / 2, z, r, height, 'y', true);
  kit.cyl(mats.stainless, x, 0.35, z, r + 0.18, 0.28, 'y', true);
  kit.cyl(mats.stainless, x, height - 0.4, z, r + 0.22, 0.32, 'y', true);
  col.addCyl(x, z, r, 0, height);
  kit.cyl(mats.steel, x, height + 0.9, z + r + 0.05, Math.min(0.72, 0.25 + r * 0.3), Math.min(4.2, 1.2 + r * 1.9), 'x', true);
  kit.cyl(mats.pipeWhite, x, height + 0.35, z + 0.5, 0.16, 1.6);
  kit.cyl(mats.pipeOrange, x + r + 0.35, height * 0.45, z, 0.16, 1.3, 'x');
  ladder(kit, x + r + 0.45, z, height - 1);
  for (const y of [height * 0.32, height * 0.62, height * 0.9]) platform(kit, x, z, y, r + 0.85);
}

/** Ballon de détente vertical, sans agitateur. */
export function addFlash(kit: Kit, col: Collision, gear: GearPoint, r = 2.35, h = 9): void {
  const { x, z } = gear;
  kit.cyl(mats.tankBlue, x, h / 2, z, r, h, 'y', true);
  kit.cyl(mats.steel, x, h + 0.45, z, r * 0.62, 1.1, 'y', true);
  col.addCyl(x, z, r, 0, h);
  kit.cyl(mats.pipeYellow, x + r + 0.7, h * 0.62, z, 0.28, 2.2, 'x');
  kit.cyl(mats.pipeWhite, x - r - 0.45, 1.3, z, 0.2, 1.2, 'x');
  ladder(kit, x + r + 0.45, z + 0.2, h * 0.7);
}

function ladder(kit: Kit, x: number, z: number, height: number): void {
  kit.box(mats.steelDark, x, height / 2, z - 0.28, 0.06, height, 0.06);
  kit.box(mats.steelDark, x, height / 2, z + 0.28, 0.06, height, 0.06);
  const steps = Math.max(2, Math.floor(height / 0.45));
  for (let i = 0; i < steps; i++) {
    kit.box(mats.steel, x, 0.35 + i * (height / steps), z, 0.08, 0.04, 0.62);
  }
}

function platform(kit: Kit, x: number, z: number, y: number, reach: number): void {
  const t = 0.7;
  kit.box(mats.steelDark, x, y, z - reach, reach * 2, 0.08, t);
  kit.box(mats.steelDark, x, y, z + reach, reach * 2, 0.08, t);
  kit.box(mats.steelDark, x - reach, y, z, t, 0.08, reach * 2);
  kit.box(mats.lineYellow, x, y + 0.45, z - reach, reach * 2, 0.05, 0.05);
}

/**
 * Mélangeur-décanteur du plan 53 ST : décanteur en fût horizontal nord-sud
 * (centre = gear, longueur len), mélangeur vertical agité à son extrémité nord.
 */
export function addMixerSettler(kit: Kit, col: Collision, gear: GearPoint, r: number, len: number): void {
  const { x, z } = gear;
  kit.cyl(mats.tank, x, r + 0.55, z, r, len - r, 'z', true);
  for (const e of [-1, 1]) {
    kit.cyl(mats.tank, x, r + 0.55, z + e * (len / 2 - r * 0.5), r * 0.98, r, 'z', true);
    kit.box(mats.concreteDark, x, 0.3, z + e * (len / 2 - r * 0.9), r * 1.7, 0.6, 0.6);
    kit.box(mats.steelDark, x, 0.75, z + e * (len / 2 - r * 0.9), r * 1.5, 0.35, 0.4);
  }
  col.addBox(x - r, x + r, 0, 2 * r + 0.6, z - len / 2, z + len / 2);
  kit.box(mats.navy, x, 2 * r + 0.7, z + 0.6, 0.9, 0.35, 0.9);
  kit.cyl(mats.pipeWhite, x + r * 0.55, 2 * r + 0.6, z, 0.12, len * 0.7, 'z');
  // mixer at the north end
  const mz = z - len / 2 - 1.4;
  const mr = Math.max(0.8, r * 0.62);
  kit.cyl(mats.tankBlue, x, 2.2, mz, mr, 4.0, 'y', true);
  col.addCyl(x, mz, mr, 0, 4.0);
  kit.box(mats.navy, x, 4.5, mz, 0.9, 0.6, 0.9);
  kit.cyl(mats.steelDark, x, 5.0, mz, 0.1, 0.8);
  kit.cyl(mats.pipeGreen, x, 2.6, (mz + z - len / 2) / 2, 0.18, 1.4, 'z');
}

/** Cuve verticale simple (équipement secondaire), toit conique plat. */
export function addVessel(kit: Kit, col: Collision, x: number, z: number, r: number, h: number, blue = false): void {
  kit.cyl(blue ? mats.tankBlue : mats.tank, x, h / 2, z, r, h, 'y', true);
  kit.cyl(mats.steel, x, h + 0.12, z, r * 0.7, 0.24, 'y', false);
  kit.cyl(mats.stainless, x, 0.2, z, r + 0.08, 0.4, 'y', false);
  col.addCyl(x, z, r, 0, h);
  if (h > 4) ladder(kit, x + r + 0.3, z, h - 0.5);
}

/** Fût horizontal (ballon, échangeur) posé sur deux berceaux. */
export function addDrum(kit: Kit, col: Collision, x: number, z: number, r: number, len: number, axis: 'x' | 'z'): void {
  const y = r + 0.5;
  kit.cyl(mats.stainless, x, y, z, r, len, axis, true);
  for (const e of [-0.32, 0.32]) {
    const dx = axis === 'x' ? e * len : 0;
    const dz = axis === 'z' ? e * len : 0;
    kit.box(mats.concreteDark, x + dx, 0.25, z + dz, axis === 'x' ? 0.4 : r * 1.6, 0.5, axis === 'x' ? r * 1.6 : 0.4);
  }
  if (axis === 'x') col.addBox(x - len / 2, x + len / 2, 0, 2 * r + 0.5, z - r, z + r);
  else col.addBox(x - r, x + r, 0, 2 * r + 0.5, z - len / 2, z + len / 2);
}

/** Pompe centrifuge sur socle : moteur, corps, tuyauteries. */
export function addPump(kit: Kit, x: number, z: number, yaw: 'x' | 'z'): void {
  const along = yaw === 'x';
  kit.box(mats.concreteDark, x, 0.12, z, along ? 1.3 : 0.6, 0.24, along ? 0.6 : 1.3);
  kit.cyl(mats.navy, along ? x - 0.25 : x, 0.5, along ? z : z - 0.25, 0.2, 0.6, along ? 'x' : 'z');
  kit.cyl(mats.steel, along ? x + 0.3 : x, 0.48, along ? z : z + 0.3, 0.22, 0.25, along ? 'x' : 'z');
  kit.cyl(mats.pipeOrange, along ? x + 0.3 : x, 0.95, along ? z : z + 0.3, 0.07, 0.7);
}
