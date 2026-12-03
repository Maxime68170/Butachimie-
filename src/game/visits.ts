/**
 * Salles à visiter, en face du LEC (de l'autre côté de la cour) :
 * laboratoire, vestiaires et Restaurette. Intérieurs éclairés, portes coulissantes
 * praticables, collisions, panneaux lisibles et quelques interactions légères.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
} from 'three';
import type { At, Sfx, VoiceId } from './audio';
import { createCharacter } from './character';
import { createXmasTree } from './xmas';
import { Batcher } from './batcher';
import type { Collision } from './collision';
import { detectTier } from './graphics';

export type VisitId = 'labo' | 'vestiaires' | 'cantine';
export type VisitRoom = {
  id: VisitId;
  title: string;
  cx: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Walkable spot just outside the entrance (world). Only set on the placed rooms of VISITS. */
  door?: { x: number; z: number };
};

const W = 15;
const D = 12;
const H = 4.4;
const T = 0.3;
const F = 0.1;
const DOOR_W = 3.0;
const DOOR_H = 3.0;

function room(id: VisitId, title: string, cx: number, z0: number): VisitRoom {
  return { id, title, cx, minX: cx - W / 2, maxX: cx + W / 2, minZ: z0, maxZ: z0 + D };
}

/**
 * Plan d'implantation : LABO en haut à gauche, la
 * RESTAURETTE juste dessous, les VESTIAIRES plus bas. Les trois bâtiments sont
 * dessinés porte au nord puis tournés d'un quart de tour à droite : l'entrée
 * est côté est, vers l'allée et la Fosse 6000.
 */
const DESIGN: VisitRoom[] = [
  room('labo', 'LABO', 0, 0),
  room('vestiaires', 'VESTIAIRES', 0, 0),
  room('cantine', 'RESTAURETTE', 0, 0),
];
/** World centre of every building once rotated. */
const WORLD_CX = -75.1;
const WORLD_CZ: Record<VisitId, number> = { labo: -57.6, cantine: -16, vestiaires: 10 };

/** Design frame (door to the north) to world frame: a quarter turn clockwise seen from above. */
export type Tr = {
  p: (x: number, z: number) => [number, number];
  inv: (x: number, z: number) => [number, number];
  box: (minX: number, maxX: number, minZ: number, maxZ: number) => [number, number, number, number];
  /** Group position so that group.rotation.y = -PI/2 maps design coordinates to world. */
  at: [number, number];
};

function makeTr(d: VisitRoom, wcx: number, wcz: number): Tr {
  const cz = d.minZ + D / 2;
  const tx = wcx + cz;
  const tz = wcz - d.cx;
  return {
    p: (x, z) => [tx - z, tz + x],
    inv: (X, Z) => [Z - tz, tx - X],
    box: (minX, maxX, minZ, maxZ) => [tx - maxZ, tx - minZ, tz + minX, tz + maxX],
    at: [tx, tz],
  };
}

export const VISITS: VisitRoom[] = DESIGN.map((d) => {
  const wcz = WORLD_CZ[d.id];
  return {
    id: d.id,
    title: d.title,
    cx: WORLD_CX,
    minX: WORLD_CX - D / 2,
    maxX: WORLD_CX + D / 2,
    minZ: wcz - W / 2,
    maxZ: wcz + W / 2,
    door: { x: WORLD_CX + D / 2 + 1.2, z: wcz },
  };
});

/** Room (interior) the point lies in, or null. */
export function visitAt(x: number, z: number, pad = 0): VisitRoom | null {
  for (const r of VISITS) {
    if (x > r.minX + T + pad && x < r.maxX - T - pad && z > r.minZ + T + pad && z < r.maxZ - T - pad) return r;
  }
  return null;
}

export type Interact = { id: string; label: string; x: number; z: number; run: () => void };

export type VisitsCtx = {
  toast: (text: string) => void;
  sfx: (kind: Sfx, at?: At) => void;
};

/** A person in one of the buildings: reacts with a short line when the player comes close. */
export type VisitNpc = { x: number; z: number; voices: VoiceId[]; r: number; h: number; turn: (px: number, pz: number) => void; gap?: number; follow?: number };

export type Visits = {
  object: Group;
  npcs: VisitNpc[];
  /** Called every frame with the player position (doors, lights, animations). */
  update: (dt: number, px: number, pz: number) => void;
  /** Nearest thing the player can use, if any. */
  nearest: (px: number, pz: number) => Interact | null;
  /** For debug and tests. */
  state: () => Record<string, unknown>;
};

// ---------------------------------------------------------------- textures

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (c) draw(c, w, h);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
  }
  return tex;
}

function tileTex(a: string, b: string, line: string, checker: boolean): CanvasTexture {
  return canvasTex(128, 128, (c, w, h) => {
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        c.fillStyle = checker && (i + j) % 2 === 1 ? b : a;
        c.fillRect((i * w) / 2, (j * h) / 2, w / 2, h / 2);
      }
    }
    c.strokeStyle = line;
    c.lineWidth = 3;
    c.strokeRect(1.5, 1.5, w / 2 - 3, h / 2 - 3);
    c.strokeRect(w / 2 + 1.5, 1.5, w / 2 - 3, h / 2 - 3);
    c.strokeRect(1.5, h / 2 + 1.5, w / 2 - 3, h / 2 - 3);
    c.strokeRect(w / 2 + 1.5, h / 2 + 1.5, w / 2 - 3, h / 2 - 3);
  }, true);
}

function signTex(title: string, sub: string, bg: string, fg: string): CanvasTexture {
  return canvasTex(1024, 256, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#FACA30';
    c.lineWidth = 10;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 150px "Barlow Condensed", "Arial Narrow", sans-serif';
    c.fillText(title, w / 2, sub ? h * 0.42 : h * 0.52);
    if (sub) {
      c.font = '600 44px "Barlow Condensed", "Arial Narrow", sans-serif';
      c.fillStyle = '#FACA30';
      c.fillText(sub, w / 2, h * 0.82);
    }
  });
}

function posterTex(title: string, lines: string[], accent: string): CanvasTexture {
  return canvasTex(256, 360, (c, w, h) => {
    c.fillStyle = '#f6f3ea';
    c.fillRect(0, 0, w, h);
    c.fillStyle = accent;
    c.fillRect(0, 0, w, 70);
    c.fillStyle = '#fff';
    c.font = '800 34px "Barlow Condensed", Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(title, w / 2, 36);
    c.fillStyle = '#1b2430';
    c.font = '600 24px "Barlow Condensed", Arial, sans-serif';
    lines.forEach((line, i) => c.fillText(line, w / 2, 112 + i * 34));
  });
}

function periodicTex(): CanvasTexture {
  return canvasTex(512, 300, (c, w, h) => {
    c.fillStyle = '#f4f1e8';
    c.fillRect(0, 0, w, h);
    const hue = [200, 20, 40, 120, 280, 160, 330];
    const cw = (w - 20) / 18;
    const ch = (h - 50) / 9;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 18; col++) {
        if (row === 0 && col > 0 && col < 17) continue;
        if (row < 3 && col > 1 && col < 12 && row > 0) continue;
        c.fillStyle = `hsl(${hue[(col + row * 3) % hue.length]} 55% ${68 + ((col * row) % 3) * 6}%)`;
        c.fillRect(10 + col * cw, 34 + row * ch, cw - 2, ch - 2);
      }
    }
    c.fillStyle = '#001489';
    c.font = '800 26px "Barlow Condensed", Arial, sans-serif';
    c.fillText('TABLEAU PÉRIODIQUE', 14, 24);
  });
}

function lockerDoorTex(): CanvasTexture {
  return canvasTex(64, 256, (c, w, h) => {
    c.fillStyle = '#16348f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#0b1f63';
    for (let i = 0; i < 5; i++) c.fillRect(10, 18 + i * 9, w - 20, 4);
    c.fillStyle = '#d9dde2';
    c.fillRect(w / 2 - 12, 108, 24, 12);
    c.fillStyle = '#FACA30';
    c.fillRect(w - 14, 128, 6, 34);
    c.strokeStyle = '#0b1f63';
    c.lineWidth = 3;
    c.strokeRect(1.5, 1.5, w - 3, h - 3);
  });
}

function vendingTex(kind: 'boissons' | 'snacks'): CanvasTexture {
  return canvasTex(256, 512, (c, w, h) => {
    const base = kind === 'boissons' ? '#c3202b' : '#14308f';
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#10141a';
    c.fillRect(14, 54, 170, 330);
    c.fillStyle = '#fff';
    c.font = '800 40px "Barlow Condensed", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText(kind === 'boissons' ? 'BOISSONS' : 'SNACKS', w / 2, 40);
    const cols = ['#ffd15a', '#e0452f', '#3ecf8e', '#49c2ff', '#f08ac2', '#fff'];
    for (let r = 0; r < 5; r++) {
      c.fillStyle = '#3a4048';
      c.fillRect(20, 120 + r * 62, 158, 4);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = cols[(i + r * 2) % cols.length];
        if (kind === 'boissons') c.fillRect(26 + i * 25, 82 + r * 62, 18, 36);
        else c.fillRect(26 + i * 25, 94 + r * 62, 20, 24);
      }
    }
    c.fillStyle = '#0b0f14';
    c.fillRect(196, 70, 48, 34);
    c.fillStyle = '#3ecf8e';
    c.font = '700 20px monospace';
    c.fillText('0,00', 220, 94);
    for (let i = 0; i < 9; i++) {
      c.fillStyle = '#c8ccd0';
      c.fillRect(198 + (i % 3) * 16, 126 + Math.floor(i / 3) * 16, 12, 12);
    }
    c.fillStyle = '#05080c';
    c.fillRect(30, 420, 190, 60);
  });
}

function menuTex(): CanvasTexture {
  return canvasTex(512, 320, (c, w, h) => {
    c.fillStyle = '#20262c';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8a5a2b';
    c.lineWidth = 14;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = '#FACA30';
    c.font = '800 52px "Barlow Condensed", Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText('MENU DU JOUR', w / 2, 70);
    c.fillStyle = '#f4f1ea';
    c.font = '600 32px "Barlow Condensed", Arial, sans-serif';
    ['Salade de saison', 'Choucroute de Chalampé', 'Tarte aux pommes', 'Café offert (si la cafetière marche)'].forEach((t, i) =>
      c.fillText(t, w / 2, 125 + i * 48));
  });
}

function mirrorTex(): CanvasTexture {
  return canvasTex(512, 160, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#dfeaf0');
    g.addColorStop(0.5, '#b9ccd6');
    g.addColorStop(1, '#e8f1f5');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath();
    c.moveTo(60, 0);
    c.lineTo(130, 0);
    c.lineTo(70, h);
    c.lineTo(0, h);
    c.fill();
    c.beginPath();
    c.moveTo(250, 0);
    c.lineTo(290, 0);
    c.lineTo(230, h);
    c.lineTo(190, h);
    c.fill();
  });
}

// ---------------------------------------------------------------- materials

function std(color: number, rough = 0.7, metal = 0.05, emissive = 0): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  if (emissive > 0) {
    m.emissive = new Color(color);
    m.emissiveIntensity = emissive;
  }
  return m;
}

function textured(tex: Texture, scale: number, rough = 0.5, glow = 0.3): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0.02, emissive: new Color(0xffffff), emissiveMap: tex, emissiveIntensity: glow });
  m.userData.uvScale = scale;
  return m;
}

const M = {
  wall: std(0xece9e1, 0.88, 0, 0.18),
  ceiling: std(0xf1f0ec, 0.9, 0, 0.2),
  panel: new MeshBasicMaterial({ color: 0xfff6e2 }),
  roof: std(0x5d646c, 0.9),
  glass: new MeshStandardMaterial({ color: 0x9fc9e4, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false, emissive: new Color(0xffe9b8), emissiveIntensity: 0.18 }),
  alu: std(0xaeb6bd, 0.35, 0.7),
  steel: std(0xc3cacf, 0.3, 0.75),
  dark: std(0x20262d, 0.55, 0.2),
  white: std(0xf4f5f3, 0.45, 0.05, 0.12),
  navy: std(0x001489, 0.55, 0.05),
  royal: std(0x1f4fbe, 0.6, 0.05, 0.1),
  yellow: std(0xfaca30, 0.5, 0.05, 0.1),
  wood: std(0x9a6a3a, 0.6, 0.03, 0.15),
  woodDark: std(0x6e4724, 0.65, 0.03, 0.12),
  epoxy: std(0x2b3238, 0.35, 0.1),
  green: std(0x2fa56a, 0.5, 0.05, 0.2),
  red: std(0xc3202b, 0.5, 0.05, 0.1),
  concrete: std(0x9aa1a8, 0.92, 0.02),
  fabric: std(0x3b5aa8, 0.9, 0),
  orange: std(0xe36f14, 0.5, 0.1),
  black: std(0x15181c, 0.6, 0.2),
  rubber: std(0x2a2d31, 0.9, 0),
};

const FLOOR_LAB = textured(tileTex('#d6dde2', '#c4ced5', '#aab5bd', false), 0.5, 0.35, 0.25);
const FLOOR_VEST = textured(tileTex('#8f9fb0', '#7a8c9f', '#657585', true), 0.5, 0.45, 0.25);
const FLOOR_CANT = textured(tileTex('#e6dcc6', '#cdbd9b', '#b4a47f', true), 0.5, 0.5, 0.25);
const DEFAULT_FLOORS: Record<VisitId, MeshStandardMaterial> = { labo: FLOOR_LAB, vestiaires: FLOOR_VEST, cantine: FLOOR_CANT };
const WAINSCOT: Record<VisitId, MeshStandardMaterial> = {
  labo: std(0xdbe7ee, 0.5, 0.02, 0.2),
  vestiaires: std(0x4a78b8, 0.5, 0.02, 0.22),
  cantine: std(0x9a6a3a, 0.6, 0.02, 0.2),
};
const EXTERIOR: Record<VisitId, MeshStandardMaterial> = {
  labo: std(0xdde4e9, 0.85),
  vestiaires: std(0xe9e2cc, 0.85),
  cantine: std(0xeadcc0, 0.85),
};

const liquidMat = (c: number) => new MeshStandardMaterial({ color: c, roughness: 0.15, metalness: 0.02, emissive: new Color(c), emissiveIntensity: 0.25, transparent: true, opacity: 0.85 });
const COLORS = [0x3ecf8e, 0x49c2ff, 0xf0c14a, 0xe25b4a, 0xc9a0ff, 0xf08ac2];

/** Phone screen: a vertical video app with a red record dot and hearts. */
function phoneTex(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 100;
  const c = canvas.getContext('2d');
  if (c) {
    const g = c.createLinearGradient(0, 0, 0, 100);
    g.addColorStop(0, '#ff3b7a');
    g.addColorStop(0.55, '#5a3cff');
    g.addColorStop(1, '#16c7e8');
    c.fillStyle = g;
    c.fillRect(0, 0, 48, 100);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.arc(24, 40, 9, 0, Math.PI * 2);
    c.fill();
    c.fillRect(17, 50, 14, 22);
    c.fillStyle = '#ff2d2d';
    c.beginPath();
    c.arc(24, 90, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff';
    for (const [hx, hy] of [[40, 30], [41, 48], [40, 66]]) c.fillRect(hx - 3, hy - 3, 6, 6);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------- build

type Anim = (dt: number, time: number, px?: number, pz?: number) => void;

export function createVisits(worldCol: Collision, ctx: VisitsCtx): Visits {
  const object = new Group();
  let b = new Batcher();
  /** Group of the building being built (design frame, rotated into the world). */
  let host: Group = object;
  let cur: Tr = makeTr(DESIGN[0], WORLD_CX, WORLD_CZ[DESIGN[0].id]);
  /** Collision in the world, fed with design coordinates of the current building. */
  const col = {
    addBox(minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number): void {
      const [a, c, d, e] = cur.box(minX, maxX, minZ, maxZ);
      worldCol.addBox(a, c, y0, y1, d, e);
    },
    addCyl(x: number, z: number, r: number, y0: number, y1: number): void {
      const [wx, wz] = cur.p(x, z);
      worldCol.addCyl(wx, wz, r, y0, y1);
    },
    addFloor(minX: number, maxX: number, minZ: number, maxZ: number, h: number): void {
      const [a, c, d, e] = cur.box(minX, maxX, minZ, maxZ);
      worldCol.addFloor(a, c, d, e, h);
    },
  };
  const sfxFor = (tr: Tr) => (kind: Sfx, at?: At): void => ctx.sfx(kind, at ? { ...at, x: tr.p(at.x, at.z)[0], z: tr.p(at.x, at.z)[1] } : at);
  const anims: Anim[] = [];
  const interacts: Array<{ it: Interact; r: number; tr: Tr }> = [];
  const lights: Array<{ light: PointLight; base: number; room: VisitRoom }> = [];
  const doors: Array<{ room: VisitRoom; tr: Tr; left: Object3D; right: Object3D; open: number }> = [];
  const tier = detectTier();
  let time = 0;
  let lockerHook: ((px: number, pz: number) => Interact | null) | null = null;
  const flags: Record<string, unknown> = {};
  const npcs: VisitNpc[] = [];
  const skins = [0xf0c7a0, 0xc68642, 0x8d5524].map((c) => std(c, 0.6, 0));
  /** Standing person (design coordinates), solid like a pillar, turning to the player when close. */
  const person = (
    x: number, z: number, yaw: number,
    o: { cloth: MeshStandardMaterial; hair: number; skin: number; pose: 'idle' | 'pipette' | 'tube' | 'write'; glasses?: boolean; vest?: MeshStandardMaterial; voices: VoiceId[]; h?: number },
  ): void => {
    const tr = cur;
    const ch = createCharacter({
      simple: true, gear: false, pose: o.pose, cloth: o.cloth, skin: skins[o.skin % 3], hair: std(o.hair, 0.8, 0),
      shoes: std(0x241c18, 0.7, 0), glasses: o.glasses, vest: o.vest, scale: 0.98,
    });
    ch.root.position.set(x, F + 0.02, z);
    ch.setYaw(yaw);
    ch.root.traverse((c) => { if ((c as Mesh).isMesh) (c as Mesh).castShadow = false; });
    host.add(ch.root);
    anims.push((dt) => ch.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false }));
    col.addCyl(x, z, 0.27, F, F + 1.8);
    const [wx, wz] = tr.p(x, z);
    npcs.push({
      x: wx, z: wz, voices: o.voices, r: 3.4, h: o.h ?? 1.75,
      turn: (px, pz) => {
        const [lx, lz] = tr.inv(px, pz);
        ch.setYaw(Math.atan2(lx - x, lz - z));
      },
    });
  };
  /**
   * Red-haired worker shooting TikToks: phone held up in selfie mode (lit screen facing him,
   * flash LED on the back), looping shoulder/arm dance. Props are children of his bones,
   * so they follow the rotated building `host` (no ghosts in the yard).
   */
  const tiktoker = (x: number, z: number, yaw: number): void => {
    const tr = cur;
    const ch = createCharacter({
      simple: true, gear: false, cloth: std(0x2b2f3a, 0.75, 0), skin: std(0xf3cfb3, 0.6, 0), hair: std(0xc4471c, 0.75, 0),
      shoes: std(0xe8e8e8, 0.6, 0), accent: std(0xf05a28, 0.6, 0), scale: 0.97,
    });
    ch.root.position.set(x, F + 0.02, z);
    ch.setYaw(yaw);
    ch.root.traverse((c) => { if ((c as Mesh).isMesh) (c as Mesh).castShadow = false; });
    host.add(ch.root);
    const bone = (n: string) => ch.root.getObjectByName(n) as Object3D;
    const armR = bone('UpperArmR');
    const foreR = bone('LowerArmR');
    const handR = bone('HandR');
    const armL = bone('UpperArmL');
    const foreL = bone('LowerArmL');
    const chest = bone('Chest');
    const hips = bone('Hips');
    const head = bone('Head');
    // short red beard and moustache (he is a man: male body, Edge-TTS male voice)
    const ginger = std(0xb5401a, 0.85, 0);
    const beard = new Mesh(new SphereGeometry(0.11, 14, 6, 0, Math.PI, Math.PI * 0.56, Math.PI * 0.3), ginger);
    beard.position.set(0, 0.02, 0.012);
    head.add(beard);
    const stache = new Mesh(new BoxGeometry(0.06, 0.012, 0.014), ginger);
    stache.position.set(0, -0.005, 0.104);
    head.add(stache);
    // smartphone in the right hand, portrait, screen toward his face
    const phone = new Group();
    const body = new Mesh(new BoxGeometry(0.075, 0.15, 0.012), new MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.6 }));
    phone.add(body);
    const screen = new Mesh(new PlaneGeometry(0.066, 0.138), new MeshBasicMaterial({ map: phoneTex(), toneMapped: false }));
    screen.position.z = 0.0065;
    phone.add(screen);
    const flash = new Mesh(new PlaneGeometry(0.014, 0.014), new MeshBasicMaterial({ color: 0xfff6d8, toneMapped: false }));
    flash.position.set(0.022, 0.058, -0.0065);
    flash.rotation.y = Math.PI;
    phone.add(flash);
    phone.position.set(0, -0.09, 0.03);
    handR.add(phone);
    let t = Math.random() * 3;
    anims.push((dt) => {
      t += dt;
      ch.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      const beat = t * Math.PI * 2 * 1.05;
      const s = Math.sin(beat);
      const c = Math.cos(beat * 0.5);
      // selfie arm: raised in front, forearm bent so the phone faces him at arm's length
      armR.rotation.set(-1.25 + s * 0.05, 0.1, -0.25 + c * 0.05);
      foreR.rotation.set(-0.75, 0, 0);
      handR.rotation.set(0.5, Math.PI, 0);
      // free arm: dance moves (wave, point, hip)
      armL.rotation.set(-0.6 - Math.max(0, s) * 1.1, 0, 0.35 + Math.max(0, -s) * 0.6);
      foreL.rotation.set(-0.6 - Math.abs(c) * 0.6, 0, 0);
      chest.rotation.set(0, s * 0.18, s * 0.08);
      hips.position.y = 0.96 + Math.abs(s) * 0.035;
      hips.rotation.y = -s * 0.1;
      head.rotation.set(-0.12, -s * 0.12, c * 0.1);
    });
    col.addCyl(x, z, 0.3, F, F + 1.8);
    const [wx, wz] = tr.p(x, z);
    npcs.push({
      // the talker loop starts at index 1: tk1 is the first line heard, then tk2, tk3
      x: wx, z: wz, voices: ['tk3', 'tk1', 'tk2'], r: 3.8, h: 1.85,
      turn: (px, pz) => {
        const [lx, lz] = tr.inv(px, pz);
        ch.setYaw(Math.atan2(lx - x, lz - z));
      },
    });
    flags.tiktoker = { x: wx, z: wz };
  };

  /**
   * Man patrolling the vestiaires aisles (east of the locker block, away from the
   * TikToker), with a cartoon baguette tucked in the back of his trousers.
   */
  const sodom = (): void => {
    const tr = cur;
    const path = [
      { x: 2.05, z: 1.25 },
      { x: 3.45, z: 1.25 },
      { x: 3.45, z: 6.65 },
      { x: 2.05, z: 6.65 },
    ];
    const nudge = (p: { x: number; z: number }) => {
      const [wx, wz] = tr.p(p.x, p.z);
      if (!worldCol.blocked(wx, wz, F)) return p;
      for (const d of [0.25, -0.25, 0.45, -0.45, 0.7, -0.7]) {
        for (const e of [0.25, -0.25, 0.45, -0.45]) {
          const [qx, qz] = tr.p(p.x + d, p.z + e);
          if (!worldCol.blocked(qx, qz, F)) return { x: p.x + d, z: p.z + e };
        }
      }
      return p;
    };
    const loop = path.map((p) => nudge({ ...p }));
    const at = { x: loop[0].x, z: loop[0].z };
    let i = 1;
    let stuck = 0;
    const SPEED = 1.45;
    const ch = createCharacter({
      simple: true, gear: false, cloth: std(0x3a4a68, 0.75, 0), skin: std(0xe0b090, 0.6, 0),
      hair: std(0x2a1a12, 0.8, 0), shoes: std(0x1a1a1a, 0.7, 0), scale: 1.0,
    });
    ch.root.position.set(at.x, F + 0.02, at.z);
    ch.setYaw(Math.atan2(loop[1].x - at.x, loop[1].z - at.z));
    ch.root.traverse((c) => { if ((c as Mesh).isMesh) (c as Mesh).castShadow = false; });
    host.add(ch.root);
    const hips = ch.root.getObjectByName('Hips') as Object3D | undefined;
    if (hips) {
      const crust = std(0xc9954a, 0.7, 0);
      const crumb = std(0xe8c878, 0.8, 0);
      const loaf = new Group();
      const body = new Mesh(new CylinderGeometry(0.038, 0.048, 0.52, 10), crust);
      const tip = new Mesh(new SphereGeometry(0.038, 8, 6), crust);
      tip.position.y = 0.26;
      const end = new Mesh(new SphereGeometry(0.048, 8, 6), crust);
      end.position.y = -0.26;
      const slash = new Mesh(new CylinderGeometry(0.04, 0.04, 0.01, 8), crumb);
      slash.rotation.z = 0.9;
      slash.position.set(0.01, 0.08, 0);
      loaf.add(body, tip, end, slash);
      // tucked in the back of the trousers, pointing up and slightly out
      loaf.position.set(0.02, -0.02, -0.13);
      loaf.rotation.set(-0.85, 0.15, 0.35);
      hips.add(loaf);
    }
    const [wx0, wz0] = tr.p(at.x, at.z);
    const npc: VisitNpc = {
      x: wx0, z: wz0, voices: ['sd1'], r: 3.6, h: 1.8,
      turn: (px, pz) => {
        const [lx, lz] = tr.inv(px, pz);
        ch.setYaw(Math.atan2(lx - at.x, lz - at.z));
      },
    };
    npcs.push(npc);
    flags.sodom = { path: loop };
    anims.push((dt, _time, px, pz) => {
      const target = loop[i];
      const dx = target.x - at.x;
      const dz = target.z - at.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.16) {
        i = (i + 1) % loop.length;
        stuck = 0;
      } else {
        const step = Math.min(dist, SPEED * dt);
        const ux = dx / dist;
        const uz = dz / dist;
        const tryGo = (x: number, z: number) => {
          const [wx, wz] = tr.p(x, z);
          return !worldCol.blocked(wx, wz, F);
        };
        let nx = at.x + ux * step;
        let nz = at.z + uz * step;
        if (!tryGo(nx, nz)) {
          let ok = false;
          for (const s of [0.28, -0.28, 0.5, -0.5, 0.75, -0.75]) {
            const sx = at.x - uz * s + ux * step * 0.4;
            const sz = at.z + ux * s + uz * step * 0.4;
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
              i = (i + 1) % loop.length;
              stuck = 0;
            }
          } else stuck = 0;
        } else stuck = 0;
        at.x = nx;
        at.z = nz;
      }
      const moving = stuck < 0.2;
      const [lx, lz] = tr.inv(px ?? at.x, pz ?? at.z);
      const near = Math.hypot(lx - at.x, lz - at.z);
      if (near < 5.5) ch.setYaw(Math.atan2(lx - at.x, lz - at.z));
      else if (dist > 0.001) ch.setYaw(Math.atan2(dx, dz));
      ch.root.position.set(at.x, F + 0.02, at.z);
      const [wx, wz] = tr.p(at.x, at.z);
      npc.x = wx;
      npc.z = wz;
      ch.update({ dt, speed: moving ? SPEED : 0, moving, grounded: true, vy: 0, running: false });
    });
  };

  /**
   * Seated man eating a flat burger (bun, lettuce, tomato, cheese, no patty) while the
   * forgotten patty waits on his plate. Hand-to-mouth loop and chewing. The burger is a
   * child of his hand bone and the plate is batched in `host`: no ghosts.
   */
  const burgerMan = (x: number, z: number, tx: number, tz: number): void => {
    const tr = cur;
    const yaw = Math.atan2(tx - x, tz - z);
    const ch = createCharacter({
      simple: true, gear: false, pose: 'sit', cloth: std(0x3d6b4f, 0.8, 0), skin: std(0xe0b090, 0.6, 0), hair: std(0x3b2a1e, 0.8, 0),
      shoes: std(0x241c18, 0.7, 0), scale: 1.0,
    });
    ch.root.position.set(x + Math.sin(yaw) * 0.05, F + 0.02, z + Math.cos(yaw) * 0.05);
    ch.setYaw(yaw);
    ch.root.traverse((c) => { if ((c as Mesh).isMesh) (c as Mesh).castShadow = false; });
    host.add(ch.root);
    const bone = (n: string) => ch.root.getObjectByName(n) as Object3D;
    const armR = bone('UpperArmR');
    const foreR = bone('LowerArmR');
    const handR = bone('HandR');
    const armL = bone('UpperArmL');
    const foreL = bone('LowerArmL');
    const head = bone('Head');
    // flat burger in his right hand: bun, lettuce, tomato, cheese, bun - no patty
    const burger = new Group();
    const layer = (color: number, r: number, h: number, y: number, rough = 0.7): void => {
      const m = new Mesh(new CylinderGeometry(r, r * 0.98, h, 16), new MeshStandardMaterial({ color, roughness: rough }));
      m.position.y = y;
      burger.add(m);
    };
    layer(0xd9a35a, 0.06, 0.016, 0);
    layer(0x5fae3a, 0.066, 0.006, 0.011);
    layer(0xd8392b, 0.055, 0.006, 0.017, 0.5);
    const cheese = new Mesh(new BoxGeometry(0.1, 0.004, 0.1), new MeshStandardMaterial({ color: 0xf6c12e, roughness: 0.5 }));
    cheese.position.y = 0.022;
    cheese.rotation.y = Math.PI / 4;
    burger.add(cheese);
    const top = new Mesh(new SphereGeometry(0.062, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new MeshStandardMaterial({ color: 0xd9a35a, roughness: 0.65 }));
    top.scale.y = 0.38;
    top.position.y = 0.026;
    burger.add(top);
    burger.rotation.x = Math.PI / 2;
    burger.position.set(0, -0.07, 0.04);
    handR.add(burger);
    // tray, plate, the forgotten patty, fries and a cup, in front of him on the table
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const px = x + fx * 0.48;
    const pz = z + fz * 0.48;
    cube(M.navy, px, F + 0.755, pz, 0.36, 0.02, 0.46);
    cylinder(M.white, px, F + 0.775, pz, 0.13, 0.015, 16);
    cylinder(liquidMat(0x5a3220), px, F + 0.79, pz + 0.03, 0.058, 0.022, 14);
    cube(liquidMat(0xf2c94c), px + 0.06, F + 0.79, pz - 0.07, 0.07, 0.03, 0.04);
    cylinder(M.white, px - 0.12, F + 0.775, pz - 0.17, 0.035, 0.09, 8);
    let t = Math.random() * 3;
    anims.push((dt) => {
      t += dt;
      ch.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false, sit: true });
      // 2.8 s loop: lift to the mouth, two bites, back down
      const k = (t % 2.8) / 2.8;
      const up = k < 0.25 ? k / 0.25 : k < 0.7 ? 1 : k < 0.9 ? 1 - (k - 0.7) / 0.2 : 0;
      const e = up * up * (3 - 2 * up);
      armR.rotation.set(-0.55 - e * 0.55, 0, -0.12 - e * 0.2);
      foreR.rotation.set(-1.0 - e * 1.15, 0, 0);
      handR.rotation.set(0.2, 0, 0);
      armL.rotation.set(-0.5, 0, 0.12);
      foreL.rotation.set(-1.1, 0, 0);
      const chew = Math.max(0, Math.sin(t * 9)) * (k > 0.3 ? 1 : 0.4);
      head.rotation.set(0.12 * e - chew * 0.06, 0, 0);
    });
    const [wx, wz] = tr.p(x, z);
    npcs.push({
      // single line, same approach-and-replay cadence as the other talkers
      x: wx, z: wz, voices: ['bg2'], r: 3.4, h: 1.35,
      // seated and busy eating: he does not swivel toward the player
      turn: () => undefined,
    });
    flags.burger = { x: wx, z: wz };
  };
  /**
   * Standing man drinking a red Coke can in front of the drinks machine, with a puzzled
   * glance at the machine between sips. The can is a child of his hand bone (host frame).
   */
  const cokeMan = (x: number, z: number, mx: number, mz: number): void => {
    const tr = cur;
    const yaw = Math.atan2(mx - x, mz - z);
    const ch = createCharacter({
      simple: true, gear: false, cloth: std(0x8a6d3b, 0.8, 0), skin: std(0x8d5524, 0.6, 0), hair: std(0x111111, 0.8, 0),
      shoes: std(0x2a2a2a, 0.7, 0), glasses: true, scale: 1.02,
    });
    ch.root.position.set(x, F + 0.02, z);
    ch.setYaw(yaw);
    ch.root.traverse((c) => { if ((c as Mesh).isMesh) (c as Mesh).castShadow = false; });
    host.add(ch.root);
    const bone = (n: string) => ch.root.getObjectByName(n) as Object3D;
    // ventre rond encore visible mais modéré (~moitié du volume précédent), même tissu que la chemise
    const hips = bone('Hips');
    if (hips) {
      const paunch = new Mesh(new SphereGeometry(0.22, 16, 12), std(0x8a6d3b, 0.8, 0));
      paunch.position.set(0, 0.06, 0.16);
      paunch.scale.set(1.19, 0.99, 1.39);
      hips.add(paunch);
    }
    const armR = bone('UpperArmR');
    const foreR = bone('LowerArmR');
    const handR = bone('HandR');
    const armL = bone('UpperArmL');
    const head = bone('Head');
    const can = new Group();
    const red = new MeshStandardMaterial({ color: 0xd2161e, roughness: 0.3, metalness: 0.55 });
    const alu = new MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.25, metalness: 0.85 });
    const shell = new Mesh(new CylinderGeometry(0.033, 0.033, 0.115, 14), red);
    can.add(shell);
    for (const y of [0.0625, -0.0625]) {
      const lid = new Mesh(new CylinderGeometry(0.03, 0.031, 0.01, 14), alu);
      lid.position.y = y;
      can.add(lid);
    }
    const wave = new Mesh(new CylinderGeometry(0.0335, 0.0335, 0.012, 14, 1, true), new MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
    wave.position.y = 0.01;
    wave.rotation.z = 0.25;
    can.add(wave);
    can.position.set(0, -0.08, 0.035);
    handR.add(can);
    let t = Math.random() * 4;
    anims.push((dt) => {
      t += dt;
      ch.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      // 4 s loop: sip (can to the mouth, head back), lower it, puzzled look at the machine
      const k = (t % 4) / 4;
      const up = k < 0.15 ? k / 0.15 : k < 0.45 ? 1 : k < 0.58 ? 1 - (k - 0.45) / 0.13 : 0;
      const e = up * up * (3 - 2 * up);
      armR.rotation.set(-0.45 - e * 0.75, 0, -0.1 - e * 0.25);
      foreR.rotation.set(-0.9 - e * 1.25, 0, 0);
      handR.rotation.set(e * 0.6, 0, 0);
      armL.rotation.set(0, 0, 0.12);
      const puzzled = k > 0.62 && k < 0.95 ? Math.sin(((k - 0.62) / 0.33) * Math.PI) : 0;
      head.rotation.set(-e * 0.35 + puzzled * 0.08, puzzled * 0.35, puzzled * 0.22);
    });
    col.addCyl(x, z, 0.34, F, F + 1.8);
    const [wx, wz] = tr.p(x, z);
    npcs.push({
      x: wx, z: wz, voices: ['ck1'], r: 2.6, h: 1.85,
      turn: () => undefined,
    });
    flags.coke = { x: wx, z: wz };
  };
  const tree = (x: number, z: number): void => {
    const t = createXmasTree(2.9);
    t.object.position.set(x, F, z);
    host.add(t.object);
    col.addCyl(x, z, 0.38, F, F + 2.0);
    anims.push((_dt, time) => t.update(time));
  };

  const block = (x: number, z: number, w: number, d: number, h: number, y0 = F): void => {
    col.addBox(x - w / 2, x + w / 2, y0, y0 + h, z - d / 2, z + d / 2);
  };
  /** Box resting on the floor (bottom at y0). */
  const cube = (mat: MeshStandardMaterial | MeshBasicMaterial, x: number, y0: number, z: number, w: number, h: number, d: number): void => {
    b.box(mat as MeshStandardMaterial, x, y0 + h / 2, z, w, h, d, 'both');
  };
  const cylinder = (mat: MeshStandardMaterial, x: number, y0: number, z: number, r: number, h: number, seg = 10): void => {
    b.cyl(mat, x, y0 + h / 2, z, r, h, seg, 'none');
  };
  const addMesh = (mesh: Object3D, castShadow = false): void => {
    // Must be parented to `host` (the rotated building), not the untransformed root.
    // Otherwise posters, glass sashes, vending faces, etc. appear in design
    // coordinates in the yard east of the LEC — the « fantômes » on iPhone.
    host.add(mesh);
    mesh.traverse((o) => {
      if (o instanceof Mesh) o.castShadow = castShadow;
    });
  };
  const plane = (tex: Texture, x: number, y: number, z: number, w: number, h: number, yaw: number, glow = 0.35): Mesh => {
    const m = new MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: new Color(0xffffff), emissiveMap: tex, emissiveIntensity: glow, side: DoubleSide });
    const mesh = new Mesh(new PlaneGeometry(w, h), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    addMesh(mesh);
    return mesh;
  };
  const addInteract = (it: Interact, r = 1.25): void => {
    interacts.push({ it, r, tr: cur });
  };


  // ------------------------------------------------------------- shell
  function shell(r: VisitRoom): void {
    const ext = EXTERIOR[r.id];
    const x0 = r.minX;
    const x1 = r.maxX;
    const z0 = r.minZ;
    const z1 = r.maxZ;
    const doorL = r.cx - DOOR_W / 2;
    const doorR = r.cx + DOOR_W / 2;
    // floor + apron
    b.box(DEFAULT_FLOORS[r.id], r.cx, F / 2, (z0 + z1) / 2, W - 2 * T, F, D - 2 * T, 'receive');
    col.addFloor(x0 + T, x1 - T, z0 + T, z1 - T, F);
    b.box(M.concrete, r.cx, 0.02, z0 - 2.4, W - 1, 0.04, 4.8, 'receive');
    b.box(M.yellow, doorL - 0.05, 0.05, z0 - 1.6, 0.1, 0.02, 3.2, 'none');
    b.box(M.yellow, doorR + 0.05, 0.05, z0 - 1.6, 0.1, 0.02, 3.2, 'none');
    // outer walls (north wall has the door opening)
    const wall = (minX: number, maxX: number, minZ: number, maxZ: number, y0 = 0, y1 = H): void => {
      b.box(ext, (minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2, maxX - minX, y1 - y0, maxZ - minZ, 'both');
      col.addBox(minX, maxX, y0, y1, minZ, maxZ);
    };
    wall(x0, doorL, z0, z0 + T);
    wall(doorR, x1, z0, z0 + T);
    wall(doorL, doorR, z0, z0 + T, DOOR_H, H);
    wall(x0, x1, z1 - T, z1);
    wall(x0, x0 + T, z0 + T, z1 - T);
    wall(x1 - T, x1, z0 + T, z1 - T);
    // coloured band outside
    b.box(M.navy, r.cx, H - 0.2, z0 - 0.02, W, 0.32, 0.05, 'none');
    b.box(M.yellow, r.cx, H - 0.4, z0 - 0.02, W, 0.07, 0.05, 'none');
    // interior lining: tiled wainscot below, paint above
    const wains = WAINSCOT[r.id];
    const lining = (cx: number, cz: number, w: number, d: number): void => {
      b.box(wains, cx, 0.65, cz, w, 1.1, d, 'receive');
      b.box(M.wall, cx, (1.2 + H) / 2, cz, w, H - 1.2, d, 'receive');
      b.box(M.yellow, cx, 1.22, cz, w, 0.04, d + 0.01, 'none');
    };
    const iz0 = z0 + T + 0.015;
    const iz1 = z1 - T - 0.015;
    const ix0 = x0 + T + 0.015;
    const ix1 = x1 - T - 0.015;
    lining(r.cx, iz1, W - 2 * T, 0.03);
    lining(ix0, (z0 + z1) / 2, 0.03, D - 2 * T);
    lining(ix1, (z0 + z1) / 2, 0.03, D - 2 * T);
    lining((x0 + doorL) / 2 + T / 2, iz0, doorL - x0 - T, 0.03);
    lining((x1 + doorR) / 2 - T / 2, iz0, x1 - doorR - T, 0.03);
    // ceiling, light panels and roof
    b.box(M.ceiling, r.cx, H - 0.04, (z0 + z1) / 2, W - 2 * T, 0.08, D - 2 * T, 'receive');
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        b.box(M.panel, r.cx - 5.4 + i * 3.6, H - 0.095, z0 + 2.4 + j * 3.6, 1.8, 0.03, 0.7, 'none');
      }
    }
    b.box(M.roof, r.cx, H + 0.15, (z0 + z1) / 2, W + 0.7, 0.3, D + 0.7, 'both');
    col.addBox(x0 - 0.35, x1 + 0.35, H, H + 0.3, z0 - 0.35, z1 + 0.35);
    b.box(M.navy, r.cx, H + 0.4, z0 - 0.33, W + 0.7, 0.2, 0.06, 'none');
    // door frame, canopy and posts
    b.box(M.alu, doorL - 0.05, DOOR_H / 2, z0 + 0.05, 0.1, DOOR_H, 0.2, 'none');
    b.box(M.alu, doorR + 0.05, DOOR_H / 2, z0 + 0.05, 0.1, DOOR_H, 0.2, 'none');
    b.box(M.alu, r.cx, DOOR_H + 0.05, z0 + 0.05, DOOR_W + 0.2, 0.1, 0.2, 'none');
    b.box(M.navy, r.cx, DOOR_H + 0.4, z0 - 1.1, DOOR_W + 2.2, 0.14, 2.2, 'both');
    b.box(M.yellow, r.cx, DOOR_H + 0.4, z0 - 2.2, DOOR_W + 2.2, 0.16, 0.05, 'none');
    for (const sx of [-1, 1]) {
      const px = r.cx + sx * (DOOR_W / 2 + 0.95);
      b.cyl(M.alu, px, 1.5, z0 - 2.05, 0.07, 3, 8, 'none');
      col.addCyl(px, z0 - 2.05, 0.1, 0, 3);
    }
    // windows (glass with frame) on both sides of the door and on the flanks
    const win = (cx: number, cz: number, alongX: boolean, w: number): void => {
      const gw = alongX ? w : 0.34;
      const gd = alongX ? 0.34 : w;
      b.box(M.alu, cx, 1.65, cz, gw + (alongX ? 0.16 : 0), 1.35 + 0.16, gd + (alongX ? 0 : 0.16), 'none');
      b.box(M.glass, cx, 1.65, cz, gw, 1.35, gd, 'none');
    };
    for (const sx of [-1, 1]) win(r.cx + sx * 5.2, z0 + T / 2, true, 2.6);
    win(x0 + T / 2, z0 + 4, false, 2.4);
    win(x0 + T / 2, z1 - 4, false, 2.4);
    win(x1 - T / 2, z0 + 4, false, 2.4);
    win(x1 - T / 2, z1 - 4, false, 2.4);
    // sign on the roof, readable from the car park, and a smaller one over the door
    const subs: Record<VisitId, string> = { labo: 'Laboratoire d’analyses', vestiaires: 'Vestiaires & douches', cantine: 'Restauration du personnel' };
    const big = new Mesh(new PlaneGeometry(6.4, 1.6), new MeshBasicMaterial({ map: signTex(r.title, subs[r.id], '#001489', '#ffffff') }));
    big.position.set(r.cx, H + 1.45, z0 - 0.37);
    big.rotation.y = Math.PI;
    host.add(big);
    b.box(M.navy, r.cx, H + 1.45, z0 - 0.28, 6.6, 1.8, 0.1, 'none');
    for (const sx of [-1, 1]) b.box(M.alu, r.cx + sx * 2.9, H + 0.6, z0 - 0.3, 0.12, 1.2, 0.12, 'none');
    const small = new Mesh(new PlaneGeometry(2.2, 0.55), new MeshBasicMaterial({ map: signTex(r.title, '', '#001489', '#ffffff') }));
    small.position.set(r.cx, DOOR_H - 0.0, z0 - 2.24);
    small.rotation.y = Math.PI;
    host.add(small);
    // inside sign hanging from the ceiling near the door
    const inside = new Mesh(new PlaneGeometry(2.4, 0.6), new MeshBasicMaterial({ map: signTex(r.title, '', '#001489', '#ffffff'), side: DoubleSide }));
    inside.position.set(r.cx + 3.6, H - 0.55, z0 + 1.2);
    host.add(inside);
    for (const sx of [-1, 1]) b.box(M.alu, r.cx + 3.6 + sx * 1.1, H - 0.28, z0 + 1.2, 0.02, 0.5, 0.02, 'none');
    // sliding glass doors
    const leafGeo = new BoxGeometry(DOOR_W / 2 + 0.04, DOOR_H - 0.12, 0.05);
    const frameMat = M.alu;
    const makeLeaf = (sx: number): Object3D => {
      const g = new Group();
      const glass = new Mesh(leafGeo, M.glass);
      g.add(glass);
      const bar = new Mesh(new BoxGeometry(0.06, DOOR_H - 0.12, 0.07), frameMat);
      bar.position.x = -sx * (DOOR_W / 4 - 0.02);
      g.add(bar);
      const rail = new Mesh(new BoxGeometry(DOOR_W / 2 + 0.04, 0.08, 0.07), frameMat);
      rail.position.y = -(DOOR_H - 0.12) / 2 + 0.04;
      g.add(rail);
      const handle = new Mesh(new BoxGeometry(0.03, 0.7, 0.05), M.steel);
      handle.position.set(-sx * (DOOR_W / 4 - 0.12), 0, 0.06);
      g.add(handle);
      g.position.set(r.cx + sx * (DOOR_W / 4), DOOR_H / 2 + 0.02, z0 - 0.06);
      host.add(g);
      return g;
    };
    doors.push({ room: r, tr: cur, left: makeLeaf(-1), right: makeLeaf(1), open: 0 });
  }

  // ------------------------------------------------------------- shared props
  const tube = (x: number, y0: number, z: number, c: number): void => {
    b.cyl(M.glass, x, y0 + 0.07, z, 0.011, 0.14, 6, 'none');
    b.cyl(liquidMat(c), x, y0 + 0.04, z, 0.008, 0.07, 6, 'none');
  };
  const rack = (x: number, y0: number, z: number): void => {
    cube(M.wood, x, y0, z, 0.52, 0.025, 0.1);
    for (let i = 0; i < 8; i++) tube(x - 0.22 + i * 0.063, y0 + 0.025, z, COLORS[i % COLORS.length]);
  };
  const beaker = (x: number, y0: number, z: number, c: number, r = 0.05): void => {
    b.cyl(M.glass, x, y0 + 0.055, z, r, 0.11, 10, 'none');
    b.cyl(liquidMat(c), x, y0 + 0.03, z, r * 0.88, 0.06, 10, 'none');
  };
  const flaskStatic = (x: number, y0: number, z: number, c: number): void => {
    b.cyl(M.glass, x, y0 + 0.035, z, 0.07, 0.07, 10, 'none');
    b.cyl(M.glass, x, y0 + 0.11, z, 0.03, 0.09, 8, 'none');
    b.cyl(liquidMat(c), x, y0 + 0.025, z, 0.062, 0.05, 10, 'none');
  };
  const stool = (x: number, z: number): void => {
    b.cyl(M.dark, x, F + 0.58, z, 0.18, 0.05, 12, 'none');
    b.cyl(M.alu, x, F + 0.3, z, 0.025, 0.56, 6, 'none');
    b.cyl(M.dark, x, F + 0.02, z, 0.17, 0.03, 12, 'none');
    col.addCyl(x, z, 0.2, F, F + 0.62);
  };
  const bottle = (x: number, y0: number, z: number, c: number): void => {
    b.cyl(liquidMat(c), x, y0 + 0.09, z, 0.035, 0.18, 8, 'none');
    b.cyl(M.dark, x, y0 + 0.2, z, 0.014, 0.05, 6, 'none');
  };

  // ------------------------------------------------------------- LABO
  function labo(r: VisitRoom): void {
    const sfx = sfxFor(cur);
    const X = (lx: number) => r.cx + lx;
    const Z = (lz: number) => r.minZ + lz;
    const TOP = F + 0.9;
    tree(X(-6.15), Z(1.05));
    const coat = std(0xf6f7f5, 0.75, 0, 0.12);
    person(X(-4.6), Z(2.55), 0, { cloth: coat, hair: 0x3b2a1e, skin: 0, pose: 'pipette', glasses: true, voices: ['w1', 'w2'] });
    person(X(3.2), Z(2.55), 0, { cloth: coat, hair: 0x7a5a2e, skin: 1, pose: 'tube', glasses: true, voices: ['w2', 'w1'] });
    person(X(5.85), Z(9.4), Math.PI / 2, { cloth: coat, hair: 0x20201e, skin: 2, pose: 'write', glasses: true, voices: ['w1'] });
    // two rows of two islands
    const stationAt: Record<string, { x: number; z: number }> = {};
    for (const sx of [-1, 1]) {
      for (const [row, lz] of [[0, 3.9], [1, 7.2]] as Array<[number, number]>) {
        const x = X(sx * 3.6);
        const z = Z(lz);
        cube(M.white, x, F, z, 3.3, 0.85, 1.1);
        for (let k = -1; k <= 1; k++) cube(M.steel, x + k * 1.05, F + 0.35, z + 0.56, 0.02, 0.12, 0.02);
        cube(M.epoxy, x, F + 0.85, z, 3.4, 0.05, 1.25);
        block(x, z, 3.4, 1.25, 0.9);
        cube(M.steel, x, TOP + 0.01, z - 0.1, 0.05, 0.28, 0.05);
        cube(M.steel, x, TOP + 0.3, z - 0.1, 3.1, 0.03, 0.36);
        for (let k = 0; k < 6; k++) bottle(x - 1.25 + k * 0.5, TOP + 0.33, z - 0.1, COLORS[(k + row) % COLORS.length]);
        rack(x - 1.0, TOP, z + 0.3);
        rack(x + 1.15, TOP, z + 0.3);
        beaker(x + 0.2, TOP, z + 0.38, COLORS[(row + 2) % 6]);
        beaker(x + 0.4, TOP, z + 0.36, COLORS[(row + 4) % 6], 0.04);
        flaskStatic(x - 0.4, TOP, z + 0.36, COLORS[(row + 1) % 6]);
        cube(M.white, x + 0.7, TOP, z + 0.35, 0.3, 0.08, 0.2); // balance
        cube(M.dark, x + 0.7, TOP + 0.08, z + 0.35, 0.18, 0.015, 0.12);
        for (const k of [-1.1, 0, 1.1]) stool(x + k, z + 1.05);
      }
    }
    // titration station on the north-west island
    {
      const x = X(-3.6 + 0.9);
      const z = Z(3.9);
      cube(M.steel, x, TOP, z + 0.1, 0.2, 0.02, 0.15);
      cylinder(M.steel, x - 0.07, TOP, z + 0.1, 0.008, 0.72, 6);
      b.cyl(M.glass, x, TOP + 0.52, z + 0.1, 0.012, 0.42, 8, 'none');
      b.box(M.yellow, x, TOP + 0.3, z + 0.1, 0.03, 0.03, 0.05, 'none');
      b.box(M.steel, x - 0.035, TOP + 0.62, z + 0.1, 0.07, 0.015, 0.015, 'none');
      stationAt.titrage = { x, z: z + 1.0 };
      const flaskGroup = new Group();
      flaskGroup.position.set(x, TOP, z + 0.1);
      const body = new Mesh(new CylinderGeometry(0.03, 0.075, 0.12, 12), M.glass);
      body.position.y = 0.06;
      const neck = new Mesh(new CylinderGeometry(0.03, 0.03, 0.08, 10), M.glass);
      neck.position.y = 0.16;
      const liq = new MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.15, emissive: new Color(0xf2f0ea), emissiveIntensity: 0.25, transparent: true, opacity: 0.85 });
      const liqMesh = new Mesh(new CylinderGeometry(0.045, 0.07, 0.06, 12), liq);
      liqMesh.position.y = 0.04;
      flaskGroup.add(body, neck, liqMesh);
      addMesh(flaskGroup);
      const from = new Color(0xf2f0ea);
      const to = new Color(0xe83c8b);
      let target = 0;
      let mix = 0;
      let drop = 0;
      const dropMesh = new Mesh(new CylinderGeometry(0.008, 0.008, 0.02, 6), liqMesh.material);
      dropMesh.visible = false;
      flaskGroup.add(dropMesh);
      anims.push((dt) => {
        mix += (target - mix) * Math.min(1, dt * 1.4);
        liq.color.copy(from).lerp(to, mix);
        liq.emissive.copy(liq.color);
        if (target === 1 && mix < 0.93) {
          drop = (drop + dt * 2.2) % 1;
          dropMesh.visible = true;
          dropMesh.position.set(-0.035 * 0.0, 0.45 - drop * 0.3, 0);
        } else dropMesh.visible = false;
      });
      addInteract({
        id: 'titrage',
        get label() { return target === 1 ? 'Vider le flacon' : 'Titrer (burette)'; },
        x: x, z: z + 1.0,
        run() {
          target = target === 1 ? 0 : 1;
          sfx('water', { x, z });
          ctx.toast(target === 1 ? 'Titrage : virage au rose ! Équivalence atteinte.' : 'Flacon vidé et rincé.');
        },
      }, 1.5);
    }
    // magnetic stirrer on the north-east island
    {
      const x = X(3.6 - 0.9);
      const z = Z(3.9);
      cube(M.white, x, TOP, z + 0.12, 0.22, 0.05, 0.22);
      const led = new Mesh(new BoxGeometry(0.02, 0.01, 0.01), new MeshBasicMaterial({ color: 0x552222 }));
      led.position.set(x + 0.08, TOP + 0.051, z + 0.24);
      host.add(led);
      const cup = new Group();
      cup.position.set(x, TOP + 0.05, z + 0.12);
      const glass = new Mesh(new CylinderGeometry(0.075, 0.075, 0.16, 14), M.glass);
      glass.position.y = 0.08;
      const lq = new Mesh(new CylinderGeometry(0.068, 0.068, 0.11, 14), liquidMat(0x49c2ff));
      lq.position.y = 0.06;
      const bar = new Mesh(new BoxGeometry(0.07, 0.014, 0.014), M.white);
      bar.position.y = 0.02;
      cup.add(lq, glass, bar);
      addMesh(cup);
      let on = false;
      let spin = 0;
      anims.push((dt) => {
        if (on) {
          spin += dt * 18;
          bar.rotation.y = spin;
          lq.scale.y = 1 + Math.sin(spin * 0.7) * 0.03;
          (led.material as MeshBasicMaterial).color.setHex(0x44ff88);
        } else (led.material as MeshBasicMaterial).color.setHex(0x552222);
      });
      addInteract({
        id: 'agitateur',
        get label() { return on ? 'Arrêter l’agitateur' : 'Agitateur magnétique'; },
        x, z: z + 1.0,
        run() {
          on = !on;
          sfx('clunk', { x, z });
          ctx.toast(on ? 'Agitateur en marche : le barreau aimanté tourne.' : 'Agitateur arrêté.');
        },
      }, 1.5);
    }
    // west wall: tall glass cabinets full of reagents
    for (let i = 0; i < 4; i++) {
      const z = Z(2.6 + i * 2.0);
      const x = X(-7.2 + 0.3);
      cube(M.white, x, F, z, 0.5, 2.2, 1.9);
      block(x, z, 0.5, 1.9, 2.2);
      cube(M.glass, x + 0.27, F + 0.2, z, 0.03, 1.8, 1.7);
      for (let s = 0; s < 4; s++) {
        cube(M.steel, x + 0.1, F + 0.5 + s * 0.46, z, 0.35, 0.015, 1.7);
        for (let k = 0; k < 6; k++) bottle(x + 0.1, F + 0.515 + s * 0.46, z - 0.7 + k * 0.28, COLORS[(i + s + k) % COLORS.length]);
      }
    }
    // east wall bench: centrifuge, microscope, notes
    {
      const x = X(6.8);
      cube(M.white, x, F, Z(6.0), 0.8, 0.85, 7.0);
      cube(M.epoxy, x, F + 0.85, Z(6.0), 0.85, 0.05, 7.1);
      block(x, Z(6.0), 0.85, 7.1, 0.9);
      // microscope
      cube(M.dark, x, TOP, Z(8.8), 0.16, 0.03, 0.2);
      cube(M.white, x + 0.04, TOP + 0.03, Z(8.8), 0.05, 0.3, 0.06);
      cube(M.dark, x - 0.02, TOP + 0.28, Z(8.8), 0.05, 0.05, 0.16);
      beaker(x - 0.1, TOP, Z(7.8), 0xf0c14a);
      rack(x - 0.1, TOP, Z(9.6));
      // centrifuge (rotor spins)
      const cz = Z(4.0);
      cube(M.white, x, TOP, cz, 0.55, 0.26, 0.55);
      cube(M.dark, x, TOP + 0.26, cz, 0.44, 0.02, 0.44);
      const rotor = new Group();
      rotor.position.set(x, TOP + 0.285, cz);
      const disc = new Mesh(new CylinderGeometry(0.17, 0.17, 0.03, 16), M.steel);
      rotor.add(disc);
      for (let i = 0; i < 6; i++) {
        const t = new Mesh(new CylinderGeometry(0.012, 0.012, 0.07, 6), M.red);
        const a = (i / 6) * Math.PI * 2;
        t.position.set(Math.cos(a) * 0.12, 0.035, Math.sin(a) * 0.12);
        rotor.add(t);
      }
      addMesh(rotor);
      const lid = new Mesh(new CylinderGeometry(0.2, 0.2, 0.07, 16), new MeshStandardMaterial({ color: 0xcfd8de, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false }));
      lid.position.set(x, TOP + 0.33, cz);
      addMesh(lid);
      let run = 0;
      let speed = 0;
      anims.push((dt) => {
        run = Math.max(0, run - dt);
        const goal = run > 0 ? (run > 0.8 ? 1 : run / 0.8) : 0;
        speed += (goal - speed) * Math.min(1, dt * 3);
        rotor.rotation.y += speed * dt * 55;
      });
      addInteract({
        id: 'centrifugeuse',
        get label() { return run > 0 ? 'Centrifugeuse en marche…' : 'Centrifugeuse'; },
        x: X(5.85), z: cz,
        run() {
          if (run > 0) return;
          run = 4;
          sfx('whirr', { x, z: cz });
          ctx.toast('Centrifugation : 4 000 tr/min pendant 4 secondes.');
        },
      }, 1.4);
      // wall posters
      plane(periodicTex(), r.maxX - T - 0.03, 2.3, Z(8.7), 2.2, 1.3, -Math.PI / 2);
      plane(posterTex('LUNETTES', ['Port obligatoire', 'dans tout le labo', 'Blouse fermée'], '#e36f14'), r.maxX - T - 0.03, 2.2, Z(2.0), 0.9, 1.3, -Math.PI / 2);
    }
    // back wall: two fume hoods, fridge, sink bench, eyewash
    for (let i = 0; i < 2; i++) {
      const x = X(-5.3 + i * 2.5);
      const z = Z(11.35 - 0.3);
      cube(M.white, x, F, z, 2.0, 0.9, 0.9);
      block(x, z, 2.0, 0.9, 2.4);
      cube(M.epoxy, x, F + 0.9, z, 2.05, 0.04, 0.95);
      cube(M.white, x - 0.99, F + 0.94, z, 0.05, 1.6, 0.9);
      cube(M.white, x + 0.99, F + 0.94, z, 0.05, 1.6, 0.9);
      cube(M.white, x, F + 0.94, z + 0.42, 2.0, 1.6, 0.05);
      cube(M.white, x, F + 2.4, z - 0.02, 2.05, 0.2, 0.95);
      cylinder(M.alu, x, F + 2.6, z + 0.2, 0.16, H - F - 2.65, 10);
      cube(M.green, x, F + 2.4, z - 0.5, 0.5, 0.06, 0.02);
      // glowing inside
      cube(new MeshBasicMaterial({ color: 0xf6fbff }), x, F + 2.33, z - 0.02, 1.6, 0.03, 0.5);
      flaskStatic(x - 0.4, F + 0.94, z, i === 0 ? 0xc9a0ff : 0x3ecf8e);
      beaker(x + 0.3, F + 0.94, z, i === 0 ? 0xf0c14a : 0xe25b4a);
      const sash = new Mesh(new BoxGeometry(1.9, 1.05, 0.03), new MeshStandardMaterial({ color: 0xbfe0f2, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false, emissive: new Color(0x9ac8e8), emissiveIntensity: 0.1 }));
      const closedY = F + 0.94 + 0.55 + 0.55;
      sash.position.set(x, closedY - 0.5, z - 0.5);
      addMesh(sash);
      let open = false;
      let k = 0;
      const fan = new Mesh(new BoxGeometry(0.02, 0.02, 0.02), M.green);
      fan.position.set(x - 0.7, F + 2.4, z - 0.5);
      host.add(fan);
      anims.push((dt) => {
        k += ((open ? 1 : 0) - k) * Math.min(1, dt * 4);
        sash.position.y = closedY - 0.5 + k * 0.55;
        fan.rotation.x += dt * (open ? 0 : 6);
      });
      addInteract({
        id: `hotte${i + 1}`,
        get label() { return open ? 'Abaisser la vitre de la hotte' : 'Relever la vitre de la hotte'; },
        x, z: z - 1.35,
        run() {
          open = !open;
          sfx('clunk', { x, z });
          ctx.toast(open ? 'Hotte : vitre relevée, l’aspiration est réduite.' : 'Hotte : vitre abaissée, aspiration pleine.');
        },
      }, 1.4);
    }
    cube(M.white, X(-0.4), F, Z(11.3), 0.8, 1.9, 0.7);
    block(X(-0.4), Z(11.3), 0.8, 0.7, 1.9);
    cube(M.steel, X(-0.12), F + 0.9, Z(10.93), 0.03, 0.5, 0.03);
    cube(M.white, X(2.4), F, Z(11.4), 3.6, 0.88, 0.7);
    cube(M.epoxy, X(2.4), F + 0.88, Z(11.4), 3.65, 0.04, 0.75);
    block(X(2.4), Z(11.4), 3.65, 0.75, 0.92);
    cube(M.steel, X(1.8), F + 0.9, Z(11.4), 0.6, 0.02, 0.4);
    cube(M.steel, X(1.8), F + 0.92, Z(11.58), 0.03, 0.3, 0.03);
    cube(M.steel, X(1.8), F + 1.2, Z(11.46), 0.03, 0.03, 0.2);
    cube(M.green, X(5.4), F, Z(11.55), 0.6, 1.1, 0.25);
    cube(M.white, X(5.4), F + 1.1, Z(11.55), 0.62, 0.05, 0.27);
    cube(M.yellow, X(6.5), F, Z(11.55), 0.1, 2.2, 0.1);
    cube(M.yellow, X(6.5), F + 2.2, Z(11.3), 0.1, 0.1, 0.5);
    plane(posterTex('SÉCURITÉ', ['Douche de sécurité', 'Rince-œil', 'Extincteur'], '#2fa56a'), X(5.9), 2.05, r.maxZ - T - 0.03, 0.9, 1.3, Math.PI);
    void stationAt;
  }

  // ------------------------------------------------------------- VESTIAIRES
  function vestiaires(r: VisitRoom): void {
    const sfx = sfxFor(cur);
    const X = (lx: number) => r.cx + lx;
    const Z = (lz: number) => r.minZ + lz;
    type Locker = { x: number; z: number; face: number; n: number; open: number; target: number };
    const lockers: Locker[] = [];
    const LW = 0.5;
    const addRow = (x: number, z0: number, count: number, face: number, depth = 0.5): void => {
      for (let i = 0; i < count; i++) {
        const z = z0 + i * LW + LW / 2;
        const n = lockers.length + 1;
        lockers.push({ x: x + face * (depth / 2), z, face, n, open: 0, target: 0 });
        // body: back, sides, top, bottom, shelf
        const bx = x;
        cube(M.alu, bx - face * (depth / 2 - 0.01), F, z, 0.02, 1.9, LW);
        cube(M.alu, bx, F, z - LW / 2 + 0.01, depth, 1.9, 0.02);
        cube(M.alu, bx, F, z + LW / 2 - 0.01, depth, 1.9, 0.02);
        cube(M.alu, bx, F + 1.9, z, depth, 0.02, LW);
        cube(M.alu, bx, F + 0.12, z, depth, 0.02, LW);
        cube(M.alu, bx, F + 1.45, z, depth, 0.02, LW);
        // contents: a jacket on a hook, a helmet on the shelf, boots below
        const c = COLORS[(i + n) % COLORS.length];
        if (n % 3 !== 0) cube(liquidMat(0x1f4fbe), bx - face * 0.08, F + 0.55, z, 0.18, 0.8, 0.34);
        if (n % 2 === 0) b.cyl(M.white, bx, F + 1.52, z, 0.11, 0.06, 10, 'none');
        cube(M.black, bx, F + 0.14, z - 0.1, 0.18, 0.12, 0.12);
        cube(M.black, bx, F + 0.14, z + 0.1, 0.18, 0.12, 0.12);
        if (n % 4 === 0) cube(liquidMat(c), bx, F + 0.9, z, 0.2, 0.3, 0.3);
        // number plate
        cube(M.steel, bx + face * (depth / 2 + 0.035), F + 1.62, z, 0.005, 0.07, 0.14);
      }
      block(x, z0 + (count * LW) / 2, depth, count * LW, 1.95);
    };
    const bench = (x: number, z0: number, z1: number): void => {
      const len = z1 - z0;
      const cz = (z0 + z1) / 2;
      cube(M.wood, x, F + 0.42, cz, 0.42, 0.05, len);
      for (const e of [z0 + 0.2, z1 - 0.2]) {
        cube(M.alu, x, F, e, 0.36, 0.42, 0.05);
      }
      block(x, cz, 0.42, len, 0.46);
    };
    // west wall: 12 lockers facing east, bench in front
    addRow(X(-7.2 + 0.25), Z(1.8), 12, 1);
    bench(X(-6.45 + 0.25), Z(2.0), Z(7.6));
    // east wall, north part: 6 lockers facing west
    addRow(X(7.2 - 0.25), Z(1.8), 6, -1);
    bench(X(6.45 - 0.25), Z(2.0), Z(4.6));
    // central double block (back to back), benches both sides
    addRow(X(-2.0), Z(2.4), 8, -1, 0.5);
    addRow(X(-1.5), Z(2.4), 8, 1, 0.5);
    bench(X(-2.85), Z(2.6), Z(6.2));
    bench(X(-0.65), Z(2.6), Z(6.2));
    // north: coat rack near the door
    // locker doors: one instanced mesh, per-locker hinge angle
    const doorGeo = new BoxGeometry(0.03, 1.84, LW - 0.012);
    doorGeo.translate(0, 0.92, (LW - 0.012) / 2);
    const doorTex = lockerDoorTex();
    const doorMat = new MeshStandardMaterial({ map: doorTex, roughness: 0.45, metalness: 0.35, emissive: new Color(0xffffff), emissiveMap: doorTex, emissiveIntensity: 0.18 });
    const doorMesh = new InstancedMesh(doorGeo, doorMat, lockers.length);
    doorMesh.frustumCulled = false;
    const mtx = new Matrix4();
    const rot = new Matrix4();
    const place = (l: Locker): void => {
      const hingeZ = l.z - (LW - 0.012) / 2;
      const hingeX = l.x + l.face * (0.25 + 0.015);
      rot.makeRotationY(l.face * l.open * 1.9);
      mtx.makeTranslation(hingeX, F + 0.04, hingeZ).multiply(rot);
      doorMesh.setMatrixAt(lockers.indexOf(l), mtx);
    };
    lockers.forEach(place);
    doorMesh.instanceMatrix.needsUpdate = true;
    host.add(doorMesh);
    anims.push((dt) => {
      let dirty = false;
      for (const l of lockers) {
        if (Math.abs(l.open - l.target) > 0.002) {
          l.open += (l.target - l.open) * Math.min(1, dt * 7);
          place(l);
          dirty = true;
        }
      }
      if (dirty) doorMesh.instanceMatrix.needsUpdate = true;
    });
    flags.lockers = () => lockers.map((l) => l.target);
    // south wall: sinks and a long mirror
    for (let i = 0; i < 4; i++) {
      const x = X(0.8 + i * 1.3);
      const z = Z(11.35);
      cube(M.white, x, F, z, 1.1, 0.82, 0.55);
      cube(M.white, x, F + 0.82, z, 1.15, 0.06, 0.6);
      cube(M.dark, x, F + 0.89, z - 0.03, 0.55, 0.01, 0.38);
      cube(M.steel, x, F + 0.9, z + 0.2, 0.03, 0.2, 0.03);
      cube(M.steel, x, F + 1.08, z + 0.12, 0.03, 0.03, 0.2);
      block(x, z, 1.15, 0.6, 0.9);
    }
    const mirror = new Mesh(new PlaneGeometry(5.2, 1.3), new MeshStandardMaterial({ map: mirrorTex(), metalness: 0.9, roughness: 0.08, emissive: new Color(0xaac4d0), emissiveIntensity: 0.22 }));
    mirror.position.set(X(2.35), 1.95, r.maxZ - T - 0.04);
    mirror.rotation.y = Math.PI;
    addMesh(mirror);
    cube(M.alu, X(2.35), 1.28, r.maxZ - T - 0.025, 5.3, 0.04, 0.04);
    cube(M.alu, X(2.35), 2.62, r.maxZ - T - 0.025, 5.3, 0.04, 0.04);
    addInteract({
      id: 'miroir', label: 'Se regarder dans le miroir', x: X(2.35), z: Z(10.3),
      run() {
        sfx('pop', { x: X(2.35), z: Z(11.3) });
        ctx.toast('Dans le miroir : un homme en bleu de travail, casque blanc, l’air sûr de lui.');
      },
    }, 1.8);
    // hand dryer
    cube(M.white, X(-1.0), F + 1.2, Z(11.6), 0.3, 0.35, 0.2);
    tiktoker(X(-4.5), Z(9.3), Math.PI * 0.8);
    sodom();
    // posters
    plane(posterTex('EPI', ['Casque', 'Lunettes', 'Chaussures', 'de sécurité'], '#001489'), X(-5.2), 2.05, r.maxZ - T - 0.03, 0.9, 1.3, Math.PI);
    plane(posterTex('DOUCHES', ['Eau chaude', '5 min maximum', 'Merci de laisser', 'propre'], '#2f78b8'), X(7.2 - T - 0.04), 2.2, Z(5.3) + 0, 0.9, 1.3, -Math.PI / 2);
    // showers on the east wall, south part
    const tex = canvasTex(32, 128, (c, w, h) => {
      c.fillStyle = 'rgba(0,0,0,0)';
      c.clearRect(0, 0, w, h);
      c.fillStyle = 'rgba(210,235,255,0.9)';
      for (let i = 0; i < 6; i++) c.fillRect(2 + i * 5, (i * 37) % h, 2, 38);
    }, true);
    for (let i = 0; i < 3; i++) {
      const z = Z(6.55 + i * 1.5) + 0.1;
      const x = X(6.35);
      cube(WAINSCOT.vestiaires, x, F, Z(6.55 + i * 1.5) - 0.74, 1.6, 2.0, 0.05);
      block(x, Z(6.55 + i * 1.5) - 0.74, 1.6, 0.05, 2.0);
      if (i === 2) {
        cube(WAINSCOT.vestiaires, x, F, Z(6.55 + 3 * 1.5) - 0.76, 1.6, 2.0, 0.05);
        block(x, Z(6.55 + 3 * 1.5) - 0.76, 1.6, 0.05, 2.0);
      }
      cube(M.dark, x + 0.1, F, z - 0.1, 0.5, 0.02, 0.5);
      cube(M.steel, X(7.2 - T - 0.04), F + 1.1, z - 0.1, 0.04, 1.1, 0.04);
      cube(M.steel, X(7.2 - T - 0.16), F + 2.12, z - 0.1, 0.25, 0.04, 0.04);
      b.cyl(M.steel, X(7.2 - T - 0.3), F + 2.08, z - 0.1, 0.09, 0.03, 10, 'none');
      // curtain
      const curtain = new Mesh(new PlaneGeometry(1.4, 1.9), new MeshStandardMaterial({ color: 0x7fb4d8, transparent: true, opacity: 0.55, side: DoubleSide, roughness: 0.5 }));
      curtain.position.set(X(5.58), F + 1.05, z - 0.1);
      curtain.rotation.y = Math.PI / 2;
      addMesh(curtain);
      const streamTex = tex.clone();
      streamTex.needsUpdate = true;
      const water = new Mesh(new CylinderGeometry(0.05, 0.32, 1.9, 12, 1, true), new MeshBasicMaterial({ map: streamTex, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide }));
      streamTex.repeat.set(3, 1);
      water.position.set(X(7.2 - T - 0.45), F + 1.1, z - 0.1);
      water.visible = false;
      addMesh(water);
      let on = false;
      let tick = 0;
      const px = X(7.2 - T - 0.45);
      anims.push((dt) => {
        if (!on) return;
        streamTex.offset.y -= dt * 2.4;
        tick -= dt;
        if (tick <= 0) {
          tick = 0.9;
          sfx('water', { x: px, z });
        }
      });
      const idx = i;
      addInteract({
        id: `douche${idx + 1}`,
        get label() { return on ? 'Couper la douche' : 'Ouvrir la douche'; },
        x: X(4.9), z: z - 0.1,
        run() {
          on = !on;
          water.visible = on;
          sfx(on ? 'water' : 'clunk', { x: px, z });
          ctx.toast(on ? `Douche ${idx + 1} : l’eau coule.` : `Douche ${idx + 1} coupée.`);
        },
      }, 1.0);
    }
    // special interactable: locker doors
    const tr = cur;
    lockerHook = (wx, wz) => {
      const [px, pz] = tr.inv(wx, wz);
      let best: Locker | null = null;
      let bd = 1.25;
      for (const l of lockers) {
        const fx = l.x + l.face * 0.7;
        const d = Math.hypot(fx - px, l.z - pz);
        if (d < bd) {
          bd = d;
          best = l;
        }
      }
      if (!best) return null;
      const l = best;
      return {
        id: `casier${l.n}`,
        get label() { return l.target ? `Fermer le casier n° ${l.n}` : `Ouvrir le casier n° ${l.n}`; },
        x: l.x, z: l.z,
        run() {
          l.target = l.target ? 0 : 1;
          sfx('clunk', { x: l.x, z: l.z });
          if (l.target && l.n % 7 === 0) ctx.toast(`Casier n° ${l.n} : un casque, une paire de bottes et un vieux sandwich.`);
        },
      };
    };
  }

  // ------------------------------------------------------------- CANTINE
  function cantine(r: VisitRoom): void {
    const sfx = sfxFor(cur);
    const X = (lx: number) => r.cx + lx;
    const Z = (lz: number) => r.minZ + lz;
    tree(X(6.2), Z(1.1));
    // the canteen lady behind the self-service counter
    person(X(-6.95), Z(4.4), Math.PI / 2, {
      cloth: std(0xe9e6df, 0.8, 0, 0.1), hair: 0xf2f2f2, skin: 0, pose: 'idle', vest: std(0xf8f8f6, 0.8, 0, 0.1), voices: ['k1', 'k2'],
    });
    // tables and chairs
    const cols = [-3.9, -2.0, 2.0, 3.9];
    const rows = [3.2, 5.9, 8.6];
    for (const cx of cols) {
      for (const rz of rows) {
        const x = X(cx);
        const z = Z(rz);
        cube(M.woodDark, x, F + 0.73, z, 0.85, 0.05, 1.6);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) cube(M.alu, x + sx * 0.36, F, z + sz * 0.7, 0.05, 0.73, 0.05);
        block(x, z, 0.9, 1.65, 0.78);
        for (const side of [-1, 1]) {
          for (const k of [-0.4, 0.4]) {
            const cxp = x + side * 0.68;
            const czp = z + k;
            cube(M.royal, cxp, F + 0.43, czp, 0.4, 0.04, 0.4);
            cube(M.royal, cxp + side * 0.18, F + 0.47, czp, 0.04, 0.4, 0.4);
            for (const lx of [-1, 1]) for (const lz of [-1, 1]) cube(M.alu, cxp + lx * 0.16, F, czp + lz * 0.16, 0.03, 0.43, 0.03);
            block(cxp, czp, 0.42, 0.42, 0.9);
          }
        }
        // tray, plate and cup on some tables
        if ((cx * 7 + rz * 3) % 2 === 0 || rz === 5.9) {
          cube(M.navy, x, F + 0.78, z - 0.4, 0.34, 0.02, 0.46);
          cylinder(M.white, x, F + 0.8, z - 0.4, 0.13, 0.015, 14);
          cylinder(M.orange, x, F + 0.815, z - 0.4, 0.07, 0.02, 10);
          cylinder(M.white, x + 0.12, F + 0.8, z - 0.55, 0.035, 0.08, 8);
        }
        if ((cx + rz) % 3 === 0) {
          cube(M.red, x, F + 0.78, z + 0.35, 0.3, 0.02, 0.4);
          cylinder(M.white, x, F + 0.8, z + 0.35, 0.12, 0.015, 14);
        }
      }
    }
    // the man who forgot the steak in his burger: west chair (south) of the north-west table,
    // opposite the Coke drinker at the drinks machines on the east wall
    burgerMan(X(-3.9 - 0.68), Z(3.2 + 0.4), X(-3.9), Z(3.2 + 0.4));
    // self-service counter on the west wall
    {
      const x = X(-6.15);
      cube(M.steel, x, F, Z(5.9), 0.85, 0.9, 6.4);
      cube(M.epoxy, x, F + 0.9, Z(5.9), 0.9, 0.05, 6.5);
      block(x, Z(5.9), 0.9, 6.5, 0.95);
      cube(M.steel, X(-5.55), F + 0.82, Z(5.9), 0.25, 0.03, 6.3); // tray rail
      cube(M.alu, X(-5.6), F, Z(5.9), 0.04, 0.82, 6.3);
      const foods = [0xffd15a, 0x6f8f3a, 0x8a4b2a, 0xe0452f, 0xf0e6c8, 0xc98a3d];
      for (let i = 0; i < 6; i++) {
        const z = Z(3.0 + i * 1.0);
        cube(M.steel, x, F + 0.95, z, 0.7, 0.07, 0.86);
        cube(liquidMat(foods[i]), x, F + 1.0, z, 0.62, 0.04, 0.78);
      }
      // sneeze guard
      cube(M.glass, X(-5.85), F + 1.15, Z(5.9), 0.02, 0.4, 6.2);
      for (const z of [3.0, 8.8]) cube(M.steel, X(-5.85), F + 0.95, Z(z), 0.03, 0.4, 0.03);
      // trays stack
      for (let i = 0; i < 6; i++) cube(M.navy, X(-5.6), F + 0.85 + i * 0.022, Z(2.4), 0.4, 0.02, 0.32);
      addInteract({
        id: 'plateau', label: 'Prendre un plateau', x: X(-4.85), z: Z(2.4),
        run() {
          sfx('clunk', { x: X(-5.6), z: Z(2.4) });
          ctx.toast('Plateau : choucroute de Chalampé, tarte aux pommes, pain. Bon appétit !');
        },
      }, 1.4);
      // hatch to the kitchen and the menu board
      cube(M.steel, X(-7.2 + 0.4), F, Z(7.8), 0.5, 2.2, 3.0);
      block(X(-7.2 + 0.4), Z(7.8), 0.5, 3.0, 2.2);
      plane(menuTex(), X(-7.2 + T + 0.03), 2.3, Z(3.4), 2.0, 1.25, Math.PI / 2);
    }
    // vending machines on the east wall
    const dispense = (id: string, kind: 'boissons' | 'snacks', lz: number): void => {
      const x = X(6.65);
      const z = Z(lz);
      cube(kind === 'boissons' ? M.red : M.royal, x, F, z, 0.8, 1.95, 1.0);
      block(x, z, 0.8, 1.0, 1.95);
      const face = new Mesh(new PlaneGeometry(0.92, 1.8), new MeshStandardMaterial({ map: vendingTex(kind), roughness: 0.3, emissive: new Color(0xffffff), emissiveMap: vendingTex(kind), emissiveIntensity: 0.65 }));
      face.position.set(x - 0.41, F + 1.0, z);
      face.rotation.y = -Math.PI / 2;
      addMesh(face);
      const product = new Mesh(kind === 'boissons' ? new CylinderGeometry(0.033, 0.033, 0.12, 10) : new BoxGeometry(0.14, 0.02, 0.07), new MeshStandardMaterial({ color: kind === 'boissons' ? 0xc3202b : 0xf0c14a, roughness: 0.3, metalness: 0.5 }));
      product.position.set(x - 0.33, F + 0.4, z);
      product.visible = false;
      addMesh(product);
      let shown = 0;
      let drop = 0;
      let n = 0;
      anims.push((dt) => {
        if (drop > 0) {
          drop = Math.max(0, drop - dt * 1.6);
          product.position.y = F + 0.4 + drop * 1.1;
        }
        if (shown > 0) {
          shown -= dt;
          if (shown <= 0) product.visible = false;
        }
      });
      const names = kind === 'boissons'
        ? ['Une canette de soda bien fraîche', 'Une bouteille d’eau', 'Un café en gobelet', 'Un jus d’orange']
        : ['Une barre chocolatée', 'Un paquet de chips', 'Des gâteaux secs', 'Une barre de céréales'];
      addInteract({
        id, label: kind === 'boissons' ? 'Distributeur de boissons' : 'Distributeur de snacks', x: X(5.45), z,
        run() {
          if (shown > 0) {
            ctx.toast('Servez-vous, c’est déjà tombé !');
            return;
          }
          sfx('clunk', { x, z });
          window.setTimeout(() => sfx('pop', { x, z }), 380);
          product.visible = true;
          drop = 1;
          shown = 7;
          ctx.toast(`${names[n % names.length]} — 0,00 € (offert par le CSE).`);
          n++;
        },
      }, 1.3);
    };
    dispense('distributeur-boissons', 'boissons', 8.6);
    dispense('distributeur-snacks', 'snacks', 7.1);
    // a man drinking a Coke in front of the drinks machine (south of its button panel, leaving it usable)
    cokeMan(X(5.6), Z(9.55), X(6.25), Z(8.75));
    // water cooler, clock, plant, notice
    cube(M.white, X(6.7), F, Z(2.6), 0.4, 1.0, 0.4);
    cube(liquidMat(0x49c2ff), X(6.7), F + 1.0, Z(2.6), 0.3, 0.4, 0.3);
    block(X(6.7), Z(2.6), 0.4, 0.4, 1.4);
    cylinder(M.woodDark, X(6.6), F, Z(4.6), 0.18, 0.3, 10);
    b.cyl(M.green, X(6.6), F + 0.75, Z(4.6), 0.28, 0.9, 8, 'none');
    plane(posterTex('RÈGLES', ['Plateau rendu', 'Table propre', 'Pas de casque', 'à table'], '#c3202b'), X(7.2 - T - 0.03), 2.2, Z(5.6), 0.9, 1.3, -Math.PI / 2);
    // clock
    const clock = new Mesh(new CylinderGeometry(0.28, 0.28, 0.04, 20), new MeshBasicMaterial({ color: 0xf6f3ea }));
    clock.rotation.x = Math.PI / 2;
    clock.position.set(X(0), 2.8, r.maxZ - T - 0.03);
    addMesh(clock);
    cube(M.black, X(0), 2.8 - 0.0, r.maxZ - T - 0.07, 0.02, 0.2, 0.01);
    cube(M.black, X(0.07), 2.78, r.maxZ - T - 0.07, 0.14, 0.02, 0.01);
  }

  DESIGN.forEach((r, i) => {
    cur = makeTr(r, WORLD_CX, WORLD_CZ[r.id]);
    const group = new Group();
    group.rotation.y = -Math.PI / 2;
    group.position.set(cur.at[0], 0, cur.at[1]);
    object.add(group);
    host = group;
    b = new Batcher();
    shell(r);
    if (r.id === 'labo') labo(r);
    else if (r.id === 'vestiaires') vestiaires(r);
    else cantine(r);
    if (tier !== 'bas') {
      const light = new PointLight(new Color(0xfff2dc), 0, 22, 1.6);
      light.position.set(r.cx, H - 0.7, r.minZ + D / 2);
      host.add(light);
      lights.push({ light, base: tier === 'ultra' ? 16 : 11, room: VISITS[i] });
    }
    b.build(group);
  });
  host = object;

  // ------------------------------------------------------------- frame
  const range = 8;
  return {
    object,
    npcs,
    update(dt, px, pz) {
      time += dt;
      // doors slide open when somebody is near
      for (const d of doors) {
        const [lx, lz] = d.tr.inv(px, pz);
        const near = Math.hypot(lx - d.room.cx, lz - (d.room.minZ - 0.8)) < 3.6 && lz < d.room.minZ + 2.5;
        d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 5);
        const slide = d.open * (DOOR_W / 2 - 0.06);
        d.left.position.x = d.room.cx - DOOR_W / 4 - slide;
        d.right.position.x = d.room.cx + DOOR_W / 4 + slide;
      }
      for (const l of lights) {
        const dx = Math.max(l.room.minX - px, 0, px - l.room.maxX);
        const dz = Math.max(l.room.minZ - pz, 0, pz - l.room.maxZ);
        const presence = Math.max(0, Math.min(1, 1 - Math.hypot(dx, dz) / 16));
        l.light.intensity = l.base * presence;
      }
      const near = VISITS.some((r) => px > r.minX - range && px < r.maxX + range && pz > r.minZ - range - 6 && pz < r.maxZ + range && px < r.maxX + range + 6);
      if (!near) return;
      for (const a of anims) a(dt, time, px, pz);
    },
    nearest(px, pz) {
      let best: Interact | null = null;
      let bd = Infinity;
      for (const { it, r, tr } of interacts) {
        const [lx, lz] = tr.inv(px, pz);
        const d = Math.hypot(it.x - lx, it.z - lz);
        if (d < r && d < bd) {
          bd = d;
          best = it;
        }
      }
      const locker = lockerHook ? lockerHook(px, pz) : null;
      if (locker && !best) return locker;
      return best;
    },
    state() {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(flags)) {
        const v = flags[k];
        out[k] = typeof v === 'function' ? (v as () => unknown)() : v;
      }
      out.interacts = interacts.map(({ it, tr }) => {
        const [wx, wz] = tr.p(it.x, it.z);
        return { id: it.id, label: it.label, x: wx, z: wz };
      });
      out.doors = doors.map((d) => d.open);
      return out;
    },
  };
}
