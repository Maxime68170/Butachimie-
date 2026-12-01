import {
  ACESFilmicToneMapping,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  SpotLight,
  SRGBColorSpace,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { AudioBus } from './audio';
import { createCharacter } from './character';
import { damp, dampAngle, formatHour } from './math';
import type { Hud } from './hud';
import { createInput, type FrameInput } from './input';
import { mobile, params } from './params';
import { createPlayer } from './player';
import { insideControl, ROOM } from './controlroom';
import { insideLab, LAB } from './lab';
import { buildWorld } from './plant';
import { clearSave, loadSave, writeSave } from './save';
import { aimFill, createAtmosphere } from './sky';
import { createGraphics, type Tier } from './graphics';

const ZERO_INPUT: FrameInput = {
  moveX: 0, moveY: 0, mag: 0, run: false, jump: false, lookX: 0, lookY: 0, lookHeld: false,
};

export type DebugAPI = {
  ready: boolean;
  fps: number;
  tris: number;
  draws: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cam: number;
  count: number;
  total: number;
  grounded: boolean;
  spots: ReturnType<typeof buildWorld>['spots'];
  setStick: (x: number, y: number, run?: boolean) => void;
  clearStick: () => void;
  jump: () => void;
  place: (x: number, y: number, z: number, yaw?: number) => void;
  setLook: (yaw: number) => void;
};

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly world = buildWorld();
  private readonly character = createCharacter();
  private readonly player;
  private readonly atmosphere;
  private readonly input;
  private playing = false;
  private hours = 17.35;
  private camYaw = 0;
  private followYaw = 0;
  private lookYaw = 0;
  private lookHold = 0;
  private camPitch = 0.42;
  private readonly restPitch = 0.42;
  private readonly camPos = new Vector3();
  private readonly look = new Vector3();
  private readonly desired = new Vector3();
  private readonly scratch = new Vector3();
  private pr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  private playTime = 0;
  private fpsWindow = 0;
  private fpsFrames = 0;
  private fps = 0;
  private drops = 0;
  private last = performance.now();
  private cinematic = 0;
  private menuYaw = 0.4;
  private readonly podium = new Group();
  private readonly menuKey = new SpotLight(0xfff1dc, 0, 14, Math.PI / 5, 0.6, 1);
  private collectedIds: string[];
  private graphics!: ReturnType<typeof createGraphics>;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly hud: Hud,
    private readonly audio: AudioBus,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: !mobile,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: true,
      preserveDrawingBuffer: Boolean(params.shot),
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setPixelRatio(this.pr);
    this.camera = new PerspectiveCamera(mobile ? 66 : 58, 1, 0.08, 420);
    this.resize();
    this.scene.add(this.world.group);
    this.scene.add(this.character.root);
    this.buildPodium();
    this.atmosphere = createAtmosphere(this.scene);
    this.graphics = createGraphics(this.renderer, this.scene, this.camera);
    this.applyTierScale(this.graphics.tier);
    this.bindGfx();
    this.resize();
    if (params.reset) clearSave();
    this.collectedIds = loadSave();
    this.world.checkpoints.defs.forEach((def, index) => {
      if (this.collectedIds.includes(def.id)) this.world.checkpoints.setCollected(index, true);
    });
    const spawn = this.world.spots.spawn;
    this.player = createPlayer(spawn.x, spawn.z, spawn.yaw, this.world.collision);
    this.followYaw = spawn.yaw + Math.PI;
    this.camYaw = this.followYaw;
    this.input = createInput(hud.joystick, hud.knob);
    this.hud.setCount(this.collectedCount(), this.world.checkpoints.defs.length);
    this.syncBody();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    const touch = params.touch || mobile;
    document.body.classList.toggle('touch', touch);
    if (params.debug) {
      const api: DebugAPI = {
        ready: true,
        fps: 0,
        tris: 0,
        draws: 0,
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        yaw: this.player.yaw,
        cam: this.camYaw,
        count: this.collectedCount(),
        total: this.world.checkpoints.defs.length,
        grounded: true,
        spots: this.world.spots,
        setStick: (x, y, run) => this.input.setVirtual({ x, y, run }),
        clearStick: () => this.input.setVirtual(null),
        jump: () => this.input.pulseJump(),
        place: (x, y, z, yaw) => {
          this.player.place(x, y, z, yaw);
          this.lookYaw = 0;
          this.followYaw = this.player.yaw + Math.PI;
          this.camYaw = this.followYaw;
          this.syncBody();
        },
        setLook: (yaw: number) => {
          this.lookYaw = yaw;
          this.lookHold = 60;
          this.camYaw = this.followYaw + this.lookYaw;
        },
      };
      Object.defineProperties(api, {
        fps: { get: () => this.fps },
        tris: { get: () => this.renderer.info.render.triangles },
        draws: { get: () => this.renderer.info.render.calls },
        x: { get: () => this.player.x },
        y: { get: () => this.player.y },
        z: { get: () => this.player.z },
        yaw: { get: () => this.player.yaw },
        cam: { get: () => this.camYaw },
        count: { get: () => this.collectedCount() },
        grounded: { get: () => this.player.grounded },
      });
      window.__nordchim = api;
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  start(): void {
    if (this.playing) return;
    this.playing = true;
    this.input.enable();
    const touch = params.touch || mobile || window.matchMedia('(pointer: coarse)').matches;
    this.hud.begin(touch);
    this.hud.setCount(this.collectedCount(), this.world.checkpoints.defs.length);
    this.hud.setClock(formatHour(this.hours));
    this.hud.showHint(
      touch
        ? 'Joystick à gauche : avancer. Glisser à droite pour regarder autour, la caméra revient derrière vous.'
        : 'ZQSD ou WASD, Maj pour courir. La souris regarde autour, puis la caméra revient dans le dos. Espace : sauter.',
    );
    window.setTimeout(() => this.hud.hideHint(), 8000);
    if (this.collectedCount() === this.world.checkpoints.defs.length) this.hud.complete(true);
    if (!touch) {
      const canvas = this.renderer.domElement;
      canvas.addEventListener('pointerdown', () => {
        if (document.pointerLockElement) return;
        void canvas.requestPointerLock();
      });
    }
  }

  replay(): void {
    clearSave();
    this.collectedIds = [];
    this.world.checkpoints.defs.forEach((_, index) => this.world.checkpoints.setCollected(index, false));
    const spawn = this.world.spots.spawn;
    this.player.place(spawn.x, 0, spawn.z, spawn.yaw);
    this.lookYaw = 0;
    this.followYaw = spawn.yaw + Math.PI;
    this.camYaw = this.followYaw;
    this.hud.complete(false);
    this.hud.setCount(0, this.world.checkpoints.defs.length);
    this.syncBody();
  }

  private collectedCount(): number {
    return this.world.checkpoints.collected.filter(Boolean).length;
  }

  private applyTierScale(tier: Tier): void {
    const dpr = window.devicePixelRatio || 1;
    this.pr = tier === 'ultra' ? Math.min(dpr, 1.5) : tier === 'moyen' ? Math.min(dpr, 1.25) : Math.min(dpr, mobile ? 1 : 1.15);
  }

  private bindGfx(): void {
    const root = document.getElementById('gfx');
    const paint = (tier: Tier) => {
      root?.querySelectorAll('button').forEach((button) => {
        button.setAttribute('aria-pressed', button.dataset.tier === tier ? 'true' : 'false');
      });
    };
    paint(this.graphics.tier);
    root?.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('button');
      const tier = button?.dataset.tier;
      if (tier !== 'bas' && tier !== 'moyen' && tier !== 'ultra') return;
      this.graphics.setTier(tier);
      this.applyTierScale(tier);
      localStorage.setItem('butachimie-gfx', tier);
      paint(tier);
      this.resize();
    });
  }

  private resize(): void {
    const w = window.visualViewport?.width ?? window.innerWidth;
    const h = window.visualViewport?.height ?? window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.graphics?.resize(this.renderer.domElement.width, this.renderer.domElement.height);
  }

  private buildPodium(): void {
    const disc = new Mesh(
      new CylinderGeometry(1.15, 1.25, 0.08, 40),
      new MeshStandardMaterial({ color: 0x1a2230, roughness: 0.4, metalness: 0.55 }),
    );
    disc.position.y = 0.04;
    disc.receiveShadow = true;
    const ring = new Mesh(
      new TorusGeometry(1.05, 0.025, 8, 40),
      new MeshStandardMaterial({ color: 0xfaca30, roughness: 0.35, metalness: 0.4 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    this.podium.add(disc, ring);
    this.podium.position.set(1.55, 0, 112);
    this.scene.add(this.podium);
    this.menuKey.position.set(0.1, 3.1, 114.8);
    this.menuKey.target.position.set(1.55, 1.1, 112);
    this.menuKey.castShadow = false;
    this.scene.add(this.menuKey, this.menuKey.target);
    const rim = new SpotLight(0x9ec4ff, 0, 10, Math.PI / 6, 0.8, 1);
    rim.position.set(3.2, 2.2, 110.4);
    rim.target.position.set(1.55, 1.2, 112);
    this.scene.add(rim, rim.target);
    this.menuKey.userData.rim = rim;
  }

  private presentMenu(dt: number): void {
    this.menuYaw += dt * 0.35;
    this.podium.visible = true;
    this.character.root.position.set(1.55, 0, 112);
    this.character.setYaw(this.menuYaw);
    const rim = this.menuKey.userData.rim as SpotLight | undefined;
    if (rim) rim.intensity = 12;
  }

  private syncBody(): void {
    this.podium.visible = false;
    const rim = this.menuKey.userData.rim as SpotLight | undefined;
    if (rim) rim.intensity = 0;
    this.character.root.position.set(this.player.x, this.player.y, this.player.z);
    this.character.setYaw(this.player.yaw);
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!document.hidden) {
      this.cinematic += dt;
      if (this.playing) this.playTime += dt;
      const input = this.playing ? this.input.read() : ZERO_INPUT;
      if (this.playing) {
        const sens = window.matchMedia('(pointer: coarse)').matches ? 0.0055 : 0.003;
        const looking = input.lookHeld || Math.abs(input.lookX) + Math.abs(input.lookY) > 0;
        if (looking) {
          this.lookYaw = Math.max(-1.15, Math.min(1.15, this.lookYaw - input.lookX * sens));
          this.camPitch = Math.max(0.22, Math.min(1.05, this.camPitch + input.lookY * sens));
          this.lookHold = 0.35;
        } else {
          this.lookHold = Math.max(0, this.lookHold - dt);
        }
        if (!looking && this.lookHold <= 0) {
          this.lookYaw = dampAngle(this.lookYaw, 0, 5, dt);
          this.camPitch = damp(this.camPitch, this.restPitch, 2.4, dt);
        }
        this.world.simulate(dt, this.player.x, this.player.z);
        this.player.step(dt, input, this.world.collision, this.camYaw);
        this.followYaw = dampAngle(this.followYaw, this.player.yaw + Math.PI, 7, dt);
        this.camYaw = this.followYaw + this.lookYaw;
        this.collect();
      } else {
        this.world.simulate(dt, 0, 30);
      }
      if (this.playing) this.syncBody();
      else this.presentMenu(dt);
      this.character.update({
        dt,
        speed: this.playing ? this.player.speed : 0,
        moving: this.playing && this.player.speed > 0.2,
        grounded: true,
        vy: this.playing ? this.player.vy : 0,
        running: this.playing && this.player.running,
      });
      this.updateCamera(dt);
      const focus = this.scratch.set(this.player.x, this.player.y + 1.2, this.player.z);
      this.atmosphere.update(this.hours, focus, dt);
      aimFill(this.atmosphere.fill, this.camera.position, focus);
      this.world.update(dt, this.atmosphere.night);
      this.graphics.syncShadows(this.atmosphere.sun, focus.y);
      if (this.playing) {
        this.hud.setClock(formatHour(this.hours));
        this.drawMap();
        this.drawMarkers();
        this.adapt(dt);
      }
      this.graphics.render();
      const frames = this.renderer.info.render;
      this.fpsFrames += 1;
      this.fpsWindow += dt;
      if (this.fpsWindow >= 0.5) {
        this.fps = this.fpsFrames / this.fpsWindow;
        this.fpsFrames = 0;
        this.fpsWindow = 0;
      }
      void frames;
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  private adapt(dt: number): void {
    if (params.shot || params.gfx || this.playTime < 8 || this.drops >= 2) return;
    if (this.fps > 0 && this.fps < 50 && this.pr > 0.8) {
      this.pr = Math.max(0.75, this.pr * 0.85);
      this.drops += 1;
      this.resize();
    }
    void dt;
  }

  private collect(): void {
    const index = this.world.checkpoints.indexNear(this.player.x, this.player.y, this.player.z);
    if (index < 0) return;
    const def = this.world.checkpoints.defs[index];
    this.world.checkpoints.setCollected(index, true);
    this.collectedIds.push(def.id);
    writeSave(this.collectedIds);
    this.hud.setCount(this.collectedCount(), this.world.checkpoints.defs.length);
    this.hud.toast(`Vérifié · ${def.name}`);
    this.audio.confirm();
    navigator.vibrate?.(12);
    if (this.collectedCount() === this.world.checkpoints.defs.length) this.hud.complete(true);
  }

  private updateCamera(dt: number): void {
    const px = this.player.x;
    const py = this.player.y;
    const pz = this.player.z;
    if (!this.playing) {
      this.desired.set(0.15, 1.45, 115.6);
      this.look.set(1.55, 1.05, 112);
      this.menuKey.intensity = 28;
    } else {
      this.menuKey.intensity = 0;
      const inside = insideControl(px, pz, 0.4) || insideLab(px, pz, 0.4);
      const dist = inside ? 2.7 : 6.6;
      const cp = Math.cos(this.camPitch);
      this.desired.set(
        px + Math.sin(this.camYaw) * cp * dist,
        py + 0.35 + Math.sin(this.camPitch) * dist,
        pz + Math.cos(this.camYaw) * cp * dist,
      );
      this.look.set(px, py + 1.4, pz);
      this.resolveCamera(this.look, this.desired);
    }
    const k = 1 - Math.exp(-5 * dt);
    if (this.camPos.lengthSq() === 0) this.camPos.copy(this.desired);
    this.camPos.lerp(this.desired, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.look);
  }

  private resolveCamera(from: Vector3, to: Vector3): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.2) return;
    const steps = Math.ceil(len / 0.45);
    let safe = 1.4 / len;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      const z = from.z + dz * t;
      if (this.world.collision.solid(x, y, z, 0.25)) {
        safe = Math.max(1.4 / len, (i - 1) / steps);
        break;
      }
      safe = t;
    }
    to.set(from.x + dx * safe, Math.max(from.y + dy * safe, this.player.y + 0.8), from.z + dz * safe);
  }

  private drawMap(): void {
    const canvas = this.hud.map;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const x0 = -120;
    const x1 = 120;
    const z0 = -100;
    const z1 = 130;
    const px = (x: number) => ((x - x0) / (x1 - x0)) * w;
    const py = (z: number) => ((z - z0) / (z1 - z0)) * h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#6d7870';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8d949c';
    ctx.fillRect(px(-110), py(-90), px(110) - px(-110), py(90) - py(-90));
    ctx.fillStyle = '#3a4046';
    ctx.fillRect(px(-5), py(-84), px(5) - px(-5), py(120) - py(-84));
    ctx.fillRect(px(-100), py(4), px(100) - px(-100), py(12) - py(4));
    for (let i = 0; i < this.world.checkpoints.defs.length; i++) {
      const d = this.world.checkpoints.defs[i];
      ctx.fillStyle = this.world.checkpoints.collected[i] ? '#3ecf8e' : '#ffd15a';
      ctx.beginPath();
      ctx.arc(px(d.x), py(d.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const fx = Math.sin(this.player.yaw);
    const fz = Math.cos(this.player.yaw);
    const ox = px(this.player.x);
    const oy = py(this.player.z);
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath();
    ctx.moveTo(ox + fx * 8, oy + fz * 8);
    ctx.lineTo(ox - fx * 5 + fz * 5, oy - fz * 5 - fx * 5);
    ctx.lineTo(ox - fx * 5 - fz * 5, oy - fz * 5 + fx * 5);
    ctx.closePath();
    ctx.fill();
  }

  private drawMarkers(): void {
    const host = this.hud.markers;
    const defs = this.world.checkpoints.defs;
    const bounds = insideControl(this.player.x, this.player.z)
      ? ROOM
      : insideLab(this.player.x, this.player.z)
        ? LAB
        : null;
    const ranked = defs
      .map((def, index) => ({ def, index, d: Math.hypot(def.x - this.player.x, def.z - this.player.z) }))
      .filter((item) => !this.world.checkpoints.collected[item.index])
      .filter((item) => {
        if (!bounds) return true;
        return item.def.x > bounds.minX && item.def.x < bounds.maxX && item.def.z > bounds.minZ && item.def.z < bounds.maxZ;
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    while (host.children.length < 3) {
      const el = document.createElement('div');
      el.className = 'marker';
      host.appendChild(el);
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < 3; i++) {
      const el = host.children[i] as HTMLElement;
      const item = ranked[i];
      if (!item) {
        el.hidden = true;
        continue;
      }
      this.scratch.set(item.def.x, item.def.y + 1.4, item.def.z).project(this.camera);
      const behind = this.scratch.z > 1;
      let sx = (this.scratch.x * 0.5 + 0.5) * w;
      let sy = (-this.scratch.y * 0.5 + 0.5) * h;
      const onScreen = !behind && sx > 24 && sy > 70 && sx < w - 24 && sy < h - 120;
      if (!onScreen) {
        if (behind) {
          sx = w - sx;
          sy = h - sy;
        }
        const cx = w / 2;
        const cy = h / 2;
        const vx = sx - cx;
        const vy = sy - cy;
        const limit = Math.min((w * 0.45) / Math.max(Math.abs(vx), 1), (h * 0.38) / Math.max(Math.abs(vy), 1));
        sx = cx + vx * Math.min(1, limit);
        sy = cy + vy * Math.min(1, limit);
        el.classList.add('off');
        el.textContent = '›';
      } else if (item.d < 28) {
        el.classList.remove('off');
        el.textContent = item.def.name;
      } else {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
    }
  }
}

declare global {
  interface Window {
    __nordchim?: DebugAPI;
  }
}
