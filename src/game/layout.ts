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
  pit: fromPlan('Fosse 56 A', 361, 464, 213, 385),
  synthese: fromPlan('Synthèse 55 B', 580, 945, 15, 190),
  distillation: fromPlan('Distillation 55 A', 590, 945, 235, 385),
  mixte: fromPlan('Unité mixte 53', 590, 960, 470, 650),
  adm: fromPlan('53 C', 590, 760, 490, 560),
  cuves53a: fromPlan('53 A', 610, 750, 560, 650),
  poste53b: fromPlan('53 B', 930, 965, 585, 640),
  postes: fromPlan('Postes E.F.', 860, 915, 585, 640),
};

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
];

const valveAt = (id: string, name: string, px: number, py: number): ValveDef => {
  const p = { x: planX(px), z: planZ(py) };
  return { id, name, x: p.x, y: 0, z: p.z };
};

/** Dix vannes, au sol, dans les unités 53 et 55. */
export const valves: ValveDef[] = [
  valveAt('v53c-1', 'Vanne 53 C', 650, 548),
  valveAt('v53c-2', 'Vanne 53 C', 730, 548),
  valveAt('v53a-1', 'Vanne 53 A', 660, 630),
  valveAt('v53a-2', 'Vanne 53 A', 720, 630),
  valveAt('v53b-1', 'Vanne 53 B', 840, 612),
  valveAt('v55a-1', 'Vanne 55 A', 680, 368),
  valveAt('v55a-2', 'Vanne 55 A', 800, 368),
  valveAt('v55a-3', 'Vanne 55 A', 900, 368),
  valveAt('v55b-1', 'Vanne 55 B', 700, 175),
  valveAt('v55b-2', 'Vanne 55 B', 860, 175),
];

function sign(title: string, sub: string, px: number, py: number, yaw: number, w: number, h: number, y: number): SignDef {
  return { title, sub, x: planX(px), z: planZ(py), yaw, w, h, y };
}

export const signs: SignDef[] = [
  sign('SDC 514', 'L.C.C. 514', 153, 700, 0, 14, 3.2, 6.2),
  sign('Chaufferie 2', 'Utilités', 447, 655, 0, 12, 2.8, 7.4),
  sign('Fosse 56 A', 'Rétention 6000 m³', 412, 400, 0, 13, 2.8, 3.4),
  sign('Unité mixte 53', '53 A / B / C', 700, 668, 0, 16, 3.2, 5.2),
  sign('53 A', 'Cuves', 680, 648, 0, 6, 1.8, 4.2),
  sign('53 C', 'ADM nord-ouest', 670, 572, 0, 8, 2, 3.6),
  sign('53 B', 'Poste', 948, 655, 0, 5, 1.6, 3.2),
  sign('Distillation 55 A', '', 760, 398, 0, 16, 3.2, 8),
  sign('Synthèse 55 B', 'Secteur E7', 760, 205, 0, 16, 3.2, 8),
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
