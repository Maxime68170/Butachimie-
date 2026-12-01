import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { Batcher } from './batcher';
import { createCharacter, type Character } from './character';
import type { Collision } from './collision';
import { detectTier } from './graphics';
import { zones } from './layout';
import { mats } from './materials';
import {
  chairGeometries,
  deskItemGeometries,
  monitorGeometry,
  plantGeometries,
} from './sdcfurniture';
import { createScreens } from './sdcscreens';

/**
 * LEC 514 (internally "sdc" in layout.ts), the plant control room.
 * One building, exactly four entrances (north, south, east, west), one in the
 * middle of each side. Inside: four operating posts facing video walls, rows of
 * consoles with three screens each, swivel chairs, and a round supervisor table
 * where the two walking aisles cross.
 */

const R = zones.sdc;
const CX = (R.minX + R.maxX) / 2;
const CZ = (R.minZ + R.maxZ) / 2;
const T = 0.42;
const H = 4.9;
const CEIL = 4.15;
const FLOOR_Y = 0.2;
const DOOR_W = 3.2;
const DOOR_H = 3.0;
const HX = (R.maxX - R.minX) / 2 - T;
const HZ = (R.maxZ - R.minZ) / 2 - T;

export type DoorId = 'n' | 's' | 'e' | 'w';

/** Footprint of the building. `door*` kept for the HUD code: the west door span. */
export const ROOM = {
  minX: R.minX,
  maxX: R.maxX,
  minZ: R.minZ,
  maxZ: R.maxZ,
  doorZ0: CZ - DOOR_W / 2,
  doorZ1: CZ + DOOR_W / 2,
};

/** Door centres on the outside face, plus the direction to walk to go in. */
export const SDC_DOORS: Record<DoorId, { x: number; z: number; inX: number; inZ: number; label: string }> = {
  n: { x: CX, z: R.minZ, inX: 0, inZ: 1, label: 'NORD' },
  s: { x: CX, z: R.maxZ, inX: 0, inZ: -1, label: 'SUD' },
  e: { x: R.maxX, z: CZ, inX: -1, inZ: 0, label: 'EST' },
  w: { x: R.minX, z: CZ, inX: 1, inZ: 0, label: 'OUEST' },
};

export const SDC_CENTER = { x: CX, z: CZ };

export function insideControl(x: number, z: number, pad = 0): boolean {
  return x > R.minX + T + pad && x < R.maxX - T - pad && z > R.minZ + T + pad && z < R.maxZ - T - pad;
}

function canvasTex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, repeat = false): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number): void {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function textured(map: CanvasTexture, uvScale: number, roughness: number, metalness: number): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map, roughness, metalness });
  m.userData.uvScale = uvScale;
  return m;
}

function buildMaterials() {
  const cladding = textured(
    canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#d9dde2';
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 500, 0.03);
      ctx.fillStyle = '#9aa3ad';
      for (let i = 0; i < 4; i++) ctx.fillRect(i * 64, 0, 3, 256);
      ctx.fillStyle = '#b4bcc4';
      ctx.fillRect(0, 0, 256, 3);
      ctx.fillRect(0, 128, 256, 2);
    }, true),
    0.25,
    0.5,
    0.2,
  );
  const floor = textured(
    canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#8c9298';
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 900, 0.05);
      ctx.strokeStyle = '#767c83';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 128, 128);
      ctx.strokeRect(128, 0, 128, 128);
      ctx.strokeRect(0, 128, 128, 128);
      ctx.strokeRect(128, 128, 128, 128);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(128, 0, 128, 128);
      ctx.fillRect(0, 128, 128, 128);
    }, true),
    1 / 1.2,
    0.32,
    0.12,
  );
  const carpet = textured(
    canvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#5d6772';
      ctx.fillRect(0, 0, 128, 128);
      speckle(ctx, 128, 700, 0.08);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.strokeRect(0, 0, 128, 128);
    }, true),
    1 / 0.6,
    0.98,
    0,
  );
  const ceiling = textured(
    canvasTex(256, 256, (ctx) => {
      ctx.fillStyle = '#eceef0';
      ctx.fillRect(0, 0, 256, 256);
      speckle(ctx, 256, 500, 0.03);
      ctx.strokeStyle = '#b9bec3';
      ctx.lineWidth = 3;
      for (const p of [0, 128]) {
        ctx.strokeRect(p, 0, 128, 256);
        ctx.strokeRect(0, p, 256, 128);
      }
    }, true),
    1 / 1.2,
    0.9,
    0,
  );
  return {
    cladding,
    floor,
    carpet,
    ceiling,
    intWall: new MeshStandardMaterial({ color: 0xf1f2f2, roughness: 0.85 }),
    lambris: textured(
      canvasTex(256, 256, (ctx) => {
        ctx.fillStyle = '#d9b98a';
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 ? 'rgba(255,240,210,0.12)' : 'rgba(120,80,30,0.10)';
          ctx.fillRect(i * 32, 0, 32, 256);
          ctx.fillStyle = 'rgba(90,60,25,0.45)';
          ctx.fillRect(i * 32, 0, 2, 256);
        }
        speckle(ctx, 256, 700, 0.04);
      }, true),
      1,
      0.6,
      0.02,
    ),
    base: new MeshStandardMaterial({ color: 0x0b1760, roughness: 0.55 }),
    core: new MeshStandardMaterial({ color: 0x848d95, roughness: 0.92 }),
    frame: new MeshStandardMaterial({ color: 0x1c2430, roughness: 0.4, metalness: 0.6 }),
    sill: new MeshStandardMaterial({ color: 0xf1f3f4, roughness: 0.5 }),
    glass: new MeshStandardMaterial({
      color: 0xa9c9d9,
      roughness: 0.05,
      metalness: 0.7,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      envMapIntensity: 1.1,
    }),
    deskTop: new MeshStandardMaterial({ color: 0xece9e1, roughness: 0.45, metalness: 0.02 }),
    deskBody: new MeshStandardMaterial({ color: 0x2b3239, roughness: 0.55, metalness: 0.25 }),
    trim: new MeshStandardMaterial({ color: 0x001489, roughness: 0.45, metalness: 0.1 }),
    fabric: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
    binder: new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    plastic: new MeshStandardMaterial({ color: 0x17191d, roughness: 0.55, metalness: 0.1 }),
    metal: new MeshStandardMaterial({ color: 0xb4bcc4, roughness: 0.3, metalness: 0.85 }),
    bezel: new MeshStandardMaterial({ color: 0x0d1013, roughness: 0.4, metalness: 0.35 }),
    paper: new MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.85 }),
    credenza: new MeshStandardMaterial({ color: 0xc9ccc8, roughness: 0.5 }),
    pot: new MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.6 }),
    leaves: new MeshStandardMaterial({ color: 0x3d7a3a, roughness: 0.8 }),
    light: new MeshBasicMaterial({ color: new Color(1.15, 1.1, 1.0) }),
    exit: new MeshBasicMaterial({ color: new Color(0.25, 1.4, 0.55) }),
    rubber: new MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.9 }),
    canopy: new MeshStandardMaterial({ color: 0xcfd5da, roughness: 0.4, metalness: 0.5 }),
    lamp: new MeshBasicMaterial({ color: new Color(1.3, 1.2, 0.95) }),
  };
}

type Mats = ReturnType<typeof buildMaterials>;

type Opening = { s0: number; s1: number; y0: number; y1: number; door: boolean };
type Wall = {
  id: DoorId;
  axis: 'x' | 'z';
  outer: number;
  inward: 1 | -1;
  lo: number;
  hi: number;
  c: number;
  openings: Opening[];
};

function makeWalls(): Wall[] {
  const walls: Wall[] = [
    { id: 'n', axis: 'x', outer: R.minZ, inward: 1, lo: R.minX, hi: R.maxX, c: CX, openings: [] },
    { id: 's', axis: 'x', outer: R.maxZ, inward: -1, lo: R.minX, hi: R.maxX, c: CX, openings: [] },
    { id: 'w', axis: 'z', outer: R.minX, inward: 1, lo: R.minZ, hi: R.maxZ, c: CZ, openings: [] },
    { id: 'e', axis: 'z', outer: R.maxX, inward: -1, lo: R.minZ, hi: R.maxZ, c: CZ, openings: [] },
  ];
  for (const w of walls) {
    w.openings.push({ s0: w.c - DOOR_W / 2, s1: w.c + DOOR_W / 2, y0: 0, y1: DOOR_H, door: true });
    if (w.axis === 'x') {
      // north and south: narrow windows beside the door and near the corners; the video walls sit between
      for (const side of [-1, 1]) {
        for (const off of [2.55, 14.75]) {
          const s = w.c + side * off;
          w.openings.push({ s0: s - 0.62, s1: s + 0.62, y0: 1.0, y1: 3.5, door: false });
        }
      }
    } else {
      for (const side of [-1, 1]) {
        for (const off of [3.7, 7.5, 11.3]) {
          const s = w.c + side * off;
          w.openings.push({ s0: s - 1.3, s1: s + 1.3, y0: 1.0, y1: 3.5, door: false });
        }
      }
    }
    w.openings.sort((a, b) => a.s0 - b.s0);
  }
  return walls;
}

type Builder = {
  batch: Batcher;
  col: Collision;
  m: Mats;
  decals: Group;
};

/** Box in wall coordinates: s along the wall, y up, d depth from the outside face (negative = outside). */
function wallBox(b: Builder, w: Wall, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number, mat: Material, mode: 'cast' | 'receive' | 'none'): void {
  if (s1 - s0 < 0.01 || y1 - y0 < 0.005 || d1 - d0 < 0.001) return;
  const s = (s0 + s1) / 2;
  const d = w.outer + (w.inward * (d0 + d1)) / 2;
  const y = (y0 + y1) / 2;
  if (w.axis === 'x') b.batch.box(mat, s, y, d, s1 - s0, y1 - y0, d1 - d0, mode);
  else b.batch.box(mat, d, y, s, d1 - d0, y1 - y0, s1 - s0, mode);
}

/** World position of a point on a wall at depth d and height y. */
function wallPoint(w: Wall, s: number, d: number): { x: number; z: number } {
  const pos = w.outer + w.inward * d;
  return w.axis === 'x' ? { x: s, z: pos } : { x: pos, z: s };
}

/** Outward normal of the exterior face. */
function outNormal(w: Wall): { nx: number; nz: number } {
  return w.axis === 'x' ? { nx: 0, nz: -w.inward } : { nx: -w.inward, nz: 0 };
}

function decal(b: Builder, mat: Material, wd: number, ht: number, w: Wall, s: number, y: number, d: number, inside: boolean): void {
  const p = wallPoint(w, s, d);
  const n = outNormal(w);
  const k = inside ? -1 : 1;
  const mesh = new Mesh(new PlaneGeometry(wd, ht), mat);
  mesh.position.set(p.x, y, p.z);
  mesh.rotation.y = Math.atan2(n.nx * k, n.nz * k);
  b.decals.add(mesh);
}

function buildWall(b: Builder, w: Wall, doorSign: CanvasTexture, exitMat: Material): void {
  const { m } = b;
  const segs: Array<{ s0: number; s1: number; open: Opening | null }> = [];
  let cursor = w.lo;
  for (const o of w.openings) {
    if (o.s0 > cursor) segs.push({ s0: cursor, s1: o.s0, open: null });
    segs.push({ s0: o.s0, s1: o.s1, open: o });
    cursor = o.s1;
  }
  if (cursor < w.hi) segs.push({ s0: cursor, s1: w.hi, open: null });

  for (const seg of segs) {
    const pieces: Array<[number, number]> = !seg.open ? [[0, H]] : [[0, seg.open.y0], [seg.open.y1, H]];
    for (const [y0, y1] of pieces) {
      wallBox(b, w, seg.s0, seg.s1, y0, y1, 0.0, 0.05, m.cladding, 'receive');
      wallBox(b, w, seg.s0, seg.s1, y0, y1, 0.05, T - 0.03, m.core, 'cast');
      wallBox(b, w, seg.s0, seg.s1, y0, Math.min(y1, 2.6), T - 0.03, T, m.lambris, 'receive');
      wallBox(b, w, seg.s0, seg.s1, Math.max(y0, 2.6), y1, T - 0.03, T, m.intWall, 'receive');
    }
    // collision: full wall, except a lintel over the doors
    const lo = Math.min(seg.s0, seg.s1);
    const hi = Math.max(seg.s0, seg.s1);
    const bx = (s0: number, s1: number, y0: number, y1: number) => {
      const a = wallPoint(w, s0, 0);
      const c = wallPoint(w, s1, T);
      const x0 = Math.min(a.x, c.x);
      const x1 = Math.max(a.x, c.x);
      const z0 = Math.min(a.z, c.z);
      const z1 = Math.max(a.z, c.z);
      b.col.addBox(x0, x1, y0, y1, z0, z1);
    };
    if (seg.open?.door) bx(lo, hi, DOOR_H, H);
    else bx(lo, hi, 0, H);
  }

  // outside: plinth and navy band, interior: skirting and dado
  for (const seg of segs) {
    if (seg.open?.door) {
      wallBox(b, w, seg.s0, seg.s1, 3.55, 4.35, -0.03, 0, mats.navy, 'none');
      continue;
    }
    wallBox(b, w, seg.s0, seg.s1, 0, 0.45, -0.05, 0.0, mats.concreteDark, 'receive');
    wallBox(b, w, seg.s0, seg.s1, 3.55, 4.35, -0.03, 0, mats.navy, 'none');
    wallBox(b, w, seg.s0, seg.s1, FLOOR_Y, 0.34, T, T + 0.02, m.base, 'none');
  }
  wallBox(b, w, w.lo, w.hi, H - 0.12, H, T, T + 0.04, m.sill, 'none');

  // windows: frame, mullion, glass, sills
  for (const o of w.openings) {
    if (o.door) continue;
    const mid = (o.s0 + o.s1) / 2;
    const wd = o.s1 - o.s0;
    const f = 0.07;
    wallBox(b, w, o.s0, o.s1, o.y0, o.y0 + f, 0.14, 0.3, m.frame, 'none');
    wallBox(b, w, o.s0, o.s1, o.y1 - f, o.y1, 0.14, 0.3, m.frame, 'none');
    wallBox(b, w, o.s0, o.s0 + f, o.y0, o.y1, 0.14, 0.3, m.frame, 'none');
    wallBox(b, w, o.s1 - f, o.s1, o.y0, o.y1, 0.14, 0.3, m.frame, 'none');
    if (wd > 2) {
      wallBox(b, w, mid - 0.03, mid + 0.03, o.y0, o.y1, 0.14, 0.3, m.frame, 'none');
    }
    wallBox(b, w, o.s0 + f, o.s1 - f, o.y0 + f, o.y1 - f, 0.2, 0.22, m.glass, 'none');
    wallBox(b, w, o.s0 - 0.05, o.s1 + 0.05, o.y0 - 0.04, o.y0, T, T + 0.12, m.sill, 'none');
    wallBox(b, w, o.s0 - 0.04, o.s1 + 0.04, o.y0 - 0.05, o.y0, -0.07, 0.05, mats.steelDark, 'none');
  }

  // door: aluminium frame, transom, mat, threshold, canopy, lamps, sign
  const door = w.openings.find((o) => o.door);
  if (door) {
    const s0 = door.s0;
    const s1 = door.s1;
    wallBox(b, w, s0 - 0.12, s0, 0, DOOR_H + 0.1, 0.03, T, m.frame, 'none');
    wallBox(b, w, s1, s1 + 0.12, 0, DOOR_H + 0.1, 0.03, T, m.frame, 'none');
    wallBox(b, w, s0 - 0.12, s1 + 0.12, DOOR_H, DOOR_H + 0.12, 0.03, T, m.frame, 'none');
    wallBox(b, w, s0 + 0.2, s1 - 0.2, 0.0, 0.18, -1.0, -0.02, mats.lineYellow, 'none');
    wallBox(b, w, s0 + 0.1, s1 - 0.1, FLOOR_Y, FLOOR_Y + 0.012, -0.9, -0.1, m.rubber, 'none');
    wallBox(b, w, s0 + 0.1, s1 - 0.1, FLOOR_Y, FLOOR_Y + 0.012, T + 0.1, T + 1.1, m.rubber, 'none');
    wallBox(b, w, s0 - 0.5, s1 + 0.5, 3.28, 3.4, -1.6, 0.0, m.canopy, 'cast');
    wallBox(b, w, s0 - 0.5, s1 + 0.5, 3.4, 3.46, -1.6, -1.52, m.frame, 'none');
    for (const sd of [s0 - 0.42, s1 + 0.42]) {
      wallBox(b, w, sd - 0.03, sd + 0.03, 0, 3.28, -1.5, -1.44, m.frame, 'none');
    }
    for (const sd of [s0 - 0.62, s1 + 0.62]) {
      wallBox(b, w, sd - 0.1, sd + 0.1, 2.0, 2.16, -0.09, 0.0, m.frame, 'none');
      const lampPos = wallPoint(w, sd, -0.14);
      const lampBox = new Mesh(new BoxGeometry(0.16, 0.22, 0.1), m.lamp);
      lampBox.position.set(lampPos.x, 2.3, lampPos.z);
      if (w.axis === 'z') lampBox.rotation.y = Math.PI / 2;
      b.decals.add(lampBox);
    }
    const reader = wallPoint(w, s1 + 0.38, -0.05);
    const readerBox = new Mesh(new BoxGeometry(0.16, 0.26, 0.05), m.frame);
    readerBox.position.set(reader.x, 1.25, reader.z);
    if (w.axis === 'z') readerBox.rotation.y = Math.PI / 2;
    b.decals.add(readerBox);
    decal(b, new MeshBasicMaterial({ map: doorSign }), 3.3, 0.66, w, w.c, 3.95, -0.045, false);
    decal(b, exitMat, 0.9, 0.3, w, w.c, 3.55, T + 0.06, true);
  }
}

function buildShell(b: Builder): void {
  const { m } = b;
  const w = R.maxX - R.minX;
  const d = R.maxZ - R.minZ;
  // interior slab + epoxy floor
  b.batch.box(mats.concreteDark, CX, FLOOR_Y / 2 - 0.01, CZ, w - 0.1, FLOOR_Y - 0.02, d - 0.1, 'none');
  b.batch.box(m.floor, CX, FLOOR_Y - 0.01, CZ, w - 2 * T, 0.02, d - 2 * T, 'receive');
  b.col.addFloor(R.minX + T, R.maxX - T, R.minZ + T, R.maxZ - T, FLOOR_Y);
  // ceiling and roof
  b.batch.box(m.ceiling, CX, CEIL + 0.025, CZ, w - 2 * T, 0.05, d - 2 * T, 'receive');
  b.col.addBox(R.minX, R.maxX, CEIL, H + 0.2, R.minZ, R.maxZ);
  b.batch.box(mats.steelDark, CX, H + 0.1, CZ, w + 0.2, 0.2, d + 0.2, 'cast');
  for (const sx of [-1, 1]) b.batch.box(mats.whitePaint, CX + sx * (w / 2 + 0.05), H + 0.45, CZ, 0.16, 0.5, d + 0.3, 'receive');
  for (const sz of [-1, 1]) b.batch.box(mats.whitePaint, CX, H + 0.45, CZ + sz * (d / 2 + 0.05), w + 0.3, 0.5, 0.16, 'receive');
  b.col.addFloor(R.minX, R.maxX, R.minZ, R.maxZ, H + 0.2);
  // roof gear
  b.batch.box(mats.stainless, CX - 7, H + 0.8, CZ - 4, 3.2, 1.2, 1.8, 'cast');
  b.batch.box(mats.stainless, CX + 6, H + 0.7, CZ + 5, 2.6, 1.0, 1.6, 'cast');
  b.batch.cyl(mats.steelDark, CX + 9, H + 0.8, CZ - 6, 0.3, 1.2, 8, 'none');
  b.batch.cyl(mats.steelDark, CX - 3, H + 0.7, CZ + 8, 0.25, 1.0, 8, 'none');
  for (const x of [-6, 0, 6]) b.batch.box(mats.steel, CX + x, H + 0.55, CZ, 0.6, 0.7, 0.6, 'none');
}

const obj = new Object3D();
function mat4(x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1): Matrix4 {
  obj.position.set(x, y, z);
  obj.rotation.set(0, yaw, 0);
  obj.scale.set(sx, sy, sz);
  obj.updateMatrix();
  return obj.matrix.clone();
}
function child(parent: Matrix4, local: Matrix4): Matrix4 {
  return new Matrix4().multiplyMatrices(parent, local);
}

function instanced(geo: BufferGeometry, mat: Material, list: Matrix4[], shadow: boolean): InstancedMesh {
  const mesh = new InstancedMesh(geo, mat, list.length);
  list.forEach((entry, i) => mesh.setMatrixAt(i, entry));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

type Quad = { sx: -1 | 1; sz: -1 | 1; name: string; kinds: number[]; operators: number[] };
const QUADS: Quad[] = [
  { sx: -1, sz: -1, name: 'DISTILLATION 55 A', kinds: [0, 3, 1], operators: [4] },
  { sx: 1, sz: -1, name: 'SYNTHÈSE 55 B', kinds: [1, 0, 2], operators: [1] },
  { sx: -1, sz: 1, name: 'UNITÉ MIXTE 53', kinds: [3, 2, 0], operators: [2, 5] },
  { sx: 1, sz: 1, name: 'UTILITÉS · CHAUFFERIE', kinds: [2, 1, 3], operators: [3] },
];

function placard(name: string): CanvasTexture {
  return canvasTex(512, 64, (ctx) => {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(0, 0, 10, 64);
    ctx.fillRect(0, 58, 512, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 28, 31);
  });
}

function doorSignTexture(label: string): CanvasTexture {
  return canvasTex(512, 102, (ctx) => {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 512, 102);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(0, 0, 512, 8);
    ctx.fillRect(0, 94, 512, 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`LEC  ·  ENTRÉE ${label}`, 256, 54);
  });
}

function exitTexture(): CanvasTexture {
  return canvasTex(256, 80, (ctx) => {
    ctx.fillStyle = '#0a7a3c';
    ctx.fillRect(0, 0, 256, 80);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 46px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SORTIE', 150, 42);
    ctx.beginPath();
    ctx.arc(52, 22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(46, 32, 12, 26);
    ctx.fillRect(30, 40, 44, 6);
  });
}

export type ControlRoom = {
  object: Group;
  update: (dt: number) => void;
  /** Player position, to fade lights and pause screens when far. */
  simulate: (px: number, pz: number) => void;
  /** Places the little scenes hang on (world coordinates). */
  spots: {
    coffee: { x: number; z: number };
    sleeper: { x: number; z: number };
    operators: Array<{ x: number; z: number }>;
  };
};

export function createControlRoom(batch: Batcher, col: Collision): ControlRoom {
  const tier = detectTier();
  const m = buildMaterials();
  const object = new Group();
  const decals = new Group();
  const b: Builder = { batch, col, m, decals };
  const walls = makeWalls();
  const exitMat = new MeshBasicMaterial({ map: exitTexture() });
  for (const w of walls) buildWall(b, w, doorSignTexture(SDC_DOORS[w.id].label), exitMat);
  buildShell(b);
  object.add(decals);

  // ----- floor details: carpets and safety lines
  const quadPoint = (q: Quad, lateral: number, depth: number) => ({
    x: CX + q.sx * lateral,
    z: CZ + q.sz * (HZ - depth),
  });
  for (const q of QUADS) {
    const a = quadPoint(q, 2.9, 1.5);
    const c = quadPoint(q, 13.8, 10.6);
    batch.box(m.carpet, (a.x + c.x) / 2, FLOOR_Y + 0.005, (a.z + c.z) / 2, Math.abs(c.x - a.x), 0.012, Math.abs(c.z - a.z), 'receive');
    batch.box(mats.lineYellow, CX + q.sx * 1.8, FLOOR_Y + 0.008, CZ + q.sz * ((1.8 + HZ - 0.1) / 2), 0.08, 0.008, HZ - 1.9, 'none');
    batch.box(mats.lineYellow, CX + q.sx * ((1.8 + HX - 0.1) / 2), FLOOR_Y + 0.008, CZ + q.sz * 1.8, HX - 1.9, 0.008, 0.08, 'none');
  }

  // ----- video walls
  const screens = createScreens();
  const screenGeo = new PlaneGeometry(1, 1);
  const screenLists: Matrix4[][] = screens.textures.map(() => []);
  for (const q of QUADS) {
    const faceZ = CZ + q.sz * HZ;
    const yaw = q.sz < 0 ? 0 : Math.PI;
    const widths = [3.0, 3.0, 3.0];
    widths.forEach((wdt, i) => {
      const lateral = 5.2 + i * 3.2;
      const x = CX + q.sx * lateral;
      const z = faceZ - q.sz * 0.585;
      screenLists[q.kinds[i]].push(mat4(x, 2.1, z, yaw, wdt, 1.7, 1));
      batch.box(m.bezel, x, 2.1, faceZ - q.sz * 0.5, 3.16, 1.86, 0.14, 'none');
      batch.box(mats.lineYellow, x, 1.1, faceZ - q.sz * 0.5, 3.0, 0.03, 0.15, 'none');
    });
    batch.box(m.bezel, CX + q.sx * 8.4, 0.85, faceZ - q.sz * 0.35, 10.0, 0.7, 0.3, 'none');
    batch.box(m.bezel, CX + q.sx * 8.4, 3.05, faceZ - q.sz * 0.3, 10.0, 0.14, 0.24, 'none');
    const sign = new Mesh(new PlaneGeometry(5.0, 0.62), new MeshBasicMaterial({ map: placard(q.name) }));
    sign.position.set(CX + q.sx * 8.4, 3.55, faceZ - q.sz * 0.2);
    sign.rotation.y = yaw;
    object.add(sign);
  }

  // ----- operating islands: curved white tables, screens on both sides, swivel chairs
  const chairGeo = chairGeometries();
  const items = deskItemGeometries();
  const monitor = monitorGeometry();
  const chairList: Matrix4[] = [];
  const chairTint: Color[] = [];
  const itemList: Matrix4[] = [];
  const monitorList: Matrix4[] = [];
  const binderList: Matrix4[] = [];
  const binderTint: Color[] = [];
  const seats: Array<{ x: number; z: number; yaw: number; quad: number; inner: boolean }> = [];
  let seed = 3;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const binderColors = [new Color(0x1f4fbe), new Color(0x2c9a52), new Color(0xe36f14), new Color(0xd9d9d4)];
  const chairColors = [new Color(0x17191d), new Color(0x1b2a4e), new Color(0x20262e)];
  const TOP_Y = FLOOR_Y + 0.74;

  /** One workstation: three screens in a small arc, keyboard, binders, and a chair behind. */
  const station = (ox: number, oz: number, yaw: number, quad: number, qi: number, inner: boolean) => {
    const frame = mat4(ox, FLOOR_Y, oz, yaw);
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    itemList.push(frame);
    const monitors: Array<[number, number, number]> = [
      [-0.62, 0.08, Math.PI - 0.3],
      [0, 0.16, Math.PI],
      [0.62, 0.08, Math.PI + 0.3],
    ];
    monitors.forEach(([mx, mz, my], mi) => {
      const local = mat4(mx, 1.135, mz, my);
      monitorList.push(child(frame, local));
      const kind = (QUADS[qi].kinds[mi] + quad + (inner ? 0 : 2)) % 4;
      screenLists[kind].push(child(frame, child(local, mat4(0, 0, 0.0165, 0, 0.55, 0.31, 1))));
    });
    for (let k = 0; k < 2; k++) {
      const bx = (k === 0 ? -1 : 1) * (0.88 + rnd() * 0.1);
      binderList.push(child(frame, mat4(bx, 0.79 - 0.02 + (k ? 0.03 : 0), 0.0 - 0.05, (rnd() - 0.5) * 0.4)));
      binderTint.push(binderColors[Math.floor(rnd() * binderColors.length)]);
      if (k === 0) {
        binderList.push(child(frame, mat4(bx + 0.02, 0.83, -0.08, 0.3)));
        binderTint.push(binderColors[Math.floor(rnd() * binderColors.length)]);
      }
    }
    const chairYaw = yaw + (rnd() - 0.5) * 0.5;
    const cx = ox - fx * 0.95;
    const cz = oz - fz * 0.95;
    chairList.push(mat4(cx, FLOOR_Y, cz, chairYaw));
    chairTint.push(chairColors[Math.floor(rnd() * chairColors.length)]);
    col.addCyl(cx, cz, 0.3, 0, 1.2);
    seats.push({ x: cx, z: cz, yaw: chairYaw, quad: qi, inner });
  };

  /** Curved table: ring segment of the given radius, centred on `centre`, spanning ±half around direction angle 0. */
  const arcTable = (cxw: number, czw: number, sz: number, radius: number, half: number) => {
    const step = (7 * Math.PI) / 180;
    const n = Math.ceil((half * 2) / step);
    const w = 0.9;
    for (let i = 0; i < n; i++) {
      const th = -half + ((i + 0.5) * (half * 2)) / n;
      const x = cxw + radius * Math.sin(th);
      const z = czw + sz * radius * Math.cos(th);
      const ry = sz * th;
      const seg = (half * 2 * radius) / n + 0.06;
      batch.box(m.deskTop, x, TOP_Y, z, seg, 0.045, w, 'receive', ry);
      batch.box(m.deskBody, x, FLOOR_Y + 0.38, z, seg, 0.7, w * 0.62, 'none', ry);
      const ex = Math.sin(th) * (w / 2 - 0.01);
      const ez = sz * Math.cos(th) * (w / 2 - 0.01);
      batch.box(m.trim, x + ex, TOP_Y - 0.005, z + ez, seg, 0.05, 0.025, 'none', ry);
      batch.box(m.trim, x - ex, TOP_Y - 0.005, z - ez, seg, 0.05, 0.025, 'none', ry);
      if (i % 2 === 0) col.addCyl(x, z, 0.62, 0, 1.4);
    }
  };

  QUADS.forEach((q, qi) => {
    // island centre: toward the aisle crossing; the video wall is at direction angle 0
    const ox = CX + q.sx * 8.4;
    const oz = CZ + q.sz * (HZ - 11.6);
    const dirAt = (th: number) => ({ dx: Math.sin(th), dz: q.sz * Math.cos(th) });
    const yawOut = (th: number) => Math.atan2(Math.sin(th), q.sz * Math.cos(th));
    const yawIn = (th: number) => Math.atan2(-Math.sin(th), -q.sz * Math.cos(th));
    // main island: screens and operators on both sides of the table
    const R1 = 3.4;
    arcTable(ox, oz, q.sz, R1, 1.15);
    for (const deg of [-46, 0, 46]) {
      const th = (deg * Math.PI) / 180;
      const d = dirAt(th);
      station(ox + d.dx * (R1 - 0.12), oz + d.dz * (R1 - 0.12), yawOut(th), qi, qi, true);
      station(ox + d.dx * (R1 + 0.12), oz + d.dz * (R1 + 0.12), yawIn(th), qi + 1, qi, false);
    }
    // outer arc near the video wall, operators on the inner side
    const R2 = 7.0;
    arcTable(ox, oz, q.sz, R2, 0.98);
    for (const deg of [-42, 0, 42]) {
      const th = (deg * Math.PI) / 180;
      const d = dirAt(th);
      station(ox + d.dx * (R2 - 0.12), oz + d.dz * (R2 - 0.12), yawOut(th), qi + 2, qi, true);
    }
  });

  // ----- supervisor table in the middle, four chairs and four table screens, hanging display
  batch.cyl(m.deskTop, CX, 0.74 + FLOOR_Y, CZ, 1.15, 0.05, 28, 'receive');
  batch.cyl(m.trim, CX, 0.715 + FLOOR_Y, CZ, 1.17, 0.03, 28, 'none');
  batch.cyl(m.deskBody, CX, 0.36 + FLOOR_Y, CZ, 0.12, 0.7, 12, 'none');
  batch.cyl(m.deskBody, CX, 0.03 + FLOOR_Y, CZ, 0.6, 0.06, 20, 'none');
  col.addCyl(CX, CZ, 1.7, 0, 1.3);
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const cs = Math.cos(ang);
    const sn = Math.sin(ang);
    chairList.push(mat4(CX + cs * 1.55, FLOOR_Y, CZ + sn * 1.55, Math.atan2(-cs, -sn)));
    chairTint.push(chairColors[k % 3]);
    const local = mat4(CX + cs * 0.62, 0.74 + FLOOR_Y + 0.045 + 0.375 + 0.02, CZ + sn * 0.62, Math.atan2(cs, sn) + Math.PI);
    monitorList.push(local);
    screenLists[(k + 1) % 4].push(child(local, mat4(0, 0, 0.0165, 0, 0.55, 0.31, 1)));
  }
  batch.box(m.bezel, CX, CEIL - 0.04, CZ, 1.6, 0.08, 1.6, 'none');
  batch.box(m.bezel, CX, 3.2, CZ, 1.5, 0.08, 1.5, 'none');
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    batch.cyl(m.metal, CX + dx, (CEIL + 3.2) / 2, CZ + dz, 0.015, CEIL - 3.2, 6, 'none');
  }
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2;
    const cs = Math.cos(ang);
    const sn = Math.sin(ang);
    const yaw = Math.atan2(cs, sn);
    batch.box(m.bezel, CX + cs * 0.76, 3.62, CZ + sn * 0.76, k % 2 === 0 ? 0.1 : 1.62, 0.96, k % 2 === 0 ? 1.62 : 0.1, 'none');
    screenLists[(k + 2) % 4].push(mat4(CX + cs * 0.83, 3.62, CZ + sn * 0.83, yaw, 1.4, 0.8, 1));
  }

  // ----- round white columns, credenzas along the side walls, printers and plants
  const plantG = plantGeometries();
  const plantList: Matrix4[] = [];
  const coffee = { x: 0, z: 0 };
  for (const q of QUADS) {
    for (const [lat, depth] of [[3.4, 12.3], [HX - 1.6, 12.3]]) {
      const c = quadPoint(q, lat, depth);
      batch.cyl(mats.whitePaint, c.x, CEIL / 2 + FLOOR_Y / 2, c.z, 0.38, CEIL - FLOOR_Y, 24, 'cast');
      batch.cyl(m.base, c.x, FLOOR_Y + 0.1, c.z, 0.41, 0.2, 24, 'none');
      batch.cyl(m.metal, c.x, CEIL - 0.1, c.z, 0.41, 0.04, 24, 'none');
      col.addCyl(c.x, c.z, 0.42, 0, CEIL);
    }
    const p = quadPoint(q, HX - 0.3, 4.4);
    const length = 3.6;
    batch.box(m.credenza, p.x, 0.45 + FLOOR_Y, p.z, 0.55, 0.9, length, 'receive');
    batch.box(m.deskTop, p.x, 0.92 + FLOOR_Y, p.z, 0.6, 0.04, length + 0.04, 'receive');
    batch.box(m.plastic, p.x - q.sx * 0.02, 1.08 + FLOOR_Y, p.z - 0.8, 0.4, 0.26, 0.5, 'none');
    batch.box(m.paper, p.x - q.sx * 0.02, 1.22 + FLOOR_Y, p.z - 0.8, 0.3, 0.03, 0.34, 'none');
    col.addBox(p.x - 0.3, p.x + 0.3, 0, 1.2, p.z - length / 2, p.z + length / 2);
    if (q === QUADS[0]) {
      // coffee machine at the far end of the credenza
      const cz = p.z + 1.3;
      const cx = p.x - q.sx * 0.02;
      batch.box(m.metal, cx, 0.94 + FLOOR_Y + 0.27, cz, 0.36, 0.54, 0.34, 'cast');
      batch.box(m.base, cx, 0.94 + FLOOR_Y + 0.54, cz, 0.38, 0.04, 0.36, 'none');
      batch.box(m.lamp, cx - q.sx * 0.185, 0.94 + FLOOR_Y + 0.4, cz, 0.01, 0.12, 0.2, 'none');
      batch.box(m.paper, cx, 0.94 + FLOOR_Y + 0.07, cz - q.sx * 0 , 0.2, 0.1, 0.2, 'none');
      coffee.x = cx;
      coffee.z = cz;
    }
    for (const [lat, depth] of [[6.2, 12.7], [10.8, 12.7]]) {
      const c = quadPoint(q, lat, depth);
      plantList.push(mat4(c.x, FLOOR_Y, c.z, rnd() * 6));
      col.addCyl(c.x, c.z, 0.34, 0, 1.4);
    }
  }

  // ----- ceiling light panels and sprinklers
  const lightGeo = new BoxGeometry(0.6, 0.04, 0.6);
  const lightList: Matrix4[] = [];
  for (let ix = -6; ix <= 6; ix++) {
    for (let iz = -5; iz <= 5; iz++) {
      lightList.push(mat4(CX + ix * 2.4, CEIL - 0.02, CZ + iz * 2.4));
    }
  }
  object.add(instanced(lightGeo, m.light, lightList, false));
  const ventGeo = new BoxGeometry(0.6, 0.03, 0.6);
  const ventList: Matrix4[] = [];
  for (let ix = -5; ix <= 5; ix++) {
    for (let iz = -4; iz <= 4; iz++) {
      if ((ix + iz) % 2 === 0) ventList.push(mat4(CX + ix * 2.4 + 1.2, CEIL - 0.015, CZ + iz * 2.4 + 1.2));
    }
  }
  object.add(instanced(ventGeo, m.frame, ventList, false));

  // ----- instanced furniture
  object.add(instanced(items.dark, m.plastic, itemList, false));
  object.add(instanced(items.light, m.paper, itemList, false));
  object.add(instanced(monitor.body, m.bezel, monitorList, false));
  const fabric = instanced(chairGeo.fabric, m.fabric, chairList, tier === 'ultra');
  chairTint.forEach((c, i) => fabric.setColorAt(i, c));
  object.add(fabric);
  const binders = instanced(new BoxGeometry(0.24, 0.045, 0.32), m.binder, binderList, false);
  binderTint.forEach((c, i) => binders.setColorAt(i, c));
  object.add(binders);
  object.add(instanced(chairGeo.plastic, m.plastic, chairList, false));
  object.add(instanced(chairGeo.metal, m.metal, chairList, false));
  object.add(instanced(plantG.pot, m.pot, plantList, false));
  object.add(instanced(plantG.leaves, m.leaves, plantList, false));
  screens.textures.forEach((texture, i) => {
    const mat = new MeshBasicMaterial({ map: texture, color: new Color(1.18, 1.18, 1.18), side: DoubleSide });
    object.add(instanced(screenGeo, mat, screenLists[i], false));
  });

  // ----- operators sitting at a few consoles
  const skins = [0xf0c7a0, 0xc68642, 0x8d5524].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.6 }));
  const uniform = new MeshStandardMaterial({ color: 0x1f4fbe, roughness: 0.72 });
  let sleeper: Character | null = null;
  const people: Character[] = [];
  const spots: ControlRoom['spots'] = { coffee, sleeper: { x: 0, z: 0 }, operators: [] };
  const picks: Array<[number, number]> = [[0, 4], [1, 1], [2, 8], [3, 5], [2, 2]];
  picks.forEach(([qi, idx], i) => {
    const seat = seats.filter((s) => s.quad === qi)[idx];
    if (!seat) return;
    const person = createCharacter({
      simple: true,
      gear: false,
      pose: 'sit',
      scale: 0.96 + (i % 3) * 0.03,
      skin: skins[i % 3],
      cloth: uniform,
      hair: new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.8 }),
      shoes: new MeshStandardMaterial({ color: 0x241c18, roughness: 0.7 }),
    });
    const fx = Math.sin(seat.yaw);
    const fz = Math.cos(seat.yaw);
    person.root.position.set(seat.x + fx * 0.05, FLOOR_Y + 0.02, seat.z + fz * 0.05);
    person.setYaw(seat.yaw);
    person.root.traverse((c) => {
      const mesh = c as Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
    object.add(person.root);
    people.push(person);
    spots.operators.push({ x: person.root.position.x, z: person.root.position.z });
    if (i === 3) {
      // this one fell asleep at the console: head and back slumped, never re-animated
      spots.sleeper = { x: person.root.position.x, z: person.root.position.z };
      const head = person.root.getObjectByName('Head');
      const spine = person.root.getObjectByName('Spine');
      if (head) head.rotation.x += 0.75;
      if (spine) spine.rotation.x += 0.28;
      sleeper = person;
    }
  });

  // ----- interior light, faded with distance so unlit fragments stay cheap
  const lights: Array<{ light: PointLight; base: number }> = [];
  const lightSpots: Array<[number, number, number]> =
    tier === 'ultra'
      ? [[-8, -7.5, 9], [8, -7.5, 9], [-8, 7.5, 9], [8, 7.5, 9], [0, 0, 8]]
      : tier === 'moyen'
        ? [[0, 0, 22]]
        : [];
  for (const [dx, dz, intensity] of lightSpots) {
    const light = new PointLight(new Color(0xfff0dc), 0, 24, 2);
    light.position.set(CX + dx, 3.5, CZ + dz);
    object.add(light);
    lights.push({ light, base: intensity });
  }

  let presence = 0;
  let time = 0;
  let acc = 0;
  return {
    object,
    spots,
    simulate(px, pz) {
      const dx = Math.max(R.minX - px, 0, px - R.maxX);
      const dz = Math.max(R.minZ - pz, 0, pz - R.maxZ);
      const dist = Math.hypot(dx, dz);
      presence = Math.max(0, Math.min(1, 1 - dist / 22));
      for (const { light, base } of lights) light.intensity = base * presence;
      object.visible = true;
    },
    update(dt) {
      time += dt;
      if (presence <= 0.02) return;
      acc += dt;
      if (acc > 0.09) {
        acc = 0;
        screens.tick(time);
      }
      for (const person of people) {
        if (person === sleeper) continue;
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
    },
  };
}
