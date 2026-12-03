/**
 * LEC extras for the "ronfleur" lot: a cardboard photo of Christophe asleep
 * on a free operators' chair, a standing colleague who calls him for the
 * tension round, and a woman who patrols the control-room corridors.
 */
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import { createCharacter, type Character } from './character';
import type { Collision } from './collision';

export type Pt = { x: number; z: number };

/** East operators' table, south side, centre chair (seat 10). Faces the south screens / airlock. */
export const RONFLEUR_AT: Pt = { x: -25.44, z: 26.85 };
/**
 * Standing operator on the other side of the LEC: the point-mirror of his old spot
 * (-23.85, 27.35, south-east of the east table) through the middle of the hall, i.e.
 * north-west of the west operators' table, inside the top screen arc, facing its screens.
 */
export const TENSION_AT: Pt = { x: -43.21, z: 23.85 };

/** Looks at the back of the west top screen arc (centre (-41.06, 22.85), r 4.22). */
const TENSION_YAW = Math.atan2(-41.06 - TENSION_AT.x, 22.85 - 4.22 - TENSION_AT.z);

/**
 * East-west corridor, the two central hall openings, the swing doors, a loop
 * toward the airlock (not through the south door) and the east lobby.
 * Stays off tables, chairs, the sleeper, coffee counters and walls; refined
 * against collision when the queen is created.
 */
export const QUEEN_PATH: Pt[] = [
  { x: -47.4, z: 15.85 },
  { x: -41.0, z: 15.85 },
  { x: -35.5, z: 15.85 },
  { x: -31.7, z: 15.85 },
  { x: -19.5, z: 15.85 },
  { x: -19.5, z: 12.35 },
  { x: -19.5, z: 15.85 },
  { x: -31.7, z: 15.85 },
  { x: -31.7, z: 20.3 },
  { x: -31.7, z: 24.5 },
  { x: -31.7, z: 29.2 },
  { x: -33.5, z: 32.8 },
  { x: -35.5, z: 29.2 },
  { x: -35.5, z: 24.5 },
  { x: -35.5, z: 20.3 },
  { x: -35.5, z: 15.85 },
];

function std(color: number, rough = 0.7): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough });
}

function zzzTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  ctx.clearRect(0, 0, 256, 128);
  ctx.font = '700 84px Barlow, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40, 28, 16, 0.35)';
  ctx.fillText('Zzz', 132, 70);
  ctx.fillStyle = '#f4e6c2';
  ctx.fillText('Zzz', 128, 64);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export type PhotoSleeper = {
  object: Group;
  at: Pt;
  update: (dt: number) => void;
};

/** Cardboard cut-out of the photo, seated on the given LEC chair. */
export function createPhotoSleeper(seat: { x: number; z: number; yaw: number }): PhotoSleeper {
  const object = new Group();
  const at: Pt = { x: seat.x, z: seat.z };
  const width = 1.08;
  const height = 1.30;
  const map = new TextureLoader().load('/textures/ronfleur.webp');
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mat = new MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.12,
    roughness: 0.48,
    metalness: 0.02,
    side: DoubleSide,
    emissive: 0x3a2e1c,
    emissiveIntensity: 0.22,
    depthWrite: false,
  });
  const board = new Mesh(new PlaneGeometry(width, height), mat);
  // Sit the photo on the floor so the chair in the picture covers the LEC chair.
  const fx = Math.sin(seat.yaw);
  const fz = Math.cos(seat.yaw);
  board.position.set(seat.x + fx * 0.04, 0.2 + height / 2, seat.z + fz * 0.04);
  board.rotation.y = seat.yaw;
  board.rotation.x = -0.06;
  board.castShadow = false;
  object.add(board);

  const tex = zzzTexture();
  const puffs: Array<{ sprite: Sprite; t: number }> = [];
  for (let i = 0; i < 3; i++) {
    const sprite = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    sprite.scale.set(0.55, 0.28, 1);
    sprite.position.set(seat.x + fx * 0.1, 1.72, seat.z + fz * 0.1);
    object.add(sprite);
    puffs.push({ sprite, t: i / 3 });
  }

  return {
    object,
    at,
    update(dt) {
      for (const puff of puffs) {
        puff.t += dt / 2.4;
        if (puff.t > 1) puff.t -= Math.floor(puff.t);
        const k = puff.t;
        const y = 1.68 + k * 0.55;
        const drift = Math.sin(k * Math.PI * 2) * 0.08;
        puff.sprite.position.set(seat.x + fx * 0.12 + drift, y, seat.z + fz * 0.12);
        puff.sprite.material.opacity = k < 0.15 ? k / 0.15 * 0.85 : Math.max(0, 1 - (k - 0.15) / 0.85) * 0.85;
        const s = 0.4 + k * 0.35;
        puff.sprite.scale.set(s, s * 0.5, 1);
      }
    },
  };
}

export type TensionNpc = {
  object: Group;
  character: Character;
  at: Pt;
  update: (dt: number, px: number, pz: number) => void;
};

export function createTensionNpc(): TensionNpc {
  const at: Pt = { ...TENSION_AT };
  const character = createCharacter({
    simple: true,
    gear: false,
    glasses: true,
    scale: 1.0,
    cloth: std(0x1a5a58, 0.72),
    hair: std(0x1a1614, 0.82),
    skin: std(0xc68642, 0.6),
    shoes: std(0x1a1410, 0.7),
  });
  character.root.position.set(at.x, 0, at.z);
  character.setYaw(TENSION_YAW);
  const object = new Group();
  object.add(character.root);
  return {
    object,
    character,
    at,
    update(dt, px, pz) {
      const d = Math.hypot(px - at.x, pz - at.z);
      if (d < 40) {
        if (d < 7) character.setYaw(Math.atan2(px - at.x, pz - at.z));
        else character.setYaw(TENSION_YAW);
        character.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
    },
  };
}

export type QueueQueen = {
  object: Group;
  character: Character;
  at: Pt;
  update: (dt: number, px: number, pz: number) => void;
  blocked: () => boolean;
};

const QUEEN_SPEED = 1.85;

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

export function createQueueQueen(col: Collision): QueueQueen {
  const path = QUEEN_PATH.map((p) => nudgeOpen(col, { ...p }));
  const at: Pt = { ...path[0] };
  let i = 1 % path.length;
  let stuck = 0;
  const character = createCharacter({
    simple: true,
    gear: false,
    female: true,
    glasses: true,
    scale: 0.94,
    cloth: std(0x7a3058, 0.68),
    hair: std(0x6b3a22, 0.78),
    skin: std(0xf0c7a0, 0.58),
    shoes: std(0x2a1a16, 0.7),
  });
  character.root.position.set(at.x, 0, at.z);
  character.setYaw(Math.atan2(path[1].x - at.x, path[1].z - at.z));
  const object = new Group();
  object.add(character.root);

  return {
    object,
    character,
    at,
    blocked: () => col.blocked(at.x, at.z, 0.2),
    update(dt, px, pz) {
      const target = path[i];
      const dx = target.x - at.x;
      const dz = target.z - at.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.16) {
        i = (i + 1) % path.length;
        stuck = 0;
      } else {
        const step = Math.min(dist, QUEEN_SPEED * dt);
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
        character.update({ dt, speed: moving ? QUEEN_SPEED : 0, moving, grounded: true, vy: 0, running: false });
      }
    },
  };
}
