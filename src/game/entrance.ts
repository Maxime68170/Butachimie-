import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { Batcher } from './batcher';
import type { Collision } from './collision';
import { mats, signTextures } from './materials';
import { createPicket } from './picket';
import { createTireFires } from './tirefire';
import { fenceRun } from './fence';
import { FENCE, GATE_AT } from './layout';

/**
 * Plant entrance, south end of avenue 13. Players start outside, in front of it:
 * sliding gate (open) between two pillars, fence wings, guard post with a raised
 * barrier, and the CGT strike picket with its burning tires. The middle of the
 * road (about 3.8 m) stays free to walk in.
 */

export const GATE = { x: GATE_AT.x, z: GATE_AT.z };
export const PILLAR = 4.1;
/** Guard post: glazed lodge west of the gate, inside the fence. */
const GUARD_W = 8.0;
const GUARD_D = 5.2;
export const GUARD = { x: GATE_AT.x - PILLAR - 1.6 - GUARD_W / 2, z: GATE_AT.z - 1.2 - GUARD_D / 2 };

/** The two burning tire piles of the picket (world coordinates). */
export const FIRE_SPOTS = [
  { x: GATE.x - 6.7, z: GATE.z + 3.6 },
  { x: GATE.x + 6.6, z: GATE.z + 3.9 },
];

function tex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, repeat = false): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  paint(ctx);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

function plate(lines: string[], bg: string, fg: string, w = 512, h = 160): MeshBasicMaterial {
  return new MeshBasicMaterial({
    side: DoubleSide,
    map: tex(w, h, (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = (h - 24) / lines.length;
      lines.forEach((line, i) => {
        ctx.font = `700 ${Math.min(80, step * 0.9)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        ctx.fillText(line, w / 2, 12 + step * (i + 0.5));
      });
    }),
  });
}

export type Entrance = {
  object: Group;
  update: (dt: number) => void;
  simulate: (px: number, pz: number) => void;
};

export function createEntrance(batch: Batcher, col: Collision): Entrance {
  const object = new Group();
  const gx = GATE.x;
  const gz = GATE.z;
  const concrete = mats.concrete;
  const steelFrame = new MeshStandardMaterial({ color: 0x2b3238, roughness: 0.45, metalness: 0.65 });
  const gateBlue = new MeshStandardMaterial({ color: 0x0b1f8f, roughness: 0.5, metalness: 0.35 });
  const glass = new MeshStandardMaterial({ color: 0xa9d0e0, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.32, depthWrite: false });
  const warm = new MeshBasicMaterial({ color: new Color(1.3, 1.15, 0.8) });
  const box = (m: MeshStandardMaterial | MeshBasicMaterial, x: number, y: number, z: number, w: number, h: number, d: number, mode: 'cast' | 'receive' | 'none' = 'receive', ry = 0) =>
    batch.box(m as MeshStandardMaterial, x, y, z, w, h, d, mode, ry);

  // ----- pillars, lintel and sign
  for (const side of [-1, 1]) {
    const px = gx + side * PILLAR;
    box(concrete, px, 2.5, gz, 0.9, 5.0, 0.9, 'cast');
    box(mats.navy, px, 0.35, gz, 0.98, 0.7, 0.98, 'none');
    box(mats.steelDark, px, 5.08, gz, 1.1, 0.16, 1.1, 'none');
    box(warm, px, 4.72, gz + 0.5, 0.3, 0.26, 0.1, 'none');
    box(warm, px, 4.72, gz - 0.5, 0.3, 0.26, 0.1, 'none');
    col.addBox(px - 0.45, px + 0.45, 0, 5.1, gz - 0.45, gz + 0.45);
  }
  box(steelFrame, gx, 4.55, gz, PILLAR * 2 - 0.9, 0.5, 0.5, 'cast');
  col.addBox(gx - PILLAR, gx + PILLAR, 4.3, 4.8, gz - 0.25, gz + 0.25);
  const gate = signTextures().gate;
  for (const k of [1, -1]) {
    const sign = new Mesh(new PlaneGeometry(6.6, 0.9), new MeshBasicMaterial({ map: gate, side: DoubleSide }));
    sign.position.set(gx, 4.55, gz + k * 0.27);
    sign.rotation.y = k > 0 ? 0 : Math.PI;
    object.add(sign);
  }

  // ----- sliding gate, parked open on the west side, with its track
  const leafW = 6.2;
  const leafX = gx + PILLAR + 0.6 + leafW / 2;
  const leafZ = gz + 0.55;
  box(steelFrame, gx + 2, 0.06, leafZ, 22, 0.1, 0.16, 'none');
  box(steelFrame, leafX, 0.2, leafZ, leafW, 0.12, 0.1, 'none');
  box(steelFrame, leafX, 2.0, leafZ, leafW, 0.12, 0.1, 'none');
  box(steelFrame, leafX - leafW / 2 + 0.05, 1.1, leafZ, 0.1, 1.9, 0.1, 'none');
  box(steelFrame, leafX + leafW / 2 - 0.05, 1.1, leafZ, 0.1, 1.9, 0.1, 'none');
  for (let x = -leafW / 2 + 0.3; x < leafW / 2 - 0.1; x += 0.22) box(gateBlue, leafX + x, 1.1, leafZ, 0.035, 1.85, 0.035, 'none');
  batch.beam(steelFrame as unknown as MeshStandardMaterial, leafX - leafW / 2, 0.25, leafZ, leafX + leafW / 2, 1.95, leafZ, 0.06, 0.06, 'none');
  for (const k of [-1, 1]) box(steelFrame, leafX + k * leafW * 0.38, 0.12, leafZ, 0.3, 0.2, 0.2, 'none');
  col.addBox(leafX - leafW / 2, leafX + leafW / 2, 0, 2.1, leafZ - 0.1, leafZ + 0.1);

  // ----- south fence of the plant, both sides of the gate
  fenceRun(batch, col, FENCE.minX, gz, gx - PILLAR - 0.45, gz);
  fenceRun(batch, col, gx + PILLAR + 0.45, gz, FENCE.maxX, gz);
  // hanging banner on the west fence
  const fenceBanner = new Mesh(
    new PlaneGeometry(5.6, 0.95),
    plate(['CGT BUTACHIMIE  ·  NON AUX FERMETURES'], '#d40c18', '#ffffff', 1024, 170),
  );
  fenceBanner.position.set(gx + PILLAR + 12, 1.5, gz + 0.12);
  object.add(fenceBanner);
  // lamp posts on both sides
  for (const side of [-1, 1]) {
    const lx = gx + side * (PILLAR + 1.6);
    box(mats.steelDark, lx, 3.2, gz + 1.6, 0.14, 6.4, 0.14, 'cast');
    box(mats.steelDark, lx - side * 0.4, 6.35, gz + 1.6, 0.9, 0.08, 0.1, 'none');
    box(warm, lx - side * 0.8, 6.27, gz + 1.6, 0.5, 0.1, 0.3, 'none');
    col.addCyl(lx, gz + 1.6, 0.12, 0, 6.4);
  }

  // ----- guard post (inside, west of the gate, in the bottom-left corner of the sketch) with glass, desk, lit interior
  const hw = GUARD_W;
  const hd = GUARD_D;
  const hh = 3.6;
  const hx = GUARD.x;
  const hz = GUARD.z;
  box(concrete, hx, 0.09, hz, hw + 0.4, 0.18, hd + 0.4, 'receive');
  box(mats.whitePaint, hx, 0.18 + 0.45, hz - hd / 2 + 0.05, hw, 0.9, 0.1, 'receive');
  box(mats.whitePaint, hx, 0.18 + 0.45, hz + hd / 2 - 0.05, hw, 0.9, 0.1, 'receive');
  box(mats.whitePaint, hx + hw / 2 - 0.05, 0.18 + 0.45, hz, 0.1, 0.9, hd, 'receive');
  box(mats.whitePaint, hx - hw / 2 + 0.05, 0.18 + 0.45, hz, 0.1, 0.9, hd, 'receive');
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    box(mats.navy, hx + cx * (hw / 2 - 0.06), (hh - 0.2) / 2 + 0.05, hz + cz * (hd / 2 - 0.06), 0.12, hh - 0.2, 0.12, 'none');
  }
  const band = (y: number, h2: number) => {
    box(steelFrame, hx, y, hz - hd / 2 + 0.05, hw, h2, 0.08, 'none');
    box(steelFrame, hx, y, hz + hd / 2 - 0.05, hw, h2, 0.08, 'none');
    box(steelFrame, hx + hw / 2 - 0.05, y, hz, 0.08, h2, hd, 'none');
    box(steelFrame, hx - hw / 2 + 0.05, y, hz, 0.08, h2, hd, 'none');
  };
  band(1.12, 0.08);
  band(2.55, 0.1);
  band(hh - 0.1, 0.1);
  box(glass, hx, (1.15 + hh - 0.15) / 2, hz - hd / 2 + 0.05, hw - 0.2, hh - 1.3, 0.03, 'none');
  box(glass, hx, (1.15 + hh - 0.15) / 2, hz + hd / 2 - 0.05, hw - 0.2, hh - 1.3, 0.03, 'none');
  box(glass, hx + hw / 2 - 0.05, (1.15 + hh - 0.15) / 2, hz, 0.03, hh - 1.3, hd - 0.2, 'none');
  box(glass, hx - hw / 2 + 0.05, (1.15 + hh - 0.15) / 2, hz, 0.03, hh - 1.3, hd - 0.2, 'none');
  box(mats.steelDark, hx, hh + 0.12, hz, hw + 0.9, 0.16, hd + 0.9, 'cast');
  box(warm, hx, hh - 0.04, hz, 1.4, 0.05, 0.4, 'none');
  box(warm, hx - hw / 2 - 0.3, hh + 0.02, hz + hd / 2 + 0.3, 0.3, 0.08, 0.12, 'none');
  // furniture: desk, screen, chair
  box(mats.white, hx + 0.5, 0.62, hz, 0.7, 0.05, 1.6, 'none');
  box(mats.steelDark, hx + 0.5, 0.35, hz, 0.6, 0.6, 1.5, 'none');
  box(mats.black, hx + 0.55, 0.95, hz - 0.1, 0.03, 0.3, 0.5, 'none');
  box(new MeshBasicMaterial({ color: new Color(0.3, 0.8, 1.1) }), hx + 0.52, 0.95, hz - 0.1, 0.01, 0.26, 0.44, 'none');
  box(mats.black, hx - 0.15, 0.5, hz, 0.45, 0.07, 0.45, 'none');
  box(mats.black, hx - 0.38, 0.85, hz, 0.07, 0.5, 0.42, 'none');
  box(mats.black, hx - 0.15, 0.25, hz, 0.06, 0.5, 0.06, 'none');
  col.addBox(hx - hw / 2 - 0.1, hx + hw / 2 + 0.1, 0, hh, hz - hd / 2 - 0.1, hz + hd / 2 + 0.1);
  // signs on the post
  const gardePlate = new Mesh(new PlaneGeometry(1.9, 0.5), plate(['POSTE DE GARDE'], '#001489', '#faca30', 512, 140));
  gardePlate.position.set(hx + hw / 2 + 0.08, hh - 0.3, hz);
  gardePlate.rotation.y = Math.PI / 2;
  const gardePlate2 = gardePlate.clone();
  gardePlate2.position.set(hx, hh - 0.3, hz - hd / 2 - 0.06);
  gardePlate2.rotation.y = Math.PI;
  // South facade: +Z is south, this is the face arrivals from the road see.
  const gardePlate3 = gardePlate.clone();
  gardePlate3.position.set(hx, hh - 0.3, hz + hd / 2 + 0.06);
  gardePlate3.rotation.y = 0;
  object.add(gardePlate, gardePlate2, gardePlate3);

  // ----- barrier, raised
  const bx = gx - PILLAR + 0.7;
  const bz = gz - 3.4;
  box(mats.red, bx, 0.55, bz, 0.4, 1.1, 0.4, 'cast');
  box(warm, bx, 1.16, bz, 0.2, 0.08, 0.2, 'none');
  col.addBox(bx - 0.2, bx + 0.2, 0, 1.2, bz - 0.2, bz + 0.2);
  const stripe = tex(256, 32, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 32);
    ctx.fillStyle = '#d40c18';
    for (let i = 0; i < 8; i++) ctx.fillRect(i * 32, 0, 16, 32);
  }, true);
  const arm = new Mesh(new BoxGeometry(4.6, 0.12, 0.12), new MeshStandardMaterial({ map: stripe, roughness: 0.5 }));
  const armPivot = new Group();
  armPivot.position.set(bx, 1.05, bz);
  arm.position.set(2.3, 0, 0);
  armPivot.add(arm);
  armPivot.rotation.z = 1.35;
  object.add(armPivot);

  // ----- crosswalk and entrance panels outside
  for (let i = -5; i <= 5; i++) box(mats.lineWhite, gx + i * 0.55, 0.095, gz + 2.7, 0.3, 0.02, 2.6, 'none');
  box(mats.lineYellow, gx, 0.095, gz + 1.2, 6.6, 0.02, 0.12, 'none');
  const signs: Array<[MeshBasicMaterial, number, number, number]> = [
    [plate(['ACCÈS RÉSERVÉ', 'PERSONNEL AUTORISÉ'], '#001489', '#faca30', 512, 200), gx + PILLAR + 3.2, gz + 1.0, -0.25],
    [plate(['PORT DES EPI', 'OBLIGATOIRE'], '#001489', '#faca30', 512, 200), gx - PILLAR - 3.2, gz + 1.0, 0.25],
  ];
  for (const [m, x, z, yaw] of signs) {
    const post = new Mesh(new CylinderGeometry(0.05, 0.05, 2.4, 6), mats.steelDark);
    post.position.set(x, 1.2, z);
    const board = new Mesh(new PlaneGeometry(1.5, 0.6), m);
    board.position.set(x, 2.1, z + 0.06);
    board.rotation.y = yaw;
    object.add(post, board);
    col.addCyl(x, z, 0.08, 0, 2.4);
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const x = gx + side * (PILLAR - 0.7 - k * 0.0);
      box(mats.lineYellow, x, 0.5, gz + 3.8 + k * 0.0, 0.18, 1.0, 0.18, 'none');
      col.addCyl(x, gz + 3.8, 0.12, 0, 1.0);
      break;
    }
  }
  void bz;

  // ----- the picket and its tire fires
  const picket = createPicket(col, gx, gz);
  object.add(picket.object);
  const fires = createTireFires(col, FIRE_SPOTS);
  object.add(fires.object);

  return {
    object,
    simulate(px, pz) {
      picket.simulate(px, pz);
      fires.simulate(px, pz);
    },
    update(dt) {
      picket.update(dt);
      fires.update(dt);
    },
  };
}
