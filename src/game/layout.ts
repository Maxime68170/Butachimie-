/**
 * Plan de l'usine de Chalampé, lecture fournie par Maxime.
 * Image 1003×716 px : x vers la droite, y vers le bas, nord en haut.
 * Les rectangles source sont en pixels (±15 px). Le jeu les compresse
 * pour rester parcourable à pied, en gardant les proportions relatives.
 */

export const PLAN_W = 1003;
export const PLAN_H = 716;
/** Mètres de jeu pour un pixel du plan. */
export const METERS_PER_PX = 0.18;
const OX = PLAN_W / 2;
const OY = PLAN_H / 2;
const ROAD_MIN = 6;

export type Rect = {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

export type ValveDef = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
};

export type SignDef = {
  title: string;
  sub: string;
  x: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  y: number;
};

export function planX(px: number): number {
  return (px - OX) * METERS_PER_PX;
}

export function planZ(py: number): number {
  return (py - OY) * METERS_PER_PX;
}

export function fromPlan(name: string, x1: number, x2: number, y1: number, y2: number): Rect {
  return {
    name,
    minX: planX(Math.min(x1, x2)),
    maxX: planX(Math.max(x1, x2)),
    minZ: planZ(Math.min(y1, y2)),
    maxZ: planZ(Math.max(y1, y2)),
  };
}

function widen(rect: Rect): Rect {
  const alongZ = rect.maxZ - rect.minZ >= rect.maxX - rect.minX;
  if (alongZ) {
    const cx = (rect.minX + rect.maxX) / 2;
    const half = Math.max((rect.maxX - rect.minX) / 2, ROAD_MIN / 2);
    return { ...rect, minX: cx - half, maxX: cx + half };
  }
  const cz = (rect.minZ + rect.maxZ) / 2;
  const half = Math.max((rect.maxZ - rect.minZ) / 2, ROAD_MIN / 2);
  return { ...rect, minZ: cz - half, maxZ: cz + half };
}

export const zones = {
  sdc: fromPlan('SDC 514', 62, 245, 515, 685),
  vestiaires: fromPlan('Vestiaires', 225, 245, 625, 685),
  unit58b: fromPlan('58B', 270, 340, 505, 600),
  colonne: fromPlan('Colonne utilités', 368, 400, 515, 640),
  chaufferie: fromPlan('Chaufferie 2', 405, 490, 515, 640),
  pit: fromPlan('Fosse 6000', 361, 464, 213, 385),
  synthese: fromPlan('Synthèse 55 B', 580, 945, 15, 190),
  distillation: fromPlan('Distillation 55 A', 590, 945, 235, 385),
  mixte: fromPlan('Unité mixte 53', 590, 960, 470, 650),
  adm: fromPlan('53 C', 590, 760, 490, 560),
  cuves53a: fromPlan('53 A', 610, 750, 560, 650),
  poste53b: fromPlan('53 B', 930, 965, 585, 640),
  postes: fromPlan('Postes E.F.', 860, 915, 585, 640),
};

/** Dalles béton, légèrement en retrait pour laisser une route tout autour. */
export const pads: Rect[] = [
  fromPlan('Dalle SDC', 78, 228, 530, 668),
  fromPlan('Dalle utilités', 278, 482, 514, 642),
  fromPlan('Dalle 55 B', 608, 928, 32, 172),
  fromPlan('Dalle 55 A', 608, 928, 252, 368),
  fromPlan('Dalle 53', 608, 942, 488, 632),
];

function surround(pad: Rect): Rect[] {
  const w = 6.4;
  const g = 0.2;
  return [
    { name: `${pad.name} nord`, minX: pad.minX - w, maxX: pad.maxX + w, minZ: pad.minZ - w, maxZ: pad.minZ - g },
    { name: `${pad.name} sud`, minX: pad.minX - w, maxX: pad.maxX + w, minZ: pad.maxZ + g, maxZ: pad.maxZ + w },
    { name: `${pad.name} ouest`, minX: pad.minX - w, maxX: pad.minX - g, minZ: pad.minZ, maxZ: pad.maxZ },
    { name: `${pad.name} est`, minX: pad.maxX + g, maxX: pad.maxX + w, minZ: pad.minZ, maxZ: pad.maxZ },
  ];
}

export const roads: Rect[] = [
  widen(fromPlan('AV 13', 530, 555, 120, 690)),
  widen(fromPlan('AV 13 nord', 580, 605, 70, 100)),
  widen(fromPlan('Rue 108 a', 555, 985, 390, 410)),
  widen(fromPlan('AV 12', 930, 985, 20, 650)),
  widen(fromPlan('Liaison AV 12 nord', 940, 1000, 310, 345)),
  widen(fromPlan('Liaison AV 12 sud', 940, 1000, 540, 560)),
  widen(fromPlan('Route sud mixte', 600, 960, 545, 560)),
  widen(fromPlan('Vers distillation', 550, 600, 310, 345)),
  widen(fromPlan('Contournement fosse', 420, 545, 440, 470)),
  widen(fromPlan('Vers chaufferie', 440, 475, 440, 540)),
  widen(fromPlan('Boucle ouest', 255, 275, 500, 660)),
  widen(fromPlan('Boucle est', 480, 500, 500, 660)),
  widen(fromPlan('Boucle nord', 255, 500, 500, 520)),
  widen(fromPlan('Boucle sud', 255, 500, 640, 660)),
  widen(fromPlan('Accès sud', 520, 565, 680, 730)),
  widen(fromPlan('Entre 55 B et 55 A', 590, 945, 188, 230)),
  widen(fromPlan('Entre SDC et utilités', 232, 272, 520, 670)),
  widen(fromPlan('Ouest SDC', 40, 72, 510, 700)),
  ...pads.flatMap(surround),
];

export type GearPoint = { x: number; z: number };

function alongX(rect: Rect, count: number, z: number, margin: number): GearPoint[] {
  const x0 = rect.minX + margin;
  const x1 = rect.maxX - margin;
  return Array.from({ length: count }, (_, i) => ({
    x: count === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (count - 1),
    z,
  }));
}

/**
 * Unité 53 : trois ensembles alignés est-ouest (l'autre axe).
 * Le point est le mélangeur. Le décanteur allongé est à l'ouest, côté SDC.
 */
const mixRowZ = zones.mixte.minZ + 9.5;
export const mixers: GearPoint[] = [0, 1, 2].map((i) => ({
  x: zones.mixte.minX + 16 + i * 13,
  z: mixRowZ,
}));

/** Plus à l'est : deux réacteurs de l'unité mixte. */
export const reactors53: GearPoint[] = [0, 1].map((i) => ({
  x: zones.mixte.minX + 50 + i * 11,
  z: mixRowZ,
}));

/** Côté unité mixte (sud). */
export const columns55aSouth: GearPoint[] = alongX(zones.distillation, 5, zones.distillation.maxZ - 5.5, 7);
/** Côté synthèse (nord). */
export const columns55aNorth: GearPoint[] = alongX(zones.distillation, 6, zones.distillation.minZ + 5.5, 6);

export const reactors55b: GearPoint[] = alongX(zones.synthese, 4, zones.synthese.maxZ - 9, 8);

export const flashes55b: GearPoint[] = [0.22, 0.48].map((t) => ({
  x: zones.synthese.minX + (zones.synthese.maxX - zones.synthese.minX) * t,
  z: zones.synthese.minZ + 8,
}));

export const column55b: GearPoint = {
  x: zones.synthese.minX + (zones.synthese.maxX - zones.synthese.minX) * 0.78,
  z: zones.synthese.minZ + 8,
};

function valve(id: string, name: string, x: number, z: number): ValveDef {
  return { id, name, x, y: 0, z };
}

/** Dix vannes au sol, à côté des appareils, hors des volumes de collision. */
export const valves: ValveDef[] = [
  ...mixers.map((gear, i) => valve(`v53m-${i + 1}`, 'Vanne 53', gear.x - 10.4, gear.z)),
  ...reactors53.map((gear, i) => valve(`v53r-${i + 1}`, 'Vanne 53', gear.x, gear.z + 6.4)),
  valve('v55a-s1', 'Vanne 55 A', columns55aSouth[0].x, columns55aSouth[0].z + 4.2),
  valve('v55a-s2', 'Vanne 55 A', columns55aSouth[4].x, columns55aSouth[4].z + 4.2),
  valve('v55a-n', 'Vanne 55 A', columns55aNorth[2].x, columns55aNorth[2].z - 4.2),
  valve('v55b-r', 'Vanne 55 B', reactors55b[1].x, reactors55b[1].z + 6.4),
  valve('v55b-f', 'Vanne 55 B', flashes55b[0].x + 4.6, flashes55b[0].z),
];

function sign(title: string, sub: string, px: number, py: number, yaw: number, w: number, h: number, y: number): SignDef {
  return { title, sub, x: planX(px), z: planZ(py), yaw, w, h, y };
}

export const signs: SignDef[] = [
  sign('SDC 514', 'L.C.C. 514', 153, 700, 0, 14, 3.2, 6.2),
  sign('Chaufferie 2', 'Utilités', 447, 655, 0, 12, 2.8, 7.4),
  sign('Fosse 6000', 'Rétention', 412, 400, 0, 13, 2.8, 3.4),
  sign('Unité mixte 53', 'Mélangeurs et réacteurs', 700, 668, 0, 16, 3.2, 5.2),
  sign('Mélangeurs', '53', 640, 640, 0, 9, 2.2, 4.4),
  sign('Réacteurs', '53', 760, 640, 0, 8, 2.2, 5.5),
  sign('53 B', 'Poste', 948, 655, 0, 5, 1.6, 3.2),
  sign('Distillation 55 A', 'Colonnes', 760, 398, 0, 16, 3.2, 8),
  sign('Synthèse 55 B', 'Réacteurs, flashs, colonne', 760, 205, 0, 18, 3.4, 8),
  sign('Rue 108 a', '', 770, 400, 0, 8, 2, 3.3),
  sign('AV 13', '', 518, 480, Math.PI / 2, 7, 2, 3.3),
  sign('AV 12', '', 912, 330, -Math.PI / 2, 7, 2, 3.3),
];

export const spawn = {
  x: planX(542),
  y: 0,
  z: planZ(712),
  yaw: Math.PI,
};

export const bounds = {
  minX: planX(-30),
  maxX: planX(PLAN_W + 30),
  minZ: planZ(-30),
  maxZ: planZ(PLAN_H + 50),
};

/** Profondeur visuelle de la fosse, 0 au bord et 8 m au fond. */
export function pitDepth(x: number, z: number): number {
  const pit = zones.pit;
  const margin = 3.2;
  if (x < pit.minX - margin || x > pit.maxX + margin || z < pit.minZ - margin || z > pit.maxZ + margin) return 0;
  const ix = Math.max(pit.minX - x, 0, x - pit.maxX);
  const iz = Math.max(pit.minZ - z, 0, z - pit.maxZ);
  const outside = Math.hypot(ix, iz);
  if (outside <= 0) return 8;
  return 8 * Math.max(0, 1 - outside / margin);
}
