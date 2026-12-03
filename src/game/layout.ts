/**
 * Plan d'implantation du site, d'après le croquis de Maxime (plans/implantation.jpg).
 * Monde : x vers l'est, z vers le sud, nord en haut, en mètres.
 *
 * Enceinte (clôture) : x -110..110, z -70..60.
 *  - en haut à gauche : LABO puis RESTAURETTE juste dessous ;
 *  - au centre en haut : FOSSE 6000 (rétention profonde remplie d'eau) ;
 *  - colonne de droite, de haut en bas : SYNTHÈSE, DISTILLATION,
 *    puis les deux ateliers MIXTE accolés ;
 *  - au centre gauche, plus bas : le LEC ;
 *  - en bas à gauche : POSTE DE GARDE, ENTRÉE juste à sa droite dans la clôture
 *    du bas, les grévistes dehors devant, START au sud, un peu à gauche.
 * Les unités sont détaillées d'après leurs plans CAO (plans/*.png) : chaque plan
 * est ramené à la taille de sa zone, en gardant ses proportions.
 */

const ROAD = 6;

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

export function rect(name: string, minX: number, maxX: number, minZ: number, maxZ: number): Rect {
  return { name, minX, maxX, minZ, maxZ };
}

/** Clôture de l'usine. */
export const FENCE = rect('Enceinte', -110, 110, -70, 60);

/** Portail dans la clôture du bas, à droite du poste de garde. */
export const GATE_AT = { x: -40, z: FENCE.maxZ };

export const zones = {
  sdc: rect('LEC 514', -50, -50 + 32.94, 6, 36.6),
  pit: rect('Fosse 6000', -9.5, 9.5, -50, -18),
  synthese: rect('Synthèse', 30, 96, -66, -31.1),
  distillation: rect('Distillation', 30, 96, -23, 4.5),
  mixte1: rect('Mixte', 30, 57.5, 14, 36),
  mixte2: rect('Mixte', 57.5, 100, 14, 36),
  mixte: rect('Unité mixte 53', 30, 100, 14, 36),
  labo: rect('Labo', -81.1, -69.1, -65.1, -50.1),
  cafeteria: rect('Restaurette', -81.1, -69.1, -23.5, -8.5),
};

/** Dalles béton sous les unités et les abords. */
export const pads: Rect[] = [
  rect('Dalle 55 B', zones.synthese.minX, zones.synthese.maxX, zones.synthese.minZ, zones.synthese.maxZ),
  rect('Dalle 55 A', zones.distillation.minX, zones.distillation.maxX, zones.distillation.minZ, zones.distillation.maxZ),
  rect('Dalle 53', zones.mixte.minX, zones.mixte.maxX, zones.mixte.minZ, zones.mixte.maxZ),
  // dalle autour de la fosse (pas dessus : le bassin reste ouvert)
  rect('Dalle fosse nord', -14, 14, -54, -50.4),
  rect('Dalle fosse sud', -14, 14, -17.6, -14),
  rect('Dalle fosse ouest', -14, -9.9, -50.4, -17.6),
  rect('Dalle fosse est', 9.9, 14, -50.4, -17.6),
  rect('Parking LEC', -59.8, -50.4, 6.4, 22),
  rect('Abords LEC', -53, -14, 2, 6),
];

export const roads: Rect[] = [
  rect('Avenue centrale', 20, 26, -68, 50),
  rect('Accès portail', -43, -37, 44, 92),
  rect('Rue sud', -106, 108, 44, 50),
  rect('Rue nord', -66, 108, -69.4, -66.4),
  rect('Allée ouest', -66, -60, -69.4, 50),
  rect('Rue du LEC', -66, 26, -8, -2),
  rect('Rue 108', 26, 108, -30, -24),
  rect('Rue des mixtes', 26, 108, 6, 12),
  rect('Allée est', 102, 108, -69.4, 50),
  rect('Contour fosse ouest', -20, -14, -54, -2),
  rect('Contour fosse est', 14, 20, -54, -2),
];

export type GearPoint = { x: number; z: number; r?: number };

/** Repère d'un plan d'unité : pixels du plan vers le monde (zone = emprise du plan). */
function planOf(zone: Rect, widthPx: number, heightPx: number) {
  const sx = (zone.maxX - zone.minX) / widthPx;
  const sz = (zone.maxZ - zone.minZ) / heightPx;
  return {
    sx,
    sz,
    p: (px: number, py: number, r = 0): GearPoint => ({ x: zone.minX + px * sx, z: zone.minZ + py * sz, r: r * sx }),
    x: (px: number) => zone.minX + px * sx,
    z: (py: number) => zone.minZ + py * sz,
  };
}

/** Plans redimensionnés (largeur affichée en pixels de référence). */
export const plan55A = planOf(zones.distillation, 1024, 426);
export const plan55B = planOf(zones.synthese, 1422, 751);
export const plan53A = planOf(zones.mixte1, 537, 428);
export const plan53ST = planOf(zones.mixte2, 1024, 544);

// ----- Distillation 55 A : colonnes seulement (deux rangées, socles octogonaux)
/** Rangée nord (haut du plan) : six colonnes. */
export const columns55aNorth: GearPoint[] = [
  plan55A.p(74, 138, 16),
  plan55A.p(405, 135, 27.5),
  plan55A.p(552, 128, 27.5),
  plan55A.p(660, 128, 27.5),
  plan55A.p(800, 125, 27.5),
  plan55A.p(873, 140, 20),
];
/** Rangée sud (bas du plan) : cinq colonnes. Le contremaître se cache derrière la [4]. */
export const columns55aSouth: GearPoint[] = [
  plan55A.p(73, 373, 20),
  plan55A.p(258, 383, 19),
  plan55A.p(547, 361, 20),
  plan55A.p(672, 361, 16.5),
  plan55A.p(907, 363, 14),
];

// ----- Synthèse 55 B : 4 réacteurs, 2 flashs, 1 colonne
export const reactors55b: GearPoint[] = [
  plan55B.p(200, 535, 42),
  plan55B.p(640, 537, 33),
  plan55B.p(736, 545, 35),
  plan55B.p(781, 660, 35),
];
export const flashes55b: GearPoint[] = [plan55B.p(470, 185, 25), plan55B.p(630, 185, 25)];
export const column55b: GearPoint = plan55B.p(1283, 523, 35);

// ----- Unité mixte : mixte 1 (53 A) les 2 réacteurs, mixte 2 (53 ST) les 3 mélangeurs-décanteurs
export const reactors53: GearPoint[] = [plan53A.p(140, 360, 27), plan53A.p(238, 360, 27)];
/** Décanteurs (fûts horizontaux nord-sud), mélangeur vertical à leur extrémité nord. */
export const mixers: GearPoint[] = [145, 280, 410].map((px) => plan53ST.p(px, 202, 37));

function valve(id: string, name: string, x: number, z: number, y = 0): ValveDef {
  return { id, name, x, y, z };
}

/** Taille d'une colonne de 55 A d'après son rayon de plan (même règle que units.ts). */
export function columnSize(g: GearPoint): { h: number; rc: number } {
  const r = g.r ?? 1.5;
  return { h: r > 1.6 ? 24 : r > 1.15 ? 18 : 16, rc: Math.max(0.75, r * 0.82) };
}

/** Ladder of a column: rails on its east side (equipment.ts addColumn). */
export function columnLadderX(g: GearPoint, rc: number): number {
  return g.x + rc + 0.45;
}

/**
 * Colonne de 55 A équipée d'une plateforme de tête avec garde-corps, desservie
 * par son échelle : une vanne de la mission s'y trouve.
 */
export const HIGH_COLUMN = (() => {
  const g = columns55aSouth[2];
  const { h, rc } = columnSize(g);
  const deckY = Math.round((h * 0.9 + 0.1) * 100) / 100;
  return { g, h, rc, deckY, half: rc + 1.6 };
})();

/**
 * Dix vannes réparties sur tout le site, toutes atteignables à pied :
 * 53 (3), 55 A (2 dont une en tête de colonne), 55 B (2), extérieur et allées piétonnes (3).
 */
export const valves: ValveDef[] = [
  valve('v53m-1', 'Vanne 53', mixers[0].x, plan53ST.z(318)),
  valve('v53m-3', 'Vanne 53', mixers[2].x, plan53ST.z(318)),
  valve('v53r-1', 'Vanne 53', reactors53[0].x, reactors53[0].z + 2.5),
  valve('v55a-n', 'Vanne 55 A', columns55aNorth[2].x, columns55aNorth[2].z + 3.2),
  valve('v55a-haut', 'Vanne 55 A · tête de colonne', HIGH_COLUMN.g.x, HIGH_COLUMN.g.z - HIGH_COLUMN.rc - 0.85, HIGH_COLUMN.deckY),
  valve('v55b-r', 'Vanne 55 B', reactors55b[1].x, reactors55b[1].z - 2.9),
  valve('v55b-f', 'Vanne 55 B', flashes55b[0].x, flashes55b[0].z + 3.0),
  valve('vx-fosse', 'Vanne fosse 6000', 6, -15.8),
  valve('vx-ouest', 'Vanne allée ouest', -58.6, -36),
  valve('vx-sud', 'Vanne parvis sud', -30, 40.6),
];

/** Building signs are fixed on the facades (plant.ts, units.ts, visits.ts, entrance.ts): no free-standing signs. */
export const signs: SignDef[] = [];

/** START : dehors, au sud de l'entrée, un peu à gauche. */
export const spawn = {
  x: -52,
  y: 0,
  z: 84,
  yaw: Math.PI,
};

export const bounds = {
  minX: -128,
  maxX: 128,
  minZ: -88,
  maxZ: 100,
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

void ROAD;
