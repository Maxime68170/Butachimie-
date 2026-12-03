/**
 * A plant worker who patrols the roads and pads around the Fosse 6000,
 * outdoors, and asks Jeff for demineralised water when he comes close.
 */
import { Group, MeshStandardMaterial } from 'three';
import { createCharacter, type Character } from './character';
import type { Collision } from './collision';
import { zones } from './layout';

export type Pt = { x: number; z: number };

export type FosseWalker = {
  object: Group;
  character: Character;
  at: Pt;
  update: (dt: number, px: number, pz: number) => void;
};

const SPEED = 1.7;

/**
 * Loop on the contour roads and the north/south pads around the pit.
 * Stays outside the basin, its guardrail, the "FOSSE 6000" pole sign
 * (0, pit.maxZ + 2.6) and the fosse valve at (6, -15.8).
 */
const pit = zones.pit;
const west = -17;
const east = 17;
const south = pit.maxZ + 5;
const north = pit.minZ - 2;

export const FOSSE_PATH: Pt[] = [
  { x: west, z: south },
  { x: 0, z: south },
  { x: east, z: south },
  { x: east, z: (south + north) / 2 },
  { x: east, z: north },
  { x: 0, z: north },
  { x: west, z: north },
  { x: west, z: (south + north) / 2 },
];

function std(color: number, rough = 0.7): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough });
}

function nudgeOpen(col: Collision, p: Pt): Pt {
  if (!col.blocked(p.x, p.z, 0.2)) return p;
  const steps = [0.35, -0.35, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2];
  for (const dx of steps) {
    for (const dz of steps) {
      if (!col.blocked(p.x + dx, p.z + dz, 0.2)) return { x: p.x + dx, z: p.z + dz };
    }
  }
  return p;
}

export function createFosseWalker(col: Collision): FosseWalker {
  const path = FOSSE_PATH.map((p) => nudgeOpen(col, { ...p }));
  const at: Pt = { ...path[0] };
  let i = 1 % path.length;
  let stuck = 0;
  const character = createCharacter({
    simple: true,
    gear: false,
    vest: std(0xe8f20a, 0.7),
    cloth: std(0x2a4d46, 0.68),
    hair: std(0x3b2a1c, 0.78),
    skin: std(0xd4a074, 0.58),
    shoes: std(0x1a1a1a, 0.7),
  });
  character.root.position.set(at.x, 0, at.z);
  character.setYaw(Math.atan2(path[1].x - at.x, path[1].z - at.z));
  const object = new Group();
  object.add(character.root);

  return {
    object,
    character,
    at,
    update(dt, px, pz) {
      const target = path[i];
      const dx = target.x - at.x;
      const dz = target.z - at.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.16) {
        i = (i + 1) % path.length;
        stuck = 0;
      } else {
        const step = Math.min(dist, SPEED * dt);
        const ux = dx / dist;
        const uz = dz / dist;
        const tryGo = (x: number, z: number) => !col.blocked(x, z, 0.2);
        let nx = at.x + ux * step;
        let nz = at.z + uz * step;
        if (!tryGo(nx, nz)) {
          const pxd = -uz;
          const pzd = ux;
          let ok = false;
          for (const s of [0.32, -0.32, 0.55, -0.55, 0.8, -0.8]) {
            const sx = at.x + pxd * s + ux * step * 0.45;
            const sz = at.z + pzd * s + uz * step * 0.45;
            if (tryGo(sx, sz)) {
              nx = sx;
              nz = sz;
              ok = true;
              break;
            }
          }
          if (!ok) {
            stuck += dt;
            nx = at.x;
            nz = at.z;
            if (stuck > 1.4) {
              i = (i + 1) % path.length;
              stuck = 0;
            }
          } else {
            stuck = 0;
          }
        } else {
          stuck = 0;
        }
        if (nx !== at.x || nz !== at.z) {
          at.x = nx;
          at.z = nz;
        }
      }
      const moving = stuck < 0.2;
      const near = Math.hypot(px - at.x, pz - at.z);
      if (near < 6) character.setYaw(Math.atan2(px - at.x, pz - at.z));
      else if (dist > 0.001) character.setYaw(Math.atan2(dx, dz));
      character.root.position.set(at.x, 0, at.z);
      if (near < 45) {
        character.update({ dt, speed: moving ? SPEED : 0, moving, grounded: true, vy: 0, running: false });
      }
    },
  };
}
