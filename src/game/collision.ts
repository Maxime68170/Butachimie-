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

const CELL = 8;

export function createCollision(): Collision {
  const blockers: Blocker[] = [];
  const floors: Floor[] = [];
  let vehicles: VehicleBox[] = [];
  // coarse spatial hash of the static blockers, rebuilt lazily after additions
  let grid: Map<number, Blocker[]> | null = null;
  const key = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);
  const build = () => {
    grid = new Map();
    for (const b of blockers) {
      const pad = PLAYER_R + 0.6;
      const x0 = b.kind === 'cyl' ? b.x - b.r : b.minX;
      const x1 = b.kind === 'cyl' ? b.x + b.r : b.maxX;
      const z0 = b.kind === 'cyl' ? b.z - b.r : b.minZ;
      const z1 = b.kind === 'cyl' ? b.z + b.r : b.maxZ;
      for (let cx = Math.floor((x0 - pad) / CELL); cx <= Math.floor((x1 + pad) / CELL); cx++) {
        for (let cz = Math.floor((z0 - pad) / CELL); cz <= Math.floor((z1 + pad) / CELL); cz++) {
          const k = key(cx, cz);
          let list = grid.get(k);
          if (!list) grid.set(k, (list = []));
          list.push(b);
        }
      }
    }
    return grid;
  };
  const EMPTY: Blocker[] = [];
  /** Blockers near (x,z), valid for query radii up to PLAYER_R + 0.6. */
  const near = (x: number, z: number): Blocker[] => (grid ?? build()).get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY;

  return {
    addBox(minX, maxX, minY, maxY, minZ, maxZ) {
      blockers.push({ kind: 'box', minX, maxX, minY, maxY, minZ, maxZ });
      grid = null;
    },
    addCyl(x, z, r, minY, maxY) {
      blockers.push({ kind: 'cyl', x, z, r, minY, maxY });
      grid = null;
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
      const list = near(x, z);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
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
      const list = radius <= PLAYER_R + 0.6 ? near(x, z) : blockers;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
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
