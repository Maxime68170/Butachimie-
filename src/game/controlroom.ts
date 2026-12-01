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

export const ROOM = { minX: 8.05, maxX: 22.6, minZ: 71.9, maxZ: 86.1, doorZ0: 76.6, doorZ1: 80.0 };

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
const floorMat = new MeshStandardMaterial({ color: 0x2a3138, roughness: 0.7 });
const deskMat = new MeshStandardMaterial({ color: 0x1c242c, roughness: 0.5 });
const chairMat = new MeshStandardMaterial({ color: 0x111418, roughness: 0.6 });
const glassMat = new MeshStandardMaterial({
  color: 0x9ec9e0,
  transparent: true,
  opacity: 0.28,
  roughness: 0.05,
  depthWrite: false,
});

function paintDcs(ctx: CanvasRenderingContext2D, t: number): void {
  const w = 1024;
  const h = 512;
  ctx.fillStyle = '#07141c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#16384a';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#9ad7ff';
  ctx.font = '700 28px "Barlow Condensed", sans-serif';
  ctx.fillText('BUTACHIMIE  ·  DCS CHALAMPÉ', 24, 40);
  ctx.fillStyle = '#7d8b96';
  ctx.font = '600 16px "Barlow Condensed", sans-serif';
  ctx.fillText('ADN-100    HMD-200    H2', 24, 64);

  ctx.strokeStyle = '#3ecf8e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(80, 280);
  ctx.lineTo(220, 280);
  ctx.lineTo(220, 160);
  ctx.lineTo(420, 160);
  ctx.stroke();
  ctx.fillStyle = '#123246';
  ctx.strokeStyle = '#49c2ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(220, 300, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(460, 160, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d7f4ff';
  ctx.font = '700 16px "Barlow Condensed", sans-serif';
  ctx.fillText('T-301', 196, 304);
  ctx.fillText('S-201', 436, 164);

  const level = 0.45 + Math.sin(t * 0.7) * 0.08;
  ctx.fillStyle = '#1aa37a';
  ctx.fillRect(188, 330 - 70 * level, 64, 70 * level);

  ctx.strokeStyle = '#f0c14a';
  ctx.beginPath();
  ctx.moveTo(560, 340);
  for (let i = 0; i <= 16; i++) {
    const x = 560 + i * 24;
    const y = 300 + Math.sin(t * 1.3 + i * 0.45) * 28 + Math.cos(i * 0.3) * 10;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#f0c14a';
  ctx.font = '600 16px "Barlow Condensed", sans-serif';
  ctx.fillText('TENDANCE P  ·  bar', 560, 150);

  const alarm = Math.sin(t * 3) > 0.2;
  ctx.fillStyle = alarm ? '#c62828' : '#3a1515';
  ctx.fillRect(820, 40, 170, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.fillText(alarm ? 'ALARME H2' : 'TEMP. OK', 905, 74);

  const flow = (82 + Math.sin(t) * 3).toFixed(1);
  const temp = (146 + Math.cos(t * 0.8) * 1.2).toFixed(1);
  ctx.fillStyle = '#b6ff9a';
  ctx.font = '700 22px "Barlow Condensed", sans-serif';
  ctx.fillText(`${flow} t/h`, 180, 390);
  ctx.fillText(`${temp} °C`, 430, 220);
  ctx.fillStyle = '#9ad7ff';
  ctx.fillText('SYNOPTIQUE UNITÉ ADN', 560, 390);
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

  const dcsCanvas = document.createElement('canvas');
  dcsCanvas.width = 1024;
  dcsCanvas.height = 512;
  const dcsCtx = dcsCanvas.getContext('2d');
  if (dcsCtx) paintDcs(dcsCtx, 0);
  const dcs = new CanvasTexture(dcsCanvas);
  dcs.colorSpace = SRGBColorSpace;
  const screenMat = new MeshBasicMaterial({ map: dcs });
  const wallScreen = new Mesh(new PlaneGeometry(8.5, 2.4), screenMat);
  wallScreen.position.set(maxX - 0.7, 1.9, (minZ + maxZ) / 2);
  wallScreen.rotation.y = Math.PI / 2;
  object.add(wallScreen);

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
    const seat = new Mesh(new RoundedBoxGeometry(0.55, 0.08, 0.55, 1, 0.02), chairMat);
    seat.position.set(11.55, 0.48, z);
    const back = new Mesh(new RoundedBoxGeometry(0.1, 0.55, 0.5, 1, 0.02), chairMat);
    back.position.set(11.25, 0.85, z);
    const post = new Mesh(new CylinderGeometry(0.05, 0.05, 0.4, 8), chairMat);
    post.position.set(11.55, 0.24, z);
    object.add(seat, back, post);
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
      const monitor = new Mesh(new PlaneGeometry(0.42, 0.28), screenMat);
      monitor.position.set(13.72, 1.05, z + dx * 2.2);
      monitor.rotation.y = Math.PI / 2;
      object.add(monitor);
    }
    const keys = new Mesh(new RoundedBoxGeometry(0.28, 0.02, 0.12, 1, 0.004), chairMat);
    keys.position.set(13.35, 0.79, z - 0.15);
    const mouse = new Mesh(new RoundedBoxGeometry(0.06, 0.02, 0.09, 1, 0.004), chairMat);
    mouse.position.set(13.4, 0.79, z + 0.2);
    const phone = new Mesh(new RoundedBoxGeometry(0.08, 0.04, 0.16, 1, 0.005), trim);
    phone.position.set(13.2, 0.8, z + 0.45);
    object.add(keys, mouse, phone);
    col.addBox(13.1, 13.9, 0, 0.8, z - 0.75, z + 0.75);
  }

  const light = new PointLight(new Color(0xfff6ea), 2.2, 16, 2);
  light.position.set(15, 2.55, 79);
  object.add(light);
  const fill = new PointLight(new Color(0xd7e6ff), 1.1, 12, 2);
  fill.position.set(12, 2.2, 78);
  object.add(fill);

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
