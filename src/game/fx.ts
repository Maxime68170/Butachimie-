import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Sprite,
  SpriteMaterial,
} from 'three';
import { detectTier } from './graphics';
import { softCircle } from './materials';

type Puff = { x0: number; z0: number; y: number; speed: number; spread: number; height: number };

export type Fx = {
  object: Group;
  update: (dt: number, night: number) => void;
};

export function createFx(opts: {
  steam: { x: number; y: number; z: number }[];
  smoke: { x: number; y: number; z: number };
  flame: { x: number; y: number; z: number };
  lamps: { x: number; y: number; z: number }[];
}): Fx {
  const object = new Group();
  const soft = softCircle();

  function makePuffs(
    sources: { x: number; y: number; z: number }[],
    countEach: number,
    color: number,
    opacity: number,
    height: number,
  ): { mesh: InstancedMesh; puffs: Puff[] } {
    const total = sources.length * countEach;
    const geo = new PlaneGeometry(1, 1);
    const mat = new MeshBasicMaterial({
      map: soft,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
    });
    const mesh = new InstancedMesh(geo, mat, total);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    const puffs: Puff[] = [];
    const dummy = new Object3D();
    let n = 0;
    for (const source of sources) {
      for (let i = 0; i < countEach; i++) {
        const life = Math.random();
        puffs.push({
          x0: source.x,
          z0: source.z,
          y: life,
          speed: 0.18 + Math.random() * 0.22,
          spread: 0.4 + Math.random() * 1.4,
          height,
        });
        dummy.position.set(source.x, source.y, source.z);
        dummy.scale.setScalar(0.2);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        n++;
      }
    }
    object.add(mesh);
    return { mesh, puffs };
  }

  const tier = detectTier();
  const steamCount = tier === 'bas' ? 10 : tier === 'moyen' ? 18 : 28;
  const steam = makePuffs(opts.steam, steamCount, 0xf7f8f6, 0.22, 18);
  const steamCore = makePuffs(opts.steam, Math.max(6, steamCount >> 1), 0xd5ddd8, 0.16, 9);
  const smoke = makePuffs([opts.smoke], tier === 'bas' ? 10 : 22, 0x8e9498, 0.2, 20);
  const dummy = new Object3D();

  const sparkCount = tier === 'bas' ? 0 : 18;
  const sparkGeo = new BufferGeometry();
  const sparkPos = new Float32Array(Math.max(1, sparkCount) * 3);
  const sparkLife = new Float32Array(Math.max(1, sparkCount));
  for (let i = 0; i < sparkCount; i++) sparkLife[i] = Math.random();
  sparkGeo.setAttribute('position', new BufferAttribute(sparkPos, 3));
  const sparks = new Points(
    sparkGeo,
    new PointsMaterial({
      map: soft,
      color: 0xffb15a,
      size: 0.35,
      transparent: true,
      opacity: tier === 'bas' ? 0 : 0.9,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    }),
  );
  sparks.frustumCulled = false;
  if (sparkCount > 0) object.add(sparks);

  function stepPuffs(
    pack: { mesh: InstancedMesh; puffs: Puff[] },
    sources: { x: number; y: number; z: number }[],
    countEach: number,
    dt: number,
  ): void {
    let n = 0;
    for (let s = 0; s < sources.length; s++) {
      const source = sources[s];
      for (let i = 0; i < countEach; i++) {
        const puff = pack.puffs[n];
        puff.y += dt * puff.speed;
        if (puff.y > 1) puff.y -= 1;
        const grow = 1.2 + puff.y * puff.spread * 3.2;
        const ang = n * 1.7;
        dummy.position.set(
          source.x + Math.cos(ang + puff.y * 4) * puff.y * puff.spread,
          source.y + puff.y * puff.height,
          source.z + Math.sin(ang + puff.y * 3) * puff.y * puff.spread,
        );
        dummy.scale.setScalar(grow);
        dummy.rotation.set(0, puff.y, 0);
        dummy.updateMatrix();
        pack.mesh.setMatrixAt(n, dummy.matrix);
        n++;
      }
    }
    pack.mesh.instanceMatrix.needsUpdate = true;
  }

  const flameMat = new MeshBasicMaterial({
    color: new Color().setRGB(6.5, 2.2, 0.35),
    transparent: true,
    opacity: 0.85,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
  });
  const flameMat2 = flameMat.clone();
  flameMat2.color = new Color().setRGB(4.2, 0.9, 0.12);
  flameMat2.opacity = 0.55;
  const flame = new Mesh(new ConeGeometry(0.7, 3.2, 8), flameMat);
  flame.position.set(opts.flame.x, opts.flame.y + 1.4, opts.flame.z);
  const flame2 = new Mesh(new ConeGeometry(1.15, 4.4, 8), flameMat2);
  flame2.position.copy(flame.position);
  object.add(flame, flame2);
  const glow = new Sprite(
    new SpriteMaterial({
      map: soft,
      color: new Color().setRGB(3.4, 1.1, 0.25),
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  glow.position.set(opts.flame.x, opts.flame.y + 1.6, opts.flame.z);
  glow.scale.set(7, 7, 1);
  object.add(glow);

  const lampPositions = new Float32Array(opts.lamps.length * 3);
  opts.lamps.forEach((lamp, i) => {
    lampPositions[i * 3] = lamp.x;
    lampPositions[i * 3 + 1] = lamp.y;
    lampPositions[i * 3 + 2] = lamp.z;
  });
  const lampGeo = new BufferGeometry();
  lampGeo.setAttribute('position', new BufferAttribute(lampPositions, 3));
  const lampPoints = new Points(
    lampGeo,
    new PointsMaterial({
      map: soft,
      color: 0xffd9a0,
      size: 8,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  lampPoints.frustumCulled = false;
  object.add(lampPoints);

  let time = 0;
  return {
    object,
    update(dt, night) {
      time += dt;
    stepPuffs(steam, opts.steam, steamCount, dt);
    stepPuffs(steamCore, opts.steam, Math.max(6, steamCount >> 1), dt);
    stepPuffs(smoke, [opts.smoke], tier === 'bas' ? 10 : 22, dt);
      const flick = 0.85 + Math.sin(time * 17) * 0.08 + Math.sin(time * 29) * 0.06;
      flame.scale.set(flick, 0.9 + flick * 0.3, flick);
      flame2.scale.set(flick * 1.05, 0.85 + Math.sin(time * 13) * 0.15, flick * 1.05);
      glow.scale.setScalar(6.2 + flick);
      (lampPoints.material as PointsMaterial).opacity = night * 0.95;
      if (sparkCount > 0) {
        const attr = sparkGeo.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          sparkLife[i] += dt * (0.8 + (i % 5) * 0.15);
          if (sparkLife[i] > 1) sparkLife[i] -= 1;
          const life = sparkLife[i];
          const ang = i * 1.7;
          attr.setXYZ(
            i,
            opts.flame.x + Math.cos(ang) * life * 1.4,
            opts.flame.y + 1.2 + life * 3.4,
            opts.flame.z + Math.sin(ang) * life * 1.4,
          );
        }
        attr.needsUpdate = true;
      }
    },
  };
}
