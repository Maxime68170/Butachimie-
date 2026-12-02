/**
 * Taco courier waiting in front of the gatehouse, looking for équipe B ADN.
 * Parked just south of the fence, west of the walkway, clear of the tire fires.
 */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';
import type { Collision } from './collision';
import { createCharacter, type Character } from './character';

/** Standing beside the scooter, south of the POSTE DE GARDE, outside the fence. */
export const COURIER_AT = { x: -51.2, z: 64.2 };
/** Scooter just west of the courier, nose pointing east, along the fence. */
export const SCOOTER_AT = { x: -52.85, z: 64.85 };

function mat(color: number, rough = 0.65, metal = 0.1): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function add(
  parent: Group,
  mesh: Mesh,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
): Mesh {
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function tacoLabel(): MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c41e12';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#faca30';
  g.fillRect(8, 8, 240, 112);
  g.fillStyle = '#c41e12';
  g.font = 'bold 52px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('TACOS', 128, 64);
  const tex = new CanvasTexture(c);
  tex.anisotropy = 4;
  return new MeshStandardMaterial({ map: tex, roughness: 0.55 });
}

function buildScooter(): Group {
  const root = new Group();
  const black = mat(0x1a1a1c, 0.45, 0.25);
  const body = mat(0xc41e12, 0.4, 0.15);
  const cream = mat(0xeee6d8, 0.55, 0.05);
  const steel = mat(0x8a9198, 0.35, 0.7);
  const rubber = mat(0x151515, 0.85, 0.05);
  const seat = mat(0x2a2420, 0.8, 0.05);

  // Built along +Z (forward). World yaw π/2 points the nose east.
  const deck = new Mesh(new BoxGeometry(0.32, 0.06, 0.95), body);
  add(root, deck, 0, 0.34, 0.05);
  add(root, new Mesh(new BoxGeometry(0.36, 0.04, 0.22), black), 0, 0.31, -0.48);

  const rearWheel = new Mesh(new CylinderGeometry(0.22, 0.22, 0.08, 16), rubber);
  rearWheel.rotation.z = Math.PI / 2;
  add(root, rearWheel, 0, 0.22, -0.52);
  const rearHub = new Mesh(new CylinderGeometry(0.08, 0.08, 0.1, 10), steel);
  rearHub.rotation.z = Math.PI / 2;
  add(root, rearHub, 0, 0.22, -0.52);

  const frontWheel = new Mesh(new CylinderGeometry(0.2, 0.2, 0.07, 16), rubber);
  frontWheel.rotation.z = Math.PI / 2;
  add(root, frontWheel, 0, 0.2, 0.78);
  const frontHub = new Mesh(new CylinderGeometry(0.07, 0.07, 0.09, 10), steel);
  frontHub.rotation.z = Math.PI / 2;
  add(root, frontHub, 0, 0.2, 0.78);

  // Fork / stem / handlebars
  add(root, new Mesh(new CylinderGeometry(0.025, 0.03, 0.85, 8), steel), 0, 0.72, 0.7);
  const bar = new Mesh(new CylinderGeometry(0.018, 0.018, 0.52, 8), black);
  bar.rotation.z = Math.PI / 2;
  add(root, bar, 0, 1.12, 0.68);
  add(root, new Mesh(new SphereGeometry(0.03, 8, 8), black), -0.26, 1.12, 0.68);
  add(root, new Mesh(new SphereGeometry(0.03, 8, 8), black), 0.26, 1.12, 0.68);
  // headlight + front plate
  add(root, new Mesh(new SphereGeometry(0.05, 8, 8), cream), 0, 0.72, 0.86);
  const fairing = new Mesh(new BoxGeometry(0.28, 0.22, 0.08), body);
  add(root, fairing, 0, 0.62, 0.8);

  // Seat and rear rack
  add(root, new Mesh(new BoxGeometry(0.22, 0.08, 0.32), seat), 0, 0.72, -0.28);
  add(root, new Mesh(new CylinderGeometry(0.02, 0.02, 0.34, 6), steel), 0, 0.54, -0.28);
  add(root, new Mesh(new BoxGeometry(0.3, 0.04, 0.24), black), 0, 0.82, -0.55);
  // Small delivery crate on the rack
  add(root, new Mesh(new BoxGeometry(0.28, 0.22, 0.22), mat(0x1a1a1c, 0.5)), 0, 0.95, -0.56);
  const tag = new Mesh(new BoxGeometry(0.2, 0.1, 0.01), tacoLabel());
  add(root, tag, 0, 0.97, -0.45);

  // Kickstand
  const stand = new Mesh(new CylinderGeometry(0.012, 0.012, 0.22, 6), steel);
  stand.rotation.z = 0.6;
  add(root, stand, 0.1, 0.18, -0.1);

  return root;
}

function dressCourier(person: Character): void {
  const head = person.root.getObjectByName('Head');
  const chest = person.root.getObjectByName('Chest');
  const gloss = mat(0x1c1c20, 0.25, 0.45);
  const visor = new MeshStandardMaterial({
    color: 0x15202a,
    roughness: 0.15,
    metalness: 0.4,
    transparent: true,
    opacity: 0.72,
  });
  if (head) {
    const shell = new Mesh(new SphereGeometry(0.15, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), gloss);
    shell.rotation.x = 0.12;
    shell.position.set(0, 0.16, 0.01);
    const brim = new Mesh(new SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.22), gloss);
    brim.rotation.x = 1.05;
    brim.position.set(0, 0.1, 0.02);
    const glass = new Mesh(new BoxGeometry(0.18, 0.07, 0.08), visor);
    glass.position.set(0, 0.13, 0.1);
    const stripe = new Mesh(new BoxGeometry(0.04, 0.03, 0.16), mat(0xfaca30, 0.4));
    stripe.position.set(0, 0.22, 0.02);
    head.add(shell, brim, glass, stripe);
  }
  if (chest) {
    const bag = new Mesh(new BoxGeometry(0.36, 0.4, 0.2), mat(0xc41e12, 0.55));
    bag.position.set(0, 0.02, -0.2);
    const lid = new Mesh(new BoxGeometry(0.38, 0.06, 0.22), mat(0x9a160e, 0.5));
    lid.position.set(0, 0.23, -0.2);
    const strapL = new Mesh(new BoxGeometry(0.05, 0.02, 0.42), mat(0x2a2420, 0.7));
    strapL.position.set(-0.1, 0.18, 0);
    const strapR = strapL.clone();
    strapR.position.x = 0.1;
    const label = new Mesh(new BoxGeometry(0.22, 0.1, 0.01), tacoLabel());
    label.position.set(0, 0.06, -0.305);
    chest.add(bag, lid, strapL, strapR, label);
  }
}

export function createDelivery(col: Collision): {
  object: Group;
  at: { x: number; z: number };
  scooterAt: { x: number; z: number };
  courier: Character;
} {
  const object = new Group();
  const scooter = buildScooter();
  scooter.position.set(SCOOTER_AT.x, 0, SCOOTER_AT.z);
  scooter.rotation.y = Math.PI / 2;
  object.add(scooter);
  // Tight box around the parked scooter, not the walkway.
  col.addBox(SCOOTER_AT.x - 0.95, SCOOTER_AT.x + 0.95, 0, 1.15, SCOOTER_AT.z - 0.28, SCOOTER_AT.z + 0.28);

  const courier = createCharacter({
    simple: true,
    gear: false,
    skin: mat(0xc68642, 0.6),
    cloth: mat(0x1a1a1c, 0.7),
    hair: mat(0x1a1410, 0.8),
    shoes: mat(0x111111, 0.7),
    accent: mat(0xc41e12, 0.5),
  });
  dressCourier(courier);
  courier.root.position.set(COURIER_AT.x, 0, COURIER_AT.z);
  courier.setYaw(0.15);
  object.add(courier.root);

  return { object, at: COURIER_AT, scooterAt: SCOOTER_AT, courier };
}
