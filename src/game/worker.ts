import {
  AnimationClip,
  AnimationMixer,
  BufferAttribute,
  CylinderGeometry,
  Euler,
  Group,
  LoopRepeat,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type AnimationAction,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Character } from './character';
import { detectTier } from './graphics';

const WALK_SPEED = 6.2;
const RUN_SPEED = 12.4;

let template: Group | null = null;
let clips: AnimationClip[] = [];

export const helmetMat = new MeshStandardMaterial({
  color: 0xf4f7f8,
  roughness: 0.12,
  metalness: 0.62,
  envMapIntensity: 1.15,
});
const muffMat = new MeshStandardMaterial({ color: 0xe36f14, roughness: 0.5, metalness: 0.05 });
const muffBand = new MeshStandardMaterial({ color: 0x141618, roughness: 0.35, metalness: 0.25 });
const glassMat = new MeshStandardMaterial({
  color: 0xd5e8f2,
  transparent: true,
  opacity: 0.22,
  roughness: 0.02,
  metalness: 0.18,
  depthWrite: false,
});
const frameMat = new MeshStandardMaterial({ color: 0x2a2e32, roughness: 0.35, metalness: 0.4 });
const detectorMat = new MeshStandardMaterial({ color: 0xd86a22, roughness: 0.42, metalness: 0.18 });
const screenMat = new MeshStandardMaterial({ color: 0x1c2420, roughness: 0.25, metalness: 0.4, emissive: 0x143028, emissiveIntensity: 0.35 });
const radioMat = new MeshStandardMaterial({ color: 0x14171b, roughness: 0.38, metalness: 0.4 });
const beltMat = new MeshStandardMaterial({ color: 0x6b4428, roughness: 0.42, metalness: 0.12 });
const buckleMat = new MeshStandardMaterial({ color: 0xc5bfb2, roughness: 0.28, metalness: 0.82 });
const ochreMat = new MeshStandardMaterial({ color: 0xc48c30, roughness: 0.78, metalness: 0.02 });
const bandMat = new MeshStandardMaterial({ color: 0xc9cfd6, roughness: 0.14, metalness: 0.6, emissive: 0x24282c, emissiveIntensity: 0.3 });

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

/** Seated in a car seat: thighs forward, knees bent, hands on the wheel, hips lowered. */
function sitFrom(idle: AnimationClip): AnimationClip {
  const sit = idle.clone();
  sit.name = 'sit';
  const offsets: Record<string, [number, number, number]> = {
    LeftArm: [-0.75, 0, 0.1],
    RightArm: [-0.75, 0, -0.1],
    LeftForeArm: [-0.5, 0, 0],
    RightForeArm: [-0.5, 0, 0],
    LeftUpLeg: [-1.5, 0, 0.05],
    RightUpLeg: [-1.5, 0, -0.05],
    LeftLeg: [1.55, 0, 0],
    RightLeg: [1.55, 0, 0],
    LeftFoot: [-0.1, 0, 0],
    RightFoot: [-0.1, 0, 0],
  };
  for (const track of sit.tracks) {
    const short = track.name.split('.')[0].split('/').pop() ?? '';
    const bone = short.replace(/^mixamorig/, '');
    if (track.name.endsWith('.position') && bone === 'Hips') {
      for (let i = 1; i < track.values.length; i += 3) track.values[i] *= 0.54;
      continue;
    }
    if (!track.name.endsWith('.quaternion')) continue;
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
  return sit;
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
  material: MeshStandardMaterial,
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

function srgb(r: number, g: number, b: number): [number, number, number] {
  const f = (c: number) => {
    const x = c / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return [f(r), f(g), f(b)];
}

// Bleu de Butachimie (brand #001489), lifted a little so the cloth keeps its folds in daylight.
const NAVY = srgb(3, 28, 148);
const NAVY_DEEP = srgb(1, 18, 108);
const OCHRE = srgb(196, 140, 48);
const OCHRE_DEEP = srgb(150, 104, 34);
const GLOVE = srgb(142, 144, 138);
const BOOT = srgb(54, 36, 25);
const BELT = srgb(112, 72, 40);
const BUCKLE = srgb(198, 192, 176);
const SKIN = srgb(214, 170, 142);

type Tone = { rgb: [number, number, number]; part: number; rough: number; metal: number };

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
    const tone = uniformAt(v, n, bone);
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

function cloth(rgb: [number, number, number], part: number, rough: number, metal = 0): Tone {
  return { rgb, part, rough, metal };
}

function scale(rgb: [number, number, number], k: number): [number, number, number] {
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
}

function uniformAt(v: Vector3, n: Vector3, bone: string): Tone {
  if (/Head|headfront|head_end/.test(bone)) return cloth(SKIN, 0, 0.5);
  if (/neck/.test(bone)) return cloth(SKIN, 1, 0.52);
  if (/Hand/.test(bone)) return cloth(GLOVE, 4, 0.55, 0.06);
  if (/Foot|Toe/.test(bone) || v.y < 0.12) {
    return cloth(v.y < 0.028 ? scale(BOOT, 0.5) : BOOT, 5, 0.5, 0.06);
  }
  if (/Hips/.test(bone) && v.y > 0.962 && v.y < 1.038) {
    const buckle = Math.abs(v.x) < 0.035 && n.z > 0.25;
    return buckle ? cloth(BUCKLE, 7, 0.25, 0.82) : cloth(BELT, 6, 0.42, 0.1);
  }
  const radius = Math.hypot(v.x, v.z - 0.01);
  // Stand-up collar and shoulder yokes in ochre.
  if (/Shoulder/.test(bone) && v.y > 1.44 && radius < 0.112) return cloth(v.y > 1.52 ? OCHRE_DEEP : OCHRE, 2, 0.8);
  if (/Shoulder/.test(bone) && v.y > 1.37 && n.y > 0.55 && Math.abs(v.x) > 0.06) return cloth(OCHRE, 2, 0.8);
  // Wear: elbows and knees faded, trouser hems and cuffs dirty.
  const elbow = Math.hypot(Math.abs(v.x) - 0.36, v.y - 1.266) < 0.07;
  const knee = Math.hypot(Math.abs(v.x) - 0.14, v.y - 0.53) < 0.075 && n.z > 0.2;
  if (elbow || knee) return cloth(scale(NAVY, 1.9), 3, 0.93);
  if (v.y < 0.3) return cloth(scale(NAVY, 0.72), 1, 0.9);
  // Chest pockets and the seam band under the yoke are a shade deeper.
  if (v.y > 1.2 && v.y < 1.32 && n.z > 0.45 && Math.abs(Math.abs(v.x) - 0.1) < 0.045) return cloth(NAVY_DEEP, 1, 0.84);
  return cloth(NAVY, 1, 0.84);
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
  const detail = detectTier() === 'bas' ? 0 : 1;
  material.customProgramCacheKey = () => `jeff-worker-v11-${detail}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uJeffDetail = { value: detail };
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
         uniform float uJeffDetail;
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
           float weave = 1.0;
           if (uJeffDetail > 0.5 && vJeffPart < 3.5) {
             float ph = (vJeffPos.x + vJeffPos.y * 0.8) * 430.0;
             float aa = 1.0 - smoothstep(0.7, 2.0, fwidth(ph));
             float twill = 0.5 + 0.5 * sin(ph + sin(vJeffPos.y * 430.0) * 0.6);
             float fold = sin(vJeffPos.y * 21.0 + sin(vJeffPos.x * 11.0 + vJeffPos.z * 7.0) * 2.1);
             float crease = 0.5 + 0.5 * sin(vJeffPos.y * 47.0 + vJeffPos.x * 5.0);
             weave = (0.93 + 0.07 * twill * aa) * (0.95 + 0.05 * fold) * (0.985 + 0.015 * crease);
             if (vJeffPart > 2.5) weave *= 0.96 + 0.08 * sin(vJeffPos.x * 90.0 + vJeffPos.y * 70.0);
           }
           diffuseColor.rgb = vJeffColor * weave;
         }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         if (uJeffDetail > 0.5 && vJeffPart > 0.5 && vJeffPart < 3.5) {
           float seam = sin(vJeffPos.y * 36.0 + sin(vJeffPos.x * 11.0) * 0.9);
           normal = normalize(normal + vec3(dFdx(seam), dFdy(seam), 0.0) * 0.06);
           float tph = (vJeffPos.x + vJeffPos.y * 0.8) * 430.0;
           float taa = 1.0 - smoothstep(0.7, 2.0, fwidth(tph));
           float tw = sin(tph);
           normal = normalize(normal + vec3(dFdx(tw), dFdy(tw), 0.0) * 0.012 * taa);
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
    add(head, cup, muffBand, 0.1, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, cup, muffBand, -0.1, 0.09, 0.015, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.034, 0.034, 0.012, 12), muffMat, 0.112, 0.09, 0.02, 0, 0, Math.PI / 2);
    add(head, new CylinderGeometry(0.034, 0.034, 0.012, 12), muffMat, -0.112, 0.09, 0.02, 0, 0, Math.PI / 2);
    add(head, new RoundedBoxGeometry(0.16, 0.2, 0.012, 1, 0.004), muffMat, 0, 0.0, -0.105);
    for (const x of [-0.034, 0.034]) {
      const lens = add(head, new RoundedBoxGeometry(0.052, 0.036, 0.006, 2, 0.002), glassMat, x, 0.105, 0.132);
      lens.castShadow = false;
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), frameMat, x, 0.125, 0.128);
      add(head, new RoundedBoxGeometry(0.058, 0.006, 0.008, 1, 0.002), frameMat, x, 0.085, 0.128);
    }
    add(head, new RoundedBoxGeometry(0.02, 0.006, 0.008, 1, 0.002), frameMat, 0, 0.105, 0.134);
  }
  for (const side of ['Left', 'Right'] as const) {
    const pad = gear(findBone(root, `${side}Shoulder`));
    if (pad) {
      const cap = add(pad, new SphereGeometry(0.11, 16, 12), ochreMat, 0, 0.02, 0);
      cap.scale.set(1.15, 0.45, 0.9);
    }
    const arm = findBone(root, `${side}Arm`);
    const fore = findBone(root, `${side}ForeArm`);
    const hand = findBone(root, `${side}Hand`);
    // Reflective bands: one on the upper arm, one on the forearm.
    for (const [from, to, along, r] of [[arm, fore, 0.11, 0.078], [fore, hand, 0.09, 0.066]] as const) {
      const host = gear(from);
      if (!from || !to || !host) continue;
      const a = new Vector3();
      const b = new Vector3();
      from.getWorldPosition(a);
      to.getWorldPosition(b);
      const q = new Quaternion();
      from.getWorldQuaternion(q);
      const localDir = b.sub(a).normalize().applyQuaternion(q.invert());
      const ring = new Mesh(new CylinderGeometry(r, r, 0.045, 18), bandMat);
      ring.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), localDir);
      ring.position.copy(localDir.clone().multiplyScalar(along));
      ring.castShadow = true;
      host.add(ring);
    }
  }
  for (const side of ['Left', 'Right'] as const) {
    const thigh = gear(findBone(root, `${side}UpLeg`));
    if (!thigh) continue;
    const sign = side === 'Left' ? 1 : -1;
    add(thigh, new RoundedBoxGeometry(0.035, 0.18, 0.11, 1, 0.004), ochreMat, sign * 0.07, -0.22, 0.04);
  }
  const mic = gear(findBone(root, 'RightShoulder'));
  if (mic) add(mic, new RoundedBoxGeometry(0.04, 0.055, 0.018, 1, 0.003), radioMat, 0, -0.04, 0.06);
  if (chest) {
    const detector = add(chest, new RoundedBoxGeometry(0.046, 0.072, 0.018, 2, 0.003), detectorMat, 0.08, 0.1, 0.16);
    const screen = new Mesh(new RoundedBoxGeometry(0.026, 0.02, 0.004, 1, 0.001), screenMat);
    screen.position.set(0, 0.012, 0.01);
    detector.add(screen);
    for (let i = 0; i < 5; i++) {
      add(chest, new TorusGeometry(0.016, 0.0035, 6, 12), radioMat, -0.1, 0.08 - i * 0.045, 0.145, Math.PI / 2, 0, 0);
    }
  }
  const hips = gear(findBone(root, 'Hips'));
  if (hips) {
    add(hips, new RoundedBoxGeometry(0.32, 0.045, 0.16, 2, 0.006), beltMat, 0, 0.02, 0.02);
    add(hips, new RoundedBoxGeometry(0.055, 0.04, 0.012, 1, 0.002), buckleMat, 0, 0.02, 0.1);
    add(hips, new RoundedBoxGeometry(0.04, 0.11, 0.03, 1, 0.004), radioMat, -0.16, -0.04, 0.06);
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
  const sit = idle ? sitFrom(idle) : null;
  template = body.scene;
  clips = [...named, ...(jump ? [jump] : []), ...(sit ? [sit] : [])];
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
      const mode = state.sit ? 'sit' : !state.grounded ? 'jump' : state.speed < 0.45 ? 'idle' : state.running ? 'run' : 'walk';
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
