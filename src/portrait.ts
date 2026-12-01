import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import '@fontsource/barlow-condensed/latin-700.css';
import { createCharacter } from './game/character';
import { loadWorker } from './game/worker';

const canvas = document.querySelector('canvas');
if (!canvas) throw new Error('canvas');

const view = new URLSearchParams(location.search).get('view') ?? 'front';
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0xd5d6d8, 1);

const scene = new Scene();
scene.background = new Color(0xd5d6d8);
scene.add(new HemisphereLight(0xf2f4f6, 0xb7b1a8, 0.85));

const key = new DirectionalLight(0xfff6ea, 2.6);
key.position.set(-2.2, 4.5, 3.4);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 0.2;
key.shadow.camera.far = 12;
key.shadow.camera.left = -3;
key.shadow.camera.right = 3;
key.shadow.camera.top = 3;
key.shadow.camera.bottom = -3;
key.shadow.bias = -0.0002;
scene.add(key);
scene.add(key.target);

const fill = new DirectionalLight(0xd7e4f2, 0.7);
fill.position.set(2.4, 2.2, 2.2);
scene.add(fill);

const rim = new DirectionalLight(0xffe0c2, 0.55);
rim.position.set(0.2, 2.4, -2.6);
scene.add(rim);

const ground = new Mesh(
  new PlaneGeometry(12, 12),
  new MeshStandardMaterial({ color: 0xc8c9cc, roughness: 0.92 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

await loadWorker();
const character = createCharacter();
if (view === 'threeq') character.setYaw(-0.42);
scene.add(character.root);
key.target.position.set(0, 1.1, 0);

const camera = new PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.05, 30);
if (view === 'threeq') camera.position.set(1.05, 1.2, 3.7);
else camera.position.set(0.04, 1.16, 3.9);
camera.lookAt(0, 1.08, 0.05);

let frames = 0;
function tick() {
  const dt = 1 / 60;
  character.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
  renderer.render(scene, camera);
  frames += 1;
  if (frames > 8) {
    (window as unknown as { __portraitReady?: boolean }).__portraitReady = true;
  }
  requestAnimationFrame(tick);
}

if (document.fonts) {
  void document.fonts.ready.then(() => tick());
} else {
  tick();
}
