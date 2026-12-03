/**
 * Detailed process units, rebuilt from their CAD plans (plans/*.png), each plan
 * scaled to its zone of the site layout (see layout.ts):
 *  - Distillation 55 A: two rows of columns on octagonal foundations, two pipe
 *    racks on the dash-dot axes, the "LT DISTILLATION" room and the "EAU" tank
 *    in the central lane, pump rows, curbed bays at the bottom, orange hatched
 *    access lanes;
 *  - Synthèse 55 B: long steel-framed building (roof on the north half, clad
 *    upper wall), "LOCAL ENVIRONNEMENT", 4 reactors, 2 flashes, 1 column,
 *    secondary vessels, annexes on the left and at the bottom, hatched accesses;
 *  - Mixte 1 (53 A): 2 reactors in their bund, secondary vessels, canopy, local,
 *    pipe rack on the axes, hatched accesses;
 *  - Mixte 2 (53 ST): 3 mixer-settlers, agitated vessels, octagonal storage tank,
 *    existing pipe rack 53R1, vacuum package, trenches, pump rows, stairs and
 *    red fire extinguishers.
 * Static parts go to the batcher (merged), repeated parts to the instanced kit.
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { Batcher } from './batcher';
import type { Collision } from './collision';
import {
  addColumn,
  addDrum,
  addFlash,
  addMixerSettler,
  addPump,
  addReactor,
  addVessel,
  Kit,
} from './equipment';
import {
  column55b,
  columns55aNorth,
  columns55aSouth,
  flashes55b,
  mixers,
  plan53A,
  plan53ST,
  plan55A,
  plan55B,
  reactors53,
  reactors55b,
  type GearPoint,
  columnSize,
  columnLadderX,
  HIGH_COLUMN,
} from './layout';
import { mats } from './materials';

type Plan = typeof plan55A;
const PAD_Y = 0.19;

let hatchMat: MeshStandardMaterial | null = null;
function hatch(): MeshStandardMaterial {
  if (hatchMat) return hatchMat;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9aa1a8';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ef7d1a';
    ctx.lineWidth = 9;
    ctx.beginPath();
    for (const o of [-128, 0, 128]) {
      ctx.moveTo(o, 0);
      ctx.lineTo(o + 128, 128);
      ctx.moveTo(o + 128, 0);
      ctx.lineTo(o, 128);
    }
    ctx.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  hatchMat = new MeshStandardMaterial({ map: t, roughness: 0.85 });
  hatchMat.userData.uvScale = 1 / 2.4;
  return hatchMat;
}

function tagMaterial(title: string, sub = ''): MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(0, 0, 512, 8);
    ctx.fillRect(0, 120, 512, 8);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${sub ? 50 : 62}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    ctx.fillText(title, 256, sub ? 48 : 66);
    if (sub) {
      ctx.font = '600 30px Barlow, sans-serif';
      ctx.fillStyle = '#d8deee';
      ctx.fillText(sub, 256, 96);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: t, side: DoubleSide });
}

type Ctx = { batch: Batcher; kit: Kit; col: Collision; group: Group };

function tag(ctx: Ctx, title: string, sub: string, x: number, y: number, z: number, yaw: number, w = 3.2): void {
  const mesh = new Mesh(new PlaneGeometry(w, w / 4), tagMaterial(title, sub));
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  ctx.group.add(mesh);
}

/** Orange cross-hatched access lane on the slab (kept free of equipment). */
function hatchZone(ctx: Ctx, P: Plan, x0: number, x1: number, y0: number, y1: number): void {
  const a = P.x(x0);
  const b = P.x(x1);
  const c = P.z(y0);
  const d = P.z(y1);
  ctx.batch.box(hatch(), (a + b) / 2, PAD_Y + 0.012, (c + d) / 2, b - a, 0.012, d - c, 'receive');
}

/** Low concrete curb (bund edge), walkable (0.25 m). */
function curb(ctx: Ctx, P: Plan, x0: number, x1: number, y0: number, y1: number): void {
  const a = P.x(x0);
  const b = P.x(x1);
  const c = P.z(y0);
  const d = P.z(y1);
  const t = 0.25;
  const h = 0.25;
  const y = PAD_Y + h / 2;
  ctx.batch.box(mats.concreteDark, (a + b) / 2, y, c, b - a, h, t, 'receive');
  ctx.batch.box(mats.concreteDark, (a + b) / 2, y, d, b - a, h, t, 'receive');
  ctx.batch.box(mats.concreteDark, a, y, (c + d) / 2, t, h, d - c, 'receive');
  ctx.batch.box(mats.concreteDark, b, y, (c + d) / 2, t, h, d - c, 'receive');
}

/** Closed technical room (not enterable): walls, roof, door, label. */
function room(ctx: Ctx, P: Plan, x0: number, x1: number, y0: number, y1: number, h: number, title: string, doorSide: 'n' | 's' | 'e' | 'w', unit?: { title: string; sub: string }): void {
  const a = P.x(x0);
  const b = P.x(x1);
  const c = P.z(y0);
  const d = P.z(y1);
  const cx = (a + b) / 2;
  const cz = (c + d) / 2;
  ctx.batch.box(mats.whitePaint, cx, h / 2, cz, b - a, h, d - c, 'both');
  ctx.batch.box(mats.steelDark, cx, h + 0.1, cz, b - a + 0.3, 0.2, d - c + 0.3, 'cast');
  ctx.batch.box(mats.navy, cx, h - 0.35, cz, b - a + 0.04, 0.3, d - c + 0.04, 'none');
  ctx.col.addBox(a, b, 0, h + 0.2, c, d);
  const door = (x: number, z: number, alongX: boolean) =>
    ctx.batch.box(mats.steelDark, x, 1.15, z, alongX ? 1.1 : 0.06, 2.1, alongX ? 0.06 : 1.1, 'none');
  if (doorSide === 's') door(cx, d + 0.02, true);
  if (doorSide === 'n') door(cx, c - 0.02, true);
  if (doorSide === 'e') door(b + 0.02, cz, false);
  if (doorSide === 'w') door(a - 0.02, cz, false);
  const w = Math.min(3.4, (b - a) * 0.9);
  if (unit) {
    // the unit sign replaces the small room tag (below)
  } else if (doorSide === 's' || doorSide === 'n') tag(ctx, title, '', cx, h - 0.9, doorSide === 's' ? d + 0.04 : c - 0.04, doorSide === 's' ? 0 : Math.PI, w);
  else tag(ctx, title, '', doorSide === 'e' ? b + 0.04 : a - 0.04, h - 0.9, cz, doorSide === 'e' ? Math.PI / 2 : -Math.PI / 2, Math.min(3.4, (d - c) * 0.9));
  if (unit) {
    // the unit's own sign, fixed high on both long faces of this building (readable from the lane and from the street)
    const sw = Math.min(7.2, (b - a) * 0.94);
    const sy = Math.min(h - 0.95, 5.2);
    tag(ctx, unit.title, unit.sub, cx, sy, d + 0.07, 0, sw);
    tag(ctx, unit.title, unit.sub, cx, sy, c - 0.07, Math.PI, sw);
  }
}

/** Octagonal concrete foundation (the octagons of the plans). */
function octagon(ctx: Ctx, g: GearPoint, h = 0.35): void {
  const r = g.r ?? 1.5;
  ctx.batch.cyl(mats.concreteDark, g.x, PAD_Y + h / 2, g.z, r, h, 8, 'receive', 'y', Math.PI / 8);
}

/**
 * Pipe rack along X on a plan axis: posts at the plan's axis marks, two beam levels,
 * a bundle of pipes. Optionally paired with a second axis by portal cross-beams.
 */
function rack(ctx: Ctx, P: Plan, axisY: number, posts: number[], h0 = 5.2, h1 = 7.2): void {
  const z = P.z(axisY);
  const xs = posts.map((p) => P.x(p));
  const x0 = xs[0];
  const x1 = xs[xs.length - 1];
  for (const x of xs) {
    ctx.kit.box(mats.steelDark, x, h1 / 2, z, 0.32, h1, 0.32);
    ctx.kit.box(mats.steelDark, x, h0, z, 0.2, 0.2, 1.4);
    ctx.kit.box(mats.steelDark, x, h1, z, 0.2, 0.2, 1.4);
    ctx.col.addBox(x - 0.18, x + 0.18, 0, h1, z - 0.18, z + 0.18);
  }
  const len = x1 - x0;
  const mid = (x0 + x1) / 2;
  ctx.batch.box(mats.steelDark, mid, h0, z - 0.6, len, 0.18, 0.12, 'cast');
  ctx.batch.box(mats.steelDark, mid, h0, z + 0.6, len, 0.18, 0.12, 'cast');
  ctx.batch.box(mats.steelDark, mid, h1, z - 0.6, len, 0.18, 0.12, 'cast');
  ctx.batch.box(mats.steelDark, mid, h1, z + 0.6, len, 0.18, 0.12, 'cast');
  const pipes: Array<[typeof mats.pipeOrange, number, number, number]> = [
    [mats.pipeOrange, h0 + 0.25, -0.35, 0.16],
    [mats.pipeWhite, h0 + 0.22, 0.05, 0.12],
    [mats.pipeGreen, h0 + 0.25, 0.42, 0.15],
    [mats.pipeBlue, h1 + 0.22, -0.3, 0.13],
    [mats.pipeYellow, h1 + 0.2, 0.25, 0.1],
  ];
  for (const [m, y, dz, r] of pipes) ctx.batch.cyl(m, mid, y, z + dz, r, len, 8, 'none', 'x');
}

/** Portal cross-beams joining two racks (every `step`-th post). */
function portals(ctx: Ctx, P: Plan, yA: number, yB: number, posts: number[], h: number, step = 2): void {
  const za = P.z(yA);
  const zb = P.z(yB);
  posts.forEach((p, i) => {
    if (i % step) return;
    ctx.batch.box(mats.steelDark, P.x(p), h, (za + zb) / 2, 0.2, 0.22, Math.abs(zb - za), 'cast');
  });
}

function pumpsAlong(ctx: Ctx, P: Plan, xs: number[], y: number): void {
  for (const px of xs) {
    const x = P.x(px);
    const z = P.z(y);
    addPump(ctx.kit, x, z, 'z');
    ctx.col.addBox(x - 0.32, x + 0.32, 0, 0.8, z - 0.65, z + 0.65);
  }
}

function extinguisher(ctx: Ctx, x: number, z: number): void {
  ctx.kit.cyl(mats.red, x, 0.62, z, 0.12, 0.72);
  ctx.kit.cyl(mats.steelDark, x, 1.04, z, 0.05, 0.12);
  ctx.kit.box(mats.steelDark, x, 0.65, z - 0.16, 0.36, 1.3, 0.04);
  ctx.kit.box(mats.red, x, 1.55, z - 0.16, 0.4, 0.3, 0.03);
}

/** Steel stair (visual + collision), rising along +z or -z toward a landing. */
function stair(ctx: Ctx, x: number, z0: number, z1: number, h: number): void {
  const n = Math.max(4, Math.round(h / 0.22));
  const dz = (z1 - z0) / n;
  for (let i = 0; i < n; i++) ctx.kit.box(mats.steel, x, (i + 1) * (h / n), z0 + dz * (i + 0.5), 1.0, 0.05, Math.abs(dz) * 0.9);
  for (const sx of [-0.52, 0.52]) {
    ctx.batch.beam(mats.steelDark, x + sx, 0.2, z0, x + sx, h, z1, 0.06, 0.2, 'none');
    ctx.batch.beam(mats.lineYellow, x + sx, 1.1, z0, x + sx, h + 1.0, z1, 0.05, 0.05, 'none');
  }
  ctx.kit.box(mats.steel, x, h, z1 + Math.sign(z1 - z0) * 0.7, 1.4, 0.08, 1.4);
  for (const sx of [-0.7, 0.7]) ctx.kit.box(mats.steelDark, x + sx, h / 2, z1 + Math.sign(z1 - z0) * 1.3, 0.1, h, 0.1);
  ctx.col.addBox(x - 0.6, x + 0.6, 0, h + 1.1, Math.min(z0, z1), Math.max(z0, z1) + 0.01);
}

/**
 * Plateforme de tête de la colonne HIGH_COLUMN : caillebotis carré autour de la virole,
 * trémie pour l'échelle (côté est), garde-corps complet (lisse, sous-lisse, plinthe, poteaux).
 */
function headDeck(ctx: Ctx): void {
  const { g, rc, deckY: y, half: s } = HIGH_COLUMN;
  const { x, z } = g;
  const lx = columnLadderX(g, rc);
  const h0 = lx - 0.45;
  const h1 = lx + 0.75;
  const deck = (x0: number, x1: number, z0: number, z1: number) =>
    ctx.kit.box(mats.steelDark, (x0 + x1) / 2, y - 0.05, (z0 + z1) / 2, x1 - x0, 0.1, z1 - z0);
  deck(x - s, h0, z - s, z + s);
  deck(h1, x + s, z - s, z + s);
  deck(h0, h1, z - s, z - 0.5);
  deck(h0, h1, z + 0.5, z + s);
  // support brackets under the deck
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    ctx.batch.beam(mats.steelDark, x + dx * rc * 0.7, y - 2.2, z + dz * rc * 0.7, x + dx * (s - 0.1), y - 0.1, z + dz * (s - 0.1), 0.08, 0.08, 'none');
  }
  ctx.col.addFloor(x - s, x + s, z - s, z + s, y);
  const rail = (ax: number, az: number, bx: number, bz: number) => {
    ctx.batch.beam(mats.lineYellow, ax, y + 1.1, az, bx, y + 1.1, bz, 0.06, 0.06, 'none');
    ctx.batch.beam(mats.lineYellow, ax, y + 0.55, az, bx, y + 0.55, bz, 0.045, 0.045, 'none');
    ctx.batch.beam(mats.lineYellow, ax, y + 0.08, az, bx, y + 0.08, bz, 0.02, 0.15, 'none');
    ctx.col.addBox(Math.min(ax, bx) - 0.12, Math.max(ax, bx) + 0.12, y, y + 1.2, Math.min(az, bz) - 0.12, Math.max(az, bz) + 0.12);
  };
  rail(x - s, z - s, x + s, z - s);
  rail(x - s, z + s, x + s, z + s);
  rail(x - s, z - s, x - s, z + s);
  rail(x + s, z - s, x + s, z + s);
  for (const [px, pz] of [[x - s, z - s], [x + s, z - s], [x - s, z + s], [x + s, z + s], [x, z - s], [x, z + s], [x - s, z], [x + s, z]]) {
    ctx.kit.box(mats.lineYellow, px, y + 0.55, pz, 0.07, 1.1, 0.07);
  }
  // safety cage around the ladder top, above the deck
  for (const dz of [-0.42, 0.42]) ctx.kit.box(mats.lineYellow, lx + 0.3, y + 0.55, z + dz, 0.05, 1.1, 0.05);
}

// ================================================================ 55 A
function distillation(ctx: Ctx): void {
  const P = plan55A;
  // columns on octagonal foundations: big ones 24 m, small ones 16-18 m
  for (const g of [...columns55aNorth, ...columns55aSouth]) {
    octagon(ctx, g);
    const { h, rc } = columnSize(g);
    addColumn(ctx.kit, ctx.col, g, h, rc);
  }
  headDeck(ctx);
  // small secondary vessels and exchangers seen on the plan
  for (const [px, py, r, h] of [[364, 363, 0.65, 4.5], [403, 360, 0.6, 4], [842, 359, 0.55, 3.6], [147, 205, 0.55, 3.2], [825, 145, 0.5, 3], [555, 205, 0.45, 2.6]] as const) {
    addVessel(ctx.kit, ctx.col, P.x(px), P.z(py), r, h);
  }
  addDrum(ctx.kit, ctx.col, P.x(60), P.z(72), 0.45, 2.8, 'z');
  addDrum(ctx.kit, ctx.col, P.x(625), P.z(105), 0.4, 2.4, 'z');
  addDrum(ctx.kit, ctx.col, P.x(990), P.z(340), 0.45, 3.0, 'z');
  addDrum(ctx.kit, ctx.col, P.x(810), P.z(398), 0.35, 3.0, 'x');
  // the two pipe racks on the dash-dot axes, portals over the central lane
  const posts = [105, 165, 222, 290, 340, 405, 455, 520, 575, 638, 695, 752, 810, 868, 925, 985];
  rack(ctx, P, 193, posts);
  rack(ctx, P, 290, posts);
  portals(ctx, P, 193, 290, posts, 7.6);
  // pumps lined up along both axes
  pumpsAlong(ctx, P, [125, 215, 285, 350, 430, 500, 610, 680, 720, 780, 860, 930], 207);
  pumpsAlong(ctx, P, [125, 200, 285, 350, 445, 520, 560, 640, 700, 780, 860, 960], 276);
  // central lane: LT DISTILLATION room, EAU tank
  room(ctx, P, 285, 405, 250, 290, 3.4, 'LT DISTILLATION', 'n');
  {
    const x = (P.x(437) + P.x(467)) / 2;
    const z = (P.z(250) + P.z(286)) / 2;
    ctx.batch.box(mats.tankBlue, x, PAD_Y + 1.1, z, P.x(467) - P.x(437), 2.2, P.z(286) - P.z(250), 'cast');
    ctx.col.addBox(P.x(437), P.x(467), 0, 2.4, P.z(250), P.z(286));
    tag(ctx, 'EAU', '', x, 2.0, P.z(250) - 0.03, Math.PI, 1.6);
  }
  // north edge: electrical room of the unit (top band of the plan)
  room(ctx, P, 300, 470, 2, 30, 4.4, 'LOCAL ÉLECTRIQUE 55 A', 's', { title: 'DISTILLATION', sub: '' });
  // curbed bays of the bottom row and hatched access lanes
  curb(ctx, P, 324, 414, 348, 424);
  curb(ctx, P, 597, 727, 316, 424);
  curb(ctx, P, 752, 867, 313, 424);
  curb(ctx, P, 20, 172, 300, 424);
  hatchZone(ctx, P, 0, 60, 190, 300);
  hatchZone(ctx, P, 985, 1024, 190, 290);
  hatchZone(ctx, P, 180, 210, 318, 426);
  hatchZone(ctx, P, 725, 750, 318, 410);
}

// ================================================================ 55 B
function synthese(ctx: Ctx): void {
  const P = plan55B;
  // long steel-framed building: column grid on the plan axes
  const xs = [424, 500, 590, 673, 756, 840, 917, 1000, 1076, 1160, 1236, 1319, 1389];
  const ys = [35, 139, 229, 368, 479];
  const H1 = 7;
  const H2 = 14;
  for (const px of xs) {
    for (const py of ys) {
      const x = P.x(px);
      const z = P.z(py);
      ctx.kit.box(mats.steelDark, x, H2 / 2, z, 0.4, H2, 0.4);
      ctx.col.addBox(x - 0.22, x + 0.22, 0, H2, z - 0.22, z + 0.22);
    }
  }
  const x0 = P.x(xs[0]);
  const x1 = P.x(xs[xs.length - 1]);
  for (const py of ys) {
    for (const h of [H1, H2]) ctx.batch.box(mats.steelDark, (x0 + x1) / 2, h, P.z(py), x1 - x0, 0.32, 0.24, 'cast');
  }
  for (const px of xs) ctx.batch.box(mats.steelDark, P.x(px), H2, (P.z(ys[0]) + P.z(ys[4])) / 2, 0.24, 0.32, P.z(ys[4]) - P.z(ys[0]), 'cast');
  // roof over the north half (equipment bays), clad upper north and east walls
  const zr0 = P.z(ys[0]);
  const zr1 = P.z(ys[2]);
  ctx.batch.box(mats.whitePaint, (x0 + x1) / 2, H2 + 0.35, (zr0 + zr1) / 2, x1 - x0 + 0.6, 0.3, zr1 - zr0 + 0.6, 'cast');
  ctx.batch.box(mats.navy, (x0 + x1) / 2, H2 + 0.6, zr0 - 0.3, x1 - x0 + 0.6, 0.4, 0.08, 'none');
  ctx.batch.box(mats.whitePaint, (x0 + x1) / 2, (H1 + H2) / 2 + 0.2, zr0 - 0.1, x1 - x0, H2 - H1, 0.12, 'cast');
  ctx.batch.box(mats.whitePaint, x1 + 0.1, (H1 + H2) / 2 + 0.2, (zr0 + zr1) / 2, 0.12, H2 - H1, zr1 - zr0, 'cast');
  // grating floor at 7 m over the north bay
  ctx.batch.box(mats.steel, (x0 + x1) / 2, H1 + 0.12, (P.z(ys[0]) + P.z(ys[1])) / 2, x1 - x0, 0.08, P.z(ys[1]) - P.z(ys[0]), 'cast');
  room(ctx, P, 435, 570, 235, 300, 3.6, 'LOCAL ENVIRONNEMENT', 's', { title: 'SYNTHÈSE', sub: '' });
  // upper-left annex: lower steel shed with its own roof and local S5157
  {
    const ax = [60, 160, 250, 345];
    const ay = [62, 140, 215];
    const h = 6.5;
    for (const px of ax) {
      for (const py of ay) {
        const x = P.x(px);
        const z = P.z(py);
        ctx.kit.box(mats.steelDark, x, h / 2, z, 0.3, h, 0.3);
        ctx.col.addBox(x - 0.17, x + 0.17, 0, h, z - 0.17, z + 0.17);
      }
    }
    const a = P.x(ax[0]);
    const b = P.x(ax[3]);
    const c = P.z(ay[0]);
    const d = P.z(ay[2]);
    ctx.batch.box(mats.whitePaint, (a + b) / 2, h + 0.15, (c + d) / 2, b - a + 0.5, 0.25, d - c + 0.5, 'cast');
    room(ctx, P, 300, 345, 62, 100, 3.0, 'S5157', 's');
    addVessel(ctx.kit, ctx.col, P.x(210), P.z(160), 0.6, 3.0);
    addDrum(ctx.kit, ctx.col, P.x(85), P.z(120), 0.4, 2.6, 'z');
    for (const px of [150, 175, 280, 300]) addVessel(ctx.kit, ctx.col, P.x(px), P.z(175), 0.35, 1.6);
  }
  // main equipment: 4 reactors on octagons, 2 flashes, 1 column
  for (const g of reactors55b) {
    octagon(ctx, g);
    addReactor(ctx.kit, ctx.col, g, Math.max(1.3, (g.r ?? 1.6) * 0.8), 10);
  }
  for (const g of flashes55b) addFlash(ctx.kit, ctx.col, g, 1.15, 6.4);
  octagon(ctx, column55b);
  addColumn(ctx.kit, ctx.col, column55b, 20, 1.25);
  // agitated vessels of the top row (lug brackets on the plan)
  for (const px of [715, 795, 880]) {
    const x = P.x(px);
    const z = P.z(180);
    addVessel(ctx.kit, ctx.col, x, z, 0.95, 4.6, true);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.kit.box(mats.steelDark, x + Math.cos(a) * 1.2, 2.4, z + Math.sin(a) * 1.2, 0.3, 0.2, 0.3);
      ctx.kit.box(mats.steelDark, x + Math.cos(a) * 1.25, 1.2, z + Math.sin(a) * 1.25, 0.12, 2.4, 0.12);
    }
  }
  // secondary vessels, drums, box tank
  for (const [px, py, r, h] of [
    [1045, 115, 0.75, 3.8], [876, 385, 0.75, 3.6], [1026, 385, 0.95, 4.4], [1181, 380, 0.65, 3.2], [1041, 525, 0.8, 3.6],
    [966, 645, 0.9, 4], [470, 405, 0.95, 4], [68, 420, 0.55, 3], [68, 455, 0.55, 3], [771, 380, 0.65, 3], [1261, 580, 0.5, 2.8], [1304, 580, 0.5, 2.8],
    [455, 540, 0.85, 4],
  ] as const) addVessel(ctx.kit, ctx.col, P.x(px), P.z(py), r, h);
  addDrum(ctx.kit, ctx.col, P.x(1023), P.z(195), 0.55, 2.6, 'z');
  addDrum(ctx.kit, ctx.col, P.x(969), P.z(540), 0.7, 3.2, 'z');
  addDrum(ctx.kit, ctx.col, P.x(1376), P.z(160), 0.35, 3.4, 'z');
  {
    const x = P.x(515);
    const z = P.z(535);
    ctx.batch.box(mats.tank, x, PAD_Y + 1.5, z, 3.0, 3.0, 3.0, 'cast');
    ctx.col.addBox(x - 1.5, x + 1.5, 0, 3.2, z - 1.5, z + 1.5);
  }
  pumpsAlong(ctx, P, [480, 560, 650, 860, 1000, 1080, 1170, 1250], 152);
  pumpsAlong(ctx, P, [470, 560, 640, 860, 920, 1010, 1100, 1200], 352);
  // annexes: left and bottom (curbed slabs), hatched accesses on both sides
  curb(ctx, P, 14, 347, 361, 590);
  curb(ctx, P, 424, 840, 479, 590);
  curb(ctx, P, 597, 896, 590, 745);
  curb(ctx, P, 1222, 1389, 459, 680);
  curb(ctx, P, 889, 1056, 459, 590);
  room(ctx, P, 20, 110, 420, 470, 2.8, 'S5120', 'e');
  hatchZone(ctx, P, 0, 42, 229, 361);
  hatchZone(ctx, P, 1326, 1389, 229, 444);
}

// ================================================================ 53 A (mixte 1)
function mixte1(ctx: Ctx): void {
  const P = plan53A;
  for (const g of reactors53) {
    octagon(ctx, g);
    addReactor(ctx.kit, ctx.col, g, 1.3, 9);
  }
  for (const [px, py, pr, r, h] of [[100, 105, 32, 1.35, 7], [245, 95, 18, 0.75, 5], [430, 355, 25, 1.05, 6]] as const) {
    octagon(ctx, plan53A.p(px, py, pr));
    addVessel(ctx.kit, ctx.col, P.x(px), P.z(py), r, h, px === 245);
  }
  addDrum(ctx.kit, ctx.col, P.x(345), P.z(377), 0.8, 3.6, 'z');
  addDrum(ctx.kit, ctx.col, P.x(167), P.z(75), 0.35, 3.4, 'z');
  addDrum(ctx.kit, ctx.col, P.x(191), P.z(75), 0.35, 3.4, 'z');
  addVessel(ctx.kit, ctx.col, P.x(100), P.z(55), 0.45, 2.6);
  // canopy over the top band, local M5161, tall local 53 A on the right
  const cx = [25, 135, 205, 265, 335];
  const cy = [25, 100, 160];
  for (const px of cx) {
    for (const py of cy) {
      const x = P.x(px);
      const z = P.z(py);
      ctx.kit.box(mats.steelDark, x, 4.5, z, 0.3, 9, 0.3);
      ctx.col.addBox(x - 0.17, x + 0.17, 0, 9, z - 0.17, z + 0.17);
    }
  }
  ctx.batch.box(mats.whitePaint, (P.x(25) + P.x(335)) / 2, 9.2, (P.z(25) + P.z(160)) / 2, P.x(335) - P.x(25) + 0.5, 0.25, P.z(160) - P.z(25) + 0.5, 'cast');
  room(ctx, P, 290, 335, 40, 110, 3.4, 'M5161', 'w');
  room(ctx, P, 337, 405, 2, 165, 8, 'LOCAL 53 A', 's', { title: 'MIXTE', sub: '' });
  // pipe rack on the two axes, pumps under it
  const posts = [20, 75, 135, 205, 265, 330];
  rack(ctx, P, 182, posts, 4.8, 6.6);
  rack(ctx, P, 287, posts, 4.8, 6.6);
  portals(ctx, P, 182, 287, posts, 7.0, 1);
  pumpsAlong(ctx, P, [90, 160, 182, 235, 285, 305], 196);
  pumpsAlong(ctx, P, [90, 110, 160, 235, 252, 305], 273);
  // bunds, hatched accesses
  curb(ctx, P, 70, 265, 300, 415);
  curb(ctx, P, 345, 528, 260, 428);
  hatchZone(ctx, P, 0, 75, 180, 290);
  hatchZone(ctx, P, 355, 525, 170, 235);
  hatchZone(ctx, P, 0, 115, 398, 428);
  for (const [px, py] of [[383, 285], [470, 300], [480, 345]] as const) addPump(ctx.kit, P.x(px), P.z(py), 'x');
  extinguisher(ctx, P.x(60), P.z(178));
  extinguisher(ctx, P.x(340), P.z(178));
}

// ================================================================ 53 ST (mixte 2)
function mixte2(ctx: Ctx): void {
  const P = plan53ST;
  // three mixer-settlers (settler drums along N-S, mixer at the north end)
  for (const g of mixers) addMixerSettler(ctx.kit, ctx.col, g, 1.5, 5.9);
  curb(ctx, P, 95, 460, 120, 350);
  // agitated vessels row
  for (const px of [515, 570, 678, 732]) addVessel(ctx.kit, ctx.col, P.x(px), P.z(180), 0.75, 3.4, true);
  curb(ctx, P, 480, 770, 120, 350);
  // octagonal storage tank M563 and M564
  {
    const g = plan53ST.p(865, 265, 55);
    octagon(ctx, g, 0.5);
    addVessel(ctx.kit, ctx.col, g.x, g.z, 1.9, 7.2);
    tag(ctx, 'M563', '', g.x, 5.6, g.z + 1.95, 0, 1.6);
    addVessel(ctx.kit, ctx.col, P.x(965), P.z(255), 0.8, 4);
  }
  curb(ctx, P, 790, 1010, 105, 350);
  // existing pipe rack 53R1 (bottom left), vacuum package skid
  {
    const xs = [20, 115, 210];
    const ys = [365, 470];
    for (const px of xs) {
      for (const py of ys) {
        const x = P.x(px);
        const z = P.z(py);
        ctx.kit.box(mats.steelDark, x, 3.3, z, 0.3, 6.6, 0.3);
        ctx.col.addBox(x - 0.17, x + 0.17, 0, 6.6, z - 0.17, z + 0.17);
      }
    }
    const a = P.x(20);
    const b = P.x(210);
    for (const py of ys) for (const h of [4.2, 6.2]) ctx.batch.box(mats.steelDark, (a + b) / 2, h, P.z(py), b - a, 0.2, 0.2, 'cast');
    for (const px of xs) for (const h of [4.2, 6.2]) ctx.batch.box(mats.steelDark, P.x(px), h, (P.z(365) + P.z(470)) / 2, 0.2, 0.2, P.z(470) - P.z(365), 'cast');
    for (let k = 0; k < 6; k++) {
      const z = P.z(375) + k * ((P.z(460) - P.z(375)) / 5);
      ctx.batch.cyl([mats.pipeOrange, mats.pipeWhite, mats.pipeGreen, mats.pipeBlue][k % 4], (a + b) / 2, 4.45, z, 0.14, b - a + 2, 8, 'none', 'x');
    }
    tag(ctx, '53R1', 'PIPERACK EXISTANT', (a + b) / 2, 3.2, P.z(470) + 0.25, 0, 2.6);
  }
  {
    const a = P.x(235);
    const b = P.x(380);
    const c = P.z(370);
    const d = P.z(450);
    ctx.batch.box(mats.steelDark, (a + b) / 2, PAD_Y + 0.15, (c + d) / 2, b - a, 0.3, d - c, 'receive');
    addDrum(ctx.kit, ctx.col, (a + b) / 2 - 1.2, (c + d) / 2, 0.55, 2.4, 'x');
    addDrum(ctx.kit, ctx.col, (a + b) / 2 + 1.6, (c + d) / 2 - 0.6, 0.4, 1.6, 'x');
    addPump(ctx.kit, a + 0.8, d - 0.6, 'x');
    addPump(ctx.kit, b - 0.8, d - 0.6, 'x');
    tag(ctx, 'VACUUM PACKAGE', '', (a + b) / 2, 2.6, d + 0.1, 0, 2.4);
  }
  // trenches (caniveaux): dark gratings
  const trench = (x0: number, x1: number, y0: number, y1: number) => {
    const a = P.x(x0);
    const b = Math.max(P.x(x1), a + 0.45);
    const c = P.z(y0);
    const d = Math.max(P.z(y1), c + 0.45);
    ctx.batch.box(mats.steelDark, (a + b) / 2, PAD_Y + 0.01, (c + d) / 2, b - a, 0.012, d - c, 'receive');
  };
  trench(30, 450, 345, 356);
  trench(470, 980, 345, 356);
  trench(452, 463, 140, 350);
  trench(542, 553, 140, 350);
  trench(767, 778, 300, 350);
  trench(872, 883, 300, 350);
  // pump rows
  pumpsAlong(ctx, P, [555, 600, 690, 725, 760, 850, 895, 940, 975], 412);
  pumpsAlong(ctx, P, [95, 185, 320, 545, 600, 650, 690, 735, 820, 865], 78);
  // stairs and red extinguishers as labelled on the plan
  stair(ctx, P.x(40), P.z(170), P.z(112), 3.0);
  stair(ctx, P.x(770), P.z(152), P.z(62), 4.2);
  for (const [px, py] of [[715, 22], [735, 22], [1010, 58], [422, 470], [440, 470], [820, 470], [827, 495], [38, 150]] as const) {
    extinguisher(ctx, P.x(px), P.z(py));
  }
  tag(ctx, '53ST01', '', P.x(415), 2.4, P.z(300) + 0.02, 0, 1.6);
  tag(ctx, '53ST02', '', P.x(890), 2.4, P.z(172) - 0.02, Math.PI, 1.6);
  room(ctx, P, 120, 330, 2, 56, 4.4, 'LOCAL 53 ST', 'n', { title: 'MIXTE', sub: '' });
}

export function buildUnits(batch: Batcher, kit: Kit, col: Collision): Group {
  const group = new Group();
  const ctx: Ctx = { batch, kit, col, group };
  distillation(ctx);
  synthese(ctx);
  mixte1(ctx);
  mixte2(ctx);
  return group;
}
