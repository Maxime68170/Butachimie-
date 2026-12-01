import {
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type CheckDef = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw?: number;
};

export type CheckpointSystem = {
  defs: CheckDef[];
  collected: boolean[];
  object: Group;
  update: (dt: number) => void;
  setCollected: (index: number, value: boolean) => void;
  indexNear: (x: number, y: number, z: number) => number;
};

const YELLOW = new Color(0xf0c14a);
const RED = new Color(0xd32f2f);
const GREEN = new Color(0x3ecf8e);
const UP = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

function wheelGeometry() {
  const torus = new TorusGeometry(0.28, 0.035, 6, 16);
  const spoke = new CylinderGeometry(0.018, 0.018, 0.52, 5);
  spoke.rotateZ(Math.PI / 2);
  const spoke2 = spoke.clone();
  spoke2.rotateZ(Math.PI / 2);
  const hub = new CylinderGeometry(0.05, 0.05, 0.06, 8);
  hub.rotateX(Math.PI / 2);
  return mergeGeometries([torus, spoke, spoke2, hub], false) ?? torus;
}

function withColor(mesh: InstancedMesh, count: number): void {
  mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
  mesh.frustumCulled = false;
}

export function createCheckpoints(defs: CheckDef[]): CheckpointSystem {
  const object = new Group();
  const collected = defs.map(() => false);
  const count = Math.max(1, defs.length);
  const wheel = new InstancedMesh(wheelGeometry(), new MeshBasicMaterial({ color: 0xffffff }), count);
  const ringGeo = new TorusGeometry(0.72, 0.03, 6, 20);
  ringGeo.rotateX(Math.PI / 2);
  const ring = new InstancedMesh(
    ringGeo,
    new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
    count,
  );
  const beacon = new InstancedMesh(
    new CylinderGeometry(0.04, 0.04, 0.14, 8),
    new MeshBasicMaterial({ color: 0xffffff }),
    count,
  );
  const post = new InstancedMesh(
    new CylinderGeometry(0.045, 0.055, 0.9, 6),
    new MeshBasicMaterial({ color: 0x5c656e }),
    count,
  );
  for (const mesh of [wheel, ring, beacon, post]) {
    withColor(mesh, count);
    mesh.count = defs.length;
    object.add(mesh);
  }

  const dummy = new Object3D();
  const qYaw = new Quaternion();
  const qSpin = new Quaternion();
  const q = new Quaternion();
  const angle = defs.map(() => 0);
  const spinLeft = defs.map(() => 0);
  let spin = 0;

  function paint(i: number): void {
    const color = collected[i] ? GREEN : i % 2 === 0 ? YELLOW : RED;
    wheel.setColorAt(i, color);
    ring.setColorAt(i, color);
    beacon.setColorAt(i, color);
    if (wheel.instanceColor) wheel.instanceColor.needsUpdate = true;
    if (ring.instanceColor) ring.instanceColor.needsUpdate = true;
    if (beacon.instanceColor) beacon.instanceColor.needsUpdate = true;
  }

  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    dummy.position.set(d.x, d.y + 0.45, d.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    post.setMatrixAt(i, dummy.matrix);
    paint(i);
  }
  post.instanceMatrix.needsUpdate = true;

  return {
    defs,
    collected,
    object,
    setCollected(index, value) {
      collected[index] = value;
      if (value) spinLeft[index] = Math.PI * 4;
      paint(index);
    },
    update(dt) {
      spin += dt * 1.6;
      for (let i = 0; i < defs.length; i++) {
        const d = defs[i];
        if (spinLeft[i] > 0) {
          const step = Math.min(spinLeft[i], dt * 16);
          spinLeft[i] -= step;
          angle[i] += step;
        }
        qYaw.setFromAxisAngle(UP, d.yaw ?? 0);
        qSpin.setFromAxisAngle(Z_AXIS, collected[i] ? angle[i] : spin + i);
        q.multiplyQuaternions(qYaw, qSpin);
        dummy.position.set(d.x, d.y + 1.02, d.z);
        dummy.quaternion.copy(q);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wheel.setMatrixAt(i, dummy.matrix);

        const pulse = collected[i] ? 0.7 : 1 + Math.sin(spin * 2 + i) * 0.07;
        dummy.position.set(d.x, d.y + 0.045, d.z);
        dummy.quaternion.identity();
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        ring.setMatrixAt(i, dummy.matrix);

        dummy.position.set(d.x, d.y + (collected[i] ? 1.32 : 1.55 + Math.sin(spin * 2 + i) * 0.08), d.z);
        dummy.quaternion.identity();
        dummy.scale.setScalar(collected[i] ? 0.65 : 1);
        dummy.updateMatrix();
        beacon.setMatrixAt(i, dummy.matrix);
      }
      wheel.instanceMatrix.needsUpdate = true;
      ring.instanceMatrix.needsUpdate = true;
      beacon.instanceMatrix.needsUpdate = true;
    },
    indexNear(x, y, z) {
      let best = -1;
      let bestD = 1.7 * 1.7;
      for (let i = 0; i < defs.length; i++) {
        if (collected[i]) continue;
        const d = defs[i];
        if (Math.abs(y - d.y) > 1.15) continue;
        const dx = x - d.x;
        const dz = z - d.z;
        const dd = dx * dx + dz * dz;
        if (dd < bestD) {
          bestD = dd;
          best = i;
        }
      }
      return best;
    },
  };
}
