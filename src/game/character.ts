import {
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mats } from './materials';
import { damp } from './math';

export type AnimState = {
  dt: number;
  speed: number;
  moving: boolean;
  grounded: boolean;
  vy: number;
  running: boolean;
};

const HIP = 0.98;
const THIGH = 0.4;
const SHIN = 0.39;
const UPPER = 0.3;
const FORE = 0.26;

function part(
  parent: Object3D,
  geo: SphereGeometry | CylinderGeometry | RoundedBoxGeometry | CircleGeometry | TorusGeometry | TubeGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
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

function pivot(parent: Object3D, x: number, y: number, z: number): Group {
  const group = new Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function nameTape(): MeshBasicMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new MeshBasicMaterial({ color: 0x102a78 });
  ctx.fillStyle = '#102a78';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#e2b31c';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 80);
  ctx.fillStyle = '#f4d56a';
  ctx.font = '700 58px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAXIME', 128, 52);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture });
}

export type Character = {
  root: Group;
  setYaw: (yaw: number) => void;
  update: (state: AnimState) => void;
};

export function createCharacter(): Character {
  const root = new Group();
  const yaw = new Group();
  root.add(yaw);

  const hips = pivot(yaw, 0, HIP, 0);
  const torso = pivot(hips, 0, 0.02, 0);

  const torsoGeo = new RoundedBoxGeometry(0.46, 0.5, 0.27, 2, 0.05);
  part(torso, torsoGeo, mats.royal, 0, 0.26, 0);
  part(torso, new RoundedBoxGeometry(0.4, 0.14, 0.24, 2, 0.03), mats.royalDark, 0, 0.02, 0);

  const shoulder = new RoundedBoxGeometry(0.22, 0.13, 0.29, 2, 0.03);
  part(torso, shoulder, mats.mustard, 0.15, 0.45, 0);
  part(torso, shoulder, mats.mustard, -0.15, 0.45, 0);
  part(torso, new RoundedBoxGeometry(0.28, 0.14, 0.08, 1, 0.02), mats.mustard, 0, 0.44, -0.11);
  const collarMat = mats.mustard.clone();
  collarMat.side = DoubleSide;
  part(torso, new CylinderGeometry(0.11, 0.125, 0.07, 14, 1, true), collarMat, 0, 0.52, 0);

  part(torso, new RoundedBoxGeometry(0.012, 0.28, 0.012, 1, 0.002), mats.royalDark, 0, 0.28, 0.138);
  part(torso, new RoundedBoxGeometry(0.1, 0.08, 0.02, 1, 0.008), mats.royalDark, -0.1, 0.22, 0.14);
  part(torso, new RoundedBoxGeometry(0.1, 0.08, 0.02, 1, 0.008), mats.royalDark, 0.1, 0.22, 0.14);

  const tape = part(torso, new RoundedBoxGeometry(0.12, 0.045, 0.008, 1, 0.004), nameTape(), 0.0, 0.4, 0.142);
  tape.castShadow = false;

  const detector = pivot(torso, -0.1, 0.32, 0.15);
  part(detector, new RoundedBoxGeometry(0.085, 0.125, 0.034, 1, 0.008), mats.orange, 0, 0, 0);
  const screenMat = new MeshStandardMaterial({
    color: 0x102018,
    emissive: 0x1f8a45,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  part(detector, new RoundedBoxGeometry(0.052, 0.038, 0.008, 1, 0.002), screenMat, 0, 0.02, 0.018);
  part(detector, new CylinderGeometry(0.008, 0.008, 0.01, 8), mats.black, -0.018, -0.03, 0.02, Math.PI / 2, 0, 0);
  part(detector, new CylinderGeometry(0.008, 0.008, 0.01, 8), mats.black, 0.018, -0.03, 0.02, Math.PI / 2, 0, 0);
  part(detector, new RoundedBoxGeometry(0.03, 0.02, 0.012, 1, 0.002), mats.buckle, 0, 0.07, 0);

  const mic = pivot(torso, 0.1, 0.34, 0.15);
  part(mic, new RoundedBoxGeometry(0.055, 0.09, 0.03, 1, 0.006), mats.black, 0, 0, 0);
  part(mic, new CylinderGeometry(0.012, 0.012, 0.012, 8), mats.steelDark, 0, 0.01, 0.018, Math.PI / 2, 0, 0);
  part(mic, new CylinderGeometry(0.008, 0.008, 0.01, 8), mats.steelDark, 0, -0.018, 0.018, Math.PI / 2, 0, 0);

  const coil: Vector3[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    const ang = t * Math.PI * 2 * 6;
    coil.push(new Vector3(0.1 + t * 0.1 + Math.cos(ang) * 0.018, 0.3 - t * 0.3, 0.16 + Math.sin(ang) * 0.018));
  }
  const cord = new TubeGeometry(new CatmullRomCurve3(coil), 40, 0.007, 5, false);
  const cordMesh = part(torso, cord, mats.black, 0, 0, 0);
  cordMesh.castShadow = false;

  const flapMat = mats.orange;
  part(torso, new RoundedBoxGeometry(0.26, 0.2, 0.02, 1, 0.006), flapMat, 0, 0.4, -0.15, 0.15);
  part(torso, new RoundedBoxGeometry(0.1, 0.16, 0.025, 1, 0.006), flapMat, 0.14, 0.38, -0.08, 0, 0.4);
  part(torso, new RoundedBoxGeometry(0.1, 0.16, 0.025, 1, 0.006), flapMat, -0.14, 0.38, -0.08, 0, -0.4);

  const headP = pivot(torso, 0, 0.56, 0);
  part(headP, new SphereGeometry(0.108, 20, 16), mats.skin, 0, 0.12, 0);
  part(headP, new SphereGeometry(0.055, 12, 10), mats.beard, 0, 0.045, 0.03).scale.set(1.15, 0.62, 0.85);
  part(headP, new RoundedBoxGeometry(0.062, 0.02, 0.03, 1, 0.004), mats.beard, 0, 0.078, 0.1);
  part(headP, new RoundedBoxGeometry(0.016, 0.028, 0.018, 1, 0.003), mats.skin, 0, 0.1, 0.108);

  const eyeWhite = new CircleGeometry(0.015, 12);
  const iris = new CircleGeometry(0.0075, 10);
  const whiteMat = new MeshBasicMaterial({ color: 0xf7f4ef });
  const irisMat = new MeshBasicMaterial({ color: 0x3a2a22 });
  const pupil = new CircleGeometry(0.0035, 8);
  const pupilMat = new MeshBasicMaterial({ color: 0x140e0c });
  for (const x of [-0.034, 0.034]) {
    part(headP, eyeWhite, whiteMat, x, 0.145, 0.1).castShadow = false;
    part(headP, iris, irisMat, x, 0.144, 0.104).castShadow = false;
    part(headP, pupil, pupilMat, x, 0.143, 0.107).castShadow = false;
  }
  part(headP, new RoundedBoxGeometry(0.038, 0.01, 0.012, 1, 0.002), mats.beard, -0.036, 0.168, 0.09, 0, 0, 0.3);
  part(headP, new RoundedBoxGeometry(0.038, 0.01, 0.012, 1, 0.002), mats.beard, 0.036, 0.168, 0.09, 0, 0, -0.3);

  const glassMat = new MeshStandardMaterial({
    color: 0xb7d4e0,
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    metalness: 0.05,
    depthWrite: false,
  });
  const frame = mats.black;
  const lens = new RoundedBoxGeometry(0.058, 0.036, 0.006, 1, 0.004);
  const lensL = part(headP, lens, glassMat, -0.036, 0.142, 0.118);
  const lensR = part(headP, lens, glassMat, 0.036, 0.142, 0.118);
  lensL.castShadow = false;
  lensR.castShadow = false;
  for (const x of [-0.036, 0.036]) {
    part(headP, new RoundedBoxGeometry(0.062, 0.007, 0.01, 1, 0.002), frame, x, 0.16, 0.116);
    part(headP, new RoundedBoxGeometry(0.062, 0.007, 0.01, 1, 0.002), frame, x, 0.124, 0.116);
    part(headP, new RoundedBoxGeometry(0.007, 0.042, 0.01, 1, 0.002), frame, x - 0.028, 0.142, 0.116);
    part(headP, new RoundedBoxGeometry(0.007, 0.042, 0.01, 1, 0.002), frame, x + 0.028, 0.142, 0.116);
  }
  part(headP, new RoundedBoxGeometry(0.022, 0.008, 0.01, 1, 0.002), frame, 0, 0.142, 0.116);
  part(headP, new RoundedBoxGeometry(0.008, 0.01, 0.07, 1, 0.002), frame, -0.066, 0.14, 0.06);
  part(headP, new RoundedBoxGeometry(0.008, 0.01, 0.07, 1, 0.002), frame, 0.066, 0.14, 0.06);

  const shell = new SphereGeometry(0.132, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52);
  part(headP, shell, mats.white, 0, 0.2, -0.01);
  part(headP, new CylinderGeometry(0.168, 0.15, 0.016, 24), mats.white, 0, 0.175, 0.01);
  part(headP, new RoundedBoxGeometry(0.09, 0.012, 0.07, 1, 0.003), mats.white, 0, 0.168, 0.12, -0.25);
  part(headP, new RoundedBoxGeometry(0.018, 0.055, 0.028, 1, 0.003), mats.white, 0, 0.3, -0.01);

  const band = new TorusGeometry(0.132, 0.01, 6, 18, Math.PI);
  part(headP, band, mats.black, 0, 0.2, -0.01);
  const cup = new CylinderGeometry(0.052, 0.052, 0.046, 16);
  const padGeo = new CylinderGeometry(0.034, 0.034, 0.016, 12);
  part(headP, cup, mats.orange, 0.145, 0.125, -0.01, 0, 0, Math.PI / 2);
  part(headP, cup, mats.orange, -0.145, 0.125, -0.01, 0, 0, Math.PI / 2);
  part(headP, padGeo, mats.black, 0.162, 0.125, -0.01, 0, 0, Math.PI / 2);
  part(headP, padGeo, mats.black, -0.162, 0.125, -0.01, 0, 0, Math.PI / 2);

  const belt = part(hips, new RoundedBoxGeometry(0.5, 0.055, 0.32, 2, 0.012), mats.belt, 0, 0.03, 0);
  belt.castShadow = true;
  part(hips, new RoundedBoxGeometry(0.07, 0.05, 0.02, 1, 0.004), mats.buckle, 0, 0.03, 0.165);
  const holster = pivot(hips, 0.24, 0.0, 0.02);
  part(holster, new RoundedBoxGeometry(0.07, 0.14, 0.05, 1, 0.008), mats.black, 0, 0, 0);
  part(holster, new CylinderGeometry(0.006, 0.006, 0.08, 6), mats.black, 0.02, 0.1, 0);

  const armGeo = new RoundedBoxGeometry(0.12, UPPER, 0.12, 2, 0.03);
  const foreGeo = new RoundedBoxGeometry(0.1, FORE, 0.1, 2, 0.025);
  const bandGeo = new CylinderGeometry(0.078, 0.078, 0.055, 12);
  const gloveGeo = new RoundedBoxGeometry(0.1, 0.1, 0.09, 2, 0.02);
  const thumbGeo = new RoundedBoxGeometry(0.035, 0.05, 0.04, 1, 0.008);

  function arm(side: 1 | -1): { shoulder: Group; elbow: Group } {
    const shoulderP = pivot(torso, 0.27 * side, 0.44, 0);
    part(shoulderP, armGeo, mats.royal, 0, -UPPER / 2, 0);
    part(shoulderP, bandGeo, mats.reflex, 0, -0.16, 0);
    const elbow = pivot(shoulderP, 0, -UPPER, 0);
    part(elbow, foreGeo, mats.royal, 0, -FORE / 2, 0);
    const hand = pivot(elbow, 0, -FORE, 0);
    part(hand, gloveGeo, mats.glove, 0, -0.04, 0.01);
    part(hand, thumbGeo, mats.glove, 0.05 * side, -0.02, 0.04, 0, 0, side * -0.6);
    return { shoulder: shoulderP, elbow };
  }

  const left = arm(1);
  const right = arm(-1);

  const thighGeo = new RoundedBoxGeometry(0.16, THIGH, 0.17, 2, 0.035);
  const shinGeo = new RoundedBoxGeometry(0.13, SHIN, 0.14, 2, 0.03);
  const pocketGeo = new RoundedBoxGeometry(0.11, 0.13, 0.03, 1, 0.008);
  const bootGeo = new RoundedBoxGeometry(0.13, 0.15, 0.26, 2, 0.03);
  const soleGeo = new RoundedBoxGeometry(0.145, 0.04, 0.28, 1, 0.01);

  function leg(side: 1 | -1): { hip: Group; knee: Group } {
    const hip = pivot(hips, 0.11 * side, 0, 0);
    part(hip, thighGeo, mats.royal, 0, -THIGH / 2, 0);
    part(hip, pocketGeo, mats.mustard, 0.02 * side, -0.18, 0.09);
    const knee = pivot(hip, 0, -THIGH, 0);
    part(knee, shinGeo, mats.royal, 0, -SHIN / 2, 0);
    const ankle = pivot(knee, 0, -SHIN, 0);
    part(ankle, bootGeo, mats.boot, 0, -0.07, 0.03);
    part(ankle, soleGeo, mats.sole, 0, -0.15, 0.035);
    return { hip, knee };
  }

  const legL = leg(1);
  const legR = leg(-1);

  let time = 0;
  let phase = 0;
  let hipY = HIP;
  let torsoX = 0;
  let torsoY = 0;
  let armLX = 0.18;
  let armRX = 0.18;
  let armLZ = 0.22;
  let armRZ = -0.22;
  let elbowL = 0.38;
  let elbowR = 0.38;
  let hipLX = 0;
  let hipRX = 0;
  let kneeL = 0.08;
  let kneeR = 0.08;
  let squash = 0;
  let prevVy = 0;

  function update(state: AnimState): void {
    const dt = state.dt;
    time += dt;
    const moving = state.moving && state.grounded;
    if (moving) {
      const freq = state.running ? 2.55 : 1.9;
      const ref = state.running ? 6.6 : 3.4;
      phase += dt * freq * Math.PI * 2 * Math.min(1.25, Math.max(0.45, state.speed / ref));
    }
    const s = Math.sin(phase);
    const airborne = !state.grounded;
    const hipAmp = state.running ? 0.85 : 0.55;
    const kneeAmp = state.running ? 1.15 : 0.85;
    const armAmp = state.running ? 0.7 : 0.45;
    const swing = -1;

    let tHipY = HIP;
    let tTorsoX = Math.sin(time * 1.6) * 0.015;
    let tTorsoY = 0;
    let tArmLX = 0.18;
    let tArmRX = 0.18;
    let tArmLZ = 0.22;
    let tArmRZ = -0.22;
    let tElbowL = 0.38;
    let tElbowR = 0.38;
    let tHipLX = 0;
    let tHipRX = 0;
    let tKneeL = 0.08;
    let tKneeR = 0.08;

    if (moving) {
      tHipY = HIP - Math.abs(s) * (state.running ? 0.045 : 0.03);
      tTorsoX = state.running ? 0.2 : 0.06;
      tTorsoY = -s * 0.08;
      tHipLX = swing * s * hipAmp;
      tHipRX = swing * -s * hipAmp;
      tKneeL = 0.12 + Math.max(0, Math.sin(phase + 0.5)) * kneeAmp;
      tKneeR = 0.12 + Math.max(0, Math.sin(phase + Math.PI + 0.5)) * kneeAmp;
      tArmLX = 0.15 + swing * -s * armAmp;
      tArmRX = 0.15 + swing * s * armAmp;
      tArmLZ = state.running ? 0.1 : 0.18;
      tArmRZ = state.running ? -0.1 : -0.18;
      tElbowL = state.running ? 0.85 : 0.45;
      tElbowR = tElbowL;
    } else if (airborne) {
      const tuck = state.vy > 0.4 ? 0.7 : 0.25;
      tKneeL = tuck;
      tKneeR = tuck;
      tHipLX = state.vy > 0 ? -0.35 : 0.15;
      tHipRX = tHipLX;
      tArmLX = state.vy > 0 ? -0.9 : -0.2;
      tArmRX = tArmLX;
      tElbowL = 0.5;
      tElbowR = 0.5;
      tTorsoX = 0.08;
    } else {
      tArmLX = 0.18 + Math.sin(time * 1.3) * 0.03;
      tArmRX = 0.18 + Math.sin(time * 1.3 + 0.4) * 0.03;
      tTorsoY = Math.sin(time * 0.6) * 0.02;
    }

    if (state.grounded && prevVy < -6) squash = 1;
    prevVy = state.vy;
    squash = damp(squash, 0, 8, dt);

    const k = 14;
    hipY = damp(hipY, tHipY, k, dt);
    torsoX = damp(torsoX, tTorsoX, k, dt);
    torsoY = damp(torsoY, tTorsoY, k, dt);
    armLX = damp(armLX, tArmLX, k, dt);
    armRX = damp(armRX, tArmRX, k, dt);
    armLZ = damp(armLZ, tArmLZ, k, dt);
    armRZ = damp(armRZ, tArmRZ, k, dt);
    elbowL = damp(elbowL, tElbowL, k, dt);
    elbowR = damp(elbowR, tElbowR, k, dt);
    hipLX = damp(hipLX, tHipLX, k, dt);
    hipRX = damp(hipRX, tHipRX, k, dt);
    kneeL = damp(kneeL, tKneeL, k, dt);
    kneeR = damp(kneeR, tKneeR, k, dt);

    hips.position.y = hipY;
    hips.scale.set(1 + squash * 0.04, 1 - squash * 0.07, 1 + squash * 0.04);
    torso.rotation.x = torsoX;
    torso.rotation.y = torsoY;
    headP.rotation.y = -torsoY * 0.6;
    headP.rotation.x = airborne ? -0.1 : Math.sin(time * 0.8) * 0.03;
    left.shoulder.rotation.x = armLX;
    left.shoulder.rotation.z = armLZ;
    right.shoulder.rotation.x = armRX;
    right.shoulder.rotation.z = armRZ;
    left.elbow.rotation.x = elbowL;
    right.elbow.rotation.x = elbowR;
    legL.hip.rotation.x = hipLX;
    legR.hip.rotation.x = hipRX;
    legL.knee.rotation.x = kneeL;
    legR.knee.rotation.x = kneeR;
  }

  left.shoulder.rotation.z = 0.22;
  right.shoulder.rotation.z = -0.22;
  left.elbow.rotation.x = 0.38;
  right.elbow.rotation.x = 0.38;

  return {
    root,
    setYaw(next: number) {
      yaw.rotation.y = next;
    },
    update,
  };
}
