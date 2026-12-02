/**
 * LOCAL FUMEUR just south of the Restaurette: a small shelter, a giant ashtray,
 * a bench, a few butts, and three colleagues on a smoke break. Light sprite
 * puffs only — no volumetric smoke. Built in world space (not a visit room).
 */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import type { Collision } from './collision';
import type { VoiceId } from './audio';
import { createCharacter, type Character } from './character';

/** Shelter centre, in the gap south of the Restaurette (maxZ ≈ -8.5). */
export const SMOKER_SHELTER = { x: -78.5, z: -4.2 };

export type SmokerNpc = {
  at: { x: number; z: number };
  voices: VoiceId[];
  r: number;
  h: number;
  character: Character;
  /** Standing smokers may face the player; sitters stay on the bench. */
  turn?: boolean;
};

function mat(color: number, rough = 0.7, metal = 0.08): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function box(
  parent: Group,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  shadow: 'cast' | 'receive' | 'both' | 'none' = 'both',
): Mesh {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow === 'cast' || shadow === 'both';
  mesh.receiveShadow = shadow === 'receive' || shadow === 'both';
  parent.add(mesh);
  return mesh;
}

function cyl(
  parent: Group,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  seg = 10,
): Mesh {
  const mesh = new Mesh(new CylinderGeometry(r, r, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function signTex(lines: string[], w = 512, h = 160): MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#001489';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#faca30';
  g.fillRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#001489';
  g.fillRect(16, 16, w - 32, h - 32);
  g.fillStyle = '#faca30';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const size = lines.length === 1 ? 52 : 36;
  g.font = `bold ${size}px "Barlow Condensed", Arial Narrow, sans-serif`;
  lines.forEach((line, i) => {
    const y = h / 2 + (i - (lines.length - 1) / 2) * (size + 6);
    g.fillText(line, w / 2, y);
  });
  const tex = new CanvasTexture(c);
  tex.anisotropy = 4;
  return new MeshStandardMaterial({ map: tex, roughness: 0.45 });
}

function puffTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(220,220,220,0.5)');
  grd.addColorStop(0.45, 'rgba(190,190,190,0.2)');
  grd.addColorStop(1, 'rgba(160,160,160,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

type Puff = { sprite: Sprite; t: number; life: number; x: number; z: number; y0: number };

function scatterButts(parent: Group, cx: number, cz: number): void {
  const paper = mat(0xe8e0d0, 0.85);
  const tip = mat(0xc45a1a, 0.7);
  const ash = mat(0x6a645c, 0.9);
  const spots: Array<[number, number, number]> = [
    [-0.85, 0.22, 0.4],
    [0.55, -0.35, 1.1],
    [1.15, 0.5, 2.2],
    [-1.4, -0.15, 0.7],
    [0.2, 0.85, 1.6],
    [-0.35, -0.7, 2.8],
    [0.9, -0.05, 0.2],
  ];
  for (const [dx, dz, yaw] of spots) {
    const g = new Group();
    g.position.set(cx + dx, 0.025, cz + dz);
    g.rotation.y = yaw;
    g.rotation.z = 0.15;
    const stick = new Mesh(new CylinderGeometry(0.012, 0.012, 0.07, 5), paper);
    stick.rotation.z = Math.PI / 2;
    const end = new Mesh(new CylinderGeometry(0.013, 0.013, 0.018, 5), tip);
    end.rotation.z = Math.PI / 2;
    end.position.x = 0.04;
    const grey = new Mesh(new CylinderGeometry(0.011, 0.011, 0.012, 5), ash);
    grey.rotation.z = Math.PI / 2;
    grey.position.x = -0.035;
    g.add(stick, end, grey);
    parent.add(g);
  }
}

export function createSmokers(col: Collision): {
  object: Group;
  npcs: SmokerNpc[];
  update: (dt: number, px: number, pz: number) => void;
} {
  const object = new Group();
  const cx = SMOKER_SHELTER.x;
  const cz = SMOKER_SHELTER.z;
  const hw = 2.45;
  const hd = 1.55;
  const postH = 2.25;

  const steel = mat(0x6a7178, 0.4, 0.65);
  const green = mat(0x2a4a32, 0.62, 0.2);
  const roof = mat(0x8a9a86, 0.55, 0.15);
  const wood = mat(0x6b4a2a, 0.8, 0.05);
  const concrete = mat(0xb8b3a8, 0.85, 0.05);
  const sand = mat(0xc2b089, 0.95, 0.02);
  const metalDark = mat(0x2c2c2e, 0.45, 0.4);

  // Slab — walkable, slightly raised
  box(object, concrete, cx, 0.05, cz, hw * 2 + 0.3, 0.1, hd * 2 + 0.3, 'receive');
  col.addFloor(cx - hw - 0.1, cx + hw + 0.1, cz - hd - 0.1, cz + hd + 0.1, 0.1);

  // Posts and back wall (north, toward the Restaurette)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = cx + sx * (hw - 0.08);
      const z = cz + sz * (hd - 0.08);
      cyl(object, steel, x, postH / 2, z, 0.05, postH, 8);
      col.addCyl(x, z, 0.07, 0, postH);
    }
  }
  box(object, green, cx, 1.05, cz - hd + 0.04, hw * 2 - 0.15, 1.15, 0.06, 'both');
  col.addBox(cx - hw, cx + hw, 0, 1.7, cz - hd - 0.04, cz - hd + 0.12);
  // Low side skirts, open to the south and east so you can walk in
  box(object, green, cx - hw + 0.04, 0.45, cz - 0.15, 0.05, 0.9, hd * 2 - 0.4, 'both');
  col.addBox(cx - hw - 0.04, cx - hw + 0.12, 0, 0.95, cz - hd + 0.2, cz + hd - 0.2);

  // Roof
  const roofMesh = box(object, roof, cx, postH + 0.06, cz - 0.05, hw * 2 + 0.45, 0.07, hd * 2 + 0.4, 'cast');
  roofMesh.rotation.x = -0.06;

  // Signs: east (street) and south (alley)
  const face = signTex(['LOCAL FUMEUR']);
  const east = new Mesh(new PlaneGeometry(1.7, 0.48), face);
  east.position.set(cx + hw + 0.04, 2.05, cz);
  east.rotation.y = Math.PI / 2;
  const south = new Mesh(new PlaneGeometry(1.7, 0.48), face);
  south.position.set(cx, 2.05, cz + hd + 0.04);
  south.rotation.y = 0;
  object.add(east, south);
  // Small fascia plate on the back wall, readable from the Restaurette
  const north = new Mesh(new PlaneGeometry(1.5, 0.42), face);
  north.position.set(cx, 1.45, cz - hd - 0.02);
  north.rotation.y = Math.PI;
  object.add(north);

  // Bench against the back wall, facing south
  const benchZ = cz - hd + 0.42;
  box(object, wood, cx, 0.44, benchZ, 2.5, 0.07, 0.42);
  box(object, wood, cx, 0.82, benchZ - 0.18, 2.5, 0.42, 0.06);
  for (const sx of [-1, 1]) {
    box(object, steel, cx + sx * 1.05, 0.22, benchZ, 0.06, 0.44, 0.36, 'none');
  }
  col.addBox(cx - 1.3, cx + 1.3, 0, 0.85, benchZ - 0.28, benchZ + 0.28);

  // Giant ashtray, slightly south of centre
  const ax = cx + 0.15;
  const az = cz + 0.45;
  cyl(object, metalDark, ax, 0.2, az, 0.42, 0.4, 16);
  cyl(object, sand, ax, 0.38, az, 0.36, 0.08, 16);
  const rim = new Mesh(new CylinderGeometry(0.43, 0.43, 0.05, 16), steel);
  rim.position.set(ax, 0.4, az);
  object.add(rim);
  col.addCyl(ax, az, 0.46, 0, 0.45);
  // A couple of butts in the sand
  for (const [dx, dz, rot] of [[0.12, 0.08, 0.6], [-0.15, 0.05, 1.8], [0.05, -0.16, 2.4]] as const) {
    const stub = new Mesh(new CylinderGeometry(0.012, 0.012, 0.05, 5), mat(0xe8e0d0, 0.85));
    stub.position.set(ax + dx, 0.43, az + dz);
    stub.rotation.set(1.1, rot, 0.2);
    object.add(stub);
  }

  scatterButts(object, cx, cz + 0.2);

  const matSkin = (c: number) => mat(c, 0.6);
  const sitL = createCharacter({
    simple: true,
    gear: false,
    pose: 'sit',
    skin: matSkin(0xc68642),
    cloth: mat(0x3a4a5c, 0.8),
    hair: mat(0x2a211c, 0.8),
    shoes: mat(0x15120f, 0.7),
  });
  const sitR = createCharacter({
    simple: true,
    gear: false,
    pose: 'sit',
    skin: matSkin(0xdbb08a),
    cloth: mat(0x6a3040, 0.75),
    hair: mat(0x3a2018, 0.8),
    shoes: mat(0x201810, 0.7),
  });
  const stand = createCharacter({
    simple: true,
    gear: false,
    vest: mat(0xe8f20a, 0.7),
    skin: matSkin(0xc4a07a),
    cloth: mat(0x2a3330, 0.8),
    hair: mat(0x1a1410, 0.8),
    shoes: mat(0x111111, 0.7),
  });

  const sitLY = { x: cx - 0.85, z: benchZ + 0.05 };
  const sitRY = { x: cx + 0.7, z: benchZ + 0.05 };
  const standAt = { x: cx - 0.35, z: cz + 0.95 };
  sitL.root.position.set(sitLY.x, 0, sitLY.z);
  sitL.setYaw(0.08);
  sitR.root.position.set(sitRY.x, 0, sitRY.z);
  sitR.setYaw(-0.12);
  stand.root.position.set(standAt.x, 0, standAt.z);
  stand.setYaw(Math.PI + 0.25);
  object.add(sitL.root, sitR.root, stand.root);

  // Cheap cigarette in the standing smoker's hand area (no hand bone on the simple rig)
  const cig = new Group();
  const stick = new Mesh(new CylinderGeometry(0.01, 0.01, 0.08, 6), mat(0xf0e6d4, 0.8));
  stick.rotation.z = Math.PI / 2;
  const ember = new Mesh(new CylinderGeometry(0.011, 0.011, 0.012, 6), new MeshStandardMaterial({
    color: 0xff5a1a, emissive: 0xff3a00, emissiveIntensity: 0.8, roughness: 0.5,
  }));
  ember.rotation.z = Math.PI / 2;
  ember.position.x = 0.045;
  cig.add(stick, ember);
  cig.position.set(0.28, 1.15, 0.18);
  stand.root.add(cig);

  const npcs: SmokerNpc[] = [
    { at: sitLY, voices: ['f1'], r: 5.8, h: 1.45, character: sitL },
    { at: sitRY, voices: ['f2'], r: 5.8, h: 1.45, character: sitR },
    { at: standAt, voices: ['f3'], r: 5.8, h: 1.75, character: stand, turn: true },
  ];

  // A few light puffs rising from the standing cig and the ashtray
  const puffMat = new SpriteMaterial({
    map: puffTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const sources = [
    { x: standAt.x + 0.28, z: standAt.z + 0.18, y: 1.2 },
    { x: ax, z: az, y: 0.5 },
  ];
  const puffs: Puff[] = [];
  for (let i = 0; i < 6; i++) {
    const src = sources[i % sources.length];
    const sprite = new Sprite(puffMat.clone());
    sprite.scale.set(0.22, 0.22, 0.22);
    object.add(sprite);
    puffs.push({
      sprite,
      t: i * 0.7,
      life: 2.4 + (i % 3) * 0.3,
      x: src.x,
      z: src.z,
      y0: src.y,
    });
  }

  const idle = { dt: 0, speed: 0, moving: false, grounded: true, vy: 0, running: false };

  return {
    object,
    npcs,
    update(dt, px, pz) {
      const near = Math.hypot(cx - px, cz - pz) < 28;
      if (!near) {
        for (const p of puffs) p.sprite.visible = false;
        return;
      }
      for (const npc of npcs) npc.character.update(idle);
      for (const p of puffs) {
        p.t += dt;
        if (p.t >= p.life) p.t -= p.life;
        const k = p.t / p.life;
        const y = p.y0 + k * 0.85;
        const drift = Math.sin(k * 4 + p.y0) * 0.08;
        p.sprite.visible = true;
        p.sprite.position.set(p.x + drift, y, p.z + k * 0.05);
        const s = 0.16 + k * 0.38;
        p.sprite.scale.set(s, s, s);
        p.sprite.material.opacity = (1 - k) * 0.4;
      }
    },
  };
}
