import {
  AnimationClip,
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Euler,
  Group,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  type AnimationAction,
  type Object3D,
  type TypedArray,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { brandLogo } from './brand';
import type { Character } from './character';
import { mats } from './materials';

const WALK_SPEED = 6.2;
const RUN_SPEED = 12.4;

type Part = 'skin' | 'navy' | 'band' | 'glove' | 'boot';

let template: Group | null = null;
let clips: AnimationClip[] = [];

const navy = new MeshStandardMaterial({ color: 0x1a3f9e, roughness: 0.72, metalness: 0.04 });
const band = new MeshStandardMaterial({ color: 0xf0c14a, roughness: 0.32, metalness: 0.45 });
const skinMat = new MeshStandardMaterial({ color: 0xd09a76, roughness: 0.52, metalness: 0.02 });
const gloveMat = new MeshStandardMaterial({ color: 0x8d9298, roughness: 0.68, metalness: 0.08 });
const bootMat = new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.62, metalness: 0.06 });
const partMaterial: Record<Part, MeshStandardMaterial> = {
  skin: skinMat,
  navy,
  band,
  glove: gloveMat,
  boot: bootMat,
};

function classify(name: string, x: number): Part {
  if (/Eye/.test(name)) return 'skin';
  if (/Head|Neck|HeadTop/.test(name)) return 'skin';
  if (/Hand|Thumb|Index|Middle|Ring|Pinky/.test(name)) return 'glove';
  if (/Foot|Toe/.test(name)) return 'boot';
  if (/LeftArm|RightArm/.test(name) && !/ForeArm|Hand/.test(name) && Math.abs(x) > 0.36) return 'band';
  return 'navy';
}

function dominant(geo: BufferGeometry, vertex: number, bones: Object3D[]): string {
  const index = geo.getAttribute('skinIndex');
  const weight = geo.getAttribute('skinWeight');
  let best = 0;
  let score = -1;
  for (let k = 0; k < index.itemSize; k++) {
    const w = weight.getComponent(vertex, k);
    if (w > score) {
      score = w;
      best = index.getComponent(vertex, k);
    }
  }
  return bones[best]?.name ?? '';
}

function extract(geo: BufferGeometry, corners: number[]): BufferGeometry {
  const remap = new Map<number, number>();
  const next: number[] = [];
  for (const old of corners) {
    let id = remap.get(old);
    if (id === undefined) {
      id = remap.size;
      remap.set(old, id);
    }
    next.push(id);
  }
  const order = new Array<number>(remap.size);
  for (const [old, id] of remap) order[id] = old;
  const out = new BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    const src = geo.getAttribute(name);
    const Ctor = src.array.constructor as new (length: number) => TypedArray;
    const arr = new Ctor(order.length * src.itemSize);
    for (let i = 0; i < order.length; i++) {
      for (let k = 0; k < src.itemSize; k++) arr[i * src.itemSize + k] = src.getComponent(order[i], k);
    }
    out.setAttribute(name, new BufferAttribute(arr, src.itemSize, src.normalized));
  }
  out.setIndex(next);
  return out;
}

function splitSurface(mesh: SkinnedMesh): void {
  const geo = mesh.geometry;
  const index = geo.getIndex();
  if (!index) return;
  const pos = geo.getAttribute('position');
  const bones = mesh.skeleton.bones;
  const groups: Record<Part, number[]> = { skin: [], navy: [], band: [], glove: [], boot: [] };
  for (let t = 0; t < index.count; t += 3) {
    const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const votes = new Map<Part, number>();
    for (const id of ids) {
      const part = classify(dominant(geo, id, bones), pos.getX(id));
      votes.set(part, (votes.get(part) ?? 0) + 1);
    }
    let winner: Part = 'navy';
    let best = -1;
    for (const [part, count] of votes) {
      if (count > best) {
        best = count;
        winner = part;
      }
    }
    groups[winner].push(...ids);
  }
  const parent = mesh.parent;
  if (!parent) return;
  for (const part of Object.keys(groups) as Part[]) {
    if (!groups[part].length) continue;
    const skinned = new SkinnedMesh(extract(geo, groups[part]), partMaterial[part]);
    skinned.name = `worker-${part}`;
    skinned.position.copy(mesh.position);
    skinned.quaternion.copy(mesh.quaternion);
    skinned.scale.copy(mesh.scale);
    skinned.bind(mesh.skeleton, mesh.bindMatrix);
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    parent.add(skinned);
  }
  mesh.removeFromParent();
  geo.dispose();
}

function lockHips(clip: AnimationClip): void {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('Hips.position')) continue;
    const values = track.values;
    for (let i = 0; i < values.length; i += 3) {
      values[i] = 0;
      values[i + 2] = 0;
    }
  }
}

function jumpFrom(idle: AnimationClip): AnimationClip {
  const jump = idle.clone();
  jump.name = 'jump';
  const offsets: Record<string, [number, number, number]> = {
    mixamorigLeftArm: [-0.9, 0, 0.25],
    mixamorigRightArm: [-0.9, 0, -0.25],
    mixamorigLeftUpLeg: [-0.45, 0, 0],
    mixamorigRightUpLeg: [-0.35, 0, 0],
    mixamorigLeftLeg: [0.7, 0, 0],
    mixamorigRightLeg: [0.6, 0, 0],
  };
  for (const track of jump.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;
    const bone = track.name.slice(0, -'.quaternion'.length);
    const euler = offsets[bone];
    if (!euler) continue;
    const extra = new Quaternion().setFromEuler(new Euler(euler[0], euler[1], euler[2]));
    const values = track.values;
    for (let i = 0; i < values.length; i += 4) {
      const q = new Quaternion(values[i], values[i + 1], values[i + 2], values[i + 3]).multiply(extra);
      values[i] = q.x;
      values[i + 1] = q.y;
      values[i + 2] = q.z;
      values[i + 3] = q.w;
    }
  }
  return jump;
}

function findBone(root: Object3D, short: string): Object3D | null {
  return (
    root.getObjectByName(`mixamorig${short}`) ??
    root.getObjectByName(`mixamorig:${short}`) ??
    root.getObjectByName(short) ??
    null
  );
}

function logoPlate(): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new MeshBasicMaterial({ color: 0xffffff });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 160);
  try {
    const logo = brandLogo();
    const h = 120;
    const w = h * (logo.naturalWidth / logo.naturalHeight);
    ctx.drawImage(logo, 16, 20, w, h);
  } catch {
    ctx.fillStyle = '#001489';
    ctx.font = '700 48px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BUTACHIMIE', 256, 80);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture });
}

function gear(parent: Object3D | null): Group | null {
  if (!parent) return null;
  parent.updateWorldMatrix(true, false);
  const world = new Vector3();
  parent.getWorldScale(world);
  const group = new Group();
  group.scale.setScalar(1 / Math.max(world.x, 1e-4));
  parent.add(group);
  return group;
}

function add(
  parent: Group,
  geo: SphereGeometry | CylinderGeometry | RoundedBoxGeometry | TorusGeometry,
  material: MeshStandardMaterial | MeshBasicMaterial,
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
  parent.add(mesh);
  return mesh;
}

function dress(root: Object3D): void {
  const head = gear(findBone(root, 'Head'));
  const chest = gear(findBone(root, 'Spine2'));
  const hips = gear(findBone(root, 'Hips'));
  if (head) {
    add(head, new SphereGeometry(0.118, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.white, 0, 0.145, -0.015);
    add(head, new CylinderGeometry(0.132, 0.118, 0.018, 22), mats.white, 0, 0.1, 0.01);
    add(head, new RoundedBoxGeometry(0.11, 0.012, 0.08, 1, 0.003), mats.white, 0, 0.098, 0.09, -0.35);
    const cup = new CylinderGeometry(0.048, 0.05, 0.04, 12);
    add(head, cup, mats.orange, 0.108, 0.045, 0.02, 0, 0, Math.PI / 2);
    add(head, cup, mats.orange, -0.108, 0.045, 0.02, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.032, 0.032, 0.012, 10), mats.black, 0.128, 0.045, 0.02, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.032, 0.032, 0.012, 10), mats.black, -0.128, 0.045, 0.02, 0, 0, Math.PI / 2);
    add(head, new RoundedBoxGeometry(0.15, 0.16, 0.018, 1, 0.004), mats.orange, 0, -0.01, -0.145);
    const eyeWhite = new MeshStandardMaterial({ color: 0xf7f4ef, roughness: 0.35 });
    const iris = new MeshStandardMaterial({ color: 0x3d4f38, roughness: 0.3 });
    const pupil = new MeshStandardMaterial({ color: 0x100c0a, roughness: 0.2 });
    const brow = new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.8 });
    for (const x of [-0.032, 0.032]) {
      add(head, new SphereGeometry(0.018, 14, 12), eyeWhite, x, 0.068, 0.162);
      add(head, new SphereGeometry(0.009, 12, 10), iris, x, 0.068, 0.174);
      add(head, new SphereGeometry(0.0045, 8, 6), pupil, x, 0.068, 0.181);
      add(head, new RoundedBoxGeometry(0.034, 0.008, 0.01, 1, 0.002), brow, x, 0.092, 0.155, 0, 0, x > 0 ? -0.25 : 0.25);
    }
    add(head, new SphereGeometry(0.02, 12, 10), skinMat, 0, 0.05, 0.162).scale.set(0.65, 0.85, 1.15);
    add(head, new RoundedBoxGeometry(0.04, 0.007, 0.01, 1, 0.002), new MeshStandardMaterial({ color: 0xc4837a, roughness: 0.48 }), 0, 0.034, 0.172);
    add(head, new RoundedBoxGeometry(0.036, 0.006, 0.01, 1, 0.002), new MeshStandardMaterial({ color: 0xa86862, roughness: 0.5 }), 0, 0.024, 0.17);
    add(head, new SphereGeometry(0.042, 14, 12), mats.beard, 0, -0.028, 0.105).scale.set(1.35, 0.45, 0.5);
    const glass = new MeshStandardMaterial({
      color: 0xd5e8f2,
      transparent: true,
      opacity: 0.32,
      roughness: 0.04,
      metalness: 0.05,
      depthWrite: false,
    });
    for (const x of [-0.034, 0.034]) {
      const lens = add(head, new RoundedBoxGeometry(0.052, 0.034, 0.006, 2, 0.003), glass, x, 0.066, 0.186);
      lens.castShadow = false;
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), mats.black, x, 0.086, 0.178);
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), mats.black, x, 0.046, 0.178);
    }
    add(head, new RoundedBoxGeometry(0.02, 0.006, 0.008, 1, 0.002), mats.black, 0, 0.066, 0.188);
  }
  for (const side of ['LeftEye', 'RightEye']) {
    const eye = gear(findBone(root, side));
    if (!eye) continue;
    add(eye, new SphereGeometry(0.012, 10, 8), new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.3 }), 0, 0, 0.01);
    add(eye, new SphereGeometry(0.006, 8, 6), new MeshStandardMaterial({ color: 0x1a140f, roughness: 0.4 }), 0, 0, 0.018);
  }
  if (chest) {
    const plate = add(chest, new RoundedBoxGeometry(0.13, 0.042, 0.006, 1, 0.002), logoPlate(), 0, 0.08, 0.125);
    plate.castShadow = false;
    add(chest, new RoundedBoxGeometry(0.014, 0.32, 0.012, 1, 0.002), mats.black, 0, -0.02, 0.118);
    add(chest, new RoundedBoxGeometry(0.1, 0.075, 0.016, 1, 0.003), navy, -0.09, -0.08, 0.122);
    add(chest, new RoundedBoxGeometry(0.1, 0.075, 0.016, 1, 0.003), navy, 0.09, -0.08, 0.122);
    add(chest, new RoundedBoxGeometry(0.012, 0.34, 0.01, 1, 0.002), navy, -0.14, 0.02, 0.1);
    add(chest, new RoundedBoxGeometry(0.012, 0.34, 0.01, 1, 0.002), navy, 0.14, 0.02, 0.1);
    add(chest, new CylinderGeometry(0.09, 0.09, 0.04, 14), band, 0, 0.18, 0.04);
  }
  for (const side of ['LeftArm', 'RightArm']) {
    const arm = gear(findBone(root, side));
    if (!arm) continue;
    const sign = side.startsWith('Left') ? 1 : -1;
    add(arm, new CylinderGeometry(0.06, 0.06, 0.05, 14), band, sign * 0.14, 0, 0, 0, 0, Math.PI / 2);
  }
  for (const side of ['LeftUpLeg', 'RightUpLeg']) {
    const leg = gear(findBone(root, side));
    if (!leg) continue;
    add(leg, new CylinderGeometry(0.085, 0.085, 0.05, 14), band, 0, -0.2, 0);
  }
  if (hips) {
    add(hips, new RoundedBoxGeometry(0.34, 0.045, 0.22, 2, 0.008), mats.belt, 0, 0.04, 0.02);
    add(hips, new RoundedBoxGeometry(0.055, 0.038, 0.012, 1, 0.003), mats.buckle, 0, 0.04, 0.13);
    add(hips, new CylinderGeometry(0.16, 0.16, 0.04, 16), band, 0, -0.08, 0);
  }
}

export function workerReady(): boolean {
  return template !== null;
}

export async function loadWorker(): Promise<void> {
  const gltf = await new GLTFLoader().loadAsync('/models/worker.glb');
  gltf.scene.traverse((child) => {
    const mesh = child as SkinnedMesh;
    if (mesh.name === 'Beta_Joints') mesh.visible = false;
    if (mesh.name === 'Beta_Surface' && mesh.isSkinnedMesh) splitSurface(mesh);
  });
  for (const clip of gltf.animations) lockHips(clip);
  const idle = gltf.animations.find((clip) => clip.name === 'idle');
  const jump = idle ? jumpFrom(idle) : null;
  template = gltf.scene;
  clips = jump ? [...gltf.animations, jump] : gltf.animations;
}

export function createRiggedWorker(): Character {
  if (!template) throw new Error('worker');
  const model = cloneSkinned(template) as Group;
  dress(model);
  const root = new Group();
  const yaw = new Group();
  root.add(yaw);
  yaw.add(model);

  const mixer = new AnimationMixer(model);
  const actions: Record<string, AnimationAction> = {};
  for (const clip of clips) {
    const action = mixer.clipAction(clip);
    action.enabled = true;
    action.setLoop(LoopRepeat, Infinity);
    actions[clip.name] = action;
  }
  let current = actions.idle;
  current?.reset().play();
  mixer.update(0);

  function fadeTo(name: string): void {
    const next = actions[name] ?? actions.idle;
    if (!next || next === current) return;
    next.reset().play();
    current?.crossFadeTo(next, 0.18, true);
    current = next;
  }

  return {
    root,
    setYaw(next: number) {
      yaw.rotation.y = next;
    },
    update(state) {
      const mode = !state.grounded ? 'jump' : state.speed < 0.45 ? 'idle' : state.running ? 'run' : 'walk';
      fadeTo(mode);
      if (current) {
        if (mode === 'walk') current.timeScale = Math.max(0.75, state.speed / WALK_SPEED);
        else if (mode === 'run') current.timeScale = Math.max(0.8, state.speed / RUN_SPEED);
        else current.timeScale = 1;
      }
      mixer.update(state.dt);
    },
  };
}
