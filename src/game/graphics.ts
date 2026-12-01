import {
  ACESFilmicToneMapping,
  DirectionalLight,
  EquirectangularReflectionMapping,
  PCFShadowMap,
  PCFSoftShadowMap,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Uniform,
  Vector2,
  WebGLRenderer,
  type Camera,
  type DirectionalLight as Dir,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mobile, params } from './params';

export type Tier = 'bas' | 'moyen' | 'ultra';

const GRADE = {
  uniforms: {
    tDiffuse: new Uniform(null),
    contrast: new Uniform(1.1),
    saturation: new Uniform(1.14),
    vignette: new Uniform(0.36),
    dof: new Uniform(0),
    resolution: new Uniform(new Vector2(1280, 720)),
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float contrast;
    uniform float saturation;
    uniform float vignette;
    uniform float dof;
    uniform vec2 resolution;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (dof > 0.001) {
        vec2 px = vec2(1.6, 1.6) / resolution;
        vec3 soft = c;
        soft += texture2D(tDiffuse, vUv + px * vec2(1.0, 0.0)).rgb;
        soft += texture2D(tDiffuse, vUv - px * vec2(1.0, 0.0)).rgb;
        soft += texture2D(tDiffuse, vUv + px * vec2(0.0, 1.0)).rgb;
        soft += texture2D(tDiffuse, vUv - px * vec2(0.0, 1.0)).rgb;
        soft /= 5.0;
        float edge = smoothstep(0.22, 0.82, length(vUv - 0.5));
        c = mix(c, soft, edge * dof);
      }
      c = (c - 0.5) * contrast + 0.5;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      float v = smoothstep(0.32, 1.05, length(vUv - 0.5));
      c *= mix(1.0, 0.72, v * vignette);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }
  `,
};

function canonTier(value: string | null): Tier | null {
  if (value === 'bas' || value === 'moyen') return value;
  if (value === 'ultra' || value === 'élevé' || value === 'eleve') return 'ultra';
  return null;
}

export function detectTier(): Tier {
  const forced = canonTier(params.gfx);
  if (forced) return forced;
  const saved = canonTier(localStorage.getItem('butachimie-gfx'));
  if (saved) return saved;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (mobile) return 'moyen';
  if (mem <= 4 || cores <= 4) return 'bas';
  if (cores >= 8 && mem >= 8) return 'ultra';
  return 'moyen';
}

export type Graphics = {
  tier: Tier;
  setTier: (tier: Tier) => void;
  resize: (width: number, height: number) => void;
  syncShadows: (sun: Dir, focusY: number) => void;
  render: () => void;
  envReady: Promise<void>;
};

export function createGraphics(renderer: WebGLRenderer, scene: Scene, camera: Camera): Graphics {
  const far = new DirectionalLight(0xfff2d8, 0);
  far.castShadow = false;
  far.shadow.mapSize.set(2048, 2048);
  far.shadow.bias = -0.0002;
  far.shadow.normalBias = 0.08;
  scene.add(far);
  scene.add(far.target);

  let tier = detectTier();
  let composer = build(renderer, scene, camera, tier);
  const envReady = loadEnv(renderer, scene);

  function applyShadowType(): void {
    renderer.shadowMap.type = tier === 'bas' ? PCFShadowMap : PCFSoftShadowMap;
    renderer.shadowMap.needsUpdate = true;
  }
  applyShadowType();

  return {
    get tier() {
      return tier;
    },
    setTier(next) {
      if (next === tier) return;
      tier = next;
      composer.dispose();
      composer = build(renderer, scene, camera, tier);
      applyShadowType();
      const canvas = renderer.domElement;
      composer.setSize(canvas.width, canvas.height);
    },
    resize(width, height) {
      composer.setSize(width, height);
    },
    syncShadows(sun, focusY) {
      const total = sun.intensity;
      const fit = (light: Dir, half: number, map: number) => {
        if (light.shadow.mapSize.x !== map) light.shadow.mapSize.set(map, map);
        const cam = light.shadow.camera;
        cam.left = -half;
        cam.right = half;
        cam.top = half;
        cam.bottom = -half;
        cam.near = 0.4;
        cam.far = half * 5.5;
        cam.updateProjectionMatrix();
        light.shadow.normalBias = tier === 'ultra' ? 0.06 : 0.04;
        void focusY;
      };
      if (tier === 'ultra') {
        sun.intensity = total * 0.72;
        far.intensity = total * 0.28;
        far.color.copy(sun.color);
        far.position.copy(sun.position);
        far.target.position.copy(sun.target.position);
        far.castShadow = true;
        fit(sun, 14, 2048);
        fit(far, 52, 1024);
      } else if (tier === 'moyen') {
        sun.intensity = total;
        far.intensity = 0;
        far.castShadow = false;
        fit(sun, 18, 1024);
      } else {
        sun.intensity = total;
        far.intensity = 0;
        far.castShadow = false;
        fit(sun, 22, 512);
      }
    },
    render() {
      composer.render();
    },
    envReady,
  };
}

function build(renderer: WebGLRenderer, scene: Scene, camera: Camera, tier: Tier): EffectComposer {
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = tier === 'bas' ? 1.0 : tier === 'moyen' ? 1.06 : 1.12;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const w = renderer.domElement.width || 1280;
  const h = renderer.domElement.height || 720;
  if (tier !== 'bas') {
    const div = tier === 'ultra' ? 1 : 2;
    const gtao = new GTAOPass(scene, camera, Math.max(2, w >> div), Math.max(2, h >> div));
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = tier === 'ultra' ? 0.7 : 0.38;
    gtao.updateGtaoMaterial({ radius: tier === 'ultra' ? 0.55 : 0.36, thickness: 0.65, distanceExponent: 1 });
    composer.addPass(gtao);
    const bloom = new UnrealBloomPass(new Vector2(w, h), tier === 'ultra' ? 0.28 : 0.12, 0.42, 0.72);
    composer.addPass(bloom);
    composer.addPass(tier === 'ultra' ? new SMAAPass() : new FXAAPass());
  }
  const grade = new ShaderPass(new ShaderMaterial(GRADE));
  const gradeUniforms = grade.uniforms as { dof: { value: number }; resolution: { value: Vector2 } };
  gradeUniforms.dof.value = tier === 'ultra' ? 0.42 : 0;
  gradeUniforms.resolution.value.set(w, h);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  return composer;
}

async function loadEnv(renderer: WebGLRenderer, scene: Scene): Promise<void> {
  const hdr = await new RGBELoader().loadAsync('/textures/sky.hdr');
  hdr.mapping = EquirectangularReflectionMapping;
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.62;
  hdr.dispose();
  pmrem.dispose();
}
