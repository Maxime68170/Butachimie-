import {
  AnimationClip,
  AnimationMixer,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  Group,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type AnimationAction,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Character } from './character';
import { mats } from './materials';

const WALK_SPEED = 6.2;
const RUN_SPEED = 12.4;

let template: Group | null = null;
let clips: AnimationClip[] = [];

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
  ctx.font = '700 48px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAXIME', 128, 52);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture });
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

function offsetQuat(rest: Quaternion, x: number, y = 0, z = 0): Quaternion {
  return rest.clone().multiply(new Quaternion().setFromEuler(new Euler(x, y, z)));
}

function poseClip(root: Object3D, name: string, duration: number, keys: Record<string, Array<[number, number, number, number]>>): AnimationClip {
  const tracks = Object.entries(keys).map(([bone, frames]) => {
    const node = root.getObjectByName(bone);
    const rest = node ? node.quaternion.clone() : new Quaternion();
    const times = frames.map((frame) => frame[0]);
    const values: number[] = [];
    for (const [, x, y, z] of frames) {
      const q = offsetQuat(rest, x, y, z);
      values.push(q.x, q.y, q.z, q.w);
    }
    return new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values);
  });
  return new AnimationClip(name, duration, tracks);
}

export function workerReady(): boolean {
  return template !== null;
}

export async function loadWorker(): Promise<void> {
  const [gltf, albedo] = await Promise.all([
    new GLTFLoader().loadAsync('/models/worker.glb'),
    new TextureLoader().loadAsync('/models/worker-albedo.jpg'),
  ]);
  albedo.colorSpace = SRGBColorSpace;
  albedo.flipY = false;
  albedo.anisotropy = 8;
  const cloth = new MeshStandardMaterial({
    map: albedo,
    roughness: 0.62,
    metalness: 0.06,
    envMapIntensity: 0.4,
  });
  gltf.scene.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = cloth;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  });
  for (const clip of gltf.animations) lockHips(clip);
  const idle = poseClip(gltf.scene, 'idle', 2.4, {
    Spine: [[0, 0.02, 0, 0], [1.2, -0.015, 0.02, 0], [2.4, 0.02, 0, 0]],
    Head: [[0, 0.03, 0.02, 0], [1.2, 0.01, -0.03, 0], [2.4, 0.03, 0.02, 0]],
  });
  const jump = poseClip(gltf.scene, 'jump', 0.45, {
    LeftUpLeg: [[0, -0.55, 0, 0], [0.16, -0.15, 0, 0], [0.45, -0.4, 0, 0]],
    RightUpLeg: [[0, -0.5, 0, 0], [0.16, -0.1, 0, 0], [0.45, -0.35, 0, 0]],
    LeftLeg: [[0, 0.7, 0, 0], [0.16, 0.15, 0, 0], [0.45, 0.45, 0, 0]],
    RightLeg: [[0, 0.65, 0, 0], [0.16, 0.12, 0, 0], [0.45, 0.4, 0, 0]],
    LeftArm: [[0, -0.9, 0, 0.2], [0.2, -1.3, 0, 0.15], [0.45, -0.6, 0, 0.15]],
    RightArm: [[0, -0.9, 0, -0.2], [0.2, -1.3, 0, -0.15], [0.45, -0.6, 0, -0.15]],
  });
  template = gltf.scene;
  clips = [...gltf.animations, idle, jump];
}

function gear(parent: Object3D | null | undefined): Group | null {
  if (!parent) return null;
  const group = new Group();
  group.scale.setScalar(100);
  parent.add(group);
  return group;
}

function add(parent: Group, geo: SphereGeometry | CylinderGeometry | RoundedBoxGeometry | TorusGeometry | TubeGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Mesh {
  const mesh = new Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function dress(root: Object3D): void {
  const head = gear(root.getObjectByName('Head'));
  const chest = gear(root.getObjectByName('Spine'));
  const hips = gear(root.getObjectByName('Hips'));
  if (head) {
    add(head, new SphereGeometry(0.115, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.white, 0, 0.15, 0.01);
    add(head, new CylinderGeometry(0.145, 0.128, 0.016, 24), mats.white, 0, 0.125, 0.02);
    add(head, new RoundedBoxGeometry(0.07, 0.012, 0.05, 1, 0.004), mats.white, 0, 0.118, 0.12, -0.25);
    add(head, new TorusGeometry(0.112, 0.008, 6, 18, Math.PI), mats.black, 0, 0.145, 0);
    const cup = new CylinderGeometry(0.046, 0.048, 0.04, 14);
    add(head, cup, mats.orange, 0.125, 0.1, 0, 0, 0, Math.PI / 2);
    add(head, cup, mats.orange, -0.125, 0.1, 0, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.03, 0.03, 0.012, 10), mats.black, 0.142, 0.1, 0, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.03, 0.03, 0.012, 10), mats.black, -0.142, 0.1, 0, 0, 0, Math.PI / 2);
    add(head, new RoundedBoxGeometry(0.16, 0.22, 0.01, 1, 0.004), mats.orange, 0, 0.08, -0.09);
    const glass = new MeshStandardMaterial({
      color: 0xc5dde8,
      transparent: true,
      opacity: 0.22,
      roughness: 0.05,
      metalness: 0.05,
      depthWrite: false,
    });
    for (const x of [-0.032, 0.032]) {
      const lens = add(head, new RoundedBoxGeometry(0.046, 0.03, 0.006, 2, 0.003), glass, x, 0.09, 0.1);
      lens.castShadow = false;
      add(head, new RoundedBoxGeometry(0.05, 0.005, 0.007, 1, 0.002), mats.black, x, 0.107, 0.098);
      add(head, new RoundedBoxGeometry(0.05, 0.005, 0.007, 1, 0.002), mats.black, x, 0.073, 0.098);
    }
    add(head, new RoundedBoxGeometry(0.018, 0.006, 0.007, 1, 0.002), mats.black, 0, 0.09, 0.1);
  }
  if (chest) {
    const detector = new Group();
    detector.position.set(-0.08, 0.08, 0.14);
    chest.add(detector);
    add(detector, new RoundedBoxGeometry(0.075, 0.11, 0.028, 2, 0.006), mats.orange);
    const screen = new MeshStandardMaterial({ color: 0x102018, emissive: 0x1f8a45, emissiveIntensity: 0.8, roughness: 0.3 });
    add(detector, new RoundedBoxGeometry(0.046, 0.032, 0.006, 1, 0.002), screen, 0, 0.018, 0.014).castShadow = false;
    const mic = new Group();
    mic.position.set(0.08, 0.1, 0.14);
    chest.add(mic);
    add(mic, new RoundedBoxGeometry(0.046, 0.08, 0.024, 2, 0.005), mats.black);
    const coil: Vector3[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const ang = t * Math.PI * 2 * 6;
      coil.push(new Vector3(0.08 + t * 0.04 + Math.cos(ang) * 0.012, 0.05 - t * 0.22, 0.15 + Math.sin(ang) * 0.012));
    }
    const cord = add(chest, new TubeGeometry(new CatmullRomCurve3(coil), 40, 0.005, 5, false), mats.black);
    cord.castShadow = false;
    const tag = add(chest, new RoundedBoxGeometry(0.09, 0.032, 0.006, 1, 0.002), nameTape(), 0.01, 0.16, 0.145);
    tag.castShadow = false;
  }
  if (hips) {
    add(hips, new RoundedBoxGeometry(0.34, 0.045, 0.22, 2, 0.01), mats.belt, 0, 0.06, 0.02);
    add(hips, new RoundedBoxGeometry(0.055, 0.04, 0.016, 1, 0.004), mats.buckle, 0, 0.06, 0.13);
    add(hips, new RoundedBoxGeometry(0.055, 0.12, 0.04, 2, 0.006), mats.black, 0.16, -0.02, 0.06);
  }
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
    action.setLoop(LoopRepeat, Infinity);
    actions[clip.name.toLowerCase()] = action;
  }
  const idle = actions.idle ?? actions.walk;
  let current = idle;
  current?.play();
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
