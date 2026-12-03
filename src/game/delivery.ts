/**
 * Taco courier waiting in front of the gatehouse, looking for équipe B ADN.
 * Parked just south of the fence, west of the walkway, clear of the tire fires.
 * Jeff can hop on the scooter (local only); the courier then runs after him.
 */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';
import type { Collision, VehicleBox } from './collision';
import { createCharacter, type Character } from './character';

/** Standing beside the scooter, south of the POSTE DE GARDE, outside the fence. */
export const COURIER_AT = { x: -51.2, z: 64.2 };
/** Scooter just west of the courier, nose pointing east, along the fence. */
export const SCOOTER_AT = { x: -52.85, z: 64.85 };
const HOME_YAW = Math.PI / 2;
const MAX_FWD = 18;
const MAX_REV = 5.5;
const WHEELBASE = 1.15;
const MOUNT_R = 2.4;
const CHASE = 10.6;
const FETCH = 8.4;
const WALK_BACK = 5.8;
const GIVE_UP = 95;
const PROBES: Array<[number, number]> = [
  [-0.22, -0.62], [0.22, -0.62], [-0.22, 0.72], [0.22, 0.72], [0, 0.82], [0, -0.7],
];

export type RideInput = { throttle: number; steer: number };

export type DeliveryRide = {
  object: Group;
  at: { x: number; z: number };
  scooterAt: { x: number; z: number };
  courier: Character;
  riding: () => boolean;
  idle: () => boolean;
  chasing: () => boolean;
  /** True once when Jeff just took the scooter (for the shout). */
  cry: () => boolean;
  near: (x: number, z: number) => boolean;
  mount: () => void;
  dismount: (col: Collision) => { x: number; y: number; z: number; yaw: number };
  drive: (dt: number, input: RideInput, col: Collision, indoor: (x: number, z: number) => boolean) => number;
  pose: () => { x: number; z: number; yaw: number; speed: number };
  seatWorld: () => { x: number; y: number; z: number; yaw: number };
  box: () => VehicleBox | null;
  engine: () => { speed: number; running: boolean };
  reset: () => void;
  update: (dt: number, px: number, pz: number) => void;
};

function mat(color: number, rough = 0.65, metal = 0.1): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function add(
  parent: Group,
  mesh: Mesh,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
): Mesh {
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tacoLabel(): MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c41e12';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#faca30';
  g.fillRect(8, 8, 240, 112);
  g.fillStyle = '#c41e12';
  g.font = 'bold 52px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('TACOS', 128, 64);
  const tex = new CanvasTexture(c);
  tex.anisotropy = 4;
  return new MeshStandardMaterial({ map: tex, roughness: 0.55 });
}

function buildScooter(): { root: Group; wheels: Mesh[]; kickstand: Mesh } {
  const root = new Group();
  const black = mat(0x1a1a1c, 0.45, 0.25);
  const body = mat(0xc41e12, 0.4, 0.15);
  const cream = mat(0xeee6d8, 0.55, 0.05);
  const steel = mat(0x8a9198, 0.35, 0.7);
  const rubber = mat(0x151515, 0.85, 0.05);
  const seat = mat(0x2a2420, 0.8, 0.05);

  // Built along +Z (forward). World yaw π/2 points the nose east.
  const deck = new Mesh(new BoxGeometry(0.32, 0.06, 0.95), body);
  add(root, deck, 0, 0.34, 0.05);
  add(root, new Mesh(new BoxGeometry(0.36, 0.04, 0.22), black), 0, 0.31, -0.48);

  const rearWheel = new Mesh(new CylinderGeometry(0.22, 0.22, 0.08, 16), rubber);
  rearWheel.rotation.z = Math.PI / 2;
  add(root, rearWheel, 0, 0.22, -0.52);
  const rearHub = new Mesh(new CylinderGeometry(0.08, 0.08, 0.1, 10), steel);
  rearHub.rotation.z = Math.PI / 2;
  add(root, rearHub, 0, 0.22, -0.52);

  const frontWheel = new Mesh(new CylinderGeometry(0.2, 0.2, 0.07, 16), rubber);
  frontWheel.rotation.z = Math.PI / 2;
  add(root, frontWheel, 0, 0.2, 0.78);
  const frontHub = new Mesh(new CylinderGeometry(0.07, 0.07, 0.09, 10), steel);
  frontHub.rotation.z = Math.PI / 2;
  add(root, frontHub, 0, 0.2, 0.78);

  // Fork / stem / handlebars
  add(root, new Mesh(new CylinderGeometry(0.025, 0.03, 0.85, 8), steel), 0, 0.72, 0.7);
  const bar = new Mesh(new CylinderGeometry(0.018, 0.018, 0.52, 8), black);
  bar.rotation.z = Math.PI / 2;
  add(root, bar, 0, 1.12, 0.68);
  add(root, new Mesh(new SphereGeometry(0.03, 8, 8), black), -0.26, 1.12, 0.68);
  add(root, new Mesh(new SphereGeometry(0.03, 8, 8), black), 0.26, 1.12, 0.68);
  // headlight + front plate
  add(root, new Mesh(new SphereGeometry(0.05, 8, 8), cream), 0, 0.72, 0.86);
  const fairing = new Mesh(new BoxGeometry(0.28, 0.22, 0.08), body);
  add(root, fairing, 0, 0.62, 0.8);

  // Seat and rear rack
  add(root, new Mesh(new BoxGeometry(0.22, 0.08, 0.32), seat), 0, 0.72, -0.28);
  add(root, new Mesh(new CylinderGeometry(0.02, 0.02, 0.34, 6), steel), 0, 0.54, -0.28);
  add(root, new Mesh(new BoxGeometry(0.3, 0.04, 0.24), black), 0, 0.82, -0.55);
  // Small delivery crate on the rack
  add(root, new Mesh(new BoxGeometry(0.28, 0.22, 0.22), mat(0x1a1a1c, 0.5)), 0, 0.95, -0.56);
  const tag = new Mesh(new BoxGeometry(0.2, 0.1, 0.01), tacoLabel());
  add(root, tag, 0, 0.97, -0.45);

  // Kickstand
  const stand = new Mesh(new CylinderGeometry(0.012, 0.012, 0.22, 6), steel);
  stand.rotation.z = 0.6;
  add(root, stand, 0.1, 0.18, -0.1);

  return { root, wheels: [rearWheel, frontWheel], kickstand: stand };
}

function dressCourier(person: Character): void {
  const head = person.root.getObjectByName('Head');
  const chest = person.root.getObjectByName('Chest');
  const gloss = mat(0x1c1c20, 0.25, 0.45);
  const visor = new MeshStandardMaterial({
    color: 0x15202a,
    roughness: 0.15,
    metalness: 0.4,
    transparent: true,
    opacity: 0.72,
  });
  if (head) {
    const shell = new Mesh(new SphereGeometry(0.15, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), gloss);
    shell.rotation.x = 0.12;
    shell.position.set(0, 0.16, 0.01);
    const brim = new Mesh(new SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.22), gloss);
    brim.rotation.x = 1.05;
    brim.position.set(0, 0.1, 0.02);
    const glass = new Mesh(new BoxGeometry(0.18, 0.07, 0.08), visor);
    glass.position.set(0, 0.13, 0.1);
    const stripe = new Mesh(new BoxGeometry(0.04, 0.03, 0.16), mat(0xfaca30, 0.4));
    stripe.position.set(0, 0.22, 0.02);
    head.add(shell, brim, glass, stripe);
  }
  if (chest) {
    const bag = new Mesh(new BoxGeometry(0.36, 0.4, 0.2), mat(0xc41e12, 0.55));
    bag.position.set(0, 0.02, -0.2);
    const lid = new Mesh(new BoxGeometry(0.38, 0.06, 0.22), mat(0x9a160e, 0.5));
    lid.position.set(0, 0.23, -0.2);
    const strapL = new Mesh(new BoxGeometry(0.05, 0.02, 0.42), mat(0x2a2420, 0.7));
    strapL.position.set(-0.1, 0.18, 0);
    const strapR = strapL.clone();
    strapR.position.x = 0.1;
    const label = new Mesh(new BoxGeometry(0.22, 0.1, 0.01), tacoLabel());
    label.position.set(0, 0.06, -0.305);
    chest.add(bag, lid, strapL, strapR, label);
  }
}

function freeScoot(
  col: Collision,
  x: number,
  z: number,
  yaw: number,
  indoor: (x: number, z: number) => boolean,
): boolean {
  if (indoor(x, z)) return false;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  for (const [lx, lz] of PROBES) {
    const px = x + lx * c + lz * s;
    const pz = z - lx * s + lz * c;
    if (indoor(px, pz) || col.blocked(px, pz, 0)) return false;
  }
  return true;
}

type Mood = 'idle' | 'chase' | 'recover' | 'return' | 'home';

export function createDelivery(col: Collision): DeliveryRide {
  const object = new Group();
  const built = buildScooter();
  const scooter = built.root;
  object.add(scooter);

  const scoot = { x: SCOOTER_AT.x, z: SCOOTER_AT.z, yaw: HOME_YAW, speed: 0, steer: 0, spin: 0 };
  const courierAt = { x: COURIER_AT.x, z: COURIER_AT.z };
  let riding = false;
  let mood: Mood = 'idle';
  let shout = false;
  let stuck = 0;

  const courier = createCharacter({
    simple: true,
    gear: false,
    skin: mat(0xc68642, 0.6),
    cloth: mat(0x1a1a1c, 0.7),
    hair: mat(0x1a1410, 0.8),
    shoes: mat(0x111111, 0.7),
    accent: mat(0xc41e12, 0.5),
  });
  dressCourier(courier);
  courier.root.position.set(courierAt.x, 0, courierAt.z);
  courier.setYaw(0.15);
  object.add(courier.root);

  function placeScooter(): void {
    scooter.position.set(scoot.x, 0, scoot.z);
    scooter.rotation.y = scoot.yaw;
    scooter.rotation.z = riding ? -scoot.steer * Math.min(1, Math.abs(scoot.speed) / 10) * 0.22 : 0;
    built.kickstand.visible = !riding && Math.abs(scoot.speed) < 0.4;
    for (const w of built.wheels) w.rotation.x = scoot.spin;
  }

  function parkHome(): void {
    scoot.x = SCOOTER_AT.x;
    scoot.z = SCOOTER_AT.z;
    scoot.yaw = HOME_YAW;
    scoot.speed = 0;
    scoot.steer = 0;
    riding = false;
    placeScooter();
  }

  function awayFromHome(): boolean {
    return Math.hypot(scoot.x - SCOOTER_AT.x, scoot.z - SCOOTER_AT.z) > 1.4;
  }

  function walkTo(dt: number, tx: number, tz: number, speed: number, run: boolean): boolean {
    const dx = tx - courierAt.x;
    const dz = tz - courierAt.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.28) {
      courier.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      return true;
    }
    const step = Math.min(d, speed * dt);
    const ux = dx / d;
    const uz = dz / d;
    const tryGo = (x: number, z: number) => !col.blocked(x, z, 0.05);
    let nx = courierAt.x + ux * step;
    let nz = courierAt.z + uz * step;
    if (!tryGo(nx, nz)) {
      let ok = false;
      const pxd = -uz;
      const pzd = ux;
      for (const s of [0.4, -0.4, 0.7, -0.7, 1.1, -1.1]) {
        const sx = courierAt.x + pxd * s + ux * step * 0.4;
        const sz = courierAt.z + pzd * s + uz * step * 0.4;
        if (tryGo(sx, sz)) {
          nx = sx;
          nz = sz;
          ok = true;
          break;
        }
      }
      if (!ok) {
        stuck += dt;
        nx = courierAt.x;
        nz = courierAt.z;
        if (stuck > 1.2) stuck = 0;
      } else stuck = 0;
    } else stuck = 0;
    if (nx !== courierAt.x || nz !== courierAt.z) {
      courierAt.x = nx;
      courierAt.z = nz;
    }
    const moving = Math.hypot(nx - (courierAt.x === nx ? nx - ux * step : courierAt.x), 0) >= 0 || stuck < 0.15;
    const actually = stuck < 0.15 && d > 0.28;
    courier.setYaw(Math.atan2(dx, dz));
    courier.root.position.set(courierAt.x, 0, courierAt.z);
    courier.update({ dt, speed: actually ? speed : 0, moving: actually, grounded: true, vy: 0, running: run && actually });
    return false;
  }

  placeScooter();

  return {
    object,
    at: courierAt,
    scooterAt: scoot,
    courier,
    riding: () => riding,
    idle: () => mood === 'idle' && !riding,
    chasing: () => mood === 'chase' && riding,
    cry() {
      if (!shout) return false;
      shout = false;
      return true;
    },
    near(x, z) {
      return !riding && Math.hypot(x - scoot.x, z - scoot.z) < MOUNT_R;
    },
    mount() {
      if (riding) return;
      riding = true;
      scoot.speed = 0;
      mood = 'chase';
      shout = true;
      placeScooter();
    },
    dismount(world) {
      riding = false;
      scoot.speed = 0;
      scoot.steer = 0;
      const s = Math.sin(scoot.yaw);
      const c = Math.cos(scoot.yaw);
      const spots: Array<[number, number]> = [[1.15, 0], [-1.15, 0], [0, -1.4], [0, 1.4]];
      let x = scoot.x + 1.2 * c;
      let z = scoot.z - 1.2 * s;
      for (const [lx, lz] of spots) {
        const px = scoot.x + lx * c + lz * s;
        const pz = scoot.z - lx * s + lz * c;
        if (!world.blocked(px, pz, 0)) {
          x = px;
          z = pz;
          break;
        }
      }
      placeScooter();
      mood = awayFromHome() ? 'recover' : 'home';
      return { x, y: 0, z, yaw: scoot.yaw };
    },
    drive(dt, input, world, indoor) {
      const slices = Math.max(1, Math.ceil(dt / 0.02));
      const h = dt / slices;
      let impact = 0;
      for (let n = 0; n < slices; n++) {
        const throttle = Math.max(-1, Math.min(1, input.throttle));
        const braking = (throttle > 0.05 && scoot.speed < -0.3) || (throttle < -0.05 && scoot.speed > 0.3);
        if (braking) {
          scoot.speed += (scoot.speed > 0 ? -1 : 1) * 20 * h;
        } else if (Math.abs(throttle) < 0.05) {
          const drag = 4.2 * h;
          scoot.speed = Math.abs(scoot.speed) <= drag ? 0 : scoot.speed - Math.sign(scoot.speed) * drag;
        } else {
          const target = throttle > 0 ? throttle * MAX_FWD : throttle * MAX_REV;
          const rate = throttle > 0 ? 8.5 * (1.12 - Math.min(1, scoot.speed / MAX_FWD)) : 6;
          scoot.speed += Math.sign(target - scoot.speed) * Math.min(Math.abs(target - scoot.speed), rate * h);
        }
        const want = -Math.max(-1, Math.min(1, input.steer));
        scoot.steer += (want - scoot.steer) * Math.min(1, 9 * h);
        const limit = 0.85 / (1 + Math.abs(scoot.speed) * 0.1);
        const yaw = scoot.yaw + ((scoot.steer * limit * scoot.speed) / WHEELBASE) * h;
        const nx = scoot.x + Math.sin(yaw) * scoot.speed * h;
        const nz = scoot.z + Math.cos(yaw) * scoot.speed * h;
        if (freeScoot(world, nx, nz, yaw, indoor)) {
          scoot.x = nx;
          scoot.z = nz;
          scoot.yaw = yaw;
        } else if (freeScoot(world, nx, scoot.z, scoot.yaw, indoor)) {
          scoot.x = nx;
          scoot.speed *= 0.82;
        } else if (freeScoot(world, scoot.x, nz, scoot.yaw, indoor)) {
          scoot.z = nz;
          scoot.speed *= 0.82;
        } else {
          impact = Math.max(impact, Math.abs(scoot.speed));
          scoot.speed = -scoot.speed * 0.22;
        }
      }
      scoot.spin += (scoot.speed * dt) / 0.21;
      placeScooter();
      return impact;
    },
    pose: () => ({ x: scoot.x, z: scoot.z, yaw: scoot.yaw, speed: scoot.speed }),
    seatWorld: () => ({ x: scoot.x, y: 0.42, z: scoot.z, yaw: scoot.yaw }),
    box() {
      if (riding) return null;
      return { x: scoot.x, z: scoot.z, yaw: scoot.yaw, hx: 0.28, hz: 0.78, minY: 0, maxY: 1.15 };
    },
    engine: () => ({ speed: scoot.speed, running: riding }),
    reset() {
      parkHome();
      courierAt.x = COURIER_AT.x;
      courierAt.z = COURIER_AT.z;
      courier.root.position.set(courierAt.x, 0, courierAt.z);
      courier.setYaw(0.15);
      mood = 'idle';
      shout = false;
      stuck = 0;
    },
    update(dt, px, pz) {
      const far = Math.hypot(px - courierAt.x, pz - courierAt.z) > 48
        && Math.hypot(px - scoot.x, pz - scoot.z) > 48
        && Math.hypot(courierAt.x - COURIER_AT.x, courierAt.z - COURIER_AT.z) < 0.4
        && !awayFromHome()
        && !riding;
      if (far && mood === 'idle') {
        courier.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
        return;
      }
      if (riding) {
        const d = Math.hypot(px - courierAt.x, pz - courierAt.z);
        if (d > GIVE_UP) mood = 'home';
        else mood = 'chase';
        if (mood === 'chase') walkTo(dt, px, pz, CHASE, true);
        else walkTo(dt, COURIER_AT.x, COURIER_AT.z, FETCH, true);
        return;
      }
      if (mood === 'chase') mood = awayFromHome() ? 'recover' : 'home';
      if (mood === 'recover' || (mood === 'idle' && awayFromHome())) {
        mood = 'recover';
        if (walkTo(dt, scoot.x, scoot.z, FETCH, true)) mood = 'return';
        return;
      }
      if (mood === 'return') {
        if (walkTo(dt, SCOOTER_AT.x, SCOOTER_AT.z, WALK_BACK, false)) {
          parkHome();
          mood = 'home';
        } else {
          // walk the scooter back with him
          const dx = SCOOTER_AT.x - scoot.x;
          const dz = SCOOTER_AT.z - scoot.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.2) {
            const step = Math.min(d, WALK_BACK * dt);
            scoot.x += (dx / d) * step;
            scoot.z += (dz / d) * step;
            scoot.yaw = Math.atan2(dx, dz);
            placeScooter();
          }
        }
        return;
      }
      if (mood === 'home') {
        if (walkTo(dt, COURIER_AT.x, COURIER_AT.z, FETCH, false)) {
          mood = 'idle';
          courier.setYaw(0.15);
        }
        return;
      }
      // idle at his post: face Jeff when he is close
      const d = Math.hypot(px - courierAt.x, pz - courierAt.z);
      if (d < 7) courier.setYaw(Math.atan2(px - courierAt.x, pz - courierAt.z));
      courier.root.position.set(courierAt.x, 0, courierAt.z);
      if (d < 40) courier.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
    },
  };
}
