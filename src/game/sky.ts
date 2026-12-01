import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
  type Scene,
} from 'three';
import { applyNight, softCircle } from './materials';
import { clamp, smoothstep } from './math';

export type Atmosphere = {
  sun: DirectionalLight;
  fill: DirectionalLight;
  update: (hours: number, target: Vector3, dt: number) => void;
  night: number;
};

export function createAtmosphere(scene: Scene): Atmosphere {
  const hemi = new HemisphereLight(0xc5daf0, 0x7a6a52, 0.72);
  scene.add(hemi);

  const sun = new DirectionalLight(0xfff2d8, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new DirectionalLight(0xe7eef8, 0.45);
  scene.add(fill);
  scene.add(fill.target);

  const fog = new Fog(0xd5e6f2, 28, 190);
  scene.fog = fog;

  const skyGeo = new SphereGeometry(340, 28, 22);
  const skyMat = new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false });
  const sky = new Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  const skyColors = new Float32Array(skyGeo.attributes.position.count * 3);
  skyGeo.setAttribute('color', new BufferAttribute(skyColors, 3));

  const starPositions: number[] = [];
  for (let i = 0; i < 160; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * 0.7;
    const r = 320;
    starPositions.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new BufferAttribute(new Float32Array(starPositions), 3));
  const stars = new Points(
    starGeo,
    new PointsMaterial({
      color: 0xffffff,
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = -8;
  scene.add(stars);

  const sunDisc = new Mesh(
    new CircleGeometry(14, 24),
    new MeshBasicMaterial({ color: 0xfff1c2, fog: false, depthWrite: false, side: DoubleSide }),
  );
  sunDisc.renderOrder = -6;
  scene.add(sunDisc);
  const moonDisc = new Mesh(
    new CircleGeometry(8, 20),
    new MeshBasicMaterial({ color: 0xdfe7f4, fog: false, depthWrite: false, side: DoubleSide }),
  );
  moonDisc.renderOrder = -6;
  scene.add(moonDisc);

  const cloudMat = new MeshBasicMaterial({
    map: softCircle(),
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: DoubleSide,
  });
  const clouds: Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const cloud = new Mesh(new PlaneGeometry(46 + (i % 3) * 16, 20 + (i % 2) * 8), cloudMat);
    cloud.position.set(-80 + i * 38, 62 + (i % 3) * 8, -40 + (i % 2) * 50);
    cloud.renderOrder = -4;
    scene.add(cloud);
    clouds.push(cloud);
  }

  const zenith = new Color();
  const horizon = new Color();
  const nadir = new Color();
  const sunColor = new Color();
  const tmp = new Color();
  const sunDir = new Vector3();
  const dayZ = new Color(0x3d82cc);
  const dayH = new Color(0xd7e7f4);
  const dayN = new Color(0xb7c6b0);
  const setZ = new Color(0x24365f);
  const setH = new Color(0xf0a05a);
  const nightZ = new Color(0x070b14);
  const nightH = new Color(0x1a2438);
  const nightN = new Color(0x0c1018);

  let night = 0;

  function paintSky(): void {
    const pos = skyGeo.attributes.position;
    const col = skyGeo.attributes.color as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 340;
      if (ny >= 0) tmp.copy(horizon).lerp(zenith, smoothstep(-0.02, 0.62, ny));
      else tmp.copy(horizon).lerp(nadir, smoothstep(0, -0.45, ny));
      col.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    col.needsUpdate = true;
  }

  return {
    sun,
    fill,
    get night() {
      return night;
    },
    update(hours, target, dt) {
      const t = ((hours - 6) / 12) * Math.PI;
      const elev = Math.sin(t);
      const day = smoothstep(-0.08, 0.22, elev);
      const sunset = Math.exp(-((hours - 18.4) ** 2) / 1.1) + Math.exp(-((hours - 6.1) ** 2) / 1.2) * 0.7;
      night = 1 - day;
      zenith.copy(nightZ).lerp(dayZ, day).lerp(setZ, sunset * (1 - day * 0.3));
      horizon.copy(nightH).lerp(dayH, day).lerp(setH, clamp(sunset, 0, 1));
      nadir.copy(nightN).lerp(dayN, day);
      sunColor.set(0xfff4dc).lerp(new Color(0xffb060), clamp(sunset, 0, 1));

      const az = t;
      const y = Math.max(elev, -0.2);
      sunDir.set(Math.cos(az), y, Math.sin(az) * 0.35).normalize();
      const lightY = Math.max(0.38, elev);
      const lightDir = sunDir.clone();
      lightDir.y = lightY;
      lightDir.normalize();

      const gx = Math.round(target.x * 2) / 2;
      const gz = Math.round(target.z * 2) / 2;
      sun.target.position.set(gx, target.y, gz);
      sun.position.set(gx, target.y, gz).addScaledVector(lightDir, 48);
      sun.color.copy(day > 0.15 ? sunColor : new Color(0xb9c8e8));
      sun.intensity = day > 0.15 ? 1.25 + day * 1.05 : 0.28;
      hemi.color.copy(zenith).multiplyScalar(1.05);
      hemi.groundColor.set(day > 0.2 ? 0x6d6248 : 0x12100e);
      hemi.intensity = 0.18 + day * 0.3;
      scene.environmentIntensity = 0.28 + day * 0.48;
      fog.color.copy(horizon);
      fog.near = 48 + day * 20;
      fog.far = 180 + day * 110;
      (stars.material as PointsMaterial).opacity = night * 0.95;
      sunDisc.position.copy(sunDir).multiplyScalar(250);
      sunDisc.lookAt(0, 0, 0);
      (sunDisc.material as MeshBasicMaterial).color.copy(sunColor);
      sunDisc.visible = day > 0.05;
      const moonDir = sunDir.clone().multiplyScalar(-1);
      moonDir.y = Math.abs(moonDir.y) + 0.15;
      moonDir.normalize();
      moonDisc.position.copy(moonDir).multiplyScalar(250);
      moonDisc.lookAt(0, 0, 0);
      moonDisc.visible = night > 0.35;
      cloudMat.opacity = 0.15 + day * 0.45;
      for (const cloud of clouds) {
        cloud.position.x += dt * 1.4;
        if (cloud.position.x > 160) cloud.position.x = -160;
        cloud.lookAt(target.x, cloud.position.y, target.z);
      }
      paintSky();
      applyNight(night);
    },
  };
}

export function aimFill(fill: DirectionalLight, cameraPos: Vector3, target: Vector3): void {
  fill.position.copy(cameraPos);
  fill.target.position.copy(target);
}
