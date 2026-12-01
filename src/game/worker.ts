import {
  AnimationClip,
  AnimationMixer,
  BufferAttribute,
  CanvasTexture,
  CylinderGeometry,
  Euler,
  Group,
  LoopRepeat,
  Matrix4,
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
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { brandLogo } from './brand';
import type { Character } from './character';
import { detectTier } from './graphics';

const WALK_SPEED = 6.2;
const RUN_SPEED = 12.4;

let template: Group | null = null;
let clips: AnimationClip[] = [];

const helmetMat = new MeshStandardMaterial({ color: 0xf4f6f4, roughness: 0.32, metalness: 0.08 });
const muffMat = new MeshStandardMaterial({ color: 0xe36f14, roughness: 0.55, metalness: 0.04 });
const muffBand = new MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.4, metalness: 0.3 });
const glassMat = new MeshStandardMaterial({
  color: 0xd5e8f2,
  transparent: true,
  opacity: 0.22,
  roughness: 0.04,
  metalness: 0.05,
  depthWrite: false,
});
const frameMat = new MeshStandardMaterial({ color: 0x2a2e32, roughness: 0.35, metalness: 0.4 });
const detectorMat = new MeshStandardMaterial({ color: 0xd86a22, roughness: 0.45, metalness: 0.15 });
const radioMat = new MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.4, metalness: 0.35 });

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
    LeftArm: [-0.8, 0, 0.2],
    RightArm: [-0.8, 0, -0.2],
    LeftUpLeg: [-0.4, 0, 0],
    RightUpLeg: [-0.3, 0, 0],
    LeftLeg: [0.65, 0, 0],
    RightLeg: [0.55, 0, 0],
  };
  for (const track of jump.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;
    const bone = track.name.slice(0, -'.quaternion'.length).split('/').pop() ?? '';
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
  return root.getObjectByName(short) ?? root.getObjectByName(`mixamorig${short}`) ?? null;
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

function logoPlate(): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new MeshBasicMaterial({ color: 0xffffff });
  ctx.fillStyle = '#f7f8f6';
  ctx.fillRect(0, 0, 512, 160);
  try {
    const logo = brandLogo();
    const h = 128;
    const w = h * (logo.naturalWidth / logo.naturalHeight);
    ctx.drawImage(logo, 12, 16, w, h);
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

function srgb(r: number, g: number, b: number): [number, number, number] {
  const f = (c: number) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return [f(r), f(g), f(b)];
}

const NAVY = srgb(20, 52, 138);
const TAN = srgb(198, 146, 64);
const BAND = srgb(176, 182, 190);
const GLOVE = srgb(132, 134, 128);
const BOOT = srgb(78, 54, 36);
const BELT = srgb(96, 64, 40);
const BUCKLE = srgb(190, 184, 160);
const SKIN = srgb(214, 170, 142);

function paintSurface(mesh: SkinnedMesh): void {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const skinIndex = geo.attributes.skinIndex;
  const skinWeight = geo.attributes.skinWeight;
  if (!pos || !skinIndex || !skinWeight) return;
  mesh.skeleton.update();
  const bones = mesh.skeleton.bones;
  const boneMat = mesh.skeleton.boneMatrices as Float32Array;
  const colors = new Float32Array(pos.count * 3);
  const pack = new Float32Array(pos.count * 3);
  const v = new Vector3();
  const n = new Vector3();
  const tmp = new Vector3();
  const m4 = new Matrix4();

  const armAxis = (side: 'Left' | 'Right') => {
    const a = bones.find((bone) => bone.name === `${side}Arm`);
    const b = bones.find((bone) => bone.name === `${side}ForeArm`);
    if (!a || !b) return null;
    const pa = new Vector3();
    const pb = new Vector3();
    a.getWorldPosition(pa);
    b.getWorldPosition(pb);
    return { origin: pa, dir: pb.clone().sub(pa) };
  };
  const leftArm = armAxis('Left');
  const rightArm = armAxis('Right');

  function dominant(vertex: number): string {
    let best = 0;
    let weight = -1;
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const w = skinWeight.getComponent(vertex, k);
      if (w > weight) {
        weight = w;
        best = skinIndex.getComponent(vertex, k);
      }
    }
    return bones[best]?.name ?? '';
  }

  for (let i = 0; i < pos.count; i++) {
    v.set(0, 0, 0);
    n.set(0, 0, 0);
    for (let k = 0; k < skinWeight.itemSize; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w <= 0) continue;
      const bi = skinIndex.getComponent(i, k);
      m4.fromArray(boneMat, bi * 16);
      tmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m4);
      v.addScaledVector(tmp, w);
      if (nrm) {
        tmp.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).transformDirection(m4);
        n.addScaledVector(tmp, w);
      }
    }
    n.normalize();
    const bone = dominant(i);
    const tone = uniformAt(v, n, bone, leftArm, rightArm);
    colors[i * 3] = tone.rgb[0];
    colors[i * 3 + 1] = tone.rgb[1];
    colors[i * 3 + 2] = tone.rgb[2];
    pack[i * 3] = tone.part;
    pack[i * 3 + 1] = tone.rough;
    pack[i * 3 + 2] = tone.metal;
  }
  geo.setAttribute('jeffColor', new BufferAttribute(colors, 3));
  geo.setAttribute('jeffPack', new BufferAttribute(pack, 3));
}

function uniformAt(
  v: Vector3,
  n: Vector3,
  bone: string,
  leftArm: { origin: Vector3; dir: Vector3 } | null,
  rightArm: { origin: Vector3; dir: Vector3 } | null,
): { rgb: [number, number, number]; part: number; rough: number; metal: number } {
  const head = /Head|headfront|head_end/.test(bone);
  if (head) return { rgb: SKIN, part: 0, rough: 0.48, metal: 0 };
  if (/neck/.test(bone)) return { rgb: SKIN, part: 1, rough: 0.5, metal: 0 };
  if (/Hand/.test(bone)) return { rgb: GLOVE, part: 1, rough: 0.68, metal: 0.04 };
  if (/Foot|Toe/.test(bone) || v.y < 0.13) {
    const sole = v.y < 0.03;
    return { rgb: sole ? [BOOT[0] * 0.45, BOOT[1] * 0.45, BOOT[2] * 0.45] : BOOT, part: 1, rough: 0.62, metal: 0.05 };
  }
  if (/Leg|UpLeg/.test(bone) || (v.y < 1.02 && Math.abs(v.x) < 0.28 && !/Arm|Shoulder|Spine|Hips/.test(bone))) {
    const sign = v.x >= 0 ? 1 : -1;
    const outer = sign * v.x > 0.1 && sign * v.x < 0.22 && v.y > 0.42 && v.y < 1.0;
    let rgb: [number, number, number] = outer ? TAN : NAVY;
    if (v.y > 0.36 && v.y < 0.5) rgb = [NAVY[0] * 0.78, NAVY[1] * 0.78, NAVY[2] * 0.78];
    if (v.x > 0.03 && v.x < 0.16 && v.y > 0.6 && v.y < 0.84 && n.z > 0.2) {
      rgb = [NAVY[0] * 0.72, NAVY[1] * 0.72, NAVY[2] * 0.72];
    }
    return { rgb, part: 1, rough: 0.78, metal: 0.02 };
  }
  if (/Hips/.test(bone) && v.y > 0.9 && v.y < 1.08) {
    const buckle = Math.abs(v.x) < 0.04 && n.z > 0.3;
    return { rgb: buckle ? BUCKLE : BELT, part: 1, rough: buckle ? 0.35 : 0.55, metal: buckle ? 0.6 : 0.08 };
  }
  const arm = bone.startsWith('Left') ? leftArm : bone.startsWith('Right') ? rightArm : null;
  if (arm && /Arm|Shoulder/.test(bone)) {
    const along = v.clone().sub(arm.origin).dot(arm.dir) / Math.max(1e-4, arm.dir.lengthSq());
    if (/^LeftArm$|^RightArm$/.test(bone) && along > 0.28 && along < 0.62) {
      return { rgb: BAND, part: 1, rough: 0.28, metal: 0.62 };
    }
    if (/Shoulder/.test(bone) || along < 0.34) return { rgb: TAN, part: 1, rough: 0.74, metal: 0.02 };
    return { rgb: NAVY, part: 1, rough: 0.78, metal: 0.02 };
  }
  let rgb: [number, number, number] = v.y > 1.36 && Math.abs(v.x) < 0.34 ? TAN : NAVY;
  if (Math.abs(v.x) < 0.012 && n.z > 0.45 && v.y > 1.05 && v.y < 1.5) rgb = [NAVY[0] * 0.35, NAVY[1] * 0.35, NAVY[2] * 0.35];
  if (n.z > 0.4 && v.y > 1.18 && v.y < 1.36 && Math.abs(Math.abs(v.x) - 0.09) < 0.04) {
    rgb = [NAVY[0] * 0.7, NAVY[1] * 0.7, NAVY[2] * 0.7];
  }
  return { rgb, part: 1, rough: 0.76, metal: 0.02 };
}

function dressMaterial(mesh: SkinnedMesh): void {
  const previous = mesh.material as MeshStandardMaterial;
  const map = previous.map ?? null;
  if (map && detectTier() === 'bas' && map.image) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    canvas.getContext('2d')?.drawImage(map.image as CanvasImageSource, 0, 0, 512, 512);
    map.image = canvas;
    map.needsUpdate = true;
  }
  const material = new MeshStandardMaterial({
    map,
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.02,
  });
  material.customProgramCacheKey = () => 'jeff-worker-v7';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec3 jeffColor;
         attribute vec3 jeffPack;
         varying vec3 vJeffColor;
         varying vec3 vJeffPos;
         varying float vJeffPart;
         varying float vJeffRough;
         varying float vJeffMetal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
         vJeffColor = jeffColor;
         vJeffPart = jeffPack.x;
         vJeffRough = jeffPack.y;
         vJeffMetal = jeffPack.z;
         vJeffPos = transformed;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vJeffColor;
         varying vec3 vJeffPos;
         varying float vJeffPart;
         varying float vJeffRough;
         varying float vJeffMetal;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         if (vJeffPart > 0.5) {
           float weave = 0.93 + 0.07 * sin(vJeffPos.x * 170.0) * sin(vJeffPos.y * 150.0);
           diffuseColor.rgb = vJeffColor * weave;
         }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         if (vJeffPart > 0.5) roughnessFactor = vJeffRough;`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
         if (vJeffPart > 0.5) metalnessFactor = vJeffMetal;`,
      );
  };
  mesh.material = material;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
}

function dress(root: Object3D): void {
  const head = gear(findBone(root, 'Head'));
  const chest = gear(findBone(root, 'Spine01'));
  if (head) {
    add(head, new SphereGeometry(0.12, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5), helmetMat, 0, 0.155, -0.01);
    add(head, new CylinderGeometry(0.132, 0.118, 0.016, 24), helmetMat, 0, 0.118, 0.01);
    add(head, new RoundedBoxGeometry(0.16, 0.012, 0.09, 2, 0.004), helmetMat, 0, 0.112, 0.09, -0.35);
    const cup = new CylinderGeometry(0.046, 0.05, 0.038, 16);
    add(head, cup, muffMat, 0.1, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, cup, muffMat, -0.1, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.03, 0.03, 0.012, 12), muffBand, 0.118, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.03, 0.03, 0.012, 12), muffBand, -0.118, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, new RoundedBoxGeometry(0.16, 0.2, 0.012, 1, 0.004), muffMat, 0, 0.0, -0.105);
    for (const x of [-0.034, 0.034]) {
      const lens = add(head, new RoundedBoxGeometry(0.052, 0.036, 0.006, 2, 0.002), glassMat, x, 0.105, 0.132);
      lens.castShadow = false;
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), frameMat, x, 0.125, 0.128);
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), frameMat, x, 0.085, 0.128);
    }
    add(head, new RoundedBoxGeometry(0.02, 0.006, 0.008, 1, 0.002), frameMat, 0, 0.105, 0.134);
  }
  if (chest) {
    const plate = add(chest, new RoundedBoxGeometry(0.09, 0.03, 0.004, 1, 0.001), logoPlate(), 0.07, 0.02, 0.155);
    plate.castShadow = false;
    const detector = add(chest, new RoundedBoxGeometry(0.042, 0.068, 0.016, 2, 0.003), detectorMat, 0.075, 0.09, 0.158);
    const screen = new Mesh(new RoundedBoxGeometry(0.028, 0.022, 0.004, 1, 0.001), radioMat);
    screen.position.set(0, 0.012, 0.01);
    detector.add(screen);
    add(chest, new RoundedBoxGeometry(0.028, 0.05, 0.016, 2, 0.002), radioMat, -0.07, 0.1, 0.155);
    add(chest, new TorusGeometry(0.018, 0.004, 6, 10), radioMat, -0.055, 0.06, 0.15, Math.PI / 2, 0, 0);
  }
}

function prepare(mesh: SkinnedMesh): void {
  paintSurface(mesh);
  dressMaterial(mesh);
}

function rename(clip: AnimationClip, name: string): AnimationClip {
  clip.name = name;
  lockHips(clip);
  return clip;
}

export function workerReady(): boolean {
  return template !== null;
}

export async function loadWorker(): Promise<void> {
  const loader = new GLTFLoader();
  const [body, idleFile] = await Promise.all([
    loader.loadAsync('/models/worker.glb'),
    loader.loadAsync('/models/worker-idle.glb'),
  ]);
  body.scene.traverse((child) => {
    const mesh = child as SkinnedMesh;
    if (mesh.isSkinnedMesh) prepare(mesh);
  });
  const walk = body.animations.find((clip) => clip.name.toLowerCase() === 'walk');
  const run = body.animations.find((clip) => clip.name.toLowerCase() === 'run');
  const idle = idleFile.animations.find((clip) => clip.name.toLowerCase() === 'idle');
  const named = [
    idle ? rename(idle, 'idle') : null,
    walk ? rename(walk, 'walk') : null,
    run ? rename(run, 'run') : null,
  ].filter((clip): clip is AnimationClip => Boolean(clip));
  const jump = idle ? jumpFrom(idle) : null;
  template = body.scene;
  clips = jump ? [...named, jump] : named;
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
  let current = actions.idle ?? actions.walk;
  current?.reset().play();
  mixer.update(0);

  function fadeTo(name: string): void {
    const next = actions[name] ?? actions.idle ?? actions.walk;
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
