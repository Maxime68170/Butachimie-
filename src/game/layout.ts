/**
 * Plan d'implantation du site, d'après le croquis de Maxime (plans/implantation.jpg).
 * Monde : x vers l'est, z vers le sud, nord en haut, en mètres.
 *
 * Enceinte (clôture) : x -110..110, z -70..60.
 *  - en haut à gauche : LABO (haut et étroit) puis CAFÉTÉRIA juste dessous ;
 *  - au centre en haut : FOSSE 6000 (rétention profonde remplie d'eau) ;
 *  - colonne de droite, de haut en bas : SYNTHÈSE 55 B, DISTILLATION 55 A,
 *    puis MIXTE 1 (53 A) et MIXTE 2 (53 ST) accolées ;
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
  synthese: rect('Synthèse 55 B', 30, 96, -66, -31.1),
  distillation: rect('Distillation 55 A', 30, 96, -23, 4.5),
  mixte1: rect('Mixte 1 · 53 A', 30, 57.5, 14, 36),
  mixte2: rect('Mixte 2 · 53 ST', 57.5, 100, 14, 36),
  mixte: rect('Unité mixte 53', 30, 100, 14, 36),
  labo: rect('Labo', -81.1, -66.1, -62, -38),
  cafeteria: rect('Cafétéria', -81.1, -66.1, -22, -10),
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
  rect('Parking LEC', -53, -14, 36.6, 44),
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

function valve(id: string, name: string, x: number, z: number): ValveDef {
  return { id, name, x, y: 0, z };
}

/** Dix vannes au sol, à côté des appareils, hors des volumes de collision. */
export const valves: ValveDef[] = [
  ...mixers.map((gear, i) => valve(`v53m-${i + 1}`, 'Vanne 53', gear.x, plan53ST.z(318))),
  ...reactors53.map((gear, i) => valve(`v53r-${i + 1}`, 'Vanne 53', gear.x, gear.z + 2.5)),
  valve('v55a-s1', 'Vanne 55 A', columns55aSouth[0].x, columns55aSouth[0].z - 2.6),
  valve('v55a-s2', 'Vanne 55 A', columns55aSouth[4].x, columns55aSouth[4].z - 2.4),
  valve('v55a-n', 'Vanne 55 A', columns55aNorth[2].x, columns55aNorth[2].z + 3.2),
  valve('v55b-r', 'Vanne 55 B', reactors55b[1].x, reactors55b[1].z - 2.9),
  valve('v55b-f', 'Vanne 55 B', flashes55b[0].x, flashes55b[0].z + 3.0),
];

function sign(title: string, sub: string, x: number, z: number, yaw: number, w: number, h: number, y: number): SignDef {
  return { title, sub, x, z, yaw, w, h, y };
}

export const signs: SignDef[] = [
  sign('LEC', 'Salle de contrôle', -33.5, 39.4, 0, 9, 2.4, 5.2),
  sign('Fosse 6000', 'Rétention', 0, -15.2, 0, 13, 2.8, 3.4),
  sign('Synthèse 55 B', 'Réacteurs, flashs, colonne', 63, -29.4, 0, 18, 3.4, 8),
  sign('Distillation 55 A', 'Colonnes', 63, 5.6, 0, 16, 3.2, 8),
  sign('Mixte 1', '53 A · Réacteurs', 43.7, 37.4, 0, 10, 2.6, 5.2),
  sign('Mixte 2', '53 ST · Mélangeurs-décanteurs', 78.7, 37.4, 0, 14, 2.6, 5.2),
  sign('Rue 108', '', 66, -24.8, 0, 8, 2, 3.3),
  sign('Avenue centrale', '', 18.6, 20, Math.PI / 2, 9, 2, 3.3),
  sign('Labo', 'Cafétéria · Vestiaires', -59.2, -40, -Math.PI / 2, 9, 2.2, 3.3),
];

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
