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
import { detectTier } from './graphics';

export const ROOM = { minX: 8.05, maxX: 22.6, minZ: 71.9, maxZ: 86.1, doorZ0: 76.6, doorZ1: 80.0 };

export function insideControl(x: number, z: number, pad = 0): boolean {
  return x > ROOM.minX + pad && x < ROOM.maxX - pad && z > ROOM.minZ + pad && z < ROOM.maxZ - pad;
}

function tex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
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

const wall = new MeshStandardMaterial({ color: 0xd5d8de, roughness: 0.85 });
const trim = new MeshStandardMaterial({ color: 0x001489, roughness: 0.55 });
const floorMat = new MeshStandardMaterial({ color: 0x3e4a55, roughness: 0.92, metalness: 0 });
const deskMat = new MeshStandardMaterial({ color: 0x1c242c, roughness: 0.5 });
const chairMat = new MeshStandardMaterial({ color: 0x111418, roughness: 0.6 });
const glassMat = new MeshStandardMaterial({
  color: 0x9ec9e0,
  transparent: true,
  opacity: 0.28,
  roughness: 0.05,
  depthWrite: false,
});

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string): void {
  ctx.fillStyle = '#071820';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#1d4e66';
  ctx.lineWidth = 3;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = '#001489';
  ctx.fillRect(x, y, w, 28);
  ctx.fillStyle = '#faca30';
  ctx.font = '700 18px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x + 12, y + 15);
}

function paintDcs(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.fillStyle = '#0b0e12';
  ctx.fillRect(0, 0, 1024, 512);
  const cols = [16, 348, 680];
  const titles = ['SYNOPTIQUE ADN', 'COLONNES HMD', 'TENDANCES'];
  for (let i = 0; i < 3; i++) panel(ctx, cols[i], 14, 316, 236, titles[i]);
  panel(ctx, 16, 264, 648, 232, 'TUYAUTERIE  ·  T-301 / S-201');
  panel(ctx, 680, 264, 316, 232, 'ALARMES');

  ctx.strokeStyle = '#3ecf8e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(48, 180);
  ctx.lineTo(160, 180);
  ctx.lineTo(160, 90);
  ctx.lineTo(300, 90);
  ctx.stroke();
  ctx.fillStyle = '#123246';
  ctx.strokeStyle = '#49c2ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(160, 200, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(280, 90, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d7f4ff';
  ctx.font = '700 16px "Barlow Condensed", sans-serif';
  ctx.fillText('T-301', 140, 204);
  ctx.fillText('S-201', 258, 94);
  const level = 0.42 + Math.sin(t * 0.7) * 0.1;
  ctx.fillStyle = '#1aa37a';
  ctx.fillRect(140, 214, 40, 22 * level);

  ctx.strokeStyle = '#49c2ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(380, 70, 70, 140);
  ctx.strokeRect(470, 90, 54, 120);
  ctx.strokeRect(544, 60, 48, 150);
  ctx.fillStyle = '#1a6ea8';
  ctx.globalAlpha = 0.85;
  ctx.fillRect(384, 210 - 80 * (0.55 + Math.sin(t) * 0.1), 62, 80 * (0.55 + Math.sin(t) * 0.1));
  ctx.fillRect(474, 210 - 70 * (0.4 + Math.cos(t * 0.8) * 0.08), 46, 70 * (0.4 + Math.cos(t * 0.8) * 0.08));
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#9ad7ff';
  ctx.fillText('C-101', 390, 196);
  ctx.fillText('C-102', 476, 196);
  ctx.fillText('C-103', 548, 196);

  ctx.strokeStyle = '#f0c14a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(710, 210);
  for (let i = 0; i <= 12; i++) {
    ctx.lineTo(710 + i * 20, 150 + Math.sin(t * 1.4 + i * 0.55) * 32);
  }
  ctx.stroke();
  ctx.strokeStyle = '#3ecf8e';
  ctx.beginPath();
  ctx.moveTo(710, 200);
  for (let i = 0; i <= 12; i++) {
    ctx.lineTo(710 + i * 20, 175 + Math.cos(t + i * 0.4) * 18);
  }
  ctx.stroke();

  ctx.strokeStyle = '#3ecf8e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(50, 360);
  ctx.lineTo(180, 360);
  ctx.lineTo(180, 420);
  ctx.lineTo(360, 420);
  ctx.lineTo(360, 340);
  ctx.lineTo(620, 340);
  ctx.stroke();
  ctx.fillStyle = '#123246';
  ctx.strokeStyle = '#49c2ff';
  ctx.lineWidth = 3;
  ctx.fillRect(150, 390, 70, 50);
  ctx.strokeRect(150, 390, 70, 50);
  ctx.beginPath();
  ctx.arc(400, 340, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d7f4ff';
  ctx.fillText('T-301', 164, 418);
  ctx.fillText('S-201', 378, 344);
  const flow = (82 + Math.sin(t) * 3).toFixed(1);
  const temp = (146 + Math.cos(t * 0.8) * 1.2).toFixed(1);
  ctx.fillStyle = '#b6ff9a';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.fillText(`${flow} t/h`, 70, 400);
  ctx.fillText(`${temp} °C`, 470, 400);
  ctx.fillStyle = '#7d8b96';
  ctx.font = '600 16px "Barlow Condensed", sans-serif';
  ctx.fillText('P  4.2 bar', 470, 430);

  const alarm = Math.sin(t * 3) > 0.15;
  ctx.fillStyle = alarm ? '#c62828' : '#2a1515';
  ctx.fillRect(710, 330, 250, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Barlow Condensed", sans-serif';
  ctx.fillText(alarm ? 'ALARME  H2  HAUTE' : 'H2  NOMINAL', 724, 358);
  ctx.fillStyle = alarm ? '#ff8a80' : '#3ecf8e';
  ctx.font = '600 18px "Barlow Condensed", sans-serif';
  ctx.fillText(alarm ? 'ACK  REQUIS' : 'TOUTES ZONES OK', 724, 450);
}

export type ControlRoom = { object: Group; update: (dt: number) => void };

export function createControlRoom(col: Collision): ControlRoom {
  const object = new Group();
  const { minX, maxX, minZ, maxZ, doorZ0, doorZ1 } = ROOM;
  const h = 3.55;
  const t = 0.28;
  const box = (x: number, y: number, z: number, w: number, height: number, d: number, mat: MeshStandardMaterial) => {
    const mesh = new Mesh(new RoundedBoxGeometry(w, height, d, 1, 0.02), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    object.add(mesh);
  };

  box((minX + maxX) / 2, h / 2, minZ, maxX - minX, h, t, wall);
  box((minX + maxX) / 2, h / 2, maxZ, maxX - minX, h, t, wall);
  box(maxX, h / 2, (minZ + maxZ) / 2, t, h, maxZ - minZ, wall);
  box(minX, (doorZ0 - minZ) / 2 + minZ > 0 ? h / 2 : h / 2, (minZ + doorZ0) / 2, t, h, doorZ0 - minZ, wall);
  box(minX, h / 2, (doorZ1 + maxZ) / 2, t, h, maxZ - doorZ1, wall);
  box(minX, 2.85, (doorZ0 + doorZ1) / 2, t, 1.4, doorZ1 - doorZ0, trim);
  box((minX + maxX) / 2, 3.25, (minZ + maxZ) / 2, maxX - minX + 0.4, 0.22, maxZ - minZ + 0.4, trim);

  col.addBox(minX, maxX, 0, h, minZ - t / 2, minZ + t / 2);
  col.addBox(minX, maxX, 0, h, maxZ - t / 2, maxZ + t / 2);
  col.addBox(maxX - t / 2, maxX + t / 2, 0, h, minZ, maxZ);
  col.addBox(minX - t / 2, minX + t / 2, 0, h, minZ, doorZ0);
  col.addBox(minX - t / 2, minX + t / 2, 0, h, doorZ1, maxZ);
  col.addBox(minX - t / 2, minX + t / 2, 2.4, h, doorZ0, doorZ1);
  col.addBox(minX + 0.2, maxX - 0.2, 3.05, 3.45, minZ + 0.2, maxZ - 0.2);

  const floor = new Mesh(new PlaneGeometry(maxX - minX - 0.6, maxZ - minZ - 0.6), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((minX + maxX) / 2, 0.04, (minZ + maxZ) / 2);
  floor.receiveShadow = true;
  object.add(floor);
  const ceiling = new Mesh(new PlaneGeometry(maxX - minX - 0.5, maxZ - minZ - 0.5), wall);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((minX + maxX) / 2, 3.02, (minZ + maxZ) / 2);
  ceiling.receiveShadow = true;
  object.add(ceiling);

  for (const side of [-1, 1]) {
    const panel = new Mesh(new PlaneGeometry(0.9, 2.2), glassMat);
    panel.position.set(minX - 0.05, 1.15, (doorZ0 + doorZ1) / 2 + side * 1.15);
    panel.rotation.y = Math.PI / 2;
    object.add(panel);
  }

  const signCanvas = tex(640, 180, (ctx) => {
    ctx.fillStyle = '#001489';
    ctx.fillRect(0, 0, 640, 180);
    ctx.fillStyle = '#faca30';
    ctx.fillRect(0, 0, 16, 180);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('SALLE DE CONTRÔLE', 36, 70);
    ctx.fillStyle = '#faca30';
    ctx.font = '600 24px "Barlow Condensed", sans-serif';
    ctx.fillText('CHALAMPÉ  ·  BORD DU RHIN', 36, 120);
  });
  const sign = new Mesh(new PlaneGeometry(3.4, 0.95), new MeshBasicMaterial({ map: signCanvas }));
  sign.position.set(minX - 0.2, 2.7, (doorZ0 + doorZ1) / 2);
  sign.rotation.y = -Math.PI / 2;
  object.add(sign);
  dressFacade({ object, minX, maxX, minZ, maxZ, doorZ0, doorZ1, door: 'west', roofY: 3.36 });
  const tier = detectTier();

  const dcsCanvas = document.createElement('canvas');
  dcsCanvas.width = 1024;
  dcsCanvas.height = 512;
  const dcsCtx = dcsCanvas.getContext('2d');
  if (dcsCtx) paintDcs(dcsCtx, 0);
  const dcs = new CanvasTexture(dcsCanvas);
  dcs.colorSpace = SRGBColorSpace;
  const screenMat = new MeshBasicMaterial({ map: dcs });
  const bezel = new MeshStandardMaterial({ color: 0x101418, roughness: 0.45, metalness: 0.4 });
  const wallScreen = new Mesh(new PlaneGeometry(8.6, 2.15), screenMat);
  wallScreen.position.set(maxX - 0.9, 1.55, (minZ + maxZ) / 2);
  wallScreen.rotation.y = -Math.PI / 2;
  const frame = new Mesh(new RoundedBoxGeometry(0.08, 2.35, 8.85, 1, 0.02), bezel);
  frame.position.set(maxX - 0.82, 1.55, (minZ + maxZ) / 2);
  object.add(wallScreen, frame);

  const skins = [0xf0c7a0, 0xc68642, 0x8d5524].map((c) => new MeshStandardMaterial({ color: c, roughness: 0.6 }));
  const uniform = new MeshStandardMaterial({ color: 0x1f4fbe, roughness: 0.72 });
  const operators = [74.2, 78.2, 82.4].map((z, index) => {
    const person = createCharacter({
      simple: true,
      gear: false,
      pose: 'sit',
      scale: 0.96 + index * 0.03,
      skin: skins[index],
      cloth: uniform,
      hair: new MeshStandardMaterial({ color: 0x2a211c, roughness: 0.8 }),
      shoes: new MeshStandardMaterial({ color: 0x241c18, roughness: 0.7 }),
    });
    person.root.position.set(11.7, 0, z);
    person.setYaw(Math.PI / 2);
    person.root.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh) mesh.castShadow = false;
    });
    object.add(person.root);
    const seat = new Mesh(new RoundedBoxGeometry(0.52, 0.07, 0.52, 2, 0.02), chairMat);
    seat.position.set(11.35, 0.5, z);
    const back = new Mesh(new RoundedBoxGeometry(0.08, 0.55, 0.48, 2, 0.02), chairMat);
    back.position.set(11.08, 0.82, z);
    const post = new Mesh(new CylinderGeometry(0.04, 0.04, 0.42, 8), chairMat);
    post.position.set(11.35, 0.26, z);
    object.add(seat, back, post);
    if (tier !== 'bas') {
      for (const side of [-0.24, 0.24]) {
        const arm = new Mesh(new RoundedBoxGeometry(0.28, 0.04, 0.06, 1, 0.01), chairMat);
        arm.position.set(11.28, 0.66, z + side);
        object.add(arm);
      }
    }
    col.addCyl(11.6, z, 0.28, 0, 1.2);
    return person;
  });

  for (const z of [74.2, 78.2, 82.4]) {
    const desk = new Mesh(new RoundedBoxGeometry(0.7, 0.08, 1.5, 1, 0.01), deskMat);
    desk.position.set(13.5, 0.74, z);
    object.add(desk);
    const leg = new Mesh(new RoundedBoxGeometry(0.6, 0.7, 1.4, 1, 0.01), deskMat);
    leg.position.set(13.5, 0.35, z);
    object.add(leg);
    for (const dx of [-0.12, 0.12]) {
      const monitor = new Mesh(new PlaneGeometry(0.46, 0.3), screenMat);
      monitor.position.set(13.55, 1.08, z + dx * 3.4);
      monitor.rotation.y = -Math.PI / 2;
      const bezelM = new Mesh(new RoundedBoxGeometry(0.04, 0.36, 0.52, 1, 0.01), bezel);
      bezelM.position.set(13.58, 1.08, z + dx * 3.4);
      object.add(monitor, bezelM);
    }
    const keys = new Mesh(new RoundedBoxGeometry(0.28, 0.02, 0.12, 1, 0.004), chairMat);
    keys.position.set(13.35, 0.79, z - 0.15);
    const mouse = new Mesh(new RoundedBoxGeometry(0.06, 0.02, 0.09, 1, 0.004), chairMat);
    mouse.position.set(13.4, 0.79, z + 0.2);
    const phone = new Mesh(new RoundedBoxGeometry(0.08, 0.04, 0.16, 1, 0.005), trim);
    phone.position.set(13.2, 0.8, z + 0.45);
    const paper = new Mesh(new RoundedBoxGeometry(0.18, 0.008, 0.24, 1, 0.002), new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.9 }));
    paper.position.set(13.22, 0.8, z + 0.35);
    paper.rotation.y = 0.3;
    const mug = new Mesh(new CylinderGeometry(0.035, 0.03, 0.07, 8), trim);
    mug.position.set(13.15, 0.84, z - 0.42);
    object.add(keys, mouse, phone, paper, mug);
    col.addBox(13.1, 13.9, 0, 0.8, z - 0.75, z + 0.75);
  }
  if (tier !== 'bas') {
    for (const z of [73.2, 84.6]) {
      const cab = new Mesh(new RoundedBoxGeometry(0.55, 1.15, 1.1, 1, 0.02), deskMat);
      cab.position.set(20.8, 0.6, z);
      object.add(cab);
      col.addBox(20.4, 21.2, 0, 1.2, z - 0.55, z + 0.55);
    }
    for (let z = 73; z <= 85; z += 1.6) {
      const tile = new Mesh(new RoundedBoxGeometry(maxX - minX - 1.2, 0.03, 0.04, 1, 0.005), trim);
      tile.position.set((minX + maxX) / 2, 2.82, z);
      object.add(tile);
    }
  }

  const lamps: Array<[number, number, number, number]> = [
    [15.2, 2.45, 75.2, 4.2],
    [15.2, 2.45, 79.0, 4.2],
    [15.2, 2.45, 82.8, 4.2],
    [11.4, 2.3, 78.3, 2.4],
  ];
  for (const [x, y, z, intensity] of lamps) {
    const lamp = new PointLight(new Color(0xfff4e4), intensity, 9, 2);
    lamp.position.set(x, y, z);
    object.add(lamp);
    const glow = new Mesh(new PlaneGeometry(1.6, 0.18), new MeshBasicMaterial({ color: 0xfff6e8 }));
    glow.position.set(x, 2.98, z);
    glow.rotation.x = Math.PI / 2;
    object.add(glow);
  }

  let time = 0;
  let acc = 0;
  return {
    object,
    update(dt: number) {
      time += dt;
      acc += dt;
      for (const person of operators) {
        person.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      }
      if (acc > 0.2 && dcsCtx) {
        acc = 0;
        paintDcs(dcsCtx, time);
        dcs.needsUpdate = true;
      }
    },
  };
}
