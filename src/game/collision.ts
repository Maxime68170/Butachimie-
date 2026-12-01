import { terrainHeight } from './terrain';

/** Rise of a stair tread must stay under BODY_LOW so the next step does not block the body. */
export const PLAYER_R = 0.34;
export const STEP_H = 0.46;
const BODY_LOW = 0.3;
const BODY_HIGH = 1.7;

type Box = {
  kind: 'box';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
};
type Cyl = { kind: 'cyl'; x: number; z: number; r: number; minY: number; maxY: number };
type Blocker = Box | Cyl;
type Floor = { minX: number; maxX: number; minZ: number; maxZ: number; y: number };
export type VehicleBox = { x: number; z: number; yaw: number; hx: number; hz: number; minY: number; maxY: number };

export type Collision = {
  addBox: (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
  ) => void;
  addCyl: (x: number, z: number, r: number, minY: number, maxY: number) => void;
  addFloor: (minX: number, maxX: number, minZ: number, maxZ: number, y: number) => void;
  setVehicles: (boxes: VehicleBox[]) => void;
  blocked: (x: number, z: number, feetY: number) => boolean;
  support: (x: number, z: number, feetY: number, rising: boolean) => number;
  solid: (x: number, y: number, z: number, radius: number) => boolean;
};

function hits(b: Blocker, x: number, z: number, radius: number): boolean {
  if (b.kind === 'cyl') {
    const dx = x - b.x;
    const dz = z - b.z;
    const reach = b.r + radius;
    return dx * dx + dz * dz < reach * reach;
  }
  return x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ;
}

function hitsVehicle(o: VehicleBox, x: number, z: number, radius: number): boolean {
  const dx = x - o.x;
  const dz = z - o.z;
  const fx = Math.sin(o.yaw);
  const fz = Math.cos(o.yaw);
  const lx = dx * Math.cos(o.yaw) - dz * Math.sin(o.yaw);
  const lz = dx * fx + dz * fz;
  return Math.abs(lx) < o.hx + radius && Math.abs(lz) < o.hz + radius;
}

export function createCollision(): Collision {
  const blockers: Blocker[] = [];
  const floors: Floor[] = [];
  let vehicles: VehicleBox[] = [];

  return {
    addBox(minX, maxX, minY, maxY, minZ, maxZ) {
      blockers.push({ kind: 'box', minX, maxX, minY, maxY, minZ, maxZ });
    },
    addCyl(x, z, r, minY, maxY) {
      blockers.push({ kind: 'cyl', x, z, r, minY, maxY });
    },
    addFloor(minX, maxX, minZ, maxZ, y) {
      floors.push({ minX, maxX, minZ, maxZ, y });
    },
    setVehicles(boxes) {
      vehicles = boxes;
    },
    blocked(x, z, feetY) {
      const body0 = feetY + BODY_LOW;
      const body1 = feetY + BODY_HIGH;
      for (let i = 0; i < blockers.length; i++) {
        const b = blockers[i];
        if (b.maxY <= feetY + 0.05) continue;
        if (b.maxY <= feetY + STEP_H && b.minY <= feetY + 0.25) continue;
        if (b.maxY <= body0 || b.minY >= body1) continue;
        if (hits(b, x, z, PLAYER_R)) return true;
      }
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (feetY + BODY_HIGH < v.minY || feetY + BODY_LOW > v.maxY) continue;
        if (hitsVehicle(v, x, z, PLAYER_R)) return true;
      }
      return false;
    },
    support(x, z, feetY, rising) {
      let best = terrainHeight(x, z);
      const reach = feetY + (rising ? 0.08 : STEP_H);
      for (let i = 0; i < floors.length; i++) {
        const f = floors[i];
        if (x < f.minX || x > f.maxX || z < f.minZ || z > f.maxZ) continue;
        if (f.y <= reach && f.y > best) best = f.y;
      }
      return best;
    },
    solid(x, y, z, radius) {
      if (y < terrainHeight(x, z) + 0.35) return true;
      for (let i = 0; i < blockers.length; i++) {
        const b = blockers[i];
        if (y < b.minY || y > b.maxY) continue;
        if (hits(b, x, z, radius)) return true;
      }
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (y < v.minY || y > v.maxY) continue;
        if (hitsVehicle(v, x, z, radius)) return true;
      }
      return false;
    },
  };
}
