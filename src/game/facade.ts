import { Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detectTier } from './graphics';

const cladding = new MeshStandardMaterial({ color: 0xd7dbe0, roughness: 0.62, metalness: 0.18, envMapIntensity: 0.35 });
const frame = new MeshStandardMaterial({ color: 0x1c2430, roughness: 0.4, metalness: 0.55 });
const glass = new MeshStandardMaterial({
  color: 0xb7d4e4,
  roughness: 0.06,
  metalness: 0.85,
  transparent: true,
  opacity: 0.45,
  envMapIntensity: 1.15,
});
const gutter = new MeshStandardMaterial({ color: 0x8d949c, roughness: 0.35, metalness: 0.7 });
const hvac = new MeshStandardMaterial({ color: 0xc5c9ce, roughness: 0.5, metalness: 0.4 });
const tray = new MeshStandardMaterial({ color: 0x5c656e, roughness: 0.45, metalness: 0.5 });
const lamp = new MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffe7b8, emissiveIntensity: 0.7, roughness: 0.4 });

type Shell = {
  object: Group;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorZ0: number;
  doorZ1: number;
  /** Wall the door is on, facing the avenue. */
  door: 'west' | 'east';
  roofY: number;
};

export function dressFacade(shell: Shell): void {
  const tier = detectTier();
  const rich = tier !== 'bas';
  const { object, minX, maxX, minZ, maxZ, doorZ0, doorZ1, door, roofY } = shell;
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: MeshStandardMaterial) => {
    const mesh = new Mesh(new RoundedBoxGeometry(w, h, d, 1, 0.01), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = tier === 'ultra';
    object.add(mesh);
  };
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  for (let i = 0; i < 4; i++) {
    const y = 0.55 + i * 0.72;
    box(midX, y, minZ - 0.16, width - 0.4, 0.08, 0.04, cladding);
    box(midX, y, maxZ + 0.16, width - 0.4, 0.08, 0.04, cladding);
  }
  box(midX, roofY + 0.08, minZ - 0.05, width + 0.3, 0.08, 0.12, gutter);
  box(midX, roofY + 0.08, maxZ + 0.05, width + 0.3, 0.08, 0.12, gutter);
  box(minX - 0.05, roofY + 0.08, midZ, 0.12, 0.08, depth + 0.2, gutter);
  box(maxX + 0.05, roofY + 0.08, midZ, 0.12, 0.08, depth + 0.2, gutter);

  const windowZs = rich ? [73.4, 75.2, 81.6, 83.8] : [74.2, 82.8];
  for (const z of windowZs) {
    if (z > doorZ0 - 0.4 && z < doorZ1 + 0.4) continue;
    windowRow(object, door === 'west' ? minX - 0.2 : maxX + 0.2, z, door === 'west' ? -1 : 1);
    windowRow(object, door === 'west' ? maxX - 0.2 : minX + 0.2, z, door === 'west' ? 1 : -1);
  }

  box(midX - 2.2, roofY + 0.38, midZ - 1.4, 1.4, 0.55, 1.1, hvac);
  box(midX + 1.6, roofY + 0.28, midZ + 1.2, 0.9, 0.4, 0.9, hvac);
  if (tier === 'ultra') {
    box(midX - 2.2, roofY + 0.7, midZ - 1.4, 0.7, 0.08, 0.7, frame);
  }
  const trayX = door === 'west' ? minX - 0.28 : maxX + 0.28;
  box(trayX, 3.05, midZ, 0.12, 0.08, depth - 1.2, tray);
  for (const z of [doorZ0 - 1.2, doorZ1 + 1.2]) {
    box(trayX, 2.35, z, 0.16, 0.08, 0.28, lamp);
  }
}

function windowRow(object: Group, x: number, z: number, face: number): void {
  const pane = new Mesh(new PlaneGeometry(1.15, 0.72), glass);
  pane.position.set(x + face * 0.02, 1.7, z);
  pane.rotation.y = face > 0 ? Math.PI / 2 : -Math.PI / 2;
  const border = new Mesh(new RoundedBoxGeometry(0.06, 0.82, 1.28, 1, 0.01), frame);
  border.position.set(x, 1.7, z);
  object.add(pane, border);
}
