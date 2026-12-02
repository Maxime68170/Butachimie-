/**
 * Three open utility cars parked in front of the LEC: arcade driving (one
 * driver, up to three passengers), network-friendly state (the driver is
 * authoritative, everybody else interpolates), cheap meshes (a handful of merged
 * geometries per car, shared materials).
 */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createBuffer, INTERP_DELAY, pushSample, sampleAt, type Sample } from '../../shared/interp.mjs';
import { brandLogo } from './brand';
import type { Collision, VehicleBox } from './collision';
import { zones } from './layout';

export const CAR_COUNT = 3;
/** Seat 0 is the driver (left, France), 1 front passenger, 2 and 3 rear bench. */
export const SEATS = [
  { x: 0.42, z: 0.42 },
  { x: -0.42, z: 0.42 },
  { x: 0.42, z: -0.72 },
  { x: -0.42, z: -0.72 },
];
/** Parked west of the LEC, at its north end: three cars in a row, noses to the west lane. */
export const PARKING = [
  { x: zones.sdc.minX - 4.9, z: zones.sdc.minZ + 3.6, yaw: -Math.PI / 2 },
  { x: zones.sdc.minX - 4.9, z: zones.sdc.minZ + 7.3, yaw: -Math.PI / 2 },
  { x: zones.sdc.minX - 4.9, z: zones.sdc.minZ + 11.0, yaw: -Math.PI / 2 },
];
const COLORS = [0xf1f3f4, 0xf2c300, 0x0b1c9a];
const MAX_FWD = 13.5;
const MAX_REV = 4.5;
const WHEELBASE = 2.6;
const HALF_W = 0.95;
const HALF_L = 2.1;
const PROBES: Array<[number, number]> = [
  [-0.62, -1.75], [0.62, -1.75], [-0.62, 1.75], [0.62, 1.75], [-0.62, 0], [0.62, 0], [0, 1.95], [0, -1.95],
];

export type DriveInput = { throttle: number; steer: number };

type Car = {
  group: Group;
  front: Group[];
  rolls: Mesh[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  spin: number;
  seats: Array<string | null>;
  buf: Sample[];
  lamps: Mesh[];
};

export type Vehicles = {
  object: Group;
  /** Pose of car i. */
  pose: (i: number) => { x: number; z: number; yaw: number; speed: number };
  seatsOf: (i: number) => Array<string | null>;
  setSeat: (i: number, seat: number, id: string | null) => void;
  clearSeatsOf: (id: string) => void;
  /** Drops every seat holder but `id` (when the room is left). */
  keepOnly: (id: string) => void;
  /** World position and heading of a seat. */
  seatWorld: (i: number, seat: number) => { x: number; y: number; z: number; yaw: number };
  /** Closest car in reach and its best free seat, or null. */
  nearest: (x: number, z: number) => { car: number; seat: number; d: number } | null;
  pushRemote: (i: number, x: number, z: number, yaw: number, v: number, now: number) => void;
  snap: (i: number, x: number, z: number, yaw: number) => void;
  /** Local driver physics. Returns the impact speed when the car hit something. */
  drive: (i: number, dt: number, input: DriveInput, col: Collision) => number;
  update: (dt: number, now: number, localCar: number) => void;
  boxes: (skip: number) => VehicleBox[];
  /** For sound: one entry per car. */
  engines: () => Array<{ x: number; z: number; speed: number; running: boolean }>;
  /** Whether a pose is clear of walls (used when stepping out). */
  free: (col: Collision, x: number, z: number, yaw: number) => boolean;
};

function decal(text: boolean): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 1024, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 1008, 240, 60);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#001489';
    ctx.stroke();
    try {
      const logo = brandLogo();
      const w = 880;
      const h = (w * logo.naturalHeight) / Math.max(1, logo.naturalWidth || 301);
      const hh = Number.isFinite(h) && h > 0 ? h : 114;
      ctx.drawImage(logo, 72, text ? 40 : 128 - hh / 2, w, hh);
    } catch {
      ctx.fillStyle = '#001489';
      ctx.font = '700 120px sans-serif';
      ctx.fillText('BUTACHIMIE', 90, 160);
    }
    if (text) {
      ctx.fillStyle = '#001489';
      ctx.font = '700 62px "Barlow Condensed", Arial Narrow, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CHALAMPÉ  ·  SERVICE SITE', 512, 214);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const dark = new MeshStandardMaterial({ color: 0x15181b, roughness: 0.6, metalness: 0.2 });
const seatMat = new MeshStandardMaterial({ color: 0x252d38, roughness: 0.8 });
const glass = new MeshStandardMaterial({ color: 0xbfe0ee, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: DoubleSide });
const tyre = new MeshStandardMaterial({ color: 0x0e0f10, roughness: 0.9 });
const hub = new MeshStandardMaterial({ color: 0xc7ccd1, roughness: 0.3, metalness: 0.8 });
const headMat = new MeshBasicMaterial({ color: 0xfff6d6 });
const tailMat = new MeshBasicMaterial({ color: 0xd8261c });

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function merged(geos: BufferGeometry[], mat: Material, shadow = true): Mesh {
  const mesh = new Mesh(mergeGeometries(geos, false), mat);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

export function createVehicles(): Vehicles {
  const object = new Group();
  const cars: Car[] = [];
  const doorTex = decal(false);
  const hoodTex = decal(true);
  const doorMat = new MeshBasicMaterial({ map: doorTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide });
  const hoodMat = new MeshBasicMaterial({ map: hoodTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide });

  for (let i = 0; i < CAR_COUNT; i++) {
    const group = new Group();
    const paint = new MeshStandardMaterial({ color: COLORS[i], roughness: 0.32, metalness: 0.35 });
    const body: BufferGeometry[] = [
      boxAt(1.8, 0.1, 4.2, 0, 0.4, 0),
      boxAt(0.1, 0.52, 4.2, 0.85, 0.7, 0),
      boxAt(0.1, 0.52, 4.2, -0.85, 0.7, 0),
      boxAt(1.8, 0.56, 1.5, 0, 0.68, 1.35),
      boxAt(1.8, 0.56, 1.2, 0, 0.68, -1.5),
      boxAt(1.7, 0.1, 1.4, 0, 1.0, 1.35),
      boxAt(1.7, 0.1, 1.0, 0, 1.0, -1.5),
      boxAt(0.1, 0.12, 2.2, 0.85, 1.0, -0.15),
      boxAt(0.1, 0.12, 2.2, -0.85, 1.0, -0.15),
    ];
    const trim: BufferGeometry[] = [
      boxAt(1.86, 0.2, 0.16, 0, 0.42, 2.14),
      boxAt(1.86, 0.2, 0.16, 0, 0.42, -2.14),
      boxAt(1.0, 0.24, 0.06, 0, 0.78, 2.1),
      boxAt(1.6, 0.04, 1.3, 0, 0.5, -0.15),
      boxAt(1.7, 0.05, 0.06, 0, 1.05, 0.65),
      boxAt(0.05, 0.62, 0.05, 0.84, 1.32, 0.68),
      boxAt(0.05, 0.62, 0.05, -0.84, 1.32, 0.68),
      boxAt(1.7, 0.05, 0.05, 0, 1.62, 0.52),
    ];
    const seats: BufferGeometry[] = [];
    for (const s of [SEATS[0], SEATS[1]]) {
      seats.push(boxAt(0.5, 0.12, 0.5, s.x, 0.52, s.z - 0.05));
      seats.push(boxAt(0.5, 0.5, 0.1, s.x, 0.82, s.z - 0.34));
    }
    seats.push(boxAt(1.45, 0.12, 0.5, 0, 0.52, -0.72));
    seats.push(boxAt(1.45, 0.5, 0.1, 0, 0.82, -1.0));
    group.add(merged(body, paint), merged(trim, dark), merged(seats, seatMat, false));
    const wind = new Mesh(new PlaneGeometry(1.66, 0.6), glass);
    wind.position.set(0, 1.33, 0.58);
    wind.rotation.x = -0.45;
    group.add(wind);

    const lamps: Mesh[] = [];
    for (const x of [-0.62, 0.62]) {
      const head = new Mesh(new BoxGeometry(0.3, 0.14, 0.05), headMat);
      head.position.set(x, 0.86, 2.11);
      const tail = new Mesh(new BoxGeometry(0.26, 0.12, 0.05), tailMat);
      tail.position.set(x, 0.82, -2.11);
      group.add(head, tail);
      lamps.push(head, tail);
    }

    const rolls: Mesh[] = [];
    const front: Group[] = [];
    for (const [x, z] of [[0.95, 1.3], [-0.95, 1.3], [0.95, -1.3], [-0.95, -1.3]]) {
      const pivot = new Group();
      pivot.position.set(x, 0.34, z);
      const roll = new Mesh(new CylinderGeometry(0.34, 0.34, 0.26, 16), tyre);
      roll.rotation.z = Math.PI / 2;
      roll.castShadow = true;
      const cap = new Mesh(new CylinderGeometry(0.17, 0.17, 0.27, 10), hub);
      roll.add(cap);
      pivot.add(roll);
      group.add(pivot);
      rolls.push(roll);
      if (z > 0) front.push(pivot);
    }

    // logo on both doors and on the hood
    for (const side of [1, -1]) {
      const d = new Mesh(new PlaneGeometry(1.5, 0.375), doorMat);
      d.position.set(side * 0.912, 0.72, -0.1);
      d.rotation.y = side * (Math.PI / 2);
      group.add(d);
    }
    const hood = new Mesh(new PlaneGeometry(1.4, 0.35), hoodMat);
    hood.position.set(0, 1.056, 1.35);
    hood.rotation.set(-Math.PI / 2, 0, Math.PI);
    group.add(hood);
    const rear = new Mesh(new PlaneGeometry(1.4, 0.35), hoodMat);
    rear.position.set(0, 1.056, -1.5);
    rear.rotation.set(-Math.PI / 2, 0, Math.PI);
    group.add(rear);

    const p = PARKING[i];
    group.position.set(p.x, 0, p.z);
    group.rotation.y = p.yaw;
    object.add(group);
    cars.push({
      group, front, rolls, lamps,
      x: p.x, z: p.z, yaw: p.yaw, speed: 0, steer: 0, spin: 0,
      seats: [null, null, null, null],
      buf: createBuffer(),
    });
  }

  function freeAt(col: Collision, x: number, z: number, yaw: number): boolean {
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    for (const [lx, lz] of PROBES) {
      const px = x + lx * c + lz * s;
      const pz = z - lx * s + lz * c;
      if (col.blocked(px, pz, 0)) return false;
    }
    return true;
  }

  return {
    object,
    pose: (i) => ({ x: cars[i].x, z: cars[i].z, yaw: cars[i].yaw, speed: cars[i].speed }),
    seatsOf: (i) => cars[i].seats,
    setSeat(i, seat, id) {
      if (cars[i] && seat >= 0 && seat < 4) cars[i].seats[seat] = id;
    },
    clearSeatsOf(id) {
      for (const car of cars) car.seats = car.seats.map((s) => (s === id ? null : s));
    },
    keepOnly(id) {
      for (const car of cars) car.seats = car.seats.map((s) => (s === id ? s : null));
    },
    seatWorld(i, seat) {
      const car = cars[i];
      const s = SEATS[seat] ?? SEATS[0];
      const sin = Math.sin(car.yaw);
      const cos = Math.cos(car.yaw);
      // local +x is the car's left, which is (cos, -sin) in the world
      return { x: car.x + s.x * cos + s.z * sin, y: 0.2, z: car.z - s.x * sin + s.z * cos, yaw: car.yaw };
    },
    nearest(x, z) {
      let best: { car: number; seat: number; d: number } | null = null;
      cars.forEach((car, i) => {
        const dx = x - car.x;
        const dz = z - car.z;
        const sin = Math.sin(car.yaw);
        const cos = Math.cos(car.yaw);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const d = Math.hypot(Math.max(0, Math.abs(lx) - HALF_W), Math.max(0, Math.abs(lz) - HALF_L));
        if (d > 2.4) return;
        let seat = car.seats.findIndex((s) => s === null);
        if (seat < 0) return;
        if (seat > 0 && car.seats[0] !== null) {
          // passengers sit on the side the player stands on
          const wantLeft = lx > 0;
          const order = wantLeft ? [2, 0, 3, 1] : [1, 3, 0, 2];
          seat = order.find((s) => car.seats[s] === null && s > 0) ?? seat;
        }
        if (!best || d < best.d) best = { car: i, seat, d };
      });
      return best;
    },
    pushRemote(i, x, z, yaw, v, now) {
      const car = cars[i];
      if (!car) return;
      car.speed = v;
      pushSample(car.buf, { t: now, x, y: 0, z, yaw, anim: 'idle' });
    },
    snap(i, x, z, yaw) {
      const car = cars[i];
      if (!car) return;
      car.x = x;
      car.z = z;
      car.yaw = yaw;
      car.speed = 0;
      car.buf.length = 0;
    },
    drive(i, dt, input, col) {
      const car = cars[i];
      const slices = Math.max(1, Math.ceil(dt / 0.02));
      const h = dt / slices;
      let impact = 0;
      for (let n = 0; n < slices; n++) {
        const throttle = Math.max(-1, Math.min(1, input.throttle));
        const braking = (throttle > 0.05 && car.speed < -0.3) || (throttle < -0.05 && car.speed > 0.3);
        if (braking) {
          car.speed += (car.speed > 0 ? -1 : 1) * 17 * h;
        } else if (Math.abs(throttle) < 0.05) {
          const drag = 3.2 * h;
          car.speed = Math.abs(car.speed) <= drag ? 0 : car.speed - Math.sign(car.speed) * drag;
        } else {
          const target = throttle > 0 ? throttle * MAX_FWD : throttle * MAX_REV;
          const rate = throttle > 0 ? 6.5 * (1.15 - Math.min(1, car.speed / MAX_FWD)) : 5;
          car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), rate * h);
        }
        const want = -Math.max(-1, Math.min(1, input.steer));
        car.steer += (want - car.steer) * Math.min(1, 7 * h);
        const limit = 0.62 / (1 + Math.abs(car.speed) * 0.14);
        const yawRate = (car.steer * limit * car.speed) / WHEELBASE * 1.0;
        const yaw = car.yaw + yawRate * h;
        const nx = car.x + Math.sin(yaw) * car.speed * h;
        const nz = car.z + Math.cos(yaw) * car.speed * h;
        if (freeAt(col, nx, nz, yaw)) {
          car.x = nx;
          car.z = nz;
          car.yaw = yaw;
        } else if (freeAt(col, nx, car.z, car.yaw)) {
          car.x = nx;
          car.speed *= 0.85;
        } else if (freeAt(col, car.x, nz, car.yaw)) {
          car.z = nz;
          car.speed *= 0.85;
        } else {
          impact = Math.max(impact, Math.abs(car.speed));
          car.speed = -car.speed * 0.25;
        }
      }
      return impact;
    },
    update(dt, now, localCar) {
      cars.forEach((car, i) => {
        if (i !== localCar && car.buf.length > 0) {
          const s = sampleAt(car.buf, now - INTERP_DELAY);
          if (s) {
            car.x = s.x;
            car.z = s.z;
            car.yaw = s.yaw;
          }
        }
        if (i !== localCar && car.buf.length <= 1 && car.seats[0] === null) car.speed = 0;
        car.group.position.set(car.x, 0, car.z);
        car.group.rotation.y = car.yaw;
        car.spin += (car.speed * dt) / 0.34;
        for (const roll of car.rolls) roll.rotation.x = car.spin;
        const steerAngle = i === localCar ? car.steer * 0.45 : 0;
        for (const p of car.front) p.rotation.y = steerAngle;
      });
    },
    boxes(skip) {
      return cars.map((car, i) => ({ car, i }))
        .filter((e) => e.i !== skip)
        .map(({ car }) => ({ x: car.x, z: car.z, yaw: car.yaw, hx: HALF_W - 0.05, hz: HALF_L - 0.05, minY: 0, maxY: 1.5 }));
    },
    engines() {
      return cars.map((car) => ({ x: car.x, z: car.z, speed: car.speed, running: car.seats[0] !== null }));
    },
    free: freeAt,
  };
}
