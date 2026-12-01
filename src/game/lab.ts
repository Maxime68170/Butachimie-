import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCharacter } from './character';
import type { Collision } from './collision';
import { dressFacade } from './facade';

export const LAB = { minX: -22.6, maxX: -8.05, minZ: 71.9, maxZ: 86.1, doorZ0: 76.6, doorZ1: 80.0 };

export function insideLab(x: number, z: number, pad = 0): boolean {
  return x > LAB.minX + pad && x < LAB.maxX - pad && z > LAB.minZ + pad && z < LAB.maxZ - pad;
}

const wall = new MeshStandardMaterial({ color: 0xe7e4dc, roughness: 0.82 });
const trim = new MeshStandardMaterial({ color: 0x001489, roughness: 0.5 });
const floorMat = new MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.55, metalness: 0 });
const benchMat = new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.4 });
const steel = new MeshStandardMaterial({ color: 0xc5ccd2, roughness: 0.32, metalness: 0.72 });
const glassMat = new MeshStandardMaterial({
  color: 0xd7eef8,
  transparent: true,
  opacity: 0.28,
  roughness: 0.04,
  depthWrite: false,
});
const white = new MeshStandardMaterial({ color: 0xf7f8f6, roughness: 0.45 });
const dark = new MeshStandardMaterial({ color: 0x1c242c, roughness: 0.5 });
const yellow = new MeshStandardMaterial({ color: 0xf0c14a, roughness: 0.4 });

function liquid(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.05, emissive: color, emissiveIntensity: 0.18 });
}

const liquids = [0x3ecf8e, 0x49c2ff, 0xf0c14a, 0xe25b4a, 0xc9a0ff].map(liquid);

export type Lab = { object: Group; update: (dt: number) => void };

export function createLab(col: Collision): Lab {
  const object = new Group();
  const { minX, maxX, minZ, maxZ, doorZ0, doorZ1 } = LAB;
  const h = 3.55;
  const t = 0.28;
  const box = (x: number, y: number, z: number, w: number, height: number, d: number, mat: MeshStandardMaterial) => {
    const mesh = new Mesh(new RoundedBoxGeometry(w, height, d, 1, 0.02), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
    return mesh;
  };
  const cyl = (
    x: number,
    y: number,
    z: number,
    r: number,
    height: number,
    mat: MeshStandardMaterial,
    seg = 10,
  ) => {
    const mesh = new Mesh(new CylinderGeometry(r, r, height, seg), mat);
    mesh.position.set(x, y, z);
    object.add(mesh);
    return mesh;
  };

  box((minX + maxX) / 2, h / 2, minZ, maxX - minX, h, t, wall);
  box((minX + maxX) / 2, h / 2, maxZ, maxX - minX, h, t, wall);
  box(minX, h / 2, (minZ + maxZ) / 2, t, h, maxZ - minZ, wall);
  box(maxX, h / 2, (minZ + doorZ0) / 2, t, h, doorZ0 - minZ, wall);
  box(maxX, h / 2, (doorZ1 + maxZ) / 2, t, h, maxZ - doorZ1, wall);
  box(maxX, 2.85, (doorZ0 + doorZ1) / 2, t, 1.4, doorZ1 - doorZ0, trim);
  box((minX + maxX) / 2, 3.25, (minZ + maxZ) / 2, maxX - minX + 0.4, 0.22, maxZ - minZ + 0.4, trim);

  col.addBox(minX, maxX, 0, h, minZ - t / 2, minZ + t / 2);
  col.addBox(minX, maxX, 0, h, maxZ - t / 2, maxZ + t / 2);
  col.addBox(minX - t / 2, minX + t / 2, 0, h, minZ, maxZ);
  col.addBox(maxX - t / 2, maxX + t / 2, 0, h, minZ, doorZ0);
  col.addBox(maxX - t / 2, maxX + t / 2, 0, h, doorZ1, maxZ);
  col.addBox(maxX - t / 2, maxX + t / 2, 2.4, h, doorZ0, doorZ1);
  col.addBox(minX + 0.2, maxX - 0.2, 3.05, 3.45, minZ + 0.2, maxZ - 0.2);

  const floor = new Mesh(new PlaneGeometry(maxX - minX - 0.5, maxZ - minZ - 0.5), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((minX + maxX) / 2, 0.08, (minZ + maxZ) / 2);
  floor.receiveShadow = false;
  object.add(floor);
  const ceiling = new Mesh(new PlaneGeometry(maxX - minX - 0.4, maxZ - minZ - 0.4), wall);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((minX + maxX) / 2, 3.02, (minZ + maxZ) / 2);
  object.add(ceiling);

  for (const side of [-1, 1]) {
    const panel = new Mesh(new PlaneGeometry(0.9, 2.2), glassMat);
    panel.position.set(maxX + 0.05, 1.15, (doorZ0 + doorZ1) / 2 + side * 1.15);
    panel.rotation.y = Math.PI / 2;
    object.add(panel);
  }

  const sign = new Mesh(
    new PlaneGeometry(3.2, 0.85),
    new MeshBasicMaterial({
      map: label('LABORATOIRE', 'CHALAMPÉ  ·  ANALYSE'),
    }),
  );
  sign.position.set(maxX + 0.2, 2.7, (doorZ0 + doorZ1) / 2);
  sign.rotation.y = Math.PI / 2;
  object.add(sign);
  dressFacade({ object, minX, maxX, minZ, maxZ, doorZ0, doorZ1, door: 'east', roofY: 3.36 });

  const benchZ = [74.0, 78.4, 82.6];
  for (const z of benchZ) {
    box(-19.6, 0.9, z, 1.5, 0.08, 2.3, benchMat);
    box(-19.6, 0.45, z, 1.4, 0.82, 2.15, steel);
    box(-19.15, 0.86, z - 0.7, 0.42, 0.06, 0.36, dark);
    cyl(-19.15, 1.05, z - 0.55, 0.02, 0.22, steel);
    cyl(-19.15, 1.16, z - 0.55, 0.06, 0.03, steel);
    col.addBox(-20.4, -18.8, 0, 0.95, z - 1.15, z + 1.15);
    rack(-20.15, 0.98, z + 0.35);
    glassware(-19.3, 0.98, z + 0.15);
  }

  hood(-16.2, 74.6);
  hood(-13.4, 74.6);
  instrument(-16.4, 83.6, 'HPLC');
  instrument(-13.6, 83.6, 'UV-VIS');
  fridge(-11.2, 73.4);
  fridge(-11.2, 84.6);
  shelf(-10.4, 74.8);
  shelf(-10.4, 82.2);
  shower(-11.4, 81.4);

  const coats = new MeshStandardMaterial({ color: 0xf4f6f4, roughness: 0.7 });
  const skins = [0xf0c7a0, 0xc68642, 0x8d5524, 0xe0ac8a].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.58 }));
  const hairColors = [0x2a211c, 0x6b4a32, 0x1a1a1a, 0x8a6848];
  const techs = [
    { x: -18.15, z: 74.0, pose: 'pipette' as const },
    { x: -18.15, z: 78.4, pose: 'tube' as const },
    { x: -18.15, z: 82.6, pose: 'write' as const },
    { x: -14.6, z: 83.2, pose: 'pipette' as const },
  ];
  const people = techs.map((tech, index) => {
    const person = createCharacter({
      simple: true,
      gear: false,
      glasses: true,
      pose: tech.pose,
      scale: 0.97 + (index % 3) * 0.02,
      skin: skins[index],
      cloth: coats,
      hair: new MeshStandardMaterial({ color: hairColors[index], roughness: 0.8 }),
      shoes: new MeshStandardMaterial({ color: 0x2a2622, roughness: 0.6 }),
    });
    person.root.position.set(tech.x, 0, tech.z);
    person.setYaw(index === 3 ? Math.PI : -Math.PI / 2);
    person.root.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
    object.add(person.root);
    col.addCyl(tech.x, tech.z, 0.28, 0, 1.7);
    return person;
  });

  for (const [x, z] of [[-16, 78], [-13, 80], [-18, 76]] as const) {
    const lamp = new PointLight(new Color(0xf7fbff), 1.6, 9, 2);
    lamp.position.set(x, 2.55, z);
    object.add(lamp);
    const glow = new Mesh(new PlaneGeometry(1.8, 0.16), new MeshBasicMaterial({ color: 0xf4fbff }));
    glow.position.set(x, 2.98, z);
    glow.rotation.x = Math.PI / 2;
    object.add(glow);
  }

  return {
    object,
    update(dt) {
      for (const person of people) {
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
    },
  };

  function rack(x: number, y: number, z: number): void {
    box(x, y, z, 0.28, 0.06, 0.16, dark);
    for (let i = 0; i < 5; i++) {
      const tube = cyl(x - 0.1 + i * 0.05, y + 0.09, z, 0.012, 0.14, liquids[i]);
      tube.scale.y = 0.7 + (i % 2) * 0.25;
    }
  }

  function glassware(x: number, y: number, z: number): void {
    const beaker = new Mesh(new CylinderGeometry(0.045, 0.04, 0.09, 10), glassMat);
    beaker.position.set(x, y + 0.05, z);
    const fill = new Mesh(new CylinderGeometry(0.036, 0.032, 0.04, 8), liquids[1]);
    fill.position.set(x, y + 0.03, z);
    const flask = new Mesh(new CylinderGeometry(0.02, 0.055, 0.1, 10), glassMat);
    flask.position.set(x + 0.14, y + 0.06, z + 0.08);
    const flaskFill = new Mesh(new CylinderGeometry(0.016, 0.04, 0.045, 8), liquids[3]);
    flaskFill.position.set(x + 0.14, y + 0.04, z + 0.08);
    const burette = cyl(x - 0.16, y + 0.28, z + 0.12, 0.008, 0.42, glassMat, 6);
    cyl(x - 0.16, y + 0.5, z + 0.12, 0.012, 0.02, steel, 6);
    const pipette = cyl(x + 0.22, y + 0.08, z - 0.05, 0.006, 0.22, glassMat, 6);
    pipette.rotation.z = 0.4;
    object.add(beaker, fill, flask, flaskFill, burette);
  }

  function hood(x: number, z: number): void {
    box(x, 1.15, z, 1.5, 1.5, 0.85, steel);
    box(x, 0.55, z, 1.45, 0.7, 0.8, benchMat);
    const sash = new Mesh(new PlaneGeometry(1.2, 0.7), glassMat);
    sash.position.set(x, 1.35, z + 0.44);
    object.add(sash);
    const flask = new Mesh(new CylinderGeometry(0.03, 0.06, 0.1, 8), liquids[0]);
    flask.position.set(x, 0.95, z);
    object.add(flask);
    col.addBox(x - 0.8, x + 0.8, 0, 1.9, z - 0.45, z + 0.5);
  }

  function instrument(x: number, z: number, title: string): void {
    box(x, 1.15, z, 0.7, 0.55, 0.55, dark);
    box(x, 0.78, z, 0.9, 0.08, 0.7, steel);
    const screen = new Mesh(new PlaneGeometry(0.38, 0.22), new MeshBasicMaterial({ map: trace(title) }));
    screen.position.set(x, 1.22, z + 0.29);
    object.add(screen);
    col.addBox(x - 0.5, x + 0.5, 0, 1.4, z - 0.4, z + 0.4);
  }

  function fridge(x: number, z: number): void {
    box(x, 1.05, z, 0.7, 1.9, 0.7, white);
    box(x + 0.32, 1.15, z, 0.04, 1.3, 0.04, steel);
    const strip = new Mesh(new PlaneGeometry(0.5, 1.4), glassMat);
    strip.position.set(x + 0.36, 1.1, z);
    strip.rotation.y = Math.PI / 2;
    object.add(strip);
    col.addBox(x - 0.4, x + 0.4, 0, 2, z - 0.4, z + 0.4);
  }

  function shelf(x: number, z: number): void {
    for (const y of [1.15, 1.55, 1.95]) box(x, y, z, 0.28, 0.04, 1.3, steel);
    for (let i = 0; i < 8; i++) {
      const bottle = cyl(x, 1.28 + (i % 2) * 0.4, z - 0.5 + (i % 4) * 0.28, 0.045, 0.16, liquids[i % liquids.length], 8);
      cyl(bottle.position.x, bottle.position.y + 0.1, bottle.position.z, 0.02, 0.04, dark, 6);
    }
    col.addBox(x - 0.2, x + 0.2, 0.9, 2.1, z - 0.7, z + 0.7);
  }

  function shower(x: number, z: number): void {
    cyl(x, 1.3, z, 0.04, 2.5, yellow, 8);
    cyl(x, 2.35, z, 0.16, 0.06, yellow, 10);
    cyl(x + 0.22, 1.05, z, 0.05, 0.08, steel, 8);
    cyl(x + 0.3, 1.05, z, 0.03, 0.05, steel, 8);
    box(x + 0.35, 0.85, z, 0.28, 0.12, 0.22, white);
  }
}

function label(title: string, sub: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#001489';
  ctx.fillRect(0, 0, 640, 180);
  ctx.fillStyle = '#faca30';
  ctx.fillRect(0, 0, 16, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 54px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 40, 68);
  ctx.fillStyle = '#faca30';
  ctx.font = '600 26px "Barlow Condensed", sans-serif';
  ctx.fillText(sub, 40, 122);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function trace(title: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#07141c';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#9ad7ff';
  ctx.font = '700 18px "Barlow Condensed", sans-serif';
  ctx.fillText(title, 12, 22);
  ctx.strokeStyle = '#3ecf8e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(12, 100);
  for (let i = 0; i <= 20; i++) {
    const x = 12 + i * 11;
    const peak = Math.exp(-((i - 8) ** 2) / 6) * 50 + Math.exp(-((i - 15) ** 2) / 4) * 28;
    ctx.lineTo(x, 100 - peak);
  }
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
