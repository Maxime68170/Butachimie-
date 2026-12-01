import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
  type Object3D,
} from 'three';

function stampWorldUv(geo: BufferGeometry, scale: number): void {
  const pos = geo.getAttribute('position');
  const nrm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  if (!pos || !nrm || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    const nz = Math.abs(nrm.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (ny >= nx && ny >= nz) uv.setXY(i, x * scale, z * scale);
    else if (nx >= nz) uv.setXY(i, z * scale, y * scale);
    else uv.setXY(i, x * scale, y * scale);
  }
}
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type ShadowMode = 'none' | 'cast' | 'receive' | 'both';

const BOX = new BoxGeometry(1, 1, 1);
const cylCache = new Map<string, CylinderGeometry>();

function cylinder(seg: number, open: boolean): CylinderGeometry {
  const key = `${seg}:${open ? 1 : 0}`;
  let geo = cylCache.get(key);
  if (!geo) {
    geo = new CylinderGeometry(1, 1, 1, seg, 1, open);
    cylCache.set(key, geo);
  }
  return geo;
}

type Bucket = { mat: Material; mode: ShadowMode; geos: BufferGeometry[] };

export class Batcher {
  private buckets = new Map<string, Bucket>();
  private readonly p = new Vector3();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly e = new Vector3();
  private readonly m = new Matrix4();
  private readonly dir = new Vector3();
  private readonly axisX = new Vector3();
  private readonly axisZ = new Vector3();

  add(geo: BufferGeometry, mat: Material, matrix: Matrix4, mode: ShadowMode): void {
    const key = `${mat.uuid}:${mode}`;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { mat, mode, geos: [] };
      this.buckets.set(key, bucket);
    }
    const clone = geo.clone();
    clone.applyMatrix4(matrix);
    const uvScale = mat.userData.uvScale as number | undefined;
    if (uvScale && uvScale > 0) stampWorldUv(clone, uvScale);
    bucket.geos.push(clone);
  }

  box(
    mat: Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mode: ShadowMode = 'receive',
    ry = 0,
  ): void {
    this.q.setFromAxisAngle(this.e.set(0, 1, 0), ry);
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(w, h, d));
    this.add(BOX, mat, this.m, mode);
  }

  /** Cylinder along Y, or along X/Z when axis is set. `height` is the length. */
  cyl(
    mat: Material,
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    seg: number,
    mode: ShadowMode = 'none',
    axis: 'x' | 'y' | 'z' = 'y',
    ry = 0,
  ): void {
    if (axis === 'x') this.q.setFromAxisAngle(this.e.set(0, 0, 1), Math.PI / 2);
    else if (axis === 'z') this.q.setFromAxisAngle(this.e.set(1, 0, 0), Math.PI / 2);
    else this.q.identity();
    if (ry) {
      const yaw = new Quaternion().setFromAxisAngle(this.e.set(0, 1, 0), ry);
      this.q.premultiply(yaw);
    }
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(radius, height, radius));
    this.add(cylinder(seg, false), mat, this.m, mode);
  }

  beam(
    mat: Material,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    thick: number,
    depth: number,
    mode: ShadowMode = 'none',
  ): void {
    this.dir.set(x1 - x0, y1 - y0, z1 - z0);
    const len = this.dir.length();
    if (len < 1e-4) return;
    this.dir.multiplyScalar(1 / len);
    this.axisX.set(-this.dir.z, 0, this.dir.x);
    if (this.axisX.lengthSq() < 1e-6) this.axisX.set(1, 0, 0);
    else this.axisX.normalize();
    this.axisZ.crossVectors(this.axisX, this.dir).normalize();
    this.m.makeBasis(this.axisX, this.dir, this.axisZ);
    this.m.setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.m.scale(this.s.set(thick, len, depth));
    this.add(BOX, mat, this.m, mode);
  }

  build(parent: Object3D): void {
    for (const bucket of this.buckets.values()) {
      if (!bucket.geos.length) continue;
      const merged = mergeGeometries(bucket.geos, false);
      for (const geo of bucket.geos) geo.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new Mesh(merged, bucket.mat);
      mesh.castShadow = bucket.mode === 'cast' || bucket.mode === 'both';
      mesh.receiveShadow = bucket.mode === 'receive' || bucket.mode === 'both';
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.buckets.clear();
  }
}
