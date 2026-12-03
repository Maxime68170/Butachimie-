/**
 * A short civil strip west of the lab and a cartoon light aircraft parked
 * on its east shoulder, hidden behind the building until you walk around.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import type { Collision, VehicleBox } from './collision';
import { FENCE } from './layout';
import { PLANE_HOME, PLANE_Y_MAX, RUNWAY } from '../../shared/plane.mjs';

export type PlaneInput = { throttle: number; steer: number; pitch: number; brake: number; keyGas?: number };

export type PlanePose = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  flying: boolean;
};

export type Airfield = {
  object: Group;
  riding: () => boolean;
  near: (x: number, z: number) => boolean;
  occupied: () => boolean;
  setRemotePilot: (id: string | null) => void;
  remotePilot: () => string | null;
  applyRemote: (pose: PlanePose) => void;
  mount: () => void;
  dismount: () => { x: number; y: number; z: number; yaw: number };
  drive: (dt: number, input: PlaneInput, world: Collision) => 'ok' | 'crash';
  pose: () => PlanePose;
  seatWorld: () => { x: number; y: number; z: number; yaw: number };
  box: () => VehicleBox | null;
  engine: () => { speed: number; running: boolean };
  reset: () => void;
  parkHome: () => void;
  update: (dt: number) => void;
};

const MOUNT_R = 4.2;
const MAX_TAXI = 24;
const ROTATE_AT = 13;
const ACCEL = 12;
const RUNWAY_CX = (RUNWAY.minX + RUNWAY.maxX) / 2;
const CRUISE = 34;
const MIN_FLY = 11;
const CEIL = 78;
const GEAR_Y = 0.62;

function mat(color: number, rough = 0.55, metal = 0.12): MeshStandardMaterial {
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

function wrapPi(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function runwayHeading(yaw: number): number {
  return Math.abs(wrapPi(yaw)) < Math.PI / 2 ? 0 : Math.PI;
}

function onRunway(x: number, z: number, pad = 2): boolean {
  return x > RUNWAY.minX - pad && x < RUNWAY.maxX + pad && z > RUNWAY.minZ - pad && z < RUNWAY.maxZ + pad;
}

function paintNumber(text: string): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = '#f4f5f7';
  g.font = '700 170px Barlow Condensed, Arial Narrow, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 140);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildRunway(root: Group): { sock: Group; lights: Mesh[] } {
  const strip = new Group();
  root.add(strip);

  const loader = new TextureLoader();
  const asphaltMap = loader.load('/textures/asphalt_color.jpg');
  asphaltMap.wrapS = asphaltMap.wrapT = RepeatWrapping;
  asphaltMap.repeat.set(3, 22);
  asphaltMap.colorSpace = SRGBColorSpace;
  asphaltMap.anisotropy = 8;
  const asphalt = new MeshStandardMaterial({
    map: asphaltMap,
    color: 0x4a5058,
    roughness: 0.92,
    metalness: 0.04,
  });
  const shoulder = mat(0x3a3e44, 0.95, 0.02);
  const paint = new MeshStandardMaterial({ color: 0xf2f3f5, roughness: 0.45, metalness: 0.02 });
  const length = RUNWAY.maxZ - RUNWAY.minZ;
  const width = RUNWAY.maxX - RUNWAY.minX;
  const cx = (RUNWAY.minX + RUNWAY.maxX) / 2;
  const cz = (RUNWAY.minZ + RUNWAY.maxZ) / 2;

  const deck = new Mesh(new BoxGeometry(width, 0.08, length), asphalt);
  deck.position.set(cx, 0.04, cz);
  deck.receiveShadow = true;
  strip.add(deck);
  const left = new Mesh(new BoxGeometry(2.2, 0.07, length + 0.4), shoulder);
  left.position.set(RUNWAY.minX - 1.0, 0.03, cz);
  left.receiveShadow = true;
  const right = left.clone();
  right.position.x = RUNWAY.maxX + 1.0;
  strip.add(left, right);

  const edge = (x: number) => {
    const line = new Mesh(new BoxGeometry(0.18, 0.02, length - 2), paint);
    line.position.set(x, 0.09, cz);
    strip.add(line);
  };
  edge(RUNWAY.minX + 0.35);
  edge(RUNWAY.maxX - 0.35);

  const dash = length - 16;
  const n = Math.floor(dash / 8);
  for (let i = 0; i < n; i++) {
    const z = RUNWAY.minZ + 8 + i * 8 + 2.4;
    const mark = new Mesh(new BoxGeometry(0.22, 0.02, 4.2), paint);
    mark.position.set(cx, 0.09, z);
    strip.add(mark);
  }

  const bars = (z0: number, dir: number) => {
    for (let i = 0; i < 8; i++) {
      const x = cx - 3.6 + i * 1.03;
      const bar = new Mesh(new BoxGeometry(0.42, 0.02, 8), paint);
      bar.position.set(x, 0.095, z0 + dir * 6);
      strip.add(bar);
    }
  };
  bars(RUNWAY.minZ + 0.4, 1);
  bars(RUNWAY.maxZ - 0.4, -1);

  const num = (text: string, z: number, rot: number) => {
    const mesh = new Mesh(
      new PlaneGeometry(3.4, 3.4),
      new MeshBasicMaterial({ map: paintNumber(text), transparent: true, depthWrite: false, side: DoubleSide }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rot;
    mesh.position.set(cx, 0.1, z);
    strip.add(mesh);
  };
  num('36', RUNWAY.minZ + 16, 0);
  num('18', RUNWAY.maxZ - 16, Math.PI);

  const lights: Mesh[] = [];
  const glow = (color: number, x: number, z: number, s = 0.11) => {
    const m = new Mesh(
      new SphereGeometry(s, 8, 6),
      new MeshStandardMaterial({ color, emissive: new Color(color), emissiveIntensity: 1.4, roughness: 0.3 }),
    );
    m.position.set(x, 0.28, z);
    strip.add(m);
    lights.push(m);
  };
  const step = 8;
  for (let z = RUNWAY.minZ + 2; z <= RUNWAY.maxZ - 2; z += step) {
    glow(0xfaca30, RUNWAY.minX - 0.15, z, 0.1);
    glow(0xfaca30, RUNWAY.maxX + 0.15, z, 0.1);
  }
  for (const x of [-3.2, -1.6, 1.6, 3.2].map((d) => cx + d)) {
    glow(0x7ec8ff, x, RUNWAY.minZ + 1.1, 0.12);
    glow(0x7ec8ff, x, RUNWAY.maxZ - 1.1, 0.12);
  }

  // apron at the lab-side shoulder, north third of the strip
  const apron = new Mesh(new BoxGeometry(6.5, 0.07, 14), asphalt);
  apron.position.set(RUNWAY.maxX + 2.4, 0.035, PLANE_HOME.z);
  apron.receiveShadow = true;
  strip.add(apron);

  // windsock
  const sockRoot = new Group();
  sockRoot.position.set(RUNWAY.maxX + 4.4, 0, (RUNWAY.minZ + PLANE_HOME.z) / 2);
  const pole = new Mesh(new CylinderGeometry(0.06, 0.08, 5.2, 8), mat(0xc9cdd2, 0.35, 0.55));
  pole.position.y = 2.6;
  pole.castShadow = true;
  sockRoot.add(pole);
  const sock = new Group();
  sock.position.set(0, 4.85, 0.15);
  const cone = new Mesh(
    new ConeGeometry(0.38, 1.8, 8, 1, true),
    new MeshStandardMaterial({ color: 0xe85d2a, roughness: 0.7, side: DoubleSide }),
  );
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.9;
  const stripe = new Mesh(
    new ConeGeometry(0.28, 0.7, 8, 1, true),
    new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.7, side: DoubleSide }),
  );
  stripe.rotation.x = Math.PI / 2;
  stripe.position.z = 0.55;
  sock.add(cone, stripe);
  sockRoot.add(sock);
  strip.add(sockRoot);

  return { sock, lights };
}

function buildPlane(): { root: Group; prop: Group; spinner: Mesh } {
  const root = new Group();
  const white = mat(0xf4f6f8, 0.42, 0.08);
  const navy = mat(0x001489, 0.4, 0.18);
  const yellow = mat(0xfaca30, 0.4, 0.12);
  const dark = mat(0x1a1c20, 0.5, 0.2);
  const glass = new MeshStandardMaterial({
    color: 0x8fd4ff,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.55,
  });
  const rubber = mat(0x151515, 0.85, 0.05);

  // Fuselage along +Z (nose south when yaw = 0)
  add(root, new Mesh(new CylinderGeometry(0.42, 0.48, 4.4, 14), white), 0, 1.15, 0.15).rotation.x = Math.PI / 2;
  add(root, new Mesh(new SphereGeometry(0.42, 12, 10), white), 0, 1.15, -2.05);
  add(root, new Mesh(new ConeGeometry(0.48, 1.15, 12), white), 0, 1.15, 2.55).rotation.x = Math.PI / 2;
  const belly = add(root, new Mesh(new CylinderGeometry(0.28, 0.36, 3.2, 12), navy), 0, 0.88, 0.1);
  belly.rotation.x = Math.PI / 2;
  const stripe = add(root, new Mesh(new BoxGeometry(0.96, 0.08, 4.2), yellow), 0, 1.02, 0.1);
  void stripe;

  // Cockpit
  const canopy = add(root, new Mesh(new SphereGeometry(0.55, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), glass), 0, 1.42, 0.55);
  canopy.scale.set(1, 0.85, 1.15);
  add(root, new Mesh(new BoxGeometry(0.7, 0.08, 0.9), navy), 0, 1.18, 0.55);

  // Wings
  add(root, new Mesh(new BoxGeometry(8.4, 0.1, 1.35), white), 0, 1.08, 0.15);
  add(root, new Mesh(new BoxGeometry(8.4, 0.04, 0.22), navy), 0, 1.14, -0.4);
  add(root, new Mesh(new BoxGeometry(0.28, 0.12, 1.3), yellow), 4.05, 1.1, 0.15);
  add(root, new Mesh(new BoxGeometry(0.28, 0.12, 1.3), yellow), -4.05, 1.1, 0.15);
  add(root, new Mesh(new BoxGeometry(1.6, 0.08, 0.55), navy), 0, 1.08, 0.85);

  // Tail
  add(root, new Mesh(new BoxGeometry(0.1, 1.35, 0.7), white), 0, 1.9, -2.15);
  add(root, new Mesh(new BoxGeometry(0.1, 0.35, 0.2), yellow), 0, 2.42, -2.15);
  add(root, new Mesh(new BoxGeometry(2.4, 0.08, 0.7), white), 0, 1.25, -2.2);
  add(root, new Mesh(new BoxGeometry(2.4, 0.03, 0.16), navy), 0, 1.3, -2.45);

  // Gear
  add(root, new Mesh(new CylinderGeometry(0.04, 0.04, 0.7, 6), dark), 0, 0.55, 1.55);
  const noseWheel = add(root, new Mesh(new CylinderGeometry(0.16, 0.16, 0.08, 12), rubber), 0, 0.2, 1.55);
  noseWheel.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    add(root, new Mesh(new CylinderGeometry(0.04, 0.04, 0.7, 6), dark), s * 1.15, 0.5, -0.15);
    const w = add(root, new Mesh(new CylinderGeometry(0.2, 0.2, 0.1, 12), rubber), s * 1.15, 0.2, -0.15);
    w.rotation.z = Math.PI / 2;
  }

  // Propeller at the nose
  const prop = new Group();
  prop.position.set(0, 1.15, 3.12);
  const spinner = new Mesh(new SphereGeometry(0.16, 10, 8), yellow);
  spinner.scale.set(1, 1, 1.3);
  prop.add(spinner);
  const blade = new Mesh(new BoxGeometry(0.14, 2.15, 0.04), dark);
  const blade2 = blade.clone();
  blade2.rotation.z = Math.PI / 2;
  prop.add(blade, blade2);
  root.add(prop);

  root.traverse((c) => {
    const mesh = c as Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return { root, prop, spinner };
}

export function createAirfield(_world: Collision): Airfield {
  const object = new Group();
  const builtRunway = buildRunway(object);
  const craft = buildPlane();
  object.add(craft.root);

  const st = {
    x: PLANE_HOME.x,
    y: 0,
    z: PLANE_HOME.z,
    yaw: PLANE_HOME.yaw,
    pitch: 0,
    roll: 0,
    speed: 0,
    flying: false,
    spin: 0,
  };
  let riding = false;
  let remotePilot: string | null = null;
  let appliedPower = 0;
  let sockT = 0;

  function place(): void {
    craft.root.position.set(st.x, st.y, st.z);
    // st.pitch > 0 = nose up, st.roll > 0 = bank right. Three.js YXZ uses the
    // opposite sign on X (and Z at identity), so the visual follows the flight path.
    craft.root.rotation.set(-st.pitch, st.yaw, -st.roll, 'YXZ');
    const rate = st.flying ? 28 + st.speed * 1.4 : 6 + Math.abs(st.speed) * 1.6;
    craft.prop.rotation.z = st.spin;
    void rate;
  }

  function snapHome(): void {
    appliedPower = 0;
    st.x = PLANE_HOME.x;
    st.y = 0;
    st.z = PLANE_HOME.z;
    st.yaw = PLANE_HOME.yaw;
    st.pitch = 0;
    st.roll = 0;
    st.speed = 0;
    st.flying = false;
    place();
  }

  function snapshot(): PlanePose {
    return { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, roll: st.roll, speed: st.speed, flying: st.flying };
  }

  place();

  return {
    object,
    riding: () => riding,
    near(x, z) {
      return !riding && !remotePilot && Math.hypot(x - st.x, z - st.z) < MOUNT_R && st.y < 1.2;
    },
    occupied: () => remotePilot !== null && !riding,
    setRemotePilot(id) {
      remotePilot = id;
    },
    remotePilot: () => remotePilot,
    applyRemote(pose) {
      if (riding) return;
      st.x = pose.x;
      st.y = pose.y;
      st.z = pose.z;
      st.yaw = pose.yaw;
      st.pitch = pose.pitch;
      st.roll = pose.roll;
      st.speed = pose.speed;
      st.flying = pose.flying;
      place();
    },
    mount() {
      if (riding) return;
      riding = true;
    },
    dismount() {
      riding = false;
      st.speed = 0;
      st.pitch = 0;
      st.roll = 0;
      st.flying = false;
      st.y = 0;
      place();
      const s = Math.sin(st.yaw);
      const c = Math.cos(st.yaw);
      // step off to the east shoulder, away from the fuselage
      return { x: st.x + 3.4 * c, y: 0, z: st.z - 3.4 * s, yaw: st.yaw };
    },
    drive(dt, input, world) {
      const slices = Math.max(1, Math.ceil(dt / 0.02));
      const h = dt / slices;
      let crash = false;
      for (let n = 0; n < slices; n++) {
        const stick = Math.max(-1, Math.min(1, input.steer));
        const pitchIn = Math.max(-1, Math.min(1, input.pitch));
        const brake = Math.max(0, Math.min(1, input.brake));
        const want = Math.max(0, Math.min(1, input.throttle + (st.flying ? 0 : (input.keyGas ?? 0))));
        if (want >= appliedPower) appliedPower = Math.min(want, appliedPower + 5 * h);
        else appliedPower = Math.max(want, appliedPower - 1.6 * h);
        const power = appliedPower;
        if (!st.flying) {
          const slowing = brake > 0.08 || (power < 0.08 && pitchIn < -0.25);
          if (slowing) st.speed = Math.max(0, st.speed - (14 + 18 * Math.max(brake, pitchIn < 0 ? -pitchIn : 0)) * h);
          else if (power < 0.05) {
            const drag = 8 * h;
            st.speed = Math.abs(st.speed) <= drag ? 0 : st.speed - Math.sign(st.speed) * drag;
          } else {
            const target = power * MAX_TAXI;
            st.speed += Math.sign(target - st.speed) * Math.min(Math.abs(target - st.speed), ACCEL * h);
          }
          const steer = -stick * 0.7 / (1 + Math.abs(st.speed) * 0.08);
          st.yaw += steer * st.speed * h;
          if (onRunway(st.x, st.z, 3) && Math.abs(stick) < 0.22) {
            const aim = runwayHeading(st.yaw);
            st.yaw += wrapPi(aim - st.yaw) * Math.min(1, 2.2 * h);
            st.x += (RUNWAY_CX - st.x) * Math.min(1, 1.4 * h);
          }
          st.x += Math.sin(st.yaw) * st.speed * h;
          st.z += Math.cos(st.yaw) * st.speed * h;
          st.y = 0;
          st.pitch *= 0.8;
          st.roll *= 0.8;
          const rotate = st.speed >= ROTATE_AT;
          const pullUp = pitchIn > 0.2;
          if (rotate && (power > 0.3 || (pullUp && power > 0.12))) {
            st.flying = true;
            st.y = 0.55;
            st.pitch = pullUp ? Math.max(0.18, pitchIn * 0.4) : 0.2;
          }
        } else {
          // Stick up / Z / pad up = nose up; stick right = bank and turn right
          // (same sense as taxi, and as the camera behind the plane).
          const wantPitch = pitchIn * 0.62;
          const wantRoll = stick * 0.7;
          const level = Math.abs(pitchIn) < 0.1 ? 3.6 : 2.6;
          st.pitch += (wantPitch - st.pitch) * Math.min(1, level * h);
          st.roll += (wantRoll - st.roll) * Math.min(1, 3 * h);
          st.yaw += -st.roll * 0.9 * h * (0.6 + Math.min(1, st.speed / CRUISE));
          const target = CRUISE * (0.62 + 0.36 * power + Math.max(0, -st.pitch) * 0.25);
          st.speed += (target - st.speed) * Math.min(1, 0.55 * h);
          if (st.speed < MIN_FLY) st.speed += (MIN_FLY - st.speed) * 0.4 * h;
          // Lift holds altitude at cruise with throttle; sink only if slow (stall is soft).
          const stall = st.speed < 14 ? (14 - st.speed) / 14 : 0;
          const lift = (st.speed / CRUISE) * (0.65 + 0.35 * Math.max(0.15, power));
          const climb = Math.sin(st.pitch) * st.speed - 8 * (1 - Math.min(1.15, lift)) - 12 * stall;
          st.y += climb * h;
          st.x += Math.sin(st.yaw) * Math.cos(st.pitch) * st.speed * h;
          st.z += Math.cos(st.yaw) * Math.cos(st.pitch) * st.speed * h;
          if (st.y > CEIL) {
            st.y = CEIL;
            st.pitch = Math.min(st.pitch, 0);
          }
          if (st.x < FENCE.minX - 8 || st.x > FENCE.maxX + 8 || st.z < FENCE.minZ - 8 || st.z > FENCE.maxZ + 18) {
            const tx = Math.max(FENCE.minX, Math.min(FENCE.maxX, st.x));
            const tz = Math.max(FENCE.minZ, Math.min(FENCE.maxZ, st.z));
            st.yaw = Math.atan2(tx - st.x, tz - st.z);
            st.pitch = Math.min(st.pitch, 0.05);
          }
          if (st.y <= 0.2) {
            const hard = climb < -14 || Math.abs(st.pitch) > 0.7 || Math.abs(st.roll) > 0.85;
            if (hard && !onRunway(st.x, st.z, 6)) {
              crash = true;
              break;
            }
            st.y = 0;
            st.flying = false;
            st.pitch = 0;
            st.roll = 0;
            if (hard) st.speed *= 0.3;
          } else if (st.y < 7) {
            const nx = st.x + Math.sin(st.yaw) * 2;
            const nz = st.z + Math.cos(st.yaw) * 2;
            if (world.blocked(nx, nz, st.y) || world.blocked(st.x, st.z, st.y)) {
              crash = true;
              break;
            }
          }
        }
      }
      if (crash) {
        snapHome();
        return 'crash';
      }
      st.y = Math.max(0, Math.min(PLANE_Y_MAX, st.y));
      st.spin += (st.flying ? 28 + st.speed * 1.4 : 6 + Math.abs(st.speed) * 1.6) * dt;
      place();
      return 'ok';
    },
    pose: snapshot,
    seatWorld: () => ({
      x: st.x + Math.sin(st.yaw) * 0.55,
      y: st.y + 1.22,
      z: st.z + Math.cos(st.yaw) * 0.55,
      yaw: st.yaw,
    }),
    box() {
      if (riding || st.flying || st.y > 0.4) return null;
      return { x: st.x, z: st.z, yaw: st.yaw, hx: 1.2, hz: 3.2, minY: 0, maxY: 2.4 };
    },
    engine: () => ({ speed: st.speed, running: riding }),
    reset() {
      riding = false;
      remotePilot = null;
      snapHome();
    },
    parkHome() {
      snapHome();
    },
    update(dt) {
      sockT += dt;
      const wind = 0.25 + Math.sin(sockT * 0.7) * 0.15;
      builtRunway.sock.rotation.y = Math.sin(sockT * 0.9) * 0.35 + 0.2;
      builtRunway.sock.rotation.x = Math.sin(sockT * 1.6) * 0.08 - 0.12;
      builtRunway.sock.scale.z = 0.9 + wind * 0.2;
      if (!riding) {
        const rate = st.flying || st.speed > 0.4 || remotePilot ? 18 + st.speed * 1.2 : 0;
        st.spin += rate * dt;
        craft.prop.rotation.z = st.spin;
      }
      const pulse = 0.85 + Math.sin(sockT * 3.2) * 0.35;
      for (const light of builtRunway.lights) {
        const mat = light.material as MeshStandardMaterial;
        mat.emissiveIntensity = pulse;
      }
    },
  };
}
