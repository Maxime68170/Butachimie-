import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  ShaderMaterial,
  TorusGeometry,
  Uniform,
  type Texture,
} from 'three';
import type { Collision } from './collision';
import { detectTier } from './graphics';
import { softCircle } from './materials';

/**
 * Burning tire piles. Everything animated is a few hundred point sprites in two
 * draw calls (flames add up, smoke blends), so it stays cheap on a phone.
 */

const FLAME_PER = 40;
const SMOKE_PER = 30;

const VERT = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute float heat;
  uniform float uHeight;
  varying float vAlpha;
  varying float vHeat;
  void main() {
    vAlpha = alpha;
    vHeat = heat;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(size * uHeight * 0.5 * projectionMatrix[1][1] / max(0.1, -mv.z), 1.0, 260.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FLAME_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying float vHeat;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
    vec3 hot = vec3(1.0, 0.86, 0.35);
    vec3 cool = vec3(1.0, 0.32, 0.04);
    gl_FragColor = vec4(mix(cool, hot, vHeat) * 1.6, a);
  }
`;

const SMOKE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying float vAlpha;
  varying float vHeat;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
    vec3 col = mix(vec3(0.03), vec3(0.28, 0.27, 0.27), vHeat);
    gl_FragColor = vec4(col, a);
  }
`;

type Layer = {
  points: Points;
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  heat: Float32Array;
  seed: Float32Array;
};

function layer(count: number, frag: string, map: Texture, additive: boolean, order: number): Layer {
  const geo = new BufferGeometry();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const alpha = new Float32Array(count);
  const heat = new Float32Array(count);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) seed[i] = Math.random();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('size', new BufferAttribute(size, 1));
  geo.setAttribute('alpha', new BufferAttribute(alpha, 1));
  geo.setAttribute('heat', new BufferAttribute(heat, 1));
  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: frag,
    uniforms: { uMap: new Uniform(map), uHeight: new Uniform(720) },
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : undefined,
  });
  const points = new Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = order;
  return { points, pos, size, alpha, heat, seed };
}

function setHeight(l: Layer, h: number): void {
  (l.points.material as ShaderMaterial).uniforms.uHeight.value = h;
}

function dirty(l: Layer): void {
  const g = l.points.geometry;
  for (const name of ['position', 'size', 'alpha', 'heat']) (g.getAttribute(name) as BufferAttribute).needsUpdate = true;
}

export type TireFire = {
  object: Group;
  update: (dt: number) => void;
  simulate: (px: number, pz: number) => void;
};

export function createTireFires(col: Collision, spots: Array<{ x: number; z: number }>): TireFire {
  const tier = detectTier();
  const object = new Group();
  const map = softCircle();
  const flames = layer(spots.length * FLAME_PER, FLAME_FRAG, map, true, 6);
  const smoke = layer(spots.length * SMOKE_PER, SMOKE_FRAG, map, false, 5);
  object.add(smoke.points, flames.points);

  // tires: stacked rings plus a few lying around, one instanced mesh
  const rubber = new MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.85, metalness: 0.05 });
  const ring = new TorusGeometry(0.36, 0.14, 8, 18);
  const dummy = new Object3D();
  const matrices: Matrix4[] = [];
  spots.forEach((spot, si) => {
    for (let k = 0; k < 5; k++) {
      dummy.position.set(spot.x + (k % 2 ? 0.05 : -0.04), 0.14 + k * 0.27, spot.z + (k % 3 ? 0.03 : -0.04));
      dummy.rotation.set(Math.PI / 2, 0, k * 1.1);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + si;
      dummy.position.set(spot.x + Math.cos(a) * 0.85, 0.14, spot.z + Math.sin(a) * 0.85);
      dummy.rotation.set(Math.PI / 2 + (k === 1 ? 0.5 : 0), 0, a);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
    col.addCyl(spot.x, spot.z, 0.95, 0, 1.5);
  });
  const tires = new InstancedMesh(ring, rubber, matrices.length);
  matrices.forEach((m, i) => tires.setMatrixAt(i, m));
  tires.computeBoundingSphere();
  tires.receiveShadow = true;
  object.add(tires);

  // glowing embers and ground light
  const glows: MeshBasicMaterial[] = [];
  spots.forEach((spot) => {
    const mat = new MeshBasicMaterial({
      map,
      color: new Color(1.0, 0.45, 0.12),
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0.8,
    });
    glows.push(mat);
    const disc = new Mesh(new PlaneGeometry(6.5, 6.5), mat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(spot.x, 0.16, spot.z);
    disc.renderOrder = 4;
    object.add(disc);
    const core = new Mesh(new PlaneGeometry(1.5, 1.5), new MeshBasicMaterial({ color: new Color(2.0, 0.8, 0.2), map, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    core.rotation.x = -Math.PI / 2;
    core.position.set(spot.x, 1.42, spot.z);
    object.add(core);
  });
  const lights: PointLight[] = [];
  if (tier === 'ultra') {
    for (const spot of spots) {
      const light = new PointLight(new Color(0xff7a22), 0, 20, 2);
      light.position.set(spot.x, 1.8, spot.z);
      object.add(light);
      lights.push(light);
    }
  }

  let time = 0;
  let near = true;
  const wind = { x: 1.0, z: -0.45 };
  return {
    object,
    simulate(px, pz) {
      let best = Infinity;
      for (const s of spots) best = Math.min(best, Math.hypot(px - s.x, pz - s.z));
      near = best < 140;
    },
    update(dt) {
      if (!near) return;
      time += dt;
      const height = Math.min(window.innerHeight * Math.min(window.devicePixelRatio || 1, 2), 1600);
      setHeight(flames, height);
      setHeight(smoke, height);
      spots.forEach((spot, si) => {
        for (let i = 0; i < FLAME_PER; i++) {
          const n = si * FLAME_PER + i;
          const s = flames.seed[n];
          const t = (time * (1.1 + s * 0.6) + s * 7.3) % 1;
          const a = s * 40 + time * 0.6;
          const spread = (1 - t) * 0.55;
          flames.pos[n * 3] = spot.x + Math.cos(a) * spread + Math.sin(time * 9 + s * 30) * 0.05;
          flames.pos[n * 3 + 1] = 0.55 + t * 1.9;
          flames.pos[n * 3 + 2] = spot.z + Math.sin(a) * spread;
          flames.size[n] = (2.1 - t * 1.3) * (0.85 + Math.sin(time * 13 + s * 20) * 0.15);
          flames.alpha[n] = Math.pow(1 - t, 0.6) * 0.75;
          flames.heat[n] = 1 - t;
        }
        for (let i = 0; i < SMOKE_PER; i++) {
          const n = si * SMOKE_PER + i;
          const s = smoke.seed[n];
          const t = (time * 0.11 + i / SMOKE_PER + s * 0.02) % 1;
          const rise = t * 16;
          smoke.pos[n * 3] = spot.x + wind.x * rise * 0.55 + Math.sin(time * 0.7 + s * 20) * 0.5 * t;
          smoke.pos[n * 3 + 1] = 1.7 + rise;
          smoke.pos[n * 3 + 2] = spot.z + wind.z * rise * 0.55 + Math.cos(time * 0.6 + s * 20) * 0.5 * t;
          smoke.size[n] = 2.4 + t * 8.0;
          smoke.alpha[n] = Math.min(1, t * 6) * Math.pow(1 - t, 0.7) * 1.0;
          smoke.heat[n] = t;
        }
        glows[si].opacity = 0.62 + Math.sin(time * 8 + si * 2) * 0.1 + Math.sin(time * 17 + si) * 0.06;
        if (lights[si]) lights[si].intensity = 11 + Math.sin(time * 9 + si) * 2.5 + Math.sin(time * 23 + si * 3) * 1.5;
      });
      dirty(flames);
      dirty(smoke);
    },
  };
}
