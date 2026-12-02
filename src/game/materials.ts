import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
  type Texture,
} from 'three';
import { brandLogo, NAVY, YELLOW } from './brand';

function standard(color: number, roughness: number, metalness: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

export const mats = {
  royal: standard(0x1f4fbe, 0.72, 0.04),
  royalDark: standard(0x173f96, 0.76, 0.04),
  mustard: standard(0xd9a12a, 0.58, 0.08),
  reflex: standard(0xd5dde6, 0.22, 0.7),
  white: standard(0xf4f7f8, 0.42, 0.12),
  orange: standard(0xe36f14, 0.5, 0.1),
  orangeDeep: standard(0xc4530c, 0.55, 0.08),
  black: standard(0x1c1e22, 0.55, 0.28),
  skin: standard(0xd09a76, 0.58, 0.03),
  beard: standard(0x3a2d27, 0.86, 0),
  glove: standard(0x8d9298, 0.74, 0.08),
  belt: standard(0x6b4426, 0.55, 0.16),
  buckle: standard(0xc5c1b6, 0.28, 0.82),
  boot: standard(0x2a211c, 0.66, 0.06),
  sole: standard(0x141210, 0.86, 0.02),
  concrete: standard(0x9aa1a8, 0.92, 0.02),
  concreteDark: standard(0x7d868e, 0.94, 0.02),
  asphalt: standard(0x3a3f46, 0.96, 0.02),
  asphaltWorn: standard(0x565b62, 0.95, 0.02),
  lineWhite: standard(0xe7e8ea, 0.55, 0.02),
  lineYellow: standard(0xfaca30, 0.48, 0.05),
  steel: standard(0xb7c0c7, 0.36, 0.62),
  steelDark: standard(0x5c656e, 0.48, 0.4),
  tank: standard(0xe6e2d8, 0.4, 0.22),
  tankBlue: standard(0x001489, 0.42, 0.22),
  navy: standard(0x001489, 0.58, 0.06),
  pipeOrange: standard(0xd4651a, 0.46, 0.18),
  pipeGreen: standard(0x2c7a45, 0.46, 0.14),
  pipeYellow: standard(0xd4b02a, 0.44, 0.16),
  pipeBlue: standard(0x2a6f9e, 0.42, 0.2),
  pipeWhite: standard(0xe7eef2, 0.34, 0.22),
  rubber: standard(0x202226, 0.72, 0.08),
  red: standard(0xb4322a, 0.52, 0.1),
  whitePaint: standard(0xf2f4f6, 0.48, 0.08),
  foliage: standard(0x3f6e34, 0.88, 0),
  trunk: standard(0x5a4636, 0.9, 0),
  grass: standard(0x4c7836, 0.9, 0),
  gravel: standard(0x7a7264, 0.96, 0),
  rock: standard(0x8a8176, 0.9, 0.04),
  rust: standard(0x8a4e32, 0.68, 0.18),
  stainless: standard(0xd7dee6, 0.22, 0.92),
  wet: new MeshStandardMaterial({
    color: 0x1c242c,
    roughness: 0.05,
    metalness: 0.85,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.15,
  }),
  water: new MeshStandardMaterial({
    color: 0x1a6e78,
    roughness: 0.18,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
    emissive: 0x062830,
    emissiveIntensity: 0.35,
  }),
  terrain: new MeshStandardMaterial({ vertexColors: true, color: 0x3a3f46, roughness: 0.96, metalness: 0 }),
};

export const lampMat = new MeshBasicMaterial({ color: 0x8a7560 });
export const beaconMat = new MeshBasicMaterial({ color: 0xffd15a });
export const ringMat = new MeshBasicMaterial({
  color: 0xffd15a,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
});

let windowMatRef: MeshStandardMaterial | null = null;
let stripeMatRef: MeshStandardMaterial | null = null;
let doorMatRef: MeshStandardMaterial | null = null;
let logoMatRef: MeshBasicMaterial | null = null;
let softTex: Texture | null = null;

const lampDay = new Color(0x8a7560);
const lampNight = new Color(0xffe3a6);

function canvasTex(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function softCircle(): Texture {
  if (softTex) return softTex;
  softTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  return softTex;
}

export function windowMaterial(): MeshStandardMaterial {
  if (windowMatRef) return windowMatRef;
  const map = canvasTex(512, 256, (ctx) => {
    ctx.clearRect(0, 0, 512, 256);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        const on = (col + row * 3) % 7 !== 0;
        ctx.globalAlpha = on ? 1 : 0.9;
        ctx.fillStyle = on ? (col % 3 === 0 ? '#ffe1a8' : '#f3f6ff') : '#1b2836';
        ctx.fillRect(20 + col * 62, 30 + row * 112, 40, 68);
      }
    }
    ctx.globalAlpha = 1;
  });
  windowMatRef = new MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.22,
    alphaTest: 0.4,
    roughness: 0.28,
    metalness: 0,
  });
  return windowMatRef;
}

export function doorMaterial(): MeshStandardMaterial {
  if (doorMatRef) return doorMatRef;
  const map = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#4e5964';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#2c343c';
    ctx.fillRect(18, 28, 96, 200);
    ctx.fillRect(142, 28, 96, 200);
    ctx.strokeStyle = '#9aa3ab';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 28, 96, 200);
    ctx.strokeRect(142, 28, 96, 200);
    ctx.fillStyle = '#d9a12a';
    ctx.fillRect(100, 120, 8, 8);
    ctx.fillRect(138, 120, 8, 8);
  });
  doorMatRef = new MeshStandardMaterial({ map, roughness: 0.8, metalness: 0.05 });
  return doorMatRef;
}

export function stripeMaterial(): MeshStandardMaterial {
  if (stripeMatRef) return stripeMatRef;
  const map = canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = '#161616';
    ctx.fillRect(0, 0, 64, 64);
    ctx.save();
    ctx.translate(32, 32);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#e2b31c';
    for (let i = -6; i <= 6; i++) ctx.fillRect(-80, i * 14 - 4, 160, 7);
    ctx.restore();
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  stripeMatRef = new MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.05 });
  return stripeMatRef;
}

export type SignTextures = {
  gate: CanvasTexture;
  control: CanvasTexture;
  danger: CanvasTexture;
  epi: CanvasTexture;
  atex: CanvasTexture;
  smoke: CanvasTexture;
  flare: CanvasTexture;
  dock: CanvasTexture;
  logo: CanvasTexture;
};

function panel(
  w: number,
  h: number,
  bg: string,
  accent: string,
  title: string,
  sub?: string,
): CanvasTexture {
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 18, h);
    ctx.fillStyle = '#f4f1ea';
    ctx.font = `700 ${Math.floor(h * 0.34)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 40, sub ? h * 0.38 : h * 0.52);
    if (sub) {
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.floor(h * 0.2)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      ctx.fillText(sub, 40, h * 0.7);
    }
  });
}

function gateSign(logo: HTMLImageElement): CanvasTexture {
  const w = 1600;
  const h = 300;
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = YELLOW;
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 14, w, 14);
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, 14, 16, h - 28);
    const lh = 118;
    const lw = lh * (logo.naturalWidth / logo.naturalHeight);
    ctx.drawImage(logo, 40, (h - lh) / 2, lw, lh);
    const x = 40 + lw + 56;
    ctx.fillStyle = NAVY;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 54px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText('USINE DE CHALAMPÉ', x, h * 0.4);
    ctx.font = '600 30px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText('BORD DU RHIN  ·  ADIPONITRILE & HMD', x, h * 0.62);
  });
}

function logoPlate(logo: HTMLImageElement): CanvasTexture {
  const w = 1024;
  const h = 160;
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const lh = 96;
    const lw = lh * (logo.naturalWidth / logo.naturalHeight);
    ctx.drawImage(logo, 28, (h - lh) / 2, lw, lh);
  });
}

export function signTextures(): SignTextures {
  const logo = brandLogo();
  return {
    gate: gateSign(logo),
    control: panel(768, 220, NAVY, YELLOW, 'SALLE DE CONTRÔLE', 'CHALAMPÉ'),
    danger: panel(640, 280, NAVY, YELLOW, 'SÉCURITÉ', 'HOMMES ET PROCÉDÉS'),
    epi: panel(640, 240, NAVY, YELLOW, 'PORT DES EPI', 'CASQUE OBLIGATOIRE'),
    atex: panel(520, 200, '#111111', YELLOW, 'ZONE ATEX'),
    smoke: panel(640, 220, '#5a1212', '#ffffff', 'DÉFENSE DE FUMER'),
    flare: panel(640, 240, '#3a220c', YELLOW, 'TORCHÈRE', 'ACCÈS RÉGLEMENTÉ'),
    dock: panel(640, 220, NAVY, YELLOW, 'QUAI ADN · HMD', 'CHARGEMENT'),
    logo: logoPlate(logo),
  };
}

export function logoMaterial(texture: CanvasTexture): MeshBasicMaterial {
  if (!logoMatRef) {
    logoMatRef = new MeshBasicMaterial({ map: texture, transparent: true });
  }
  return logoMatRef;
}

export function applyNight(night: number): void {
  if (windowMatRef) windowMatRef.emissiveIntensity = 0.18 + night * 1.55;
  lampMat.color.copy(lampDay).lerp(lampNight, night);
  mats.water.emissiveIntensity = 0.25 + night * 0.45;
}

export function basicSign(texture: CanvasTexture): Material {
  return new MeshBasicMaterial({ map: texture, transparent: true, side: DoubleSide });
}
