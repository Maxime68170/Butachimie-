import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import { createCharacter } from './character';
import type { Collision } from './collision';

type Striker = ReturnType<typeof createCharacter>;

function canvasTex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const vestMat = new MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.65,
  map: canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#d40c18';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(16, 16, 224, 224);
    ctx.fillStyle = '#d40c18';
    ctx.fillRect(28, 28, 200, 200);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 78px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CGT', 128, 118);
    ctx.font = '600 22px "Barlow Condensed", sans-serif';
    ctx.fillText('BUTACHIMIE', 128, 168);
  }),
});

const flagMat = new MeshBasicMaterial({
  map: canvasTex(256, 160, (ctx) => {
    ctx.fillStyle = '#d40c18';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 18, 160);
    ctx.font = '800 72px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CGT', 140, 80);
  }),
  side: DoubleSide,
});

const bannerMat = new MeshBasicMaterial({
  map: canvasTex(768, 220, (ctx) => {
    ctx.fillStyle = '#d40c18';
    ctx.fillRect(0, 0, 768, 220);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(10, 10, 748, 200);
    ctx.fillStyle = '#d40c18';
    ctx.font = '800 78px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EN GRÈVE', 384, 78);
    ctx.font = '700 36px "Barlow Condensed", sans-serif';
    ctx.fillText('CGT BUTACHIMIE', 384, 145);
  }),
  side: DoubleSide,
});

const poleMat = new MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.2 });
const wood = new MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.85 });
function shared(color: number, rough = 0.7): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough });
}

const skins = [0xf0c7a0, 0xd7a07a, 0xc68642, 0x8d5524, 0x5c3317, 0xe0ac8a].map((c) => shared(c, 0.58));
const cloths = [0x243447, 0x1e4d3a, 0x3d4c5c, 0x4a3728, 0x1a365d, 0x2c3e50, 0x6b3e26].map((c) => shared(c, 0.75));
const shoes = shared(0x2a211c, 0.7);

function flag(): Group {
  const group = new Group();
  const pole = new Mesh(new CylinderGeometry(0.015, 0.015, 1.5, 6), poleMat);
  pole.position.y = 0.7;
  const cloth = new Mesh(new PlaneGeometry(0.9, 0.48), flagMat);
  cloth.position.set(0.48, 1.25, 0);
  cloth.name = 'cloth';
  group.add(pole, cloth);
  return group;
}

function placardMaterial(lines: string[], bg: string, fg: string): MeshBasicMaterial {
  return new MeshBasicMaterial({
    side: DoubleSide,
    map: canvasTex(384, 256, (ctx) => {
      ctx.fillStyle = '#f4efe2';
      ctx.fillRect(0, 0, 384, 256);
      ctx.fillStyle = bg;
      ctx.fillRect(10, 10, 364, 236);
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = 220 / lines.length;
      lines.forEach((line, i) => {
        ctx.font = `800 ${Math.min(84, step * 0.95)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
        ctx.fillText(line, 192, 18 + step * (i + 0.5));
      });
    }),
  });
}

const placards = [
  placardMaterial(['NON AUX', 'LICENCIEMENTS'], '#d40c18', '#ffffff'),
  placardMaterial(['SALAIRES', 'RESPECT'], '#ffffff', '#d40c18'),
  placardMaterial(['BUTACHIMIE', 'EN LUTTE'], '#d40c18', '#ffe9a8'),
  placardMaterial(['CGT'], '#d40c18', '#ffffff'),
  placardMaterial(['ENSEMBLE', 'ON TIENT'], '#ffffff', '#b00a14'),
  placardMaterial(['GRÈVE', 'JUSQU’AU BOUT'], '#d40c18', '#ffffff'),
];

export type Picket = {
  object: Group;
  update: (dt: number) => void;
  /** Player position, to pause the animations when far away. */
  simulate: (px: number, pz: number) => void;
};

/** Where the strikers stand, relative to the gate centre (x along the gate, z toward the outside). */
export const CREW = [
  { x: -2.9, z: 4.0, scale: 1.06, pose: 'cheer' as const, flag: true, skin: 0, cloth: 0, yaw: 0.2 },
  { x: -3.9, z: 5.1, scale: 0.94, pose: 'idle' as const, flag: true, skin: 3, cloth: 1, yaw: 0.35 },
  { x: -4.8, z: 3.7, scale: 1.02, pose: 'cheer' as const, flag: false, skin: 1, cloth: 2, yaw: 0.1 },
  { x: -2.4, z: 6.0, scale: 0.97, pose: 'idle' as const, flag: true, skin: 2, cloth: 3, yaw: 0.3 },
  { x: -5.6, z: 5.3, scale: 1.0, pose: 'cheer' as const, flag: false, skin: 5, cloth: 6, yaw: 0.45 },
  { x: 2.8, z: 4.2, scale: 1.08, pose: 'cheer' as const, flag: true, skin: 4, cloth: 4, yaw: -0.2 },
  { x: 3.9, z: 5.4, scale: 0.92, pose: 'cheer' as const, flag: false, skin: 5, cloth: 5, yaw: -0.3 },
  { x: 4.9, z: 3.8, scale: 1.03, pose: 'idle' as const, flag: true, skin: 3, cloth: 0, yaw: -0.4 },
  { x: 2.5, z: 6.1, scale: 1.0, pose: 'idle' as const, flag: true, skin: 2, cloth: 2, yaw: -0.25 },
  { x: 5.7, z: 5.2, scale: 0.96, pose: 'cheer' as const, flag: true, skin: 1, cloth: 3, yaw: -0.45 },
];

/**
 * CGT strike picket in front of the plant gate: strikers in red CGT vests, flags,
 * hand-held placards and a banner. The centre corridor (|x| < 1.9) stays free.
 */
export function createPicket(col: Collision, ox: number, oz: number): Picket {
  const object = new Group();
  object.position.set(ox, 0, oz);
  const people: Striker[] = [];
  const flags: Mesh[] = [];
  const solid = (x: number, z: number, r: number, h: number) => col.addCyl(ox + x, oz + z, r, 0, h);

  CREW.forEach((member) => {
    const person = createCharacter({
      simple: true,
      gear: false,
      pose: member.pose,
      scale: member.scale,
      skin: skins[member.skin],
      cloth: cloths[member.cloth],
      hair: shared(0x2a211c, 0.8),
      shoes,
      vest: vestMat,
    });
    person.root.position.set(member.x, 0, member.z);
    // toward the gate (-z), slightly turned inward
    person.setYaw(Math.PI + member.yaw);
    person.root.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
    object.add(person.root);
    people.push(person);
    solid(member.x, member.z, 0.32 * member.scale, 1.65 * member.scale);
    if (member.flag) {
      const prop = flag();
      person.root.getObjectByName('HandR')?.add(prop);
      const cloth = prop.getObjectByName('cloth');
      if (cloth) flags.push(cloth as Mesh);
    }
  });

  // banner held high between two poles; the corridor below it stays open
  const banner = new Mesh(new PlaneGeometry(5.6, 0.85), bannerMat);
  banner.position.set(0, 3.5, 7.8);
  object.add(banner);
  for (const x of [-2.9, 2.9]) {
    const pole = new Mesh(new CylinderGeometry(0.045, 0.045, 3.7, 6), poleMat);
    pole.position.set(x, 1.85, 7.8);
    object.add(pole);
    solid(x, 7.8, 0.09, 3.7);
  }

  // placards planted in the ground
  const plantedAt: Array<[number, number, number, number]> = [
    [-1.9, 3.1, 0.1, 0],
    [1.9, 3.3, -0.1, 1],
    [-6.4, 4.4, 0.5, 2],
    [6.5, 4.6, -0.5, 5],
    [-3.2, 7.0, 0.2, 4],
    [3.4, 7.0, -0.2, 3],
  ];
  for (const [x, z, yaw, idx] of plantedAt) {
    const stake = new Mesh(new CylinderGeometry(0.022, 0.022, 1.95, 6), wood);
    stake.position.set(x, 0.97, z);
    const board = new Mesh(new PlaneGeometry(0.95, 0.63), placards[idx]);
    board.position.set(x, 1.7, z + 0.03);
    board.rotation.y = yaw;
    object.add(stake, board);
    solid(x, z, 0.06, 2.0);
  }

  // trestle table with thermos and leaflets
  const table = new Mesh(new BoxGeometry(1.6, 0.06, 0.7), wood);
  table.position.set(-7.6, 0.8, 5.6);
  object.add(table);
  for (const dx of [-0.7, 0.7]) {
    const leg = new Mesh(new BoxGeometry(0.06, 0.8, 0.5), wood);
    leg.position.set(-7.6 + dx, 0.4, 5.6);
    object.add(leg);
  }
  col.addBox(ox - 8.4, ox - 6.8, 0, 0.9, oz + 5.2, oz + 6.0);

  let time = 0;
  let near = true;
  return {
    object,
    simulate(px, pz) {
      near = Math.hypot(px - ox, pz - oz) < 70;
    },
    update(dt: number) {
      if (!near) return;
      time += dt;
      for (const person of people) {
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
      flags.forEach((cloth, index) => {
        cloth.rotation.y = Math.sin(time * 3.2 + index) * 0.45;
        cloth.rotation.z = Math.sin(time * 2.2 + index) * 0.08;
      });
      banner.rotation.z = Math.sin(time * 1.4) * 0.02;
    },
  };
}
