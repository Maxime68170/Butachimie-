/**
 * Customisation and emotes layered on top of a Character without touching
 * its model files: helmet colour, hi-vis vest, accessories (sunglasses, badge,
 * thermos), and short procedural emotes (dance, clap, wave).
 * A look is packed into one integer so the network only carries 9 bits.
 */
import {
  CylinderGeometry,
  Euler,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AnimState, Character } from './character';
import { mats } from './materials';
import { loadLookCode, writeLookCode } from './save';
import { helmetMat } from './worker';

export type Look = { helmet: number; vest: number; acc: number };
export type EmoteName = 'dance' | 'clap' | 'wave';
/** Local only: the foreman's angry gestures. Never sent over the network. */
export type LocalEmote = EmoteName | 'rage';

export const HELMETS: Array<{ name: string; color: number }> = [
  { name: 'Blanc', color: 0xf4f7f8 },
  { name: 'Jaune', color: 0xf2c200 },
  { name: 'Orange', color: 0xe36f14 },
  { name: 'Rouge', color: 0xd23a2b },
  { name: 'Bleu', color: 0x2f6fd0 },
  { name: 'Vert', color: 0x2f9e5b },
  { name: 'Noir', color: 0x25282b },
  { name: 'Violet', color: 0x8a5cc8 },
];
/** Index 0 = no vest. */
export const VESTS: Array<{ name: string; color: number | null }> = [
  { name: 'Aucun', color: null },
  { name: 'Orange', color: 0xff6a00 },
  { name: 'Jaune', color: 0xe8f20a },
  { name: 'Vert', color: 0x7ee21a },
  { name: 'Rose', color: 0xff4fa0 },
  { name: 'Bleu', color: 0x1e90ff },
  { name: 'Rouge', color: 0xe02a2a },
  { name: 'Blanc', color: 0xeeeeee },
];
export const ACCESSORIES = [
  { bit: 1, name: 'Lunettes' },
  { bit: 2, name: 'Badge' },
  { bit: 4, name: 'Thermos' },
];

export const EMOTES: EmoteName[] = ['dance', 'clap', 'wave'];
export const EMOTE_LABEL: Record<EmoteName, string> = { dance: 'Danse', clap: 'Applaudir', wave: 'Salut' };
export const EMOTE_TIME: Record<LocalEmote, number> = { dance: 4, clap: 2.6, wave: 2.6, rage: 4.5 };

export const DEFAULT_LOOK: Look = { helmet: 0, vest: 0, acc: 0 };

export function packLook(look: Look): number {
  return (look.helmet & 7) | ((look.vest & 7) << 3) | ((look.acc & 7) << 6);
}

export function unpackLook(value: number): Look {
  const n = Number.isFinite(value) ? Math.max(0, Math.min(511, Math.floor(value))) : 0;
  return { helmet: n & 7, vest: (n >> 3) & 7, acc: (n >> 6) & 7 };
}

export function loadLook(): Look {
  return unpackLook(loadLookCode());
}

export function saveLook(look: Look): void {
  writeLookCode(packLook(look));
}

export type Extras = {
  setLook: (look: Look) => void;
  emote: (name: LocalEmote | null) => void;
  emoting: () => LocalEmote | null;
};

const reflex = new MeshStandardMaterial({ color: 0xcfd3d6, roughness: 0.3, metalness: 0.5 });
const dark = new MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.18, metalness: 0.5 });
const steel = new MeshStandardMaterial({ color: 0xb9c0c6, roughness: 0.28, metalness: 0.85 });
const capRed = new MeshStandardMaterial({ color: 0xc22a22, roughness: 0.5, metalness: 0.1 });
const cardMat = new MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 });
const cardBand = new MeshStandardMaterial({ color: 0x1d4fd0, roughness: 0.5 });
const lanyard = new MeshStandardMaterial({ color: 0x1d4fd0, roughness: 0.7 });

function bone(root: Object3D, names: string[]): Object3D | null {
  for (const name of names) {
    const found = root.getObjectByName(name) ?? root.getObjectByName(`mixamorig${name}`);
    if (found) return found;
  }
  return null;
}

/** A group on a bone that cancels the bone's accumulated scale. */
function hostOn(root: Object3D, target: Object3D | null): Group | null {
  if (!target) return null;
  root.updateWorldMatrix(true, true);
  const a = new Vector3();
  const b = new Vector3();
  target.getWorldScale(a);
  root.getWorldScale(b);
  const group = new Group();
  group.scale.setScalar(b.x / Math.max(a.x, 1e-4));
  target.add(group);
  return group;
}

function put(parent: Object3D, geo: BufferGeometry, mat: Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Mesh {
  const mesh = new Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

type Axes = { x: number; y: number; z: number };
type Pose = Partial<Record<'Hips' | 'Spine' | 'Head' | 'ArmL' | 'ArmR' | 'ForeL' | 'ForeR', Axes>>;

function A(x = 0, y = 0, z = 0): Axes {
  return { x, y, z };
}

/**
 * Euler offsets (radians) added on top of the playing clip, in each bone's
 * local frame. `rigged` Mixamo bones and the procedural rig do not share axes,
 * so each gets its own mapping.
 */
function emotePose(name: LocalEmote, t: number, rigged: boolean): { pose: Pose; bounce: number } {
  const s = Math.sin;
  const tau = Math.PI * 2;
  if (name === 'wave') {
    const w = s(t * tau * 2.2);
    if (rigged) return { pose: { ArmR: A(0, 0, 2.3), ForeR: A(0, 0, -0.5 + w * 0.5), Head: A(0, 0.15, 0) }, bounce: 0 };
    return { pose: { ArmR: A(0.2, 0, 2.5), ForeR: A(0, 0, -0.4 + w * 0.5), Head: A(0, 0.15, 0) }, bounce: 0 };
  }
  if (name === 'rage') {
    const a = s(t * tau * 1.9);
    const b = s(t * tau * 1.9 + 2.2);
    if (rigged) {
      return { pose: { ArmL: A(0, 0, -1.9 - a * 0.5), ArmR: A(0, 0, 1.9 + b * 0.5), ForeL: A(0, 0, -0.7), ForeR: A(0, 0, 0.7), Head: A(0.12, a * 0.25, 0), Spine: A(0.12, 0, 0) }, bounce: 0 };
    }
    return { pose: { ArmL: A(0, 0, 1.9 + a * 0.5), ArmR: A(0, 0, -1.9 - b * 0.5), ForeL: A(0, 0, 0.7), ForeR: A(0, 0, -0.7), Head: A(0.12, a * 0.25, 0), Spine: A(0.12, 0, 0) }, bounce: 0 };
  }
  if (name === 'clap') {
    const c = (s(t * tau * 2.6) + 1) / 2;
    if (rigged) {
      return {
        pose: { ArmL: A(1.2, 0, -0.5), ArmR: A(1.2, 0, 0.5), ForeL: A(0, 0, -0.9 + c * 0.5), ForeR: A(0, 0, 0.9 - c * 0.5) },
        bounce: 0,
      };
    }
    return {
      pose: { ArmL: A(-1.2, 0, 0.5), ArmR: A(-1.2, 0, -0.5), ForeL: A(0, 0, 0.5 - c * 0.5), ForeR: A(0, 0, -0.5 + c * 0.5) },
      bounce: 0,
    };
  }
  // dance
  const beat = s(t * tau * 2);
  const up = Math.max(0, s(t * tau * 2));
  const alt = s(t * tau);
  if (rigged) {
    return {
      pose: {
        ArmL: A(0, 0, -1.4 - alt * 0.6),
        ArmR: A(0, 0, 1.4 - alt * 0.6),
        ForeL: A(0, 0, -0.5),
        ForeR: A(0, 0, 0.5),
        Spine: A(0, alt * 0.25, beat * 0.08),
        Hips: A(0, alt * 0.35, 0),
        Head: A(0, -alt * 0.2, beat * 0.1),
      },
      bounce: up * 0.07,
    };
  }
  return {
    pose: {
      ArmL: A(0, 0, 1.4 + alt * 0.6),
      ArmR: A(0, 0, -1.4 + alt * 0.6),
      ForeL: A(0, 0, 0.5),
      ForeR: A(0, 0, -0.5),
      Spine: A(0, alt * 0.25, beat * 0.08),
      Hips: A(0, alt * 0.35, 0),
      Head: A(0, -alt * 0.2, beat * 0.1),
    },
    bounce: up * 0.07,
  };
}

/** Wraps `character.update` and returns the controls. Mutates the character. */
export function enhance(character: Character): Extras {
  const root = character.root;
  const rigged = Boolean(bone(root, ['Spine01']));
  const head = bone(root, ['Head']);
  const chestBone = bone(root, rigged ? ['Spine01'] : ['Chest']);
  const hipsBone = bone(root, ['Hips']);
  const joints: Record<string, Object3D | null> = {
    Hips: hipsBone,
    Spine: bone(root, rigged ? ['Spine'] : ['Spine']),
    Head: head,
    ArmL: bone(root, rigged ? ['LeftArm'] : ['UpperArmL']),
    ArmR: bone(root, rigged ? ['RightArm'] : ['UpperArmR']),
    ForeL: bone(root, rigged ? ['LeftForeArm'] : ['LowerArmL']),
    ForeR: bone(root, rigged ? ['RightForeArm'] : ['LowerArmR']),
  };
  const originalUpdate = character.update.bind(character);
  const baseHipsY = hipsBone ? hipsBone.position.y : 0;

  let extra: Group[] = [];
  let helmetClone: MeshStandardMaterial | null = null;
  let helmetMeshes: Array<{ mesh: Mesh; original: Material }> | null = null;
  let current: LocalEmote | null = null;
  let t = 0;
  let weight = 0;
  const quat = new Quaternion();
  const euler = new Euler();

  function findHelmet(): void {
    helmetMeshes = [];
    if (!head) return;
    head.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      if (mesh.material === helmetMat || mesh.material === mats.white) {
        helmetMeshes?.push({ mesh, original: mesh.material as Material });
      }
    });
  }

  function setLook(look: Look): void {
    for (const group of extra) group.removeFromParent();
    extra = [];
    if (!helmetMeshes) findHelmet();
    const hc = HELMETS[look.helmet & 7] ?? HELMETS[0];
    if (look.helmet === 0) {
      for (const entry of helmetMeshes ?? []) entry.mesh.material = entry.original;
    } else {
      if (!helmetClone) helmetClone = (helmetMat.clone() as MeshStandardMaterial);
      helmetClone.color.setHex(hc.color);
      for (const entry of helmetMeshes ?? []) entry.mesh.material = helmetClone;
    }
    const chest = hostOn(root, chestBone);
    const headHost = hostOn(root, head);
    const hipsHost = hostOn(root, hipsBone);
    for (const host of [chest, headHost, hipsHost]) if (host) extra.push(host);
    // placement differs a little between the Mixamo rig and the procedural rig
    const fz = rigged ? 0.158 : 0.142;
    const bz = rigged ? -0.158 : -0.138;
    const vestColor = VESTS[look.vest & 7]?.color ?? null;
    if (chest && vestColor !== null) {
      const vest = new MeshStandardMaterial({ color: vestColor, roughness: 0.7, emissive: vestColor, emissiveIntensity: 0.12 });
      put(chest, new RoundedBoxGeometry(0.075, 0.3, 0.014, 1, 0.004), vest, -0.115, 0.0, fz);
      put(chest, new RoundedBoxGeometry(0.075, 0.3, 0.014, 1, 0.004), vest, 0.115, 0.0, fz);
      put(chest, new RoundedBoxGeometry(0.31, 0.32, 0.014, 1, 0.004), vest, 0, 0.0, bz);
      for (const x of [-0.1, 0.1]) put(chest, new RoundedBoxGeometry(0.05, 0.02, 0.2, 1, 0.004), vest, x, 0.17, 0);
      for (const y of [-0.05, 0.06]) {
        put(chest, new RoundedBoxGeometry(0.075, 0.03, 0.016, 1, 0.004), reflex, -0.115, y, fz + 0.002);
        put(chest, new RoundedBoxGeometry(0.075, 0.03, 0.016, 1, 0.004), reflex, 0.115, y, fz + 0.002);
        put(chest, new RoundedBoxGeometry(0.31, 0.03, 0.016, 1, 0.004), reflex, 0, y, bz - 0.002);
      }
    }
    if (chest && look.acc & 2) {
      put(chest, new RoundedBoxGeometry(0.05, 0.065, 0.008, 1, 0.003), cardMat, 0.0, -0.1, fz + 0.012);
      put(chest, new RoundedBoxGeometry(0.05, 0.018, 0.009, 1, 0.003), cardBand, 0.0, -0.082, fz + 0.013);
      put(chest, new RoundedBoxGeometry(0.01, 0.1, 0.006, 1, 0.002), lanyard, -0.026, -0.03, fz + 0.011, 0, 0, 0.45);
      put(chest, new RoundedBoxGeometry(0.01, 0.1, 0.006, 1, 0.002), lanyard, 0.026, -0.03, fz + 0.011, 0, 0, -0.45);
    }
    if (headHost && look.acc & 1) {
      const ey = rigged ? 0.105 : 0.028;
      const ez = rigged ? 0.139 : 0.118;
      for (const x of [-0.036, 0.036]) put(headHost, new RoundedBoxGeometry(0.058, 0.04, 0.008, 2, 0.003), dark, x, ey, ez);
      put(headHost, new RoundedBoxGeometry(0.15, 0.008, 0.01, 1, 0.002), dark, 0, ey + 0.017, ez - 0.002);
    }
    if (hipsHost && look.acc & 4) {
      const tx = rigged ? 0.17 : 0.2;
      const tz = rigged ? 0.0 : 0.02;
      put(hipsHost, new CylinderGeometry(0.036, 0.036, 0.19, 14), steel, tx, -0.08, tz);
      put(hipsHost, new CylinderGeometry(0.038, 0.038, 0.04, 14), capRed, tx, 0.03, tz);
      put(hipsHost, new CylinderGeometry(0.0375, 0.0375, 0.01, 14), dark, tx, -0.07, tz);
    }
  }

  function clearEmote(): void {
    if (hipsBone) hipsBone.position.y = baseHipsY;
  }

  character.update = (state: AnimState) => {
    originalUpdate(state);
    if (!current) return;
    if (state.speed > 0.6 || !state.grounded) {
      current = null;
      weight = 0;
      return;
    }
    t += state.dt;
    const dur = EMOTE_TIME[current];
    const ramp = Math.min(1, t / 0.25, Math.max(0, (dur - t) / 0.3));
    weight = Math.max(0, ramp);
    if (t >= dur) {
      current = null;
      weight = 0;
      return;
    }
    const { pose, bounce } = emotePose(current, t, rigged);
    for (const [key, axes] of Object.entries(pose) as Array<[keyof Pose, Axes]>) {
      const joint = joints[key];
      if (!joint) continue;
      euler.set(axes.x * weight, axes.y * weight, axes.z * weight);
      quat.setFromEuler(euler);
      joint.quaternion.multiply(quat);
    }
    if (hipsBone) hipsBone.position.y = (rigged ? hipsBone.position.y : baseHipsY) + bounce * weight;
  };

  return {
    setLook,
    emote(name) {
      if (name === null) clearEmote();
      current = name;
      t = 0;
    },
    emoting: () => current,
  };
}

const mousta = new MeshStandardMaterial({ color: 0x3b271a, roughness: 0.9 });

/** A plain, ordinary worker's moustache (two small tufts). */
export function addMoustache(character: Character): void {
  const root = character.root;
  const rigged = Boolean(bone(root, ['Spine01']));
  const host = hostOn(root, bone(root, ['Head']));
  if (!host) return;
  const y = rigged ? 0.062 : -0.012;
  const z = rigged ? 0.126 : 0.1;
  for (const side of [-1, 1]) {
    const tuft = new Mesh(new SphereGeometry(0.022, 10, 8), mousta);
    tuft.scale.set(1.6, 0.5, 0.7);
    tuft.position.set(side * 0.021, y, z);
    tuft.rotation.z = side * -0.18;
    host.add(tuft);
  }
}
