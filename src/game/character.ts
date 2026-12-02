import {
  AnimationClip,
  AnimationMixer,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  QuaternionKeyframeTrack,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  VectorKeyframeTrack,
  type AnimationAction,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mats } from './materials';
import { createRiggedWorker, workerReady } from './worker';

export type AnimState = {
  dt: number;
  speed: number;
  moving: boolean;
  grounded: boolean;
  vy: number;
  running: boolean;
  /** Seated in a car. */
  sit?: boolean;
};

const WALK_SPEED = 6.2;
const RUN_SPEED = 12.4;

function add(
  parent: Object3D,
  geo: BufferGeometry,
  material: Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): Mesh {
  const mesh = new Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function bone(parent: Object3D, name: string, x: number, y: number, z: number): Group {
  const joint = new Group();
  joint.name = name;
  joint.position.set(x, y, z);
  parent.add(joint);
  return joint;
}

function nameTape(): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new MeshBasicMaterial({ color: 0x102a78 });
  ctx.fillStyle = '#102a78';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#faca30';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 80);
  ctx.fillStyle = '#f4d56a';
  ctx.font = '700 54px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAXIME', 128, 52);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture });
}

function quatOf(x: number, y: number, z: number, out: number[]): void {
  const q = new Quaternion().setFromEuler(new Euler(x, y, z));
  out.push(q.x, q.y, q.z, q.w);
}

function rotTrack(name: string, times: number[], samples: Array<[number, number, number]>): QuaternionKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of samples) quatOf(x, y, z, values);
  return new QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
}

function sampleCycle(steps: number, fn: (t: number) => [number, number, number]): { times: number[]; samples: Array<[number, number, number]> } {
  const times: number[] = [];
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    times.push(t);
    samples.push(fn(t));
  }
  return { times, samples };
}

export type Character = {
  root: Group;
  setYaw: (yaw: number) => void;
  update: (state: AnimState) => void;
};

export type PersonStyle = {
  cloth?: MeshStandardMaterial;
  skin?: MeshStandardMaterial;
  hair?: MeshStandardMaterial;
  shoes?: MeshStandardMaterial;
  accent?: MeshStandardMaterial;
  /** Full PPE and the MAXIME tag. Strikers pass false. */
  gear?: boolean;
  vest?: MeshStandardMaterial;
  scale?: number;
  pose?: 'idle' | 'cheer' | 'sit' | 'pipette' | 'tube' | 'write';
  glasses?: boolean;
  simple?: boolean;
  /** Longer hair; used for women on the site. */
  female?: boolean;
  /** Hat, bandana, vest and a visible empty holster. */
  cowboy?: boolean;
};

export function createCharacter(style: PersonStyle = {}): Character {
  if (!style.simple && style.gear !== false && workerReady()) return createRiggedWorker();
  const cloth = style.cloth ?? mats.royal;
  const skin = style.skin ?? mats.skin;
  const hair = style.hair ?? mats.beard;
  const shoes = style.shoes ?? mats.boot;
  const accent = style.accent ?? mats.mustard;
  const gear = style.gear !== false;
  const forced = style.pose ?? null;
  const root = new Group();
  const yaw = new Group();
  root.add(yaw);
  const rig = new Group();
  rig.name = 'Rig';
  yaw.add(rig);

  const hips = bone(rig, 'Hips', 0, 0.96, 0);
  const spine = bone(hips, 'Spine', 0, 0.1, 0);
  const chest = bone(spine, 'Chest', 0, 0.16, 0);
  const neck = bone(chest, 'Neck', 0, 0.2, 0);
  const head = bone(neck, 'Head', 0, 0.06, 0.01);

  const armL = bone(chest, 'UpperArmL', 0.2, 0.14, 0);
  const foreL = bone(armL, 'LowerArmL', 0, -0.29, 0);
  const handL = bone(foreL, 'HandL', 0, -0.26, 0);
  const armR = bone(chest, 'UpperArmR', -0.2, 0.14, 0);
  const foreR = bone(armR, 'LowerArmR', 0, -0.29, 0);
  const handR = bone(foreR, 'HandR', 0, -0.26, 0);

  const upL = bone(hips, 'UpperLegL', 0.1, -0.04, 0);
  const loL = bone(upL, 'LowerLegL', 0, -0.42, 0);
  const footL = bone(loL, 'FootL', 0, -0.4, 0);
  const upR = bone(hips, 'UpperLegR', -0.1, -0.04, 0);
  const loR = bone(upR, 'LowerLegR', 0, -0.42, 0);
  const footR = bone(loR, 'FootR', 0, -0.4, 0);

  if (style.simple) {
    add(spine, new CapsuleGeometry(0.16, 0.26, 3, 8), cloth, 0, 0.1, 0.02).scale.set(1.15, 1, 0.82);
    add(head, new SphereGeometry(0.105, 14, 10), skin, 0, 0.02, 0.01);
    add(head, new SphereGeometry(0.1, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.055, -0.01);
    if (style.vest) {
      const vest = new RoundedBoxGeometry(0.36, 0.42, 0.05, 1, 0.01);
      add(chest, vest, style.vest, 0, 0.0, 0.12);
      add(chest, vest, style.vest, 0, 0.0, -0.12);
    }
    const arm = new CapsuleGeometry(0.055, 0.24, 3, 7);
    const fore = new CapsuleGeometry(0.048, 0.2, 3, 7);
    const thigh = new CapsuleGeometry(0.072, 0.28, 3, 7);
    const shin = new CapsuleGeometry(0.055, 0.26, 3, 7);
    add(armL, arm, cloth, 0, -0.16, 0);
    add(armR, arm, cloth, 0, -0.16, 0);
    add(foreL, fore, cloth, 0, -0.14, 0);
    add(foreR, fore, cloth, 0, -0.14, 0);
    add(handL, new SphereGeometry(0.045, 8, 6), skin, 0, -0.02, 0.02);
    add(handR, new SphereGeometry(0.045, 8, 6), skin, 0, -0.02, 0.02);
    add(upL, thigh, cloth, 0, -0.2, 0);
    add(upR, thigh, cloth, 0, -0.2, 0);
    add(loL, shin, cloth, 0, -0.18, 0);
    add(loR, shin, cloth, 0, -0.18, 0);
    add(footL, new RoundedBoxGeometry(0.1, 0.08, 0.18, 1, 0.02), shoes, 0, 0.02, 0.05);
    add(footR, new RoundedBoxGeometry(0.1, 0.08, 0.18, 1, 0.02), shoes, 0, 0.02, 0.05);
    if (style.glasses) {
      const glass = new MeshStandardMaterial({
        color: 0xc5dde8,
        transparent: true,
        opacity: 0.35,
        roughness: 0.05,
        depthWrite: false,
      });
      for (const x of [-0.032, 0.032]) {
        add(head, new RoundedBoxGeometry(0.044, 0.026, 0.006, 1, 0.002), glass, x, 0.028, 0.1).castShadow = false;
        add(head, new RoundedBoxGeometry(0.048, 0.005, 0.006, 1, 0.002), mats.black, x, 0.044, 0.098);
        add(head, new RoundedBoxGeometry(0.048, 0.005, 0.006, 1, 0.002), mats.black, x, 0.012, 0.098);
      }
      add(head, new RoundedBoxGeometry(0.016, 0.005, 0.006, 1, 0.002), mats.black, 0, 0.028, 0.1);
    }
    if (style.female) {
      add(head, new SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.72), hair, 0, 0.04, -0.025);
      add(head, new CapsuleGeometry(0.055, 0.18, 3, 8), hair, 0.08, -0.1, -0.02);
      add(head, new CapsuleGeometry(0.055, 0.18, 3, 8), hair, -0.08, -0.1, -0.02);
      add(head, new SphereGeometry(0.058, 10, 8), hair, 0, 0.03, -0.13);
      add(head, new CapsuleGeometry(0.042, 0.24, 3, 8), hair, 0, -0.08, -0.14, 0.85);
    }
    if (style.cowboy) {
      const hat = new MeshStandardMaterial({ color: 0x3d2a14, roughness: 0.72 });
      add(head, new CylinderGeometry(0.24, 0.25, 0.018, 22), hat, 0, 0.13, -0.01);
      add(head, new CylinderGeometry(0.09, 0.105, 0.1, 16), hat, 0, 0.185, -0.01);
      add(head, new SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), hat, 0, 0.23, -0.01);
      const bandana = new MeshStandardMaterial({ color: 0x8b1e1e, roughness: 0.6 });
      add(neck, new TorusGeometry(0.075, 0.018, 8, 16), bandana, 0, -0.02, 0.01, Math.PI / 2);
      add(neck, new CapsuleGeometry(0.018, 0.09, 3, 6), bandana, 0.02, -0.06, 0.09, 0.85);
      add(neck, new CapsuleGeometry(0.016, 0.08, 3, 6), bandana, -0.01, -0.07, 0.09, 0.95);
      const leather = style.vest ?? new MeshStandardMaterial({ color: 0x4a3020, roughness: 0.75 });
      add(chest, new RoundedBoxGeometry(0.32, 0.38, 0.08, 2, 0.02), leather, 0, 0.0, 0.1);
      add(chest, new RoundedBoxGeometry(0.32, 0.38, 0.06, 2, 0.02), leather, 0, 0.0, -0.1);
      const holster = new MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.7 });
      add(hips, new RoundedBoxGeometry(0.08, 0.16, 0.06, 2, 0.015), holster, -0.2, -0.04, 0.05);
      add(hips, new TorusGeometry(0.03, 0.008, 6, 10), holster, -0.2, 0.05, 0.05, Math.PI / 2);
    }
  } else {
  const jacket = new CapsuleGeometry(0.15, 0.28, 6, 16);

  add(hips, new SphereGeometry(0.13, 18, 14), cloth, 0, 0.02, 0).scale.set(1.35, 0.72, 1.05);
  add(spine, jacket, cloth, 0, 0.08, 0.01).scale.set(1.28, 1, 0.92);
  add(chest, new SphereGeometry(0.16, 20, 14), cloth, 0, 0.02, 0.02).scale.set(1.22, 0.78, 0.78);
  if (gear) {
  add(chest, new CapsuleGeometry(0.07, 0.08, 4, 12), accent, 0.16, 0.1, 0).scale.set(1.1, 0.7, 1.15);
  add(chest, new CapsuleGeometry(0.07, 0.08, 4, 12), accent, -0.16, 0.1, 0).scale.set(1.1, 0.7, 1.15);
  const collarMat = mats.mustard.clone();
  collarMat.side = DoubleSide;
  add(neck, new CylinderGeometry(0.075, 0.09, 0.07, 16, 1, true), collarMat, 0, -0.02, 0);
  add(chest, new RoundedBoxGeometry(0.1, 0.07, 0.025, 2, 0.01), mats.royalDark, -0.08, -0.02, 0.14);
  add(chest, new RoundedBoxGeometry(0.1, 0.07, 0.025, 2, 0.01), mats.royalDark, 0.08, -0.02, 0.14);

  const tag = add(chest, new RoundedBoxGeometry(0.11, 0.04, 0.008, 1, 0.004), nameTape(), 0.02, 0.08, 0.145);
  tag.castShadow = false;

  const detector = new Group();
  detector.position.set(-0.09, 0.02, 0.15);
  chest.add(detector);
  add(detector, new RoundedBoxGeometry(0.08, 0.12, 0.032, 2, 0.008), mats.orange);
  const screen = new MeshStandardMaterial({ color: 0x102018, emissive: 0x1f8a45, emissiveIntensity: 0.9, roughness: 0.25 });
  add(detector, new RoundedBoxGeometry(0.05, 0.036, 0.006, 1, 0.002), screen, 0, 0.02, 0.018).castShadow = false;
  add(detector, new CylinderGeometry(0.008, 0.008, 0.01, 8), mats.black, -0.016, -0.03, 0.02, Math.PI / 2);
  add(detector, new CylinderGeometry(0.008, 0.008, 0.01, 8), mats.black, 0.016, -0.03, 0.02, Math.PI / 2);

  const mic = new Group();
  mic.position.set(0.09, 0.04, 0.15);
  chest.add(mic);
  add(mic, new RoundedBoxGeometry(0.05, 0.085, 0.028, 2, 0.006), mats.black);
  add(mic, new CylinderGeometry(0.012, 0.012, 0.01, 10), mats.steelDark, 0, 0.01, 0.016, Math.PI / 2);

  const coil: Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const ang = t * Math.PI * 2 * 6.5;
    coil.push(new Vector3(0.09 + t * 0.08 + Math.cos(ang) * 0.016, 0.0 - t * 0.28, 0.16 + Math.sin(ang) * 0.016));
  }
  const cord = add(chest, new TubeGeometry(new CatmullRomCurve3(coil), 48, 0.006, 6, false), mats.black);
  cord.castShadow = false;

  add(chest, new RoundedBoxGeometry(0.22, 0.18, 0.02, 2, 0.006), mats.orange, 0, 0.02, -0.14, 0.2);
  add(chest, new RoundedBoxGeometry(0.08, 0.14, 0.02, 1, 0.004), mats.orange, 0.12, -0.02, -0.08, 0, 0.35);
  add(chest, new RoundedBoxGeometry(0.08, 0.14, 0.02, 1, 0.004), mats.orange, -0.12, -0.02, -0.08, 0, -0.35);

  add(hips, new RoundedBoxGeometry(0.36, 0.05, 0.24, 2, 0.012), mats.belt, 0, 0.04, 0.01);
  add(hips, new RoundedBoxGeometry(0.06, 0.045, 0.018, 1, 0.004), mats.buckle, 0, 0.04, 0.13);
  add(hips, new RoundedBoxGeometry(0.06, 0.13, 0.045, 2, 0.008), mats.black, 0.2, -0.02, 0.04);
  add(hips, new CylinderGeometry(0.005, 0.005, 0.08, 6), mats.black, 0.22, 0.08, 0.04);
  }

  add(head, new SphereGeometry(0.105, 28, 20), skin, 0, 0.02, 0.01).scale.set(1, 1.08, 0.96);
  if (!gear) add(head, new SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.06, -0.01);
  add(head, new SphereGeometry(0.05, 16, 12), hair, 0, -0.045, 0.03).scale.set(1.2, 0.55, 0.8);
  add(head, new RoundedBoxGeometry(0.055, 0.018, 0.028, 1, 0.004), hair, 0, -0.012, 0.09);
  add(head, new SphereGeometry(0.016, 10, 8), mats.skin, 0, 0.005, 0.1).scale.set(0.7, 1.1, 0.8);
  const white = new MeshBasicMaterial({ color: 0xf6f3ee });
  const iris = new MeshBasicMaterial({ color: 0x3a2a22 });
  const pupil = new MeshBasicMaterial({ color: 0x120e0c });
  for (const x of [-0.032, 0.032]) {
    add(head, new CircleGeometry(0.014, 14), white, x, 0.03, 0.1).castShadow = false;
    add(head, new CircleGeometry(0.007, 12), iris, x, 0.029, 0.104).castShadow = false;
    add(head, new CircleGeometry(0.0032, 8), pupil, x, 0.028, 0.107).castShadow = false;
    add(head, new RoundedBoxGeometry(0.034, 0.008, 0.01, 1, 0.002), hair, x, 0.052, 0.092, 0, 0, x > 0 ? -0.25 : 0.25);
  }

  const glass = new MeshStandardMaterial({
    color: 0xb7d4e0,
    transparent: true,
    opacity: 0.28,
    roughness: 0.04,
    metalness: 0.04,
    depthWrite: false,
  });
  for (const x of [-0.033, 0.033]) {
    const lens = add(head, new RoundedBoxGeometry(0.046, 0.03, 0.006, 2, 0.004), glass, x, 0.028, 0.112);
    lens.castShadow = false;
    add(head, new RoundedBoxGeometry(0.052, 0.006, 0.008, 1, 0.002), mats.black, x, 0.046, 0.11);
    add(head, new RoundedBoxGeometry(0.052, 0.006, 0.008, 1, 0.002), mats.black, x, 0.01, 0.11);
    add(head, new RoundedBoxGeometry(0.006, 0.04, 0.008, 1, 0.002), mats.black, x - 0.024, 0.028, 0.11);
    add(head, new RoundedBoxGeometry(0.006, 0.04, 0.008, 1, 0.002), mats.black, x + 0.024, 0.028, 0.11);
  }
  add(head, new RoundedBoxGeometry(0.02, 0.007, 0.008, 1, 0.002), mats.black, 0, 0.028, 0.112);
  add(head, new RoundedBoxGeometry(0.008, 0.008, 0.07, 1, 0.002), mats.black, -0.058, 0.03, 0.06);
  add(head, new RoundedBoxGeometry(0.008, 0.008, 0.07, 1, 0.002), mats.black, 0.058, 0.03, 0.06);

  if (gear) {
  const shell = new SphereGeometry(0.122, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
  add(head, shell, mats.white, 0, 0.07, -0.005);
  add(head, new CylinderGeometry(0.15, 0.132, 0.014, 28), mats.white, 0, 0.055, 0.012);
  add(head, new RoundedBoxGeometry(0.08, 0.01, 0.055, 1, 0.003), mats.white, 0, 0.05, 0.11, -0.22);
  add(head, new RoundedBoxGeometry(0.016, 0.04, 0.024, 1, 0.003), mats.white, 0, 0.16, -0.01);
  const band = new TorusGeometry(0.118, 0.009, 6, 20, Math.PI);
  add(head, band, mats.black, 0, 0.075, -0.01);
  const cup = new CylinderGeometry(0.048, 0.05, 0.042, 16);
  const pad = new CylinderGeometry(0.032, 0.032, 0.014, 12);
  add(head, cup, mats.orange, 0.125, 0.02, -0.005, 0, 0, Math.PI / 2);
  add(head, cup, mats.orange, -0.125, 0.02, -0.005, 0, 0, Math.PI / 2);
  add(head, pad, mats.black, 0.142, 0.02, -0.005, 0, 0, Math.PI / 2);
  add(head, pad, mats.black, -0.142, 0.02, -0.005, 0, 0, Math.PI / 2);
  }

  const bandGeo = new CylinderGeometry(0.072, 0.072, 0.05, 14);
  const armGeo = new CapsuleGeometry(0.058, 0.22, 4, 10);
  const foreLong = new CapsuleGeometry(0.05, 0.2, 4, 10);
  add(armL, armGeo, cloth, 0.02, -0.16, 0);
  if (gear) add(armL, bandGeo, mats.reflex, 0.02, -0.14, 0);
  add(foreL, foreLong, cloth, 0, -0.15, 0);
  add(handL, new SphereGeometry(0.05, 12, 10), gear ? mats.glove : skin, 0.01, -0.02, 0.02).scale.set(1, 0.8, 1.2);
  add(armR, armGeo, cloth, -0.02, -0.16, 0);
  if (gear) add(armR, bandGeo, mats.reflex, -0.02, -0.14, 0);
  add(foreR, foreLong, cloth, 0, -0.15, 0);
  add(handR, new SphereGeometry(0.05, 12, 10), gear ? mats.glove : skin, -0.01, -0.02, 0.02).scale.set(1, 0.8, 1.2);

  const thighLong = new CapsuleGeometry(0.082, 0.32, 4, 12);
  const shinLong = new CapsuleGeometry(0.062, 0.3, 4, 10);
  add(upL, thighLong, cloth, 0, -0.22, 0);
  if (gear) add(upL, new RoundedBoxGeometry(0.09, 0.11, 0.025, 2, 0.008), accent, 0.02, -0.16, 0.075);
  add(loL, shinLong, cloth, 0, -0.2, 0);
  add(footL, new RoundedBoxGeometry(0.11, 0.1, 0.22, 3, 0.03), shoes, 0, -0.02, 0.04);
  add(footL, new RoundedBoxGeometry(0.12, 0.035, 0.24, 2, 0.01), mats.sole, 0, -0.08, 0.045);
  add(upR, thighLong, cloth, 0, -0.22, 0);
  if (gear) add(upR, new RoundedBoxGeometry(0.09, 0.11, 0.025, 2, 0.008), accent, -0.02, -0.16, 0.075);
  add(loR, shinLong, cloth, 0, -0.2, 0);
  add(footR, new RoundedBoxGeometry(0.11, 0.1, 0.22, 3, 0.03), shoes, 0, -0.02, 0.04);
  add(footR, new RoundedBoxGeometry(0.12, 0.035, 0.24, 2, 0.01), mats.sole, 0, -0.08, 0.045);
  if (style.vest) {
    const vest = new RoundedBoxGeometry(0.34, 0.42, 0.08, 2, 0.02);
    add(chest, vest, style.vest, 0, -0.02, 0.1);
    add(chest, vest, style.vest, 0, -0.02, -0.1);
  }
  if (style.scale && style.scale !== 1) root.scale.setScalar(style.scale);
  }

  const mixer = new AnimationMixer(rig);
  const clips = buildClips();
  const actions: Record<string, AnimationAction> = {};
  for (const clip of clips) {
    const action = mixer.clipAction(clip);
    action.setLoop(LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    actions[clip.name] = action;
  }
  let current = actions.idle;
  current.play();
  mixer.update(0);

  function fadeTo(name: string): void {
    const next = actions[name];
    if (!next || next === current) return;
    next.reset();
    next.play();
    current.crossFadeTo(next, 0.18, true);
    current = next;
  }

  return {
    root,
    setYaw(next: number) {
      yaw.rotation.y = next;
    },
    update(state: AnimState) {
      const mode = forced ?? (state.sit ? 'sit' : !state.grounded ? 'jump' : state.speed < 0.45 ? 'idle' : state.running ? 'run' : 'walk');
      fadeTo(mode);
      if (mode === 'walk') current.timeScale = Math.max(0.65, state.speed / WALK_SPEED);
      else if (mode === 'run') current.timeScale = Math.max(0.75, state.speed / RUN_SPEED);
      else current.timeScale = 1;
      mixer.update(state.dt);
    },
  };
}

function buildClips(): AnimationClip[] {
  const idleTimes = [0, 0.5, 1];
  const idle = new AnimationClip('idle', 1, [
    rotTrack('Chest', idleTimes, [[0.03, 0, 0], [-0.02, 0, 0], [0.03, 0, 0]]),
    rotTrack('Spine', idleTimes, [[0.02, 0, 0], [0, 0, 0], [0.02, 0, 0]]),
    rotTrack('Head', idleTimes, [[0.04, 0.03, 0], [0.02, -0.03, 0], [0.04, 0.03, 0]]),
    rotTrack('UpperArmL', idleTimes, [[0.12, 0, 0.18], [0.18, 0, 0.22], [0.12, 0, 0.18]]),
    rotTrack('UpperArmR', idleTimes, [[0.16, 0, -0.2], [0.1, 0, -0.16], [0.16, 0, -0.2]]),
    rotTrack('LowerArmL', idleTimes, [[0.35, 0, 0], [0.42, 0, 0], [0.35, 0, 0]]),
    rotTrack('LowerArmR', idleTimes, [[0.38, 0, 0], [0.32, 0, 0], [0.38, 0, 0]]),
    new VectorKeyframeTrack('Hips.position', idleTimes, [0, 0.96, 0, 0, 0.97, 0, 0, 0.96, 0]),
  ]);

  const walk = gait('walk', 0.5, 0.85, 0.08, 0.45, 0.04);
  const run = gait('run', 0.85, 1.25, 0.22, 0.75, 0.07);
  const cheer = new AnimationClip('cheer', 1, [
    rotTrack('UpperArmL', [0, 0.5, 1], [[-2.4, 0, 0.3], [-2.1, 0, 0.5], [-2.4, 0, 0.3]]),
    rotTrack('UpperArmR', [0, 0.5, 1], [[-2.4, 0, -0.3], [-2.1, 0, -0.55], [-2.4, 0, -0.3]]),
    rotTrack('LowerArmL', [0, 1], [[0.3, 0, 0], [0.3, 0, 0]]),
    rotTrack('LowerArmR', [0, 1], [[0.4, 0, 0], [0.4, 0, 0]]),
    rotTrack('Chest', [0, 0.5, 1], [[-0.05, 0, 0], [0.04, 0, 0], [-0.05, 0, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 0.5, 1], [0, 0.96, 0, 0, 0.99, 0, 0, 0.96, 0]),
  ]);
  const sit = new AnimationClip('sit', 1, [
    rotTrack('UpperLegL', [0, 1], [[-1.35, 0, 0.08], [-1.35, 0, 0.08]]),
    rotTrack('UpperLegR', [0, 1], [[-1.35, 0, -0.08], [-1.35, 0, -0.08]]),
    rotTrack('LowerLegL', [0, 1], [[1.45, 0, 0], [1.45, 0, 0]]),
    rotTrack('LowerLegR', [0, 1], [[1.45, 0, 0], [1.45, 0, 0]]),
    rotTrack('UpperArmL', [0, 0.5, 1], [[-0.7, 0, 0.15], [-0.85, 0.1, 0.2], [-0.7, 0, 0.15]]),
    rotTrack('UpperArmR', [0, 0.5, 1], [[-0.55, 0, -0.1], [-0.75, -0.15, -0.2], [-0.55, 0, -0.1]]),
    rotTrack('LowerArmL', [0, 0.5, 1], [[1.1, 0, 0], [1.25, 0, 0], [1.1, 0, 0]]),
    rotTrack('LowerArmR', [0, 0.5, 1], [[1.05, 0, 0], [0.9, 0, 0], [1.05, 0, 0]]),
    rotTrack('Chest', [0, 0.5, 1], [[0.08, 0.05, 0], [0.08, -0.08, 0], [0.08, 0.05, 0]]),
    rotTrack('Head', [0, 0.5, 1], [[0.15, 0.1, 0], [0.05, -0.15, 0], [0.15, 0.1, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.5, 0, 0, 0.5, 0]),
  ]);
  const jump = new AnimationClip('jump', 1, [
    rotTrack('Chest', [0, 1], [[0.12, 0, 0], [0.12, 0, 0]]),
    rotTrack('UpperArmL', [0, 1], [[-1.1, 0, 0.25], [-1.1, 0, 0.25]]),
    rotTrack('UpperArmR', [0, 1], [[-1.1, 0, -0.25], [-1.1, 0, -0.25]]),
    rotTrack('LowerArmL', [0, 1], [[0.4, 0, 0], [0.4, 0, 0]]),
    rotTrack('LowerArmR', [0, 1], [[0.4, 0, 0], [0.4, 0, 0]]),
    rotTrack('UpperLegL', [0, 1], [[-0.45, 0, 0], [-0.45, 0, 0]]),
    rotTrack('UpperLegR', [0, 1], [[-0.35, 0, 0], [-0.35, 0, 0]]),
    rotTrack('LowerLegL', [0, 1], [[0.9, 0, 0], [0.9, 0, 0]]),
    rotTrack('LowerLegR', [0, 1], [[0.8, 0, 0], [0.8, 0, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 1], [0, 0.96, 0, 0, 0.96, 0]),
  ]);
  const pipette = new AnimationClip('pipette', 1.6, [
    rotTrack('UpperArmR', [0, 0.8, 1.6], [[-1.05, 0, -0.15], [-1.2, 0, -0.05], [-1.05, 0, -0.15]]),
    rotTrack('LowerArmR', [0, 0.4, 0.8, 1.2, 1.6], [[1.15, 0, 0], [1.35, 0, 0], [1.05, 0, 0], [1.35, 0, 0], [1.15, 0, 0]]),
    rotTrack('UpperArmL', [0, 1.6], [[-0.35, 0, 0.2], [-0.35, 0, 0.2]]),
    rotTrack('LowerArmL', [0, 1.6], [[0.4, 0, 0], [0.4, 0, 0]]),
    rotTrack('Head', [0, 0.8, 1.6], [[0.42, 0.08, 0], [0.5, -0.05, 0], [0.42, 0.08, 0]]),
    rotTrack('Chest', [0, 1.6], [[0.12, 0, 0], [0.12, 0, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 1.6], [0, 0.96, 0, 0, 0.96, 0]),
  ]);
  const tube = new AnimationClip('tube', 2, [
    rotTrack('UpperArmR', [0, 1, 2], [[-1.25, 0, -0.25], [-1.15, 0.1, -0.35], [-1.25, 0, -0.25]]),
    rotTrack('LowerArmR', [0, 1, 2], [[0.7, 0, 0], [0.85, 0, 0], [0.7, 0, 0]]),
    rotTrack('UpperArmL', [0, 2], [[-0.2, 0, 0.25], [-0.2, 0, 0.25]]),
    rotTrack('Head', [0, 1, 2], [[0.15, -0.25, 0], [0.22, -0.4, 0.05], [0.15, -0.25, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 2], [0, 0.96, 0, 0, 0.96, 0]),
  ]);
  const write = new AnimationClip('write', 1.2, [
    rotTrack('UpperArmL', [0, 1.2], [[-0.85, 0, 0.15], [-0.85, 0, 0.15]]),
    rotTrack('UpperArmR', [0, 0.6, 1.2], [[-0.9, 0, -0.1], [-0.95, 0.05, -0.18], [-0.9, 0, -0.1]]),
    rotTrack('LowerArmL', [0, 1.2], [[1.15, 0, 0], [1.15, 0, 0]]),
    rotTrack('LowerArmR', [0, 0.3, 0.6, 0.9, 1.2], [[1.2, 0, 0], [1.05, 0.15, 0], [1.25, -0.1, 0], [1.05, 0.12, 0], [1.2, 0, 0]]),
    rotTrack('Head', [0, 0.6, 1.2], [[0.48, 0.05, 0], [0.42, -0.08, 0], [0.48, 0.05, 0]]),
    rotTrack('Chest', [0, 1.2], [[0.16, 0, 0], [0.16, 0, 0]]),
    new VectorKeyframeTrack('Hips.position', [0, 1.2], [0, 0.96, 0, 0, 0.96, 0]),
  ]);
  return [idle, walk, run, jump, cheer, sit, pipette, tube, write];
}

function gait(name: string, hipAmp: number, kneeAmp: number, lean: number, armAmp: number, bob: number): AnimationClip {
  const { times, samples } = sampleCycle(8, (t) => {
    const s = Math.sin(t * Math.PI * 2);
    return [s, 0, 0];
  });
  const legL = sampleCycle(8, (t) => [-Math.sin(t * Math.PI * 2) * hipAmp, 0, 0]);
  const legR = sampleCycle(8, (t) => [Math.sin(t * Math.PI * 2) * hipAmp, 0, 0]);
  const knee = (phase: number) => sampleCycle(8, (t) => {
    const s = Math.sin(t * Math.PI * 2 + phase);
    return [Math.max(0.08, s) * kneeAmp * 0.85, 0, 0];
  });
  const armL = sampleCycle(8, (t) => [Math.sin(t * Math.PI * 2) * armAmp + 0.15, 0, 0.16]);
  const armR = sampleCycle(8, (t) => [-Math.sin(t * Math.PI * 2) * armAmp + 0.15, 0, -0.16]);
  const elbow = sampleCycle(8, () => [0.55, 0, 0]);
  const chest = sampleCycle(8, (t) => [lean, -Math.sin(t * Math.PI * 2) * 0.06, 0]);
  const positions: number[] = [];
  for (let i = 0; i < times.length; i++) {
    const s = Math.sin(times[i] * Math.PI * 4);
    positions.push(0, 0.96 + Math.abs(s) * bob, 0);
  }
  void samples;
  const kneeL = knee(0.6);
  const kneeR = knee(0.6 + Math.PI);
  return new AnimationClip(name, 1, [
    rotTrack('UpperLegL', legL.times, legL.samples),
    rotTrack('UpperLegR', legR.times, legR.samples),
    rotTrack('LowerLegL', kneeL.times, kneeL.samples),
    rotTrack('LowerLegR', kneeR.times, kneeR.samples),
    rotTrack('UpperArmL', armL.times, armL.samples),
    rotTrack('UpperArmR', armR.times, armR.samples),
    rotTrack('LowerArmL', elbow.times, elbow.samples),
    rotTrack('LowerArmR', elbow.times, elbow.samples),
    rotTrack('Chest', chest.times, chest.samples),
    new VectorKeyframeTrack('Hips.position', times, positions),
  ]);
}
