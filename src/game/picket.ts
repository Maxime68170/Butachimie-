import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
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
const steel = new MeshStandardMaterial({ color: 0x4a5158, roughness: 0.45, metalness: 0.5 });
const fireMat = new MeshBasicMaterial({
  color: 0xff7a1a,
  transparent: true,
  opacity: 0.85,
  blending: AdditiveBlending,
  depthWrite: false,
  fog: false,
});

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

export type Picket = { object: Group; update: (dt: number) => void };

export function createPicket(col: Collision): Picket {
  const object = new Group();
  const people: Striker[] = [];
  const flags: Mesh[] = [];
  const crew = [
    { x: -4.5, z: 97.0, scale: 1.06, pose: 'cheer' as const, flag: true, skin: 0, cloth: 0 },
    { x: -2.9, z: 96.2, scale: 0.94, pose: 'idle' as const, flag: true, skin: 3, cloth: 1 },
    { x: -1.35, z: 97.6, scale: 1.02, pose: 'cheer' as const, flag: false, skin: 1, cloth: 2 },
    { x: 1.55, z: 96.5, scale: 0.97, pose: 'idle' as const, flag: true, skin: 2, cloth: 3 },
    { x: 3.15, z: 97.5, scale: 1.08, pose: 'cheer' as const, flag: true, skin: 4, cloth: 4 },
    { x: 4.55, z: 96.3, scale: 0.92, pose: 'cheer' as const, flag: false, skin: 5, cloth: 5 },
    { x: -3.7, z: 99.1, scale: 1.0, pose: 'idle' as const, flag: true, skin: 2, cloth: 6 },
    { x: 3.9, z: 99.2, scale: 1.03, pose: 'cheer' as const, flag: false, skin: 3, cloth: 0 },
  ];

  for (const member of crew) {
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
    person.setYaw(0.15 * (member.x > 0 ? 1 : -1));
    person.root.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
    object.add(person.root);
    people.push(person);
    col.addCyl(member.x, member.z, 0.32 * member.scale, 0, 1.65 * member.scale);
    if (member.flag) {
      const prop = flag();
      person.root.getObjectByName('HandR')?.add(prop);
      const cloth = prop.getObjectByName('cloth');
      if (cloth) flags.push(cloth as Mesh);
    }
  }

  const banner = new Mesh(new PlaneGeometry(4.2, 1.15), bannerMat);
  banner.position.set(0.1, 2.45, 95.6);
  object.add(banner);
  for (const x of [-2.05, 2.25]) {
    const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 2.6, 6), poleMat);
    pole.position.set(x, 1.3, 95.6);
    object.add(pole);
    col.addCyl(x, 95.6, 0.08, 0, 2.6);
  }

  for (const [x, z] of [[-6.4, 98.4], [6.3, 98.8]] as const) {
    const base = new Mesh(new BoxGeometry(1.2, 0.14, 0.9), wood);
    base.position.set(x, 0.1, z);
    const crate = new Mesh(new BoxGeometry(1.0, 0.7, 0.8), wood);
    crate.position.set(x, 0.55, z);
    object.add(base, crate);
    col.addBox(x - 0.6, x + 0.6, 0, 0.95, z - 0.45, z + 0.45);
  }

  const brazier = new Group();
  brazier.position.set(6.6, 0, 101.2);
  brazier.add(new Mesh(new CylinderGeometry(0.42, 0.34, 0.55, 10), steel));
  const flame = new Mesh(new ConeGeometry(0.22, 0.55, 8), fireMat);
  flame.position.y = 0.5;
  const flame2 = flame.clone();
  flame2.scale.setScalar(0.7);
  brazier.add(flame, flame2);
  object.add(brazier);
  col.addCyl(6.6, 101.2, 0.45, 0, 0.7);

  const smokeGeo = new PlaneGeometry(0.45, 0.45);
  const smokeMat = new MeshBasicMaterial({
    color: 0x888888,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    side: DoubleSide,
  });
  const puffs: Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const puff = new Mesh(smokeGeo, smokeMat);
    puff.position.set(6.6, 1 + i * 0.25, 101.2);
    object.add(puff);
    puffs.push(puff);
  }

  let time = 0;
  return {
    object,
    update(dt: number) {
      time += dt;
      for (const person of people) {
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
      flags.forEach((cloth, index) => {
        cloth.rotation.y = Math.sin(time * 3.2 + index) * 0.45;
        cloth.rotation.z = Math.sin(time * 2.2 + index) * 0.08;
      });
      banner.rotation.z = Math.sin(time * 1.4) * 0.03;
      flame.scale.set(1 + Math.sin(time * 11) * 0.15, 1 + Math.sin(time * 9) * 0.2, 1);
      puffs.forEach((puff, index) => {
        const life = (time * 0.35 + index / puffs.length) % 1;
        puff.position.y = 1.1 + life * 2.4;
        puff.position.x = 6.6 + Math.sin(time + index) * 0.15;
        puff.scale.setScalar(0.4 + life * 1.4);
        smokeMat.opacity = 0.28;
      });
    },
  };
}
