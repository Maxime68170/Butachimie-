import { createXmasTree } from './xmas';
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
  TextureLoader,
} from 'three';
import { Batcher } from './batcher';
import { createCharacter, type Character } from './character';
import { createPhotoSleeper, type PhotoSleeper } from './ronfleur';
import type { VoiceId } from './audio';
import type { Collision } from './collision';
import { detectTier } from './graphics';
import { zones } from './layout';
import { mats } from './materials';
import {
  chairGeometries,
  deskItemGeometries,
  monitorGeometry,
} from './sdcfurniture';
import { createScreens } from './sdcscreens';

/**
 * LEC 514 (internally "sdc" in layout.ts), the plant control room, rebuilt from
 * the detailed plan "L.E.C. 3IR" (plans/lec-plan.png). North at the top:
 * - a row of four chiefs' offices along the north wall, entrance lobbies in
 *   the two north corners, a corridor below the offices;
 * - the control hall, split in two mirrored halves by a glazed partition with
 *   swing doors. Each half: two curved screen walls (one arc at the top, a
 *   larger one at the bottom) and, in the middle, the operators' table where
 *   the NPCs sit facing the screens;
 * - a triangular glazed airlock in the middle of the south wall.
 * Four usable entrances: north (north-west lobby), west and east (corridor
 * ends), south (airlock). Plan pixels are mapped to metres with
 * lx = (px - 8) * 33 / 382 and lz = (py - 8) * 30.6 / 327.
 */

const R = zones.sdc;
const CX = (R.minX + R.maxX) / 2;
const CZ = (R.minZ + R.maxZ) / 2;
const T = 0.42;
const H = 6.1;
const CEIL = 5.2;
const FLOOR_Y = 0.2;
const DOOR_H = 3.0;
const HX = (R.maxX - R.minX) / 2 - T;
const HZ = (R.maxZ - R.minZ) / 2 - T;
/** Building size and plan helpers (metres from the north-west outer corner). */
const W = R.maxX - R.minX;
const D = R.maxZ - R.minZ;
const LX = (x: number) => R.minX + x;
const LZ = (z: number) => R.minZ + z;
const MID = W / 2;
/** South face of the offices, corridor/hall wall, end of the central partition. */
const OFF_Z = 7.6;
const HALL_Z = 11.3;
const PART_END = 24.8;
const OFF_X = [4.5, 10.4, MID, W - 10.4, W - 4.5];

export type DoorId = 'n' | 's' | 'e' | 'w';

const DOOR_SPEC: Record<DoorId, { s: number; w: number }> = {
  n: { s: LX(2.45), w: 2.3 },
  s: { s: CX, w: 3.0 },
  w: { s: LZ(8.9), w: 2.6 },
  e: { s: LZ(8.9), w: 2.6 },
};

/** Footprint of the building. `door*` kept for the HUD code: the west door span. */
export const ROOM = {
  minX: R.minX,
  maxX: R.maxX,
  minZ: R.minZ,
  maxZ: R.maxZ,
  doorZ0: DOOR_SPEC.w.s - DOOR_SPEC.w.w / 2,
  doorZ1: DOOR_SPEC.w.s + DOOR_SPEC.w.w / 2,
};

/** Door centres on the outside face, plus the direction to walk to go in. */
export const SDC_DOORS: Record<DoorId, { x: number; z: number; inX: number; inZ: number; label: string }> = {
  n: { x: DOOR_SPEC.n.s, z: R.minZ, inX: 0, inZ: 1, label: 'NORD' },
  s: { x: DOOR_SPEC.s.s, z: R.maxZ, inX: 0, inZ: -1, label: 'SUD' },
  e: { x: R.maxX, z: DOOR_SPEC.e.s, inX: -1, inZ: 0, label: 'EST' },
  w: { x: R.minX, z: DOOR_SPEC.w.s, inX: 1, inZ: 0, label: 'OUEST' },
};

export const SDC_CENTER = { x: CX, z: CZ };

export function insideControl(x: number, z: number, pad = 0): boolean {
  return x > R.minX + T + pad && x < R.maxX - T - pad && z > R.minZ + T + pad && z < R.maxZ - T - pad;
}

/** Whole LEC footprint, including along the walls and in the doorways. */
export function insideLec(x: number, z: number): boolean {
  return x >= R.minX && x <= R.maxX && z >= R.minZ && z <= R.maxZ;
}

/** Debug captures: `?lecroof=0` leaves the roof and ceiling out for a top view. */
const NO_ROOF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('lecroof') === '0';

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
    { id: 'n', axis: 'x', outer: R.minZ, inward: 1, lo: R.minX, hi: R.maxX, c: DOOR_SPEC.n.s, openings: [] },
    { id: 's', axis: 'x', outer: R.maxZ, inward: -1, lo: R.minX, hi: R.maxX, c: DOOR_SPEC.s.s, openings: [] },
    { id: 'w', axis: 'z', outer: R.minX, inward: 1, lo: R.minZ, hi: R.maxZ, c: DOOR_SPEC.w.s, openings: [] },
    { id: 'e', axis: 'z', outer: R.maxX, inward: -1, lo: R.minZ, hi: R.maxZ, c: DOOR_SPEC.e.s, openings: [] },
  ];
  const win = (w: Wall, s: number, half: number) => w.openings.push({ s0: s - half, s1: s + half, y0: 1.0, y1: 3.4, door: false });
  for (const w of walls) {
    const dw = DOOR_SPEC[w.id].w;
    w.openings.push({ s0: w.c - dw / 2, s1: w.c + dw / 2, y0: 0, y1: DOOR_H, door: true });
    if (w.id === 'n') {
      // one window per chief's office
      for (let i = 0; i < 4; i++) win(w, LX((OFF_X[i] + OFF_X[i + 1]) / 2), 1.2);
    } else if (w.id === 's') {
      // hall windows either side of the airlock
      for (const lx of [2.8, 6.6, 10.4]) {
        win(w, LX(lx), 1.2);
        win(w, LX(W - lx), 1.2);
      }
    } else {
      win(w, LZ(3.6), 1.0);
      for (const lz of [14.4, 17.8, 24.6, 27.9]) win(w, LZ(lz), 1.2);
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
      wallBox(b, w, seg.s0, seg.s1, 4.3, 5.1, -0.03, 0, mats.navy, 'none');
      continue;
    }
    wallBox(b, w, seg.s0, seg.s1, 0, 0.45, -0.05, 0.0, mats.concreteDark, 'receive');
    wallBox(b, w, seg.s0, seg.s1, 4.3, 5.1, -0.03, 0, mats.navy, 'none');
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
    const mid = (s0 + s1) / 2;
    decal(b, new MeshBasicMaterial({ map: doorSign }), 3.3, 0.66, w, mid, 3.95, -0.045, false);
    decal(b, exitMat, 0.9, 0.3, w, mid, 3.55, T + 0.06, true);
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
  if (NO_ROOF) return;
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

function placard(name: string): CanvasTexture {
  return canvasTex(512, 64, (ctx) => {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(0, 0, 10, 64);
    ctx.fillRect(0, 58, 512, 6);
    ctx.fillStyle = '#ffffff';
    let px = 38;
    ctx.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    while (ctx.measureText(name).width > 460 && px > 20) {
      px -= 2;
      ctx.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    }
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
    /** Office occupants: cowboy in AMJ, fabrication still shouts "T'es viré !", plus the standing photo-head clerk. */
    bosses: Array<{ x: number; z: number; turn: (px: number, pz: number) => void; voices: VoiceId[]; r?: number; h?: number }>;
  };
};

type Gap = { a0: number; a1: number; leaf?: 1 | -1 };

/**
 * Interior partition along X (at z = fixed) or along Z (at x = fixed), world coordinates.
 * solid: plaster; glazed: plaster base, glass band, plaster head; glass: floor-to-head glazing.
 * `leaf` draws the door leaf of a gap, open at 90° toward +normal (1) or -normal (-1).
 */
function partition(
  b: Builder,
  axis: 'x' | 'z',
  fixed: number,
  from: number,
  to: number,
  gaps: Gap[],
  style: 'solid' | 'glazed' | 'glass',
  leafMat: Material,
  thick = 0.14,
): void {
  const { batch, col, m } = b;
  const box = (s0: number, s1: number, y0: number, y1: number, mat: Material, t = thick, mode: 'cast' | 'receive' | 'none' = 'receive', off = 0) => {
    const len = s1 - s0;
    if (len < 0.01 || y1 - y0 < 0.005) return;
    const s = (s0 + s1) / 2;
    if (axis === 'x') batch.box(mat, s, (y0 + y1) / 2, fixed + off, len, y1 - y0, t, mode);
    else batch.box(mat, fixed + off, (y0 + y1) / 2, s, t, y1 - y0, len, mode);
  };
  const solidCol = (s0: number, s1: number, y0 = 0, y1 = CEIL) => {
    if (axis === 'x') col.addBox(s0, s1, y0, y1, fixed - thick / 2, fixed + thick / 2);
    else col.addBox(fixed - thick / 2, fixed + thick / 2, y0, y1, s0, s1);
  };
  const sorted = [...gaps].sort((p, q) => p.a0 - q.a0);
  const segs: Array<[number, number]> = [];
  let cur = from;
  for (const g of sorted) {
    if (g.a0 > cur) segs.push([cur, g.a0]);
    cur = g.a1;
  }
  if (cur < to) segs.push([cur, to]);
  const head = style === 'glass' ? 2.75 : 2.42;
  for (const [s0, s1] of segs) {
    solidCol(s0, s1);
    if (style === 'solid') {
      box(s0, s1, FLOOR_Y, CEIL, m.intWall, thick, 'cast');
    } else if (style === 'glazed') {
      box(s0, s1, FLOOR_Y, 1.0, m.intWall, thick, 'cast');
      box(s0, s1, 1.0, 1.05, m.frame, thick + 0.02, 'none');
      box(s0, s1, 1.05, 2.45, m.glass, 0.03, 'none');
      box(s0, s1, 2.45, 2.5, m.frame, thick + 0.02, 'none');
      box(s0, s1, 2.5, CEIL, m.intWall, thick, 'receive');
      const n = Math.max(1, Math.round((s1 - s0) / 1.3));
      for (let i = 1; i < n; i++) {
        const p = s0 + ((s1 - s0) * i) / n;
        box(p - 0.03, p + 0.03, 1.05, 2.45, m.frame, thick + 0.02, 'none');
      }
    } else {
      box(s0, s1, FLOOR_Y, FLOOR_Y + 0.1, m.frame, thick + 0.02, 'none');
      box(s0, s1, FLOOR_Y + 0.1, 2.7, m.glass, 0.03, 'none');
      box(s0, s1, 2.7, 2.78, m.frame, thick + 0.02, 'none');
      box(s0, s1, 2.78, CEIL, m.intWall, thick, 'receive');
      const n = Math.max(1, Math.round((s1 - s0) / 1.4));
      for (let i = 0; i <= n; i++) {
        const p = s0 + ((s1 - s0) * i) / n;
        box(p - 0.035, p + 0.035, FLOOR_Y, 2.75, m.frame, thick + 0.03, 'none');
      }
    }
    box(s0, s1, FLOOR_Y, FLOOR_Y + 0.12, m.base, thick + 0.03, 'none');
  }
  for (const g of sorted) {
    box(g.a0, g.a1, head, CEIL, m.intWall, thick, 'receive');
    box(g.a0 - 0.06, g.a0, FLOOR_Y, head, m.frame, thick + 0.05, 'none');
    box(g.a1, g.a1 + 0.06, FLOOR_Y, head, m.frame, thick + 0.05, 'none');
    box(g.a0, g.a1, head - 0.05, head, m.frame, thick + 0.05, 'none');
    if (g.leaf) {
      const lw = g.a1 - g.a0 - 0.08;
      const hinge = g.a0 + 0.06;
      const off = g.leaf * (thick / 2 + lw / 2);
      const lh = head - 0.08 - FLOOR_Y;
      if (axis === 'x') {
        batch.box(leafMat, hinge, FLOOR_Y + lh / 2, fixed + off, 0.045, lh, lw, 'none');
        col.addBox(hinge - 0.05, hinge + 0.05, 0, head, Math.min(fixed, fixed + 2 * off), Math.max(fixed, fixed + 2 * off));
      } else {
        batch.box(leafMat, fixed + off, FLOOR_Y + lh / 2, hinge, lw, lh, 0.045, 'none');
        col.addBox(Math.min(fixed, fixed + 2 * off), Math.max(fixed, fixed + 2 * off), 0, head, hinge - 0.05, hinge + 0.05);
      }
    }
  }
}

/** Glass wall between two points (any angle), with collision posts along it. */
function slantGlass(b: Builder, x0: number, z0: number, x1: number, z1: number): void {
  const { batch, col, m } = b;
  const len = Math.hypot(x1 - x0, z1 - z0);
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  batch.box(m.glass, mx, 1.45, mz, 0.03, 2.5, len, 'none', yaw);
  batch.box(m.frame, mx, FLOOR_Y + 0.05, mz, 0.08, 0.1, len, 'none', yaw);
  batch.box(m.frame, mx, 2.72, mz, 0.08, 0.08, len, 'none', yaw);
  batch.box(m.intWall, mx, (2.76 + CEIL) / 2, mz, 0.14, CEIL - 2.76, len, 'receive', yaw);
  const n = Math.ceil(len / 0.28);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    col.addCyl(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.12, 0, CEIL);
  }
  for (const t of [0, 0.5, 1]) {
    batch.box(m.frame, x0 + (x1 - x0) * t, 1.45, z0 + (z1 - z0) * t, 0.08, 2.6, 0.08, 'none', yaw);
  }
}

function plaqueTexture(lines: string[]): CanvasTexture {
  return canvasTex(512, 128, (ctx) => {
    ctx.fillStyle = '#f4f2ec';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 14, 128);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(14, 0, 6, 128);
    ctx.fillStyle = '#001489';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let px = 46;
    ctx.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    while (ctx.measureText(lines[0]).width > 450 && px > 20) {
      px -= 2;
      ctx.font = `700 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    }
    ctx.fillText(lines[0], 40, lines.length > 1 ? 44 : 64);
    if (lines[1]) {
      ctx.fillStyle = '#3c4652';
      ctx.font = '600 30px Barlow, sans-serif';
      ctx.fillText(lines[1], 40, 94);
    }
  });
}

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

  const wood = new MeshStandardMaterial({ color: 0xb98d5f, roughness: 0.55 });
  const walnut = new MeshStandardMaterial({ color: 0x5e3f2a, roughness: 0.45, metalness: 0.02 });
  const X = LX;
  const Z = LZ;
  const addPlane = (mat: Material, w: number, h: number, x: number, y: number, z: number, yaw: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    object.add(mesh);
  };

  // ----- instanced furniture lists
  const chairGeo = chairGeometries();
  const items = deskItemGeometries();
  const monitor = monitorGeometry();
  const chairList: Matrix4[] = [];
  const chairTint: Color[] = [];
  const itemList: Matrix4[] = [];
  const monitorList: Matrix4[] = [];
  const binderList: Matrix4[] = [];
  const binderTint: Color[] = [];
  const screens = createScreens();
  const screenGeo = new PlaneGeometry(1, 1);
  const screenLists: Matrix4[][] = screens.textures.map(() => []);
  let seed = 3;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const binderColors = [new Color(0x1f4fbe), new Color(0x2c9a52), new Color(0xe36f14), new Color(0xd9d9d4)];
  const chairColors = [new Color(0x17191d), new Color(0x1b2a4e), new Color(0x20262e)];
  const chair = (x: number, z: number, yaw: number, tint = chairColors[Math.floor(rnd() * 3)], solid = true) => {
    chairList.push(mat4(x, FLOOR_Y, z, yaw));
    chairTint.push(tint);
    if (solid) col.addCyl(x, z, 0.28, 0, 1.2);
  };
  /** Monitor whose screen faces a person looking along `yaw`, standing on a desk top at height `top`. */
  const deskMonitor = (x: number, z: number, top: number, yaw: number, kind: number) => {
    const local = mat4(x, top + 0.395, z, yaw + Math.PI);
    monitorList.push(local);
    screenLists[kind % screenLists.length].push(child(local, mat4(0, 0, 0.0165, 0, 0.55, 0.31, 1)));
  };

  // ===== north band: four chiefs' offices, lobbies in the corners, corridor
  const offices = [
    { title: 'CHEF DE QUART HCN', sub: 'Bureau 1', door: [8.75, 9.85], side: 'w' as const },
    { title: 'CHEF DE QUART ADN', sub: 'Bureau 2', door: [10.85, 11.95], side: null },
    { title: 'AMJ', sub: 'Bureau 3', door: [W - 11.95, W - 10.85], side: null },
    { title: 'RESPONSABLE FABRICATION', sub: 'Bureau 4', door: [W - 9.85, W - 8.75], side: 'e' as const },
  ];
  // office front (corridor side): glazed, one door per office, leaves open inside
  partition(
    b, 'x', Z(OFF_Z), X(OFF_X[0]), X(OFF_X[4]),
    offices.map((o) => ({ a0: X(o.door[0]), a1: X(o.door[1]), leaf: -1 as const })),
    'glazed', wood,
  );
  // walls between offices; the two end offices also open on their lobby
  partition(b, 'z', X(OFF_X[0]), Z(T), Z(OFF_Z), [{ a0: Z(5.6), a1: Z(6.6), leaf: 1 }], 'solid', wood);
  partition(b, 'z', X(OFF_X[4]), Z(T), Z(OFF_Z), [{ a0: Z(5.6), a1: Z(6.6), leaf: -1 }], 'solid', wood);
  for (const i of [1, 2, 3]) partition(b, 'z', X(OFF_X[i]), Z(T), Z(OFF_Z), [], 'solid', wood);

  offices.forEach((o, i) => {
    const x0 = OFF_X[i] + 0.07;
    const x1 = OFF_X[i + 1] - 0.07;
    const cx = (x0 + x1) / 2;
    const flip = i < 2 ? 1 : -1;
    // carpet
    batch.box(m.carpet, X(cx), FLOOR_Y + 0.005, Z((T + OFF_Z) / 2), x1 - x0, 0.012, OFF_Z - T - 0.07, 'receive');
    // executive desk with return, chief's chair behind, two visitor chairs
    const dz = 2.75;
    const top = FLOOR_Y + 0.75;
    batch.box(walnut, X(cx), top - 0.02, Z(dz), 2.0, 0.05, 0.9, 'receive');
    batch.box(walnut, X(cx), FLOOR_Y + 0.37, Z(dz + 0.4), 2.0, 0.7, 0.05, 'none');
    for (const sx of [-1, 1]) batch.box(walnut, X(cx + sx * 0.97), FLOOR_Y + 0.37, Z(dz), 0.05, 0.72, 0.88, 'none');
    batch.box(walnut, X(cx - flip * 1.35), top - 0.02, Z(dz - 0.55), 0.7, 0.05, 1.6, 'receive');
    batch.box(walnut, X(cx - flip * 1.35), FLOOR_Y + 0.37, Z(dz - 0.55), 0.6, 0.7, 1.5, 'none');
    col.addBox(X(cx - 1.0), X(cx + 1.0), 0, 0.8, Z(dz - 0.45), Z(dz + 0.45));
    col.addBox(X(cx - flip * 1.35 - 0.35), X(cx - flip * 1.35 + 0.35), 0, 0.8, Z(dz - 1.35), Z(dz + 0.25));
    chair(X(cx), Z(dz - 0.95), 0, chairColors[1]);
    chair(X(cx - 0.55), Z(dz + 1.15), Math.PI + 0.15, chairColors[0]);
    chair(X(cx + 0.55), Z(dz + 1.15), Math.PI - 0.15, chairColors[0]);
    deskMonitor(X(cx - 0.35), Z(dz - 0.05), top, 0, i);
    deskMonitor(X(cx + 0.35), Z(dz - 0.05), top, 0, i + 1);
    itemList.push(mat4(X(cx), FLOOR_Y, Z(dz + 0.1), 0));
    // bookcase full of binders along the side wall, whiteboard and plant opposite
    const sideX = flip > 0 ? x0 + 0.24 : x1 - 0.24;
    batch.box(m.credenza, X(sideX), FLOOR_Y + 1.0, Z(3.4), 0.45, 2.0, 2.6, 'cast');
    col.addBox(X(sideX - 0.25), X(sideX + 0.25), 0, 2.2, Z(2.1), Z(4.7));
    for (let shelf = 0; shelf < 3; shelf++) {
      for (let k = 0; k < 8; k++) {
        const bz = 2.3 + k * 0.28;
        binderList.push(mat4(X(sideX - flip * 0.24), FLOOR_Y + 0.55 + shelf * 0.55, Z(bz), Math.PI / 2, 1, 1, 1).multiply(new Matrix4().makeRotationZ(Math.PI / 2)));
        binderTint.push(binderColors[Math.floor(rnd() * binderColors.length)]);
      }
    }
    const boardX = flip > 0 ? x1 - 0.05 : x0 + 0.05;
    batch.box(m.sill, X(boardX), 1.75, Z(3.2), 0.04, 1.1, 2.0, 'none');
    batch.box(m.frame, X(boardX), 1.75, Z(3.2), 0.05, 1.16, 2.06, 'none');
    // name plaques: above the door on the corridor side and beside it
    const plaque = new MeshBasicMaterial({ map: plaqueTexture([o.title, o.sub]) });
    const doorMid = (o.door[0] + o.door[1]) / 2;
    addPlane(plaque, 1.7, 0.42, X(doorMid), 2.85, Z(OFF_Z + 0.08), 0);
    addPlane(new MeshBasicMaterial({ map: placard(o.title) }), 2.2, 0.28, X(cx), 4.3, Z(T + 0.02), 0);
  });

  // lobbies: lockers against the end offices, fire exit in the north-east corner
  for (const side of [1, -1]) {
    const lx = side > 0 ? OFF_X[0] - 0.27 : OFF_X[4] + 0.27;
    for (let k = 0; k < 5; k++) {
      const lz = 1.1 + k * 0.8;
      batch.box(m.credenza, X(lx), FLOOR_Y + 0.95, Z(lz), 0.45, 1.9, 0.78, 'cast');
      batch.box(m.frame, X(lx - side * 0.23), FLOOR_Y + 1.5, Z(lz + 0.25), 0.01, 0.12, 0.03, 'none');
    }
    col.addBox(X(lx - 0.25), X(lx + 0.25), 0, 2.0, Z(0.7), Z(4.9));
  }
  {
    const fx = X(W - 2.45);
    batch.box(m.frame, fx, 1.25, R.minZ - 0.03, 1.5, 2.5, 0.06, 'none');
    batch.box(mats.red, fx, 1.2, R.minZ - 0.05, 1.3, 2.3, 0.04, 'none');
    batch.box(m.frame, fx, 1.25, Z(T + 0.03), 1.5, 2.5, 0.06, 'none');
    batch.box(mats.whitePaint, fx, 1.2, Z(T + 0.05), 1.3, 2.3, 0.04, 'none');
    batch.box(m.metal, fx, 1.1, Z(T + 0.14), 1.1, 0.06, 0.06, 'none');
    addPlane(exitMat, 0.9, 0.3, fx, 2.65, Z(T + 0.09), 0);
  }

  // corridor: coffee counter and printer counter under the middle offices
  const coffee = { x: 0, z: 0 };
  for (const side of [1, -1]) {
    const cx = side > 0 ? 13.8 : W - 13.8;
    const cz = OFF_Z + 0.42;
    batch.box(m.credenza, X(cx), FLOOR_Y + 0.45, Z(cz), 2.0, 0.9, 0.6, 'receive');
    batch.box(m.deskTop, X(cx), FLOOR_Y + 0.92, Z(cz), 2.04, 0.04, 0.64, 'receive');
    col.addBox(X(cx - 1.0), X(cx + 1.0), 0, 1.2, Z(cz - 0.32), Z(cz + 0.32));
    if (side > 0) {
      const mx = X(cx - 0.5);
      const mz = Z(cz);
      batch.box(m.metal, mx, 1.12 + FLOOR_Y + 0.16, mz, 0.36, 0.54, 0.34, 'cast');
      batch.box(m.base, mx, 1.12 + FLOOR_Y + 0.44, mz, 0.38, 0.04, 0.36, 'none');
      batch.box(m.lamp, mx, 1.12 + FLOOR_Y + 0.3, mz + 0.175, 0.2, 0.12, 0.01, 'none');
      for (let k = 0; k < 4; k++) batch.cyl(m.paper, X(cx + 0.2 + k * 0.14), 1.0 + FLOOR_Y, mz + 0.1, 0.035, 0.09, 8, 'none');
      coffee.x = mx;
      coffee.z = mz + 0.6;
    } else {
      batch.box(m.plastic, X(cx), 1.12 + FLOOR_Y + 0.1, Z(cz), 0.6, 0.36, 0.5, 'cast');
      batch.box(m.paper, X(cx), 1.12 + FLOOR_Y + 0.29, Z(cz), 0.42, 0.03, 0.34, 'none');
    }
  }
  // corridor runner
  batch.box(m.carpet, X(MID), FLOOR_Y + 0.005, Z((OFF_Z + HALL_Z) / 2), W - 2 * T - 1.2, 0.012, 1.4, 'receive');

  // ===== corridor / hall wall (glazed), four openings
  partition(
    b, 'x', Z(HALL_Z), X(T), X(W - T),
    [
      { a0: X(1.0), a1: X(3.0) },
      { a0: X(13.6), a1: X(15.6) },
      { a0: X(W - 15.6), a1: X(W - 13.6) },
      { a0: X(W - 3.0), a1: X(W - 1.0) },
    ],
    'glazed', wood, 0.2,
  );
  // central glazed partition with two swing doors, solid part toward the airlock
  const pz0 = HALL_Z + 0.1;
  partition(b, 'z', X(MID), Z(pz0), Z(20.8), [{ a0: Z(13.4), a1: Z(15.2) }, { a0: Z(17.6), a1: Z(19.4) }], 'glass', wood, 0.12);
  // swing door leaves, ajar
  for (const [z0, z1] of [[13.4, 15.2], [17.6, 19.4]] as const) {
    const leaf = (z1 - z0) / 2 - 0.04;
    batch.box(m.glass, X(MID) + 0.3, 1.4, Z(z0 + 0.06) + leaf / 2 * 0.86, 0.03, 2.4, leaf, 'none', 0.6);
    batch.box(m.glass, X(MID) - 0.3, 1.4, Z(z1 - 0.06) - leaf / 2 * 0.86, 0.03, 2.4, leaf, 'none', 0.6);
  }
  partition(b, 'z', X(MID), Z(20.8), Z(PART_END), [], 'solid', wood, 0.32);
  // big wall screens on both faces of the solid part, totem facing the airlock
  for (const sd of [-1, 1]) {
    const x = X(MID) + sd * 0.17;
    batch.box(m.bezel, x + sd * 0.03, 2.0, Z(22.8), 0.06, 1.55, 2.7, 'none');
    screenLists[sd > 0 ? 2 : 0].push(mat4(x + sd * 0.065, 2.0, Z(22.8), sd > 0 ? Math.PI / 2 : -Math.PI / 2, 2.55, 1.4, 1));
  }
  batch.box(m.trim, X(MID), 2.2, Z(PART_END) + 0.02, 1.1, 3.2, 0.06, 'none');
  addPlane(new MeshBasicMaterial({ map: placard('LEC · SALLE DE CONTRÔLE') }), 1.0, 0.125, X(MID), 3.25, Z(PART_END) + 0.06, 0);
  screenLists[1].push(mat4(X(MID), 2.0, Z(PART_END) + 0.06, 0, 0.95, 0.55, 1));

  // ===== airlock: two slanted glass walls, as on the plan
  slantGlass(b, X(13.6), Z(D - T), X(14.9), Z(26.9));
  slantGlass(b, X(W - 13.6), Z(D - T), X(W - 14.9), Z(26.9));
  batch.box(m.rubber, X(MID), FLOOR_Y + 0.006, Z(28.6), 4.4, 0.012, 2.6, 'none');

  // ===== hall floor: cable trenches on the plan grid, beams above, pilasters
  const trench = (x0: number, x1: number, z0: number, z1: number) => {
    batch.box(m.frame, X((x0 + x1) / 2), FLOOR_Y + 0.006, Z((z0 + z1) / 2), x1 - x0, 0.012, z1 - z0, 'receive');
    if (!NO_ROOF) batch.box(mats.whitePaint, X((x0 + x1) / 2), CEIL - 0.18, Z((z0 + z1) / 2), x1 - x0, 0.36, z1 - z0, 'none');
  };
  for (const gx of [8.8, W - 8.8]) trench(gx - 0.22, gx + 0.22, HALL_Z + 0.1, D - T);
  trench(T, W - T, 21.0, 21.44);
  for (const [px, pz] of [[T + 0.2, 21.22], [W - T - 0.2, 21.22]]) {
    batch.box(mats.whitePaint, X(px), CEIL / 2, Z(pz), 0.4, CEIL, 0.7, 'cast');
    col.addBox(X(px - 0.2), X(px + 0.2), 0, CEIL, Z(pz - 0.35), Z(pz + 0.35));
  }

  // ===== two mirrored halves: curved screen walls and the operators' table
  /** Curved screen wall: bays of large screens on a console, facing the centre. a = angle from +z (south). */
  const screenArc = (cx: number, cz: number, r: number, a0: number, a1: number, bays: number, kindBase: number) => {
    const faces: Array<{ x: number; z: number }> = [];
    const step = (a1 - a0) / bays;
    const chord = 2 * r * Math.sin(Math.abs(step) / 2);
    for (let i = 0; i < bays; i++) {
      const a = a0 + step * (i + 0.5);
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      const yaw = Math.atan2(sx, sz);
      const at = (rr: number) => ({ x: X(cx + sx * rr), z: Z(cz + sz * rr) });
      const desk = at(r - 0.15);
      const back = at(r + 0.22);
      batch.box(m.deskBody, desk.x, FLOOR_Y + 0.38, desk.z, chord + 0.04, 0.72, 0.6, 'none', yaw);
      batch.box(m.deskTop, desk.x, FLOOR_Y + 0.76, desk.z, chord + 0.06, 0.045, 0.85, 'receive', yaw);
      const lip = at(r - 0.58);
      batch.box(m.trim, lip.x, FLOOR_Y + 0.755, lip.z, chord + 0.06, 0.05, 0.03, 'none', yaw);
      // two stacked screens per bay
      batch.box(m.bezel, back.x, 1.9, back.z, chord - 0.02, 1.72, 0.12, 'none', yaw);
      const face = at(r + 0.155);
      faces.push(face);
      const sw = chord - 0.14;
      screenLists[(kindBase + i) % 4].push(mat4(face.x, 1.5, face.z, yaw + Math.PI, sw, 0.72, 1));
      screenLists[(kindBase + i + 2) % 4].push(mat4(face.x, 2.3, face.z, yaw + Math.PI, sw, 0.72, 1));
      if (i % 2 === 0) itemList.push(mat4(at(r - 0.45).x, FLOOR_Y, at(r - 0.45).z, yaw + Math.PI));
      // bay divider
      if (i > 0) {
        const ea = a0 + step * i;
        const e = { x: X(cx + Math.sin(ea) * (r + 0.05)), z: Z(cz + Math.cos(ea) * (r + 0.05)) };
        batch.box(m.frame, e.x, 1.4, e.z, 0.06, 2.4, 0.9, 'none', Math.atan2(Math.sin(ea), Math.cos(ea)));
      }
      col.addCyl(at(r).x, at(r).z, 0.5, 0, 2.8);
      col.addCyl(at(r).x + Math.cos(a) * chord * 0.3, at(r).z - Math.sin(a) * chord * 0.3, 0.45, 0, 2.8);
      col.addCyl(at(r).x - Math.cos(a) * chord * 0.3, at(r).z + Math.sin(a) * chord * 0.3, 0.45, 0, 2.8);
    }
    // round planters at both ends, as the small circles of the plan
    // (no planters: Maxime asked for the plants to go)
    return faces;
  };
  /** Yaw that looks at the screen bay of `faces` the closest to straight ahead (within 70 degrees of `ahead`). */
  const lookAtScreens = (px: number, pz: number, ahead: number, faces: Array<{ x: number; z: number }>) => {
    let best = ahead;
    let bestD = Infinity;
    for (const f of faces) {
      const yaw = Math.atan2(f.x - px, f.z - pz);
      const off = Math.abs(Math.atan2(Math.sin(yaw - ahead), Math.cos(yaw - ahead)));
      const d = Math.hypot(f.x - px, f.z - pz);
      if (off < 1.2 && d < bestD) {
        bestD = d;
        best = yaw;
      }
    }
    return best;
  };

  const deg = Math.PI / 180;
  const seats: Array<{ x: number; z: number; yaw: number }> = [];
  const halves = [
    { m: 1, title: 'UNITÉS 55 A · 55 B', kinds: 0 },
    { m: -1, title: 'UNITÉ 53 · UTILITÉS', kinds: 1 },
  ];
  for (const half of halves) {
    const hx = (x: number) => (half.m > 0 ? x : W - x);
    const ha = (a: number) => (half.m > 0 ? a : -a);
    // top arc: centre (8.94, 16.85), r 4.22, from west round the north to east
    const topA0 = ha(96 * deg);
    const topA1 = ha(264 * deg);
    const topFaces = screenArc(hx(8.94), 16.85, 4.22, topA0, topA1, 7, half.kinds);
    // bottom arc: centre (7.71, 20.68), r 5.9, from west-north-west round the south to east
    const botFaces = screenArc(hx(7.71), 20.68, 5.9, ha(-114 * deg), ha(83 * deg), 10, half.kinds + 1);
    // the operators' table in the middle (rounded oblong, 4.3 x 1.4 m)
    const tx = hx(8.38);
    const tz = 19.6;
    const top = FLOOR_Y + 0.74;
    batch.box(m.deskTop, X(tx), top, Z(tz), 2.9, 0.05, 1.4, 'receive');
    for (const e of [-1, 1]) {
      batch.cyl(m.deskTop, X(tx + e * 1.45), top, Z(tz), 0.7, 0.05, 20, 'receive');
      batch.cyl(m.trim, X(tx + e * 1.45), top - 0.03, Z(tz), 0.71, 0.03, 20, 'none');
      batch.box(m.deskBody, X(tx + e * 1.3), FLOOR_Y + 0.36, Z(tz), 0.5, 0.7, 0.7, 'none');
    }
    batch.box(m.trim, X(tx), top - 0.03, Z(tz), 2.9, 0.03, 1.42, 'none');
    batch.box(m.deskBody, X(tx), FLOOR_Y + 0.36, Z(tz), 1.6, 0.7, 0.5, 'none');
    col.addBox(X(tx - 1.45), X(tx + 1.45), 0, 0.9, Z(tz - 0.7), Z(tz + 0.7));
    col.addCyl(X(tx - 1.45), Z(tz), 0.7, 0, 0.9);
    col.addCyl(X(tx + 1.45), Z(tz), 0.7, 0, 0.9);
    // chairs: north side faces the top screens, south side the bottom screens
    for (const [side, ahead] of [[-1, Math.PI], [1, 0]] as const) {
      for (const k of [-1.1, 0, 1.1]) {
        const cx = X(tx + k);
        const cz = Z(tz + side * 1.25);
        // each seat looks at the nearest bay of its screen arc, not at the room centre
        const yaw = lookAtScreens(cx, cz, ahead, side < 0 ? topFaces : botFaces);
        chair(cx, cz, yaw, undefined, false);
        col.addCyl(cx, cz, 0.26, 0, 1.2);
        seats.push({ x: cx, z: cz, yaw });
        deskMonitor(cx - 0.3, Z(tz + side * 0.35), top + 0.025, yaw, seats.length);
        deskMonitor(cx + 0.3, Z(tz + side * 0.35), top + 0.025, yaw, seats.length + 1);
      }
    }
    // hanging unit sign above the top arc
    if (!NO_ROOF) {
      const sign = new Mesh(new PlaneGeometry(4.4, 0.55), new MeshBasicMaterial({ map: placard(half.title), side: DoubleSide }));
      sign.position.set(X(hx(8.94)), 4.3, Z(16.85 - 4.22 - 0.6));
      object.add(sign);
      for (const dx of [-1.9, 1.9]) batch.cyl(m.metal, X(hx(8.94)) + dx, (CEIL + 4.6) / 2, Z(16.85 - 4.22 - 0.6), 0.012, CEIL - 4.6, 4, 'none');
    }
  }

  // ----- ceiling light panels and vents, kept off the partitions
  const offWall = (lx: number, lz: number) => {
    if (lz < OFF_Z + 0.5) {
      if (OFF_X.some((ox) => Math.abs(lx - ox) < 0.5)) return false;
      if (Math.abs(lz - OFF_Z) < 0.5) return false;
    }
    if (Math.abs(lz - HALL_Z) < 0.5) return false;
    if (lz > HALL_Z && lz < PART_END + 0.4 && Math.abs(lx - MID) < 0.5) return false;
    if (Math.abs(lz - 21.22) < 0.5) return false;
    return lx > T + 0.4 && lx < W - T - 0.4 && lz > T + 0.4 && lz < D - T - 0.4;
  };
  const lightGeo = new BoxGeometry(0.6, 0.04, 0.6);
  const lightList: Matrix4[] = [];
  const ventList: Matrix4[] = [];
  if (!NO_ROOF) {
    for (let ix = -6; ix <= 6; ix++) {
      for (let iz = -6; iz <= 6; iz++) {
        const x = CX + ix * 2.4;
        const z = CZ + iz * 2.4;
        if (offWall(x - R.minX, z - R.minZ)) lightList.push(mat4(x, CEIL - 0.02, z));
        if ((ix + iz) % 2 === 0 && offWall(x + 1.2 - R.minX, z + 1.2 - R.minZ)) ventList.push(mat4(x + 1.2, CEIL - 0.015, z + 1.2));
      }
    }
  }
  object.add(instanced(lightGeo, m.light, lightList, false));
  object.add(instanced(new BoxGeometry(0.6, 0.03, 0.6), m.frame, ventList, false));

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
  screens.textures.forEach((texture, i) => {
    const mat = new MeshBasicMaterial({ map: texture, color: new Color(1.18, 1.18, 1.18), side: DoubleSide });
    object.add(instanced(screenGeo, mat, screenLists[i], false));
  });

  // ----- operators in the middle of each half, facing the screens; one chief in office 1
  const skins = [0xf0c7a0, 0xc68642, 0x8d5524].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.6 }));
  const uniform = new MeshStandardMaterial({ color: 0x1f4fbe, roughness: 0.72 });
  const chiefCloth = new MeshStandardMaterial({ color: 0x2e3440, roughness: 0.7 });
  let sleeper: Character | null = null;
  const people: Character[] = [];
  const spots: ControlRoom['spots'] = { coffee, sleeper: { x: 0, z: 0 }, operators: [], bosses: [] };
  // seats: 0-2 north / 3-5 south of the west table, 6-8 / 9-11 of the east table
  const picks = [0, 2, 4, 7, 9, 11];
  const sitters: Array<{ x: number; z: number; yaw: number; chief?: boolean; boss?: boolean; cowboy?: boolean; voices?: VoiceId[] }> = picks.map((i) => seats[i]);
  sitters.push({ x: X((OFF_X[0] + OFF_X[1]) / 2), z: Z(2.75 - 0.95), yaw: 0, chief: true });
  // AMJ (office 3): cowboy. RESPONSABLE FABRICATION (office 4): still "T'es viré !".
  const tan = new MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.72 });
  const cowboyBoots = new MeshStandardMaterial({ color: 0x3a2414, roughness: 0.65 });
  for (const oi of [2, 3]) {
    sitters.push({
      x: X((OFF_X[oi] + OFF_X[oi + 1]) / 2),
      z: Z(2.75 - 0.95),
      yaw: 0,
      chief: true,
      boss: true,
      cowboy: oi === 2,
      voices: (oi === 2 ? (['y1'] as VoiceId[]) : (['v1'] as VoiceId[])),
    });
  }
  sitters.forEach((seat, i) => {
    const person = createCharacter({
      simple: true,
      gear: false,
      pose: 'sit',
      cowboy: !!seat.cowboy,
      scale: seat.cowboy ? 1.0 : 0.96 + (i % 3) * 0.03,
      skin: skins[i % 3],
      cloth: seat.cowboy ? tan : seat.chief ? chiefCloth : uniform,
      hair: new MeshStandardMaterial({ color: seat.cowboy ? 0x2a211c : i % 2 ? 0x2a211c : 0x6b4a2b, roughness: 0.8 }),
      shoes: seat.cowboy ? cowboyBoots : new MeshStandardMaterial({ color: 0x241c18, roughness: 0.7 }),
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
    if (seat.boss) {
      const bx = person.root.position.x;
      const bz = person.root.position.z;
      spots.bosses.push({
        x: bx,
        z: bz,
        voices: seat.voices ?? ['v1'],
        turn: (px, pz) => {
          const to = Math.atan2(px - bx, pz - bz);
          person.setYaw(Math.max(-1.1, Math.min(1.1, to)));
        },
      });
    } else {
      spots.operators.push({ x: person.root.position.x, z: person.root.position.z });
    }
    if (i === 3) {
      // this one fell asleep in front of the screens: head and back slumped, never re-animated
      spots.sleeper = { x: person.root.position.x, z: person.root.position.z };
      const head = person.root.getObjectByName('Head');
      const spine = person.root.getObjectByName('Spine');
      if (head) head.rotation.x += 0.75;
      if (spine) spine.rotation.x += 0.28;
      sleeper = person;
    }
  });


  // There is no "bureau du responsable production": the only production-side
  // office is RESPONSABLE FABRICATION (bureau 4), already occupied by the
  // seated "T'es viré !" chief. The crying photo-head clerk stands just
  // inside that door, east of the doorway, facing the entrance, clear of
  // the desk and of the seated boss (about 4 m south of him).
  {
    const lx = (OFF_X[3] + OFF_X[4]) / 2 + 0.55;
    const lz = OFF_Z - 1.55;
    const x = X(lx);
    const z = Z(lz);
    const shirt = new MeshStandardMaterial({ color: 0xeceef1, roughness: 0.55 });
    const suit = new MeshStandardMaterial({ color: 0x2a3140, roughness: 0.7 });
    const person = createCharacter({
      simple: true,
      gear: false,
      scale: 1.0,
      skin: skins[0],
      cloth: suit,
      hair: new MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.8 }),
      shoes: new MeshStandardMaterial({ color: 0x161616, roughness: 0.65 }),
    });
    const shirtBones = new Set(['Spine', 'Chest', 'UpperArmL', 'UpperArmR', 'LowerArmL', 'LowerArmR']);
    person.root.traverse((c) => {
      const mesh = c as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      let p: Object3D | null = mesh;
      while (p) {
        if (shirtBones.has(p.name)) {
          mesh.material = shirt;
          break;
        }
        p = p.parent;
      }
    });
    const chest = person.root.getObjectByName('Chest');
    if (chest) {
      const tie = new Mesh(new BoxGeometry(0.045, 0.28, 0.02), new MeshStandardMaterial({ color: 0x6b1c28, roughness: 0.55 }));
      tie.position.set(0, -0.02, 0.13);
      chest.add(tie);
    }
    const head = person.root.getObjectByName('Head');
    if (head) {
      head.children.forEach((c) => { c.visible = false; });
      const map = new TextureLoader().load('/textures/rp-head.webp');
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 8;
      const faceMat = new MeshStandardMaterial({
        map,
        transparent: true,
        alphaTest: 0.12,
        roughness: 0.5,
        metalness: 0.02,
        side: DoubleSide,
        depthWrite: false,
      });
      const ht = 0.42;
      const wd = ht * (355 / 512);
      const face = new Mesh(new PlaneGeometry(wd, ht), faceMat);
      face.position.set(0, 0.1, 0.05);
      face.renderOrder = 2;
      face.castShadow = false;
      head.add(face);
    }
    person.root.position.set(x, FLOOR_Y + 0.02, z);
    person.setYaw(0);
    object.add(person.root);
    people.push(person);
    spots.bosses.push({
      x,
      z,
      voices: ['rp1'],
      r: 3.6,
      h: 1.85,
      turn: (px, pz) => {
        const to = Math.atan2(px - x, pz - z);
        person.setYaw(Math.max(-1.4, Math.min(1.4, to)));
      },
    });
  }

  // cardboard photo of Christophe asleep on the free south-centre chair of the east table (seat 10)
  const photo: PhotoSleeper = createPhotoSleeper(seats[10]);
  object.add(photo.object);

  // ----- two Christmas trees in the south corners of the hall (clear of doors, tables and operators)
  const trees = ([[2.6, D - 2.7], [W - 2.6, D - 2.7]] as const).map(([lx, lz]) => {
    const tree = createXmasTree(3.5);
    tree.object.position.set(X(lx), FLOOR_Y, Z(lz));
    object.add(tree.object);
    col.addCyl(X(lx), Z(lz), 0.4, 0, 2.2);
    return tree;
  });

  // ----- interior light, faded with distance so unlit fragments stay cheap
  const lights: Array<{ light: PointLight; base: number }> = [];
  const lightSpots: Array<[number, number, number]> =
    tier === 'ultra'
      ? [[-8, 4.3, 9], [8, 4.3, 9], [-8.5, -11.4, 5], [8.5, -11.4, 5], [0, 11, 6]]
      : tier === 'moyen'
        ? [[0, 2, 22]]
        : [];
  for (const [dx, dz, intensity] of lightSpots) {
    const light = new PointLight(new Color(0xfff0dc), 0, 24, 2);
    light.position.set(CX + dx, 3.5, CZ + dz);
    object.add(light);
    lights.push({ light, base: intensity });
  }
  void HX;
  void HZ;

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
      for (const tree of trees) tree.update(time);
      photo.update(dt);
      for (const person of people) {
        if (person === sleeper) continue;
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
    },
  };
}
