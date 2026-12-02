import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Batcher } from './batcher';
import type { Collision, VehicleBox } from './collision';
import { basicSign, mats, signTextures, type SignTextures } from './materials';

type V2 = [number, number];
type Kind = 'car' | 'van' | 'truck' | 'tanker' | 'flatbed';
type Axle = { lx: number; lz: number; y: number; r: number };

type Route = { pts: V2[]; len: number; seg: number[] };

type Vehicle = {
  kind: Kind;
  route: Route;
  dist: number;
  cruise: number;
  speed: number;
  wait: number;
  hold: number;
  x: number;
  z: number;
  yaw: number;
  len: number;
  wid: number;
  axles: Axle[];
  bits: Bit[];
};

const STOPS: V2[] = [
  [0, 8],
  [0, -79],
  [-99, 8],
  [99, 8],
  [-99, -79],
  [99, -79],
];

function loop(pts: V2[]): Route {
  const seg: number[] = [];
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    len += d;
  }
  return { pts, len, seg };
}

function sample(route: Route, dist: number): { x: number; z: number; yaw: number } {
  let left = ((dist % route.len) + route.len) % route.len;
  for (let i = 0; i < route.pts.length; i++) {
    const d = route.seg[i];
    const a = route.pts[i];
    const b = route.pts[(i + 1) % route.pts.length];
    if (left <= d || i === route.pts.length - 1) {
      const t = d < 1e-4 ? 0 : left / d;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    left -= d;
  }
  return { x: route.pts[0][0], z: route.pts[0][1], yaw: 0 };
}

function overlaps(v: Vehicle, x: number, z: number, px: number, pz: number, pad = 0.4): boolean {
  const dx = px - x;
  const dz = pz - z;
  const lx = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
  const lz = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw);
  return Math.abs(lx) < v.wid * 0.5 + pad && Math.abs(lz) < v.len * 0.5 + pad;
}

function part(w: number, h: number, d: number, x: number, y: number, z: number): BoxGeometry {
  const geo = new BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return geo;
}

function axle(lx: number, lz: number, r = 0.36): Axle {
  return { lx, lz, y: r, r };
}

function vehicleGeo(kind: Kind): { geo: BufferGeometry; len: number; wid: number; axles: Axle[] } {
  const bits: BufferGeometry[] = [];
  const plate = part(0.32, 0.12, 0.02, 0, 0.55, 0);
  if (kind === 'car') {
    bits.push(
      part(1.72, 0.42, 2.5, 0, 0.55, 0.1),
      part(1.5, 0.48, 1.25, 0, 1.05, -0.25),
      part(1.78, 0.16, 0.12, 0, 0.42, 1.35),
      part(1.78, 0.14, 0.1, 0, 0.42, -1.15),
      part(0.12, 0.08, 0.18, 0.9, 0.95, 0.15),
      part(0.12, 0.08, 0.18, -0.9, 0.95, 0.15),
    );
    plate.translate(0, 0.15, 1.32);
    bits.push(plate);
    return {
      geo: mergeGeometries(bits, false)!,
      len: 4.4,
      wid: 1.9,
      axles: [axle(0.78, 0.95), axle(-0.78, 0.95), axle(0.78, -0.85), axle(-0.78, -0.85)],
    };
  }
  if (kind === 'van') {
    bits.push(part(1.85, 0.48, 2.3, 0, 0.58, 0.25), part(1.72, 1.15, 2.6, 0, 1.35, -0.05), part(1.9, 0.16, 0.12, 0, 0.45, 1.45));
    plate.translate(0, 0.1, 1.5);
    bits.push(plate);
    return {
      geo: mergeGeometries(bits, false)!,
      len: 5.2,
      wid: 2,
      axles: [axle(0.86, 1.15, 0.38), axle(-0.86, 1.15, 0.38), axle(0.86, -1.05, 0.38), axle(-0.86, -1.05, 0.38)],
    };
  }
  if (kind === 'truck' || kind === 'flatbed') {
    bits.push(part(2.15, 0.45, 2.1, 0, 0.7, 1.7), part(2.05, 1.25, 1.55, 0, 1.55, 2.15), part(2.2, 0.16, 0.14, 0, 0.52, 2.95));
    if (kind === 'truck') bits.push(part(2.15, 1.7, 3.6, 0, 1.7, -1.2));
    else bits.push(part(2.2, 0.18, 3.8, 0, 0.95, -1.2));
    return {
      geo: mergeGeometries(bits, false)!,
      len: 7.4,
      wid: 2.35,
      axles: [axle(0.95, 2.1, 0.42), axle(-0.95, 2.1, 0.42), axle(0.95, -0.6, 0.42), axle(-0.95, -0.6, 0.42), axle(0.95, -1.8, 0.42), axle(-0.95, -1.8, 0.42)],
    };
  }
  const tank = new CylinderGeometry(0.95, 0.95, 3.8, 16);
  tank.rotateX(Math.PI / 2);
  tank.translate(0, 1.75, -1.15);
  bits.push(part(2.15, 0.48, 2.1, 0, 0.72, 1.7), part(2.05, 1.3, 1.5, 0, 1.55, 2.2), tank);
  return {
    geo: mergeGeometries(bits, false)!,
    len: 7.8,
    wid: 2.4,
    axles: [axle(0.98, 2.15, 0.44), axle(-0.98, 2.15, 0.44), axle(0.98, -0.5, 0.44), axle(-0.98, -0.5, 0.44), axle(0.98, -1.9, 0.44), axle(-0.98, -1.9, 0.44)],
  };
}

type Trim = 'glass' | 'head' | 'tail' | 'mirror' | 'plate' | 'adr';
type Bit = { trim: Trim; x: number; y: number; z: number; w: number; h: number; d: number };

function pair(trim: 'head' | 'tail', z: number, y: number, x = 0.62): Bit[] {
  return [
    { trim, x, y, z, w: 0.2, h: 0.09, d: 0.05 },
    { trim, x: -x, y, z, w: 0.2, h: 0.09, d: 0.05 },
  ];
}

function trimOf(kind: Kind): Bit[] {
  if (kind === 'car') {
    return [
      { trim: 'glass', x: 0, y: 1.08, z: -0.2, w: 1.32, h: 0.36, d: 1.05 },
      ...pair('head', 1.36, 0.62, 0.58),
      ...pair('tail', -1.22, 0.6, 0.58),
      { trim: 'mirror', x: 0.96, y: 1.02, z: 0.4, w: 0.16, h: 0.1, d: 0.08 },
      { trim: 'mirror', x: -0.96, y: 1.02, z: 0.4, w: 0.16, h: 0.1, d: 0.08 },
      { trim: 'plate', x: 0, y: 0.4, z: 1.4, w: 0.36, h: 0.11, d: 0.025 },
      { trim: 'plate', x: 0, y: 0.4, z: -1.26, w: 0.36, h: 0.11, d: 0.025 },
    ];
  }
  if (kind === 'van') {
    return [
      { trim: 'glass', x: 0, y: 1.55, z: 0.9, w: 1.5, h: 0.42, d: 0.55 },
      ...pair('head', 1.5, 0.72, 0.66),
      ...pair('tail', -1.32, 0.9, 0.66),
      { trim: 'mirror', x: 1.05, y: 1.4, z: 1.05, w: 0.18, h: 0.12, d: 0.08 },
      { trim: 'mirror', x: -1.05, y: 1.4, z: 1.05, w: 0.18, h: 0.12, d: 0.08 },
      { trim: 'plate', x: 0, y: 0.48, z: 1.52, w: 0.4, h: 0.12, d: 0.025 },
    ];
  }
  if (kind === 'truck' || kind === 'flatbed') {
    return [
      { trim: 'glass', x: 0, y: 1.72, z: 2.2, w: 1.75, h: 0.55, d: 0.85 },
      ...pair('head', 2.98, 0.72, 0.78),
      ...pair('tail', -2.95, kind === 'truck' ? 1.15 : 0.9, 0.8),
      { trim: 'mirror', x: 1.28, y: 1.75, z: 2.55, w: 0.24, h: 0.16, d: 0.1 },
      { trim: 'mirror', x: -1.28, y: 1.75, z: 2.55, w: 0.24, h: 0.16, d: 0.1 },
      { trim: 'plate', x: 0, y: 0.48, z: 3.04, w: 0.44, h: 0.14, d: 0.03 },
    ];
  }
  return [
    { trim: 'glass', x: 0, y: 1.72, z: 2.25, w: 1.7, h: 0.5, d: 0.8 },
    ...pair('head', 2.98, 0.78, 0.78),
    ...pair('tail', -3.0, 1.2, 0.7),
    { trim: 'mirror', x: 1.28, y: 1.8, z: 2.6, w: 0.24, h: 0.16, d: 0.1 },
    { trim: 'mirror', x: -1.28, y: 1.8, z: 2.6, w: 0.24, h: 0.16, d: 0.1 },
    { trim: 'plate', x: 0, y: 0.5, z: 3.04, w: 0.44, h: 0.14, d: 0.03 },
    { trim: 'adr', x: 1.02, y: 1.75, z: -1.15, w: 0.04, h: 0.3, d: 0.46 },
    { trim: 'adr', x: -1.02, y: 1.75, z: -1.15, w: 0.04, h: 0.3, d: 0.46 },
    { trim: 'adr', x: 0, y: 1.4, z: -3.08, w: 0.5, h: 0.3, d: 0.04 },
  ];
}

function signTex(paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 256): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  paint(ctx, w, h);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function buildSite(batch: Batcher, col: Collision, group: Group): {
  update: (dt: number) => void;
  simulate: (dt: number, px: number, pz: number) => void;
} {
  const signs = signTextures();
  processDetail(batch);
  sidewalk(batch, col);
  crossings(batch);
  placeSigns(batch, signs);
  group.add(batchHost);
  props(batch, col);
  const winds = windsocks(group);
  const traffic = makeTraffic(group);

  return {
    update(dt) {
      for (const sock of winds) {
        sock.rotation.y += dt * 0.35;
        sock.rotation.z = Math.sin(performance.now() * 0.001 + sock.position.x) * 0.25;
      }
    },
    simulate(dt, px, pz) {
      traffic.step(dt, px, pz);
      col.setVehicles(traffic.boxes());
    },
  };
}

function sidewalk(batch: Batcher, col: Collision): void {
  const band = (x0: number, x1: number, z0: number, z1: number) => {
    batch.box(mats.concrete, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, x1 - x0, 0.08, z1 - z0, 'receive');
    col.addFloor(x0, x1, z0, z1, 0.1);
  };
  band(-8.6, -5.45, -82, 88);
  band(5.45, 8.6, -82, 66);
  band(-96, -8.8, 12.7, 15.1);
  band(8.8, 96, 12.7, 15.1);
  band(-96, -8.8, 1.1, 3.3);
  band(8.8, 96, 1.1, 3.3);
  band(-96, 96, -84.2, -82.7);
  band(-96, 96, -75.2, -73.6);
  batch.box(mats.asphalt, -34, 0.04, 30, 28, 0.05, 22, 'receive');
}

function crossings(batch: Batcher): void {
  const zebra = (x: number, z: number, alongX: boolean) => {
    for (let i = -3; i <= 3; i++) {
      if (alongX) batch.box(mats.lineWhite, x + i * 0.7, 0.07, z, 0.38, 0.02, 2.6, 'none');
      else batch.box(mats.lineWhite, x, 0.07, z + i * 0.7, 2.6, 0.02, 0.38, 'none');
    }
    if (alongX) batch.box(mats.lineWhite, x - 3.2, 0.072, z, 0.18, 0.02, 3.2, 'none');
    else batch.box(mats.lineWhite, x, 0.072, z - 3.2, 3.2, 0.02, 0.18, 'none');
  };
  zebra(0, 14.2, false);
  zebra(0, 2.2, false);
  zebra(0, -73.2, false);
  zebra(0, -84.6, false);
  zebra(-8.2, 8, true);
  zebra(8.2, 8, true);
  zebra(-8.2, -79, true);
  zebra(8.2, -79, true);
  zebra(-90, 8, true);
  zebra(-108, 8, true);
}

function props(batch: Batcher, col: Collision): void {
  const hydrant = (x: number, z: number) => {
    batch.cyl(mats.red, x, 0.42, z, 0.16, 0.7, 8, 'none');
    batch.cyl(mats.steel, x, 0.82, z, 0.1, 0.16, 8, 'none');
    batch.cyl(mats.red, x + 0.16, 0.48, z, 0.05, 0.22, 6, 'none', 'x');
  };
  const bollard = (x: number, z: number) => {
    batch.cyl(mats.steelDark, x, 0.45, z, 0.08, 0.9, 6, 'none');
    batch.cyl(mats.lineYellow, x, 0.78, z, 0.09, 0.12, 6, 'none');
  };
  const drum = (x: number, z: number, blue = false) => {
    batch.cyl(blue ? mats.tankBlue : mats.rust, x, 0.45, z, 0.28, 0.9, 8, 'none');
  };
  const bin = (x: number, z: number) => {
    batch.box(mats.navy, x, 0.55, z, 0.55, 0.9, 0.45, 'none');
  };
  const bench = (x: number, z: number, yaw = 0) => {
    batch.box(mats.steelDark, x, 0.42, z, 1.5, 0.08, 0.45, 'none', yaw);
    batch.box(mats.rust, x, 0.22, z, 1.4, 0.08, 0.4, 'none', yaw);
  };
  const extinguisher = (x: number, z: number) => {
    batch.cyl(mats.red, x, 0.55, z, 0.1, 0.7, 8, 'none');
    batch.box(mats.steelDark, x, 0.2, z, 0.28, 0.4, 0.08, 'none');
  };
  const eyewash = (x: number, z: number) => {
    batch.box(mats.pipeGreen, x, 0.9, z, 0.55, 0.7, 0.4, 'none');
    batch.cyl(mats.whitePaint, x - 0.12, 1.15, z + 0.1, 0.06, 0.08, 8, 'none');
    batch.cyl(mats.whitePaint, x + 0.12, 1.15, z + 0.1, 0.06, 0.08, 8, 'none');
  };
  for (const x of [-7.2, 7.2]) {
    for (let z = -70; z <= 60; z += 16) bollard(x, z);
  }
  hydrant(-9.2, 20);
  hydrant(9.4, -20);
  hydrant(-40, 16);
  hydrant(70, 18);
  hydrant(-70, -40);
  for (let i = 0; i < 8; i++) drum(-18 + (i % 4) * 0.7, 48 + Math.floor(i / 4) * 0.75, i % 2 === 0);
  for (let i = 0; i < 6; i++) drum(78 + (i % 3) * 0.7, 8 + Math.floor(i / 3) * 0.75, true);
  bin(-9.5, 4);
  bin(9.6, 36);
  bin(-50, 16);
  bench(-9.8, 28);
  bench(9.8, -8, 0);
  bench(-60, 16);
  extinguisher(-9, 12);
  extinguisher(9.2, 48);
  extinguisher(20, 58);
  extinguisher(-40, -12);
  eyewash(-12, -18);
  eyewash(22, 18);
  eyewash(70, -18);
  batch.box(mats.lineYellow, -16, 0.55, 46, 2.2, 0.9, 0.35, 'none');
  batch.box(mats.lineYellow, 68, 0.55, 24, 2.2, 0.9, 0.35, 'none');
  batch.box(mats.rust, -52, 1.35, 36, 2.4, 2.5, 6.2, 'both');
  batch.box(mats.tankBlue, -46, 1.35, 28, 2.4, 2.5, 6.2, 'both');
  col.addBox(-53.3, -50.7, 0, 2.6, 32.8, 39.2);
  col.addBox(-47.3, -44.7, 0, 2.6, 24.8, 31.2);
  batch.box(mats.rust, 16, 0.12, 22, 1.2, 0.12, 1, 'none');
  batch.box(mats.rust, 22, 0.12, -12, 1.2, 0.12, 1, 'none');
  for (let i = 0; i < 5; i++) {
    batch.box(mats.steelDark, 16, 0.35 + i * 0.28, 22, 0.08, 0.06, 0.7, 'none');
  }
  const bike = (x: number, z: number) => {
    batch.cyl(mats.rubber, x - 0.45, 0.32, z, 0.28, 0.06, 8, 'none', 'x');
    batch.cyl(mats.rubber, x + 0.45, 0.32, z, 0.28, 0.06, 8, 'none', 'x');
    batch.box(mats.steel, x, 0.45, z, 0.9, 0.05, 0.08, 'none');
  };
  bike(-10, 42);
  bike(-10.8, 42.4);
  bike(10, 52);
  bike(-30, 18);
}

const STREET_SIGNS = false;

function placeSigns(batch: Batcher, signs: SignTextures): void {
  const extra = {
    stop: board((ctx, w, h) => {
      ctx.fillStyle = '#c62828';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
        const x = w / 2 + Math.cos(a) * (w * 0.46);
        const y = h / 2 + Math.sin(a) * (h * 0.46);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 64px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STOP', w / 2, h / 2);
    }),
    s20: speed('20'),
    s30: speed('30'),
    epi: board((ctx, w, h) => panel(ctx, w, h, '#001489', '#faca30', 'EPI', 'OBLIGATOIRES')),
    atex: board((ctx, w, h) => panel(ctx, w, h, '#111', '#faca30', 'ZONE ATEX', '1')),
    meet: board((ctx, w, h) => panel(ctx, w, h, '#1b5e20', '#fff', 'RASSEMBLEMENT', 'POINT M1')),
    unitAdn: board((ctx, w, h) => panel(ctx, w, h, '#001489', '#faca30', 'UNITÉ ADN', 'C-101')),
    unitHmd: board((ctx, w, h) => panel(ctx, w, h, '#001489', '#faca30', 'UNITÉ HMD', 'S-201')),
    sortie: board((ctx, w, h) => panel(ctx, w, h, '#001489', '#faca30', 'SORTIE', '→ PORTAIL')),
    cross: board((ctx, w, h) => {
      ctx.fillStyle = '#0033a0';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff';
      ctx.fillRect(w * 0.42, h * 0.12, w * 0.16, h * 0.76);
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.28, w * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }),
  };
  // Maxime: no street signs on the site (stop, speed, crossings, direction boards...)
  const posts: Array<[CanvasTexture, number, number, number, number, number, number]> = !STREET_SIGNS ? [] : [
    [extra.stop, -6.8, 2.15, 16, -0.4, 0.72, 0.72],
    [extra.stop, 6.8, 2.15, 0, 2.6, 0.72, 0.72],
    [extra.stop, -6.8, 2.15, -86, 0.6, 0.72, 0.72],
    [extra.s20, -9.4, 2.3, 48, Math.PI, 0.62, 0.78],
    [extra.s30, 9.4, 2.3, -40, 0, 0.62, 0.78],
    [extra.s20, 40, 2.3, 16.2, 0, 0.62, 0.78],
    [extra.epi, -9.2, 2.2, 64, Math.PI / 2, 0.9, 0.7],
    [extra.atex, 28, 2.2, -20, Math.PI, 0.9, 0.7],
    [extra.atex, -20, 2.2, -30, 0, 0.9, 0.7],
    [extra.meet, -14, 2.3, 86, Math.PI, 1.3, 0.7],
    [extra.meet, 80, 2.3, 60, -Math.PI / 2, 1.3, 0.7],
    [extra.unitAdn, -70, 2.4, -36, Math.PI / 2, 1.4, 0.7],
    [extra.unitHmd, 36, 2.4, -28, Math.PI, 1.4, 0.7],
    [extra.sortie, 0, 2.5, 70, 0, 1.5, 0.62],
    [extra.cross, -9.6, 2.15, 14, Math.PI / 2, 0.62, 0.62],
    [extra.cross, 9.6, 2.15, -73, -Math.PI / 2, 0.62, 0.62],
    [signs.danger, -55, 2.2, 14, 0, 1.1, 0.7],
    [signs.smoke, 55, 2.2, 16, Math.PI, 1.1, 0.7],
    [signs.logo, -30, 2.4, -70, 0, 1.6, 0.4],
    [signs.logo, 48, 2.4, 18, -Math.PI / 2, 1.6, 0.4],
  ];
  for (const [tex, x, y, z, yaw, w, h] of posts) {
    batch.cyl(mats.steelDark, x, y * 0.45, z, 0.05, y * 0.9, 6, 'none');
    const mesh = new InstancedMesh(new BoxGeometry(w, h, 0.04), basicSign(tex), 1);
    const dummy = new Object3D();
    dummy.position.set(x, y, z);
    dummy.rotation.y = yaw;
    dummy.updateMatrix();
    mesh.setMatrixAt(0, dummy.matrix);
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    batchHost.add(mesh);
  }
}

const batchHost = new Group();

function board(paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  return signTex(paint, 512, 512);
}

function panel(ctx: CanvasRenderingContext2D, w: number, h: number, bg: string, accent: string, title: string, sub: string): void {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 28, h);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 72px "Barlow Condensed", sans-serif';
  ctx.fillText(title, w / 2 + 8, h * 0.4);
  ctx.fillStyle = accent;
  ctx.font = '600 40px "Barlow Condensed", sans-serif';
  ctx.fillText(sub, w / 2 + 8, h * 0.68);
}

function speed(n: string): CanvasTexture {
  return board((ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c62828';
    ctx.lineWidth = 28;
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.font = '700 150px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(n, w / 2, h / 2);
  });
}

function windsocks(group: Group): Object3D[] {
  const socks: Object3D[] = [];
  for (const [x, z] of [[-20, 70], [60, -10], [-80, -70]] as V2[]) {
    const pole = new Object3D();
    const mast = new InstancedMesh(new CylinderGeometry(0.06, 0.08, 6, 6), mats.steelDark, 1);
    const dummy = new Object3D();
    dummy.position.set(x, 3, z);
    dummy.updateMatrix();
    mast.setMatrixAt(0, dummy.matrix);
    const sock = new Object3D();
    sock.position.set(x, 6, z);
    const cone = new InstancedMesh(new ConeGeometry(0.28, 1.1, 8), mats.orange, 1);
    const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    const m = new Matrix4().compose(new Vector3(0.55, 0, 0), q, new Vector3(1, 1, 1));
    cone.setMatrixAt(0, m);
    sock.add(cone);
    group.add(mast, sock);
    socks.push(sock);
    void pole;
  }
  return socks;
}

function makeTraffic(group: Group) {
  const routes = {
    avenue: loop([[2.4, 62], [2.4, -66], [-2.4, -66], [-2.4, 62]]),
    center: loop([[-86, 6.3], [86, 6.3], [86, 9.9], [-86, 9.9]]),
    north: loop([[-86, -80.7], [86, -80.7], [86, -77.3], [-86, -77.3]]),
    ring: loop([
      [-97.4, 50],
      [-97.4, -58],
      [-80, -77.3],
      [86, -77.3],
      [100.5, -50],
      [100.5, 40],
      [80, 9.9],
      [-80, 6.3],
      [-97.4, 18],
    ]),
  };
  const specs: Array<[Kind, Route, number, number]> = [
    ['car', routes.avenue, 0, 9],
    ['van', routes.avenue, 40, 8],
    ['car', routes.center, 10, 8.5],
    ['flatbed', routes.center, 70, 6.5],
    ['tanker', routes.north, 5, 6],
    ['car', routes.north, 55, 9],
    ['tanker', routes.ring, 0, 6.2],
    ['truck', routes.ring, 80, 6.4],
    ['van', routes.ring, 140, 7.5],
  ];
  const vehicles: Vehicle[] = specs.map(([kind, route, dist, cruise]) => {
    const size = vehicleGeo(kind);
    const at = sample(route, dist);
    return {
      kind,
      route,
      dist,
      cruise,
      speed: cruise,
      wait: 0,
      hold: -1,
      x: at.x,
      z: at.z,
      yaw: at.yaw,
      len: size.len,
      wid: size.wid,
      axles: size.axles,
      bits: trimOf(kind),
    };
  });
  const colors: Record<Kind, MeshStandardMaterial> = {
    car: new MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.32, metalness: 0.5 }),
    van: new MeshStandardMaterial({ color: 0xc5d0da, roughness: 0.38, metalness: 0.4 }),
    truck: new MeshStandardMaterial({ color: 0x12307a, roughness: 0.4, metalness: 0.45 }),
    tanker: new MeshStandardMaterial({ color: 0xe7e1d4, roughness: 0.36, metalness: 0.55 }),
    flatbed: new MeshStandardMaterial({ color: 0xb4532a, roughness: 0.45, metalness: 0.35 }),
  };
  const meshes = new Map<Kind, InstancedMesh>();
  for (const kind of ['car', 'van', 'truck', 'tanker', 'flatbed'] as Kind[]) {
    const count = vehicles.filter((v) => v.kind === kind).length;
    const mesh = new InstancedMesh(vehicleGeo(kind).geo, colors[kind], count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    meshes.set(kind, mesh);
  }
  const dummy = new Object3D();
  const parked = [
    [-42, 24, 1.57],
    [-36, 24, 1.57],
    [-30, 24, 1.57],
    [-42, 36, -1.57],
    [-36, 36, -1.57],
    [-30, 36, -1.57],
  ] as const;
  const parkedMesh = new InstancedMesh(vehicleGeo('car').geo, new MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.3 }), parked.length);
  parkedMesh.castShadow = true;
  parked.forEach(([x, z, yaw], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    parkedMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(parkedMesh);
  const tireGeo = new CylinderGeometry(1, 1, 0.22, 12);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new CylinderGeometry(0.52, 0.52, 0.24, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const yard: Array<{ kind: Kind; x: number; z: number; yaw: number }> = [
    { kind: 'tanker', x: -52, z: 30, yaw: Math.PI },
    { kind: 'truck', x: -52, z: 42, yaw: Math.PI },
    { kind: 'flatbed', x: -64, z: 34, yaw: 0 },
    { kind: 'car', x: -40, z: 26, yaw: Math.PI },
  ];
  const movingWheels = vehicles.reduce((sum, v) => sum + v.axles.length, 0);
  const yardWheels = yard.reduce((sum, spot) => sum + vehicleGeo(spot.kind).axles.length, 0);
  const tires = new InstancedMesh(
    tireGeo,
    new MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.86, metalness: 0.04 }),
    movingWheels + parked.length * 4 + yardWheels,
  );
  const rims = new InstancedMesh(
    rimGeo,
    new MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.28, metalness: 0.8 }),
    movingWheels + parked.length * 4 + yardWheels,
  );
  tires.frustumCulled = false;
  rims.frustumCulled = false;
  group.add(tires, rims);
  parked.forEach(([x, z, yaw], i) => {
    const axles = [axle(0.78, 0.9), axle(-0.78, 0.9), axle(0.78, -0.8), axle(-0.78, -0.8)];
    axles.forEach((w, k) => {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      dummy.position.set(x + c * w.lx + s * w.lz, w.y, z - s * w.lx + c * w.lz);
      dummy.rotation.set(0, 0, 0);
      dummy.rotateY(yaw);
      dummy.scale.set(w.r, w.r, w.r);
      dummy.updateMatrix();
      tires.setMatrixAt(movingWheels + i * 4 + k, dummy.matrix);
      rims.setMatrixAt(movingWheels + i * 4 + k, dummy.matrix);
    });
  });
  const trimNames: Trim[] = ['glass', 'head', 'tail', 'mirror', 'plate', 'adr'];
  const trimMat: Record<Trim, MeshStandardMaterial> = {
    glass: new MeshStandardMaterial({ color: 0x163040, roughness: 0.05, metalness: 0.65, transparent: true, opacity: 0.55 }),
    head: new MeshStandardMaterial({ color: 0xfff6df, emissive: 0xfff1c9, emissiveIntensity: 1.6, roughness: 0.2 }),
    tail: new MeshStandardMaterial({ color: 0xd31212, emissive: 0xff2a2a, emissiveIntensity: 1.2, roughness: 0.35 }),
    mirror: new MeshStandardMaterial({ color: 0x1c2126, roughness: 0.2, metalness: 0.75 }),
    plate: new MeshStandardMaterial({ color: 0xf7f3e6, roughness: 0.4, metalness: 0.05 }),
    adr: new MeshStandardMaterial({ color: 0xff6a00, emissive: 0xff5a00, emissiveIntensity: 0.45, roughness: 0.4 }),
  };
  const unit = new BoxGeometry(1, 1, 1);
  const trimMesh = new Map<Trim, InstancedMesh>();
  const movingTrim = (name: Trim) => vehicles.reduce((sum, v) => sum + v.bits.filter((bit) => bit.trim === name).length, 0);
  const staticTrim = (name: Trim) =>
    parked.length * trimOf('car').filter((bit) => bit.trim === name).length +
    yard.reduce((sum, spot) => sum + trimOf(spot.kind).filter((bit) => bit.trim === name).length, 0);
  for (const name of trimNames) {
    const mesh = new InstancedMesh(unit, trimMat[name], Math.max(1, movingTrim(name) + staticTrim(name)));
    mesh.frustumCulled = false;
    group.add(mesh);
    trimMesh.set(name, mesh);
  }
  const stamp = (mesh: InstancedMesh, index: number, ox: number, oz: number, yaw: number, bit: Bit) => {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    dummy.position.set(ox + c * bit.x + s * bit.z, bit.y, oz - s * bit.x + c * bit.z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(bit.w, bit.h, bit.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  const trimCursor: Record<Trim, number> = { glass: 0, head: 0, tail: 0, mirror: 0, plate: 0, adr: 0 };
  for (const name of trimNames) trimCursor[name] = movingTrim(name);
  parked.forEach(([x, z, yaw]) => {
    for (const bit of trimOf('car')) {
      const mesh = trimMesh.get(bit.trim);
      if (!mesh) continue;
      stamp(mesh, trimCursor[bit.trim]++, x, z, yaw, bit);
    }
  });
  let yardWheel = movingWheels + parked.length * 4;
  for (const spot of yard) {
    const size = vehicleGeo(spot.kind);
    const body = new InstancedMesh(size.geo, colors[spot.kind], 1);
    body.castShadow = true;
    dummy.position.set(spot.x, 0, spot.z);
    dummy.rotation.set(0, spot.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    body.setMatrixAt(0, dummy.matrix);
    group.add(body);
    for (const w of size.axles) {
      const c = Math.cos(spot.yaw);
      const s = Math.sin(spot.yaw);
      dummy.position.set(spot.x + c * w.lx + s * w.lz, w.y, spot.z - s * w.lx + c * w.lz);
      dummy.rotation.set(0, spot.yaw, 0);
      dummy.scale.set(w.r, w.r, w.r);
      dummy.updateMatrix();
      tires.setMatrixAt(yardWheel, dummy.matrix);
      rims.setMatrixAt(yardWheel, dummy.matrix);
      yardWheel += 1;
    }
    for (const bit of trimOf(spot.kind)) {
      const mesh = trimMesh.get(bit.trim);
      if (!mesh) continue;
      stamp(mesh, trimCursor[bit.trim]++, spot.x, spot.z, spot.yaw, bit);
    }
  }
  for (const mesh of trimMesh.values()) mesh.instanceMatrix.needsUpdate = true;

  function step(dt: number, px: number, pz: number): void {
    for (const v of vehicles) {
      const ahead = sample(v.route, v.dist + 6);
      let brake = false;
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const dx = px - v.x;
      const dz = pz - v.z;
      const forward = dx * fx + dz * fz;
      const side = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
      if (forward > 0 && forward < 12 && Math.abs(side) < 2.4) brake = true;
      let stopId = -1;
      let stopD = 7;
      for (let i = 0; i < STOPS.length; i++) {
        const d = Math.hypot(ahead.x - STOPS[i][0], ahead.z - STOPS[i][1]);
        if (d < stopD) {
          stopD = d;
          stopId = i;
        }
      }
      if (stopId >= 0 && stopId !== v.hold) brake = true;
      if (stopId < 0 || Math.hypot(v.x - (STOPS[v.hold]?.[0] ?? 999), v.z - (STOPS[v.hold]?.[1] ?? 999)) > 16) {
        if (stopId < 0) v.hold = -1;
      }
      const target = brake ? 0 : v.cruise;
      v.speed += (target - v.speed) * Math.min(1, dt * 2.2);
      if (brake && v.speed < 0.35 && stopId >= 0) {
        v.wait += dt;
        if (v.wait > 0.85) {
          v.hold = stopId;
          v.wait = 0;
        }
      } else if (!brake) v.wait = 0;
      const stepDist = v.speed * dt;
      const next = sample(v.route, v.dist + stepDist);
      if (!overlaps(v, next.x, next.z, px, pz, 0.55)) {
        v.dist += stepDist;
        v.x = next.x;
        v.z = next.z;
        v.yaw = next.yaw;
      } else {
        v.speed = 0;
      }
    }
    const cursor: Record<Kind, number> = { car: 0, van: 0, truck: 0, tanker: 0, flatbed: 0 };
    const liveTrim: Record<Trim, number> = { glass: 0, head: 0, tail: 0, mirror: 0, plate: 0, adr: 0 };
    let wi = 0;
    for (const v of vehicles) {
      const mesh = meshes.get(v.kind);
      if (!mesh) continue;
      const i = cursor[v.kind]++;
      const far = Math.hypot(v.x - px, v.z - pz) > 130;
      dummy.position.set(v.x, 0, v.z);
      dummy.rotation.set(0, v.yaw, 0);
      dummy.scale.setScalar(far ? 0.001 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      if (far) {
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        for (const w of v.axles) {
          tires.setMatrixAt(wi, dummy.matrix);
          rims.setMatrixAt(wi, dummy.matrix);
          wi += 1;
          void w;
        }
        for (const bit of v.bits) {
          const mesh = trimMesh.get(bit.trim);
          if (!mesh) continue;
          mesh.setMatrixAt(liveTrim[bit.trim]++, dummy.matrix);
        }
        continue;
      }
      for (const bit of v.bits) {
        const mesh = trimMesh.get(bit.trim);
        if (!mesh) continue;
        stamp(mesh, liveTrim[bit.trim]++, v.x, v.z, v.yaw, bit);
      }
      const spin = v.dist / 0.38;
      const c = Math.cos(v.yaw);
      const s = Math.sin(v.yaw);
      for (const w of v.axles) {
        dummy.position.set(v.x + c * w.lx + s * w.lz, w.y, v.z - s * w.lx + c * w.lz);
        dummy.rotation.set(0, 0, 0);
        dummy.rotateY(v.yaw);
        dummy.rotateX(spin);
        dummy.scale.set(w.r, w.r, w.r);
        dummy.updateMatrix();
        tires.setMatrixAt(wi, dummy.matrix);
        rims.setMatrixAt(wi, dummy.matrix);
        wi += 1;
      }
    }
    tires.instanceMatrix.needsUpdate = true;
    rims.instanceMatrix.needsUpdate = true;
    for (const mesh of trimMesh.values()) mesh.instanceMatrix.needsUpdate = true;
  }

  function boxes(): VehicleBox[] {
    return vehicles.map((v) => ({
      x: v.x,
      z: v.z,
      yaw: v.yaw,
      hx: v.wid * 0.5,
      hz: v.len * 0.5,
      minY: 0.2,
      maxY: v.kind === 'car' ? 1.6 : 2.5,
    }));
  }

  return { step, boxes };
}

function processDetail(batch: Batcher): void {
  const tanks: Array<[number, number, number, number]> = [
    [42, -62, 6, 11],
    [60, -66, 5, 9.5],
    [48, -44, 4.6, 8],
    [63, -48, 4.1, 10],
  ];
  for (const [x, z, r, h] of tanks) {
    batch.cyl(mats.steel, x, h * 0.18, z, r + 0.18, 0.14, 14, 'both');
    batch.cyl(mats.steel, x, h * 0.72, z, r + 0.12, 0.12, 14, 'both');
    batch.cyl(mats.pipeWhite, x, h + 0.4, z, 0.18, 0.8, 8, 'none');
    batch.cyl(mats.lineYellow, x + r + 0.35, h * 0.48, z, 0.26, 0.06, 8, 'none', 'x');
    batch.cyl(mats.steel, x + r + 0.15, h * 0.48, z, 0.12, 0.7, 8, 'none', 'x');
  }
  const columns: Array<[number, number, number, number]> = [
    [-64, -56, 2.15, 26],
    [-48, -50, 1.7, 18],
    [-34, -58, 1.9, 22],
    [-22, -44, 1.5, 15],
  ];
  for (const [x, z, r, h] of columns) {
    batch.cyl(mats.whitePaint, x, h * 0.42, z, r + 0.07, h * 0.22, 12, 'none');
    batch.cyl(mats.steel, x, 3.1, z, r + 0.24, 0.18, 12, 'both');
    batch.cyl(mats.steel, x, h * 0.78, z, r + 0.16, 0.14, 12, 'none');
  }
  for (let x = -80; x <= 16; x += 16) {
    batch.cyl(mats.steel, x, 5.15, -26.35, 0.24, 0.1, 8, 'none', 'x');
    batch.cyl(mats.steel, x, 7.55, -26.15, 0.2, 0.08, 8, 'none', 'x');
    batch.cyl(mats.lineYellow, x, 5.15, -25.85, 0.2, 0.08, 8, 'none', 'x');
  }
  for (let i = 0; i < 5; i++) {
    const x = 28 + i * 6.4;
    batch.box(mats.tankBlue, x, 3.4, 50.08, 2.4, 1.35, 0.08, 'none');
    batch.box(mats.tankBlue, x, 3.4, 29.92, 2.4, 1.35, 0.08, 'none');
    batch.box(mats.steelDark, x, 3.4, 50.12, 2.55, 1.5, 0.04, 'none');
  }
}
