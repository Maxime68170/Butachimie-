import {
  ACESFilmicToneMapping,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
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
import { createCharacter } from './character';
import { createBubbles, type Bubbles } from './bubbles';
import { createLife, type Life, type LifeSpots } from './life';
import { createAirfield, type Airfield } from './plane';
import { enhance, packLook, unpackLook, type EmoteName, type Extras } from './persona';
import { createTalkUi, type TalkUi } from './talkui';
import { CAR_COUNT, createVehicles, type Vehicles } from './vehicles';
import { VOICES, LINES, WHEEL_PHRASES, type AudioBus, type Surface, type VoiceId } from './audio';
import { damp, dampAngle, formatHour } from './math';
import type { Hud } from './hud';
import { createInput, type FrameInput } from './input';
import { mobile, params } from './params';
import type { Net } from './net';
import { createPlayer } from './player';
import { buildLadders, CLIMB_SPEED, createClimber, type Climber, type Ladder } from './ladders';
import { createRemotes } from './remotes';
import { insideControl, insideLec, SDC_DOORS } from './controlroom';
import { createVisits, visitAt, VISITS, type Visits } from './visits';
import { bounds, FENCE, pads, roads, spawn as mapSpawn, zones } from './layout';
import { buildWorld } from './plant';
import { clearSave, loadLookCode, loadSave, writeLookCode } from './save';
import { aimFill, createAtmosphere } from './sky';
import { createGraphics, type Tier } from './graphics';

function readSens(): number {
  const raw = Number(localStorage.getItem('butachimie-sens'));
  if (!Number.isFinite(raw)) return 32;
  return Math.max(12, Math.min(100, raw));
}

function formatMission(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const ZERO_INPUT: FrameInput = {
  moveX: 0, moveY: 0, mag: 0, run: false, jump: false, act: false, lookX: 0, lookY: 0, lookHeld: false, lookPad: false, gas: 0, brake: 0, keyGas: 0,
};

/** Pause after the last on-foot look input before the camera eases back behind Jeff. */
const FOOT_RECENTER_HOLD = 0.22;
/** Exponential damping rate (1/s) of that recentering. Cars keep their own rates. */
const FOOT_RECENTER_LAMBDA = 8;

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
  room: string | null;
  nick: string;
  speed: number;
  running: boolean;
  peers: Array<{ id: string; name: string; x: number; y: number; z: number; yaw: number; anim: string }>;
  remoteDebug: Array<{ name: string; n: number; lastZ: number | null; shownZ: number | null; present: boolean }>;
  spots: ReturnType<typeof buildWorld>['spots'];
  setStick: (x: number, y: number, run?: boolean) => void;
  clearStick: () => void;
  jump: () => void;
  place: (x: number, y: number, z: number, yaw?: number) => void;
  setLook: (yaw: number) => void;
  /** Apply a look delta as if the mouse had moved (dx, dy) pixels. */
  nudgeLook: (dx: number, dy: number) => void;
  orbit: number;
  frame: (pitch: number, look: number, dist: number) => void;
  overview: (x: number | null, z?: number, height?: number, fov?: number) => void;
  /** Flood-fill walkable ground from a point; distance from each valve to the nearest reachable cell. */
  valvePositions: () => Array<{ id: string; x: number; y: number; z: number }>;
  blockedHere: () => boolean;
  reach: (x: number, z: number) => { cells: number; valves: Array<{ id: string; d: number }>; spots: Record<string, boolean> };
  setMenuYaw: (yaw: number) => void;
  dismiss: () => void;
  setMission: (seconds: number) => void;
  closeValves: (n: number) => void;
  /** Same path as the line buttons (cooldown included). */
  sayLine: (id: string) => boolean;
  doEmote: (name: string) => void;
  foreman: () => void;
  life: () => Record<string, unknown>;
  bubbles: number;
  lookCode: number;
  muted: boolean;
  /** Jeff is inside the LEC walls. */
  inside: boolean;
  /** Jeff is inside the LEC or a visit building (no sprint). */
  indoor: boolean;
  /** Ladder Jeff hangs on (null when walking). */
  climb: { ladder: string | null; y: number };
  audio: () => { leakTarget: number; leak: number; running: boolean; cowboyAsked: number; cowboyPlayed: number };
  ladders: () => Array<{ id: string; x: number; z: number; base: number; top: number; deck: boolean; speed: number }>;
  /** Walkable grid from (sx, sz): 0 blocked, 1 outdoors, 2 indoors (walk only), base64. */
  navGrid: (sx: number, sz: number) => { x0: number; z0: number; S: number; nx: number; nz: number; data: string };
  use: () => void;
  visits: () => Record<string, unknown>;
  visitPrompt: () => string | null;
  honk: () => void;
  carState: { local: number; seat: number };
  cars: () => Array<{ x: number; z: number; yaw: number; speed: number; seats: Array<string | null> }>;
  lec: { doors: typeof SDC_DOORS };
  say: { sent: number; heard: number; last: string | null };
};

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly world = buildWorld();
  private readonly character = createCharacter();
  private readonly player;
  private readonly ladders: Ladder[];
  private readonly climber: Climber;
  private readonly remotes;
  private readonly atmosphere;
  private readonly input;
  private playing = false;
  private hours = 17.35;
  private camYaw = 0;
  private overview: { x: number; z: number; h: number; fov: number } | null = null;
  private baseFov = 58;
  private followYaw = 0;
  /** World-space camera yaw on foot (mouse/gamepad orbit). */
  private orbitYaw = 0;
  private lookYaw = 0;
  private lookYawTarget = 0;
  private touchUi = false;
  private pitchTarget = 0.42;
  private sens = readSens();
  private lookHold = 0;
  private camPitch = 0.42;
  private readonly restPitch = 0.42;
  private shotPitch: number | null = null;
  private shotDist = 0;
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
  private menuYaw = 0.35;
  private menuSpin = 0.35;
  private shotSnap = false;
  private briefing = false;
  private free = false;
  private missionTime = 300;
  private missionOver = false;
  private shake = 0;
  private readonly fire = new Group();
  private readonly podium = new Group();
  private readonly menuKey = new SpotLight(0xfff1dc, 0, 14, Math.PI / 5, 0.6, 1);
  private collectedIds: string[];
  private readonly extras: Extras;
  private readonly bubbles: Bubbles;
  private readonly talk: TalkUi;
  private readonly life: Life;
  private lookCode = 0;
  private readonly vehicles: Vehicles;
  private readonly visits: Visits;
  private readonly air: Airfield;
  private pendingPilot = false;
  private localCar = -1;
  private mySeat = -1;
  private pendingSeat: { car: number; seat: number; at: number } | null = null;
  private lastHorn = 0;
  private lastSay = -1e9;
  private stride = 0;
  private sayStats = { sent: 0, heard: 0, last: null as string | null };
  private graphics!: ReturnType<typeof createGraphics>;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly hud: Hud,
    private readonly audio: AudioBus,
    private readonly net: Net,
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
    this.baseFov = this.camera.fov;
    this.resize();
    this.scene.add(this.world.group);
    this.scene.add(this.fire);
    this.scene.add(this.character.root);
    this.remotes = createRemotes(this.scene);
    this.extras = enhance(this.character);
    this.bubbles = createBubbles(hud.bubbles, this.camera);
    this.talk = createTalkUi();
    this.lookCode = loadLookCode();
    this.extras.setLook(unpackLook(this.lookCode));
    this.talk.setLook(unpackLook(this.lookCode));
    this.talk.setMuted(this.audio.muted());
    this.talk.onMute(() => this.audio.toggleMute());
    this.talk.onSay((id) => this.sayLine(id));
    this.talk.onEmote((name) => this.playEmote(name));
    this.talk.onLook((look) => {
      this.lookCode = packLook(look);
      writeLookCode(this.lookCode);
      this.extras.setLook(look);
      this.net.sendLook(this.lookCode);
    });
    this.net.sendLook(this.lookCode);
    this.vehicles = createVehicles();
    this.visits = createVisits(this.world.collision, {
      toast: (text) => this.hud.toast(text),
      sfx: (kind, at) => this.audio.sfx(kind, at),
    });
    const talkers: LifeSpots['talkers'] = [
      ...this.world.life.bosses.map((b) => ({ x: b.x, z: b.z, voices: b.voices, r: b.r ?? 4.6, h: b.h ?? 1.55, turn: b.turn })),
      ...this.visits.npcs,
    ];
    this.life = createLife({ ...this.world.life, talkers }, {
      audio: this.audio,
      bubble: (key, text, where, ms) => this.bubbles.show(key, text, where, ms, 'npc'),
      shake: (seconds) => {
        this.shake = Math.max(this.shake, seconds);
      },
      collision: this.world.collision,
    });
    this.scene.add(this.life.object);
    this.audio.setFires(this.world.life.fires);
    this.scene.add(this.vehicles.object);
    this.world.collision.setVehicles(this.vehicles.boxes(-1));
    this.scene.add(this.visits.object);
    this.air = createAirfield(this.world.collision);
    this.scene.add(this.air.object);
    this.hud.onUse(() => this.useAction());
    this.hud.onHorn(() => this.honk());
    window.addEventListener('keydown', (event) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (!this.playing || tag === 'INPUT' || tag === 'TEXTAREA' || event.repeat) return;
      if (event.code === 'KeyF') this.useAction();
      else if (event.code === 'KeyH') this.honk();
    });
    this.net.subscribe((event) => {
      if (event.type === 'cleared') {
        this.remotes.clear();
        this.vehicles.keepOnly(this.myId());
      } else if (event.type === 'left') {
        this.remotes.remove(event.id);
        this.vehicles.clearSeatsOf(event.id);
        if (this.air.remotePilot() === event.id) {
          this.air.setRemotePilot(null);
          this.remotes.setSeat(event.id, null);
        }
      } else if (event.type === 'cars') this.applyCars(event.cars);
      else if (event.type === 'seat') this.applySeat(event.car, event.seat, event.id);
      else if (event.type === 'seatno') {
        this.pendingSeat = null;
        this.hud.toast('Cette place est prise.');
      } else if (event.type === 'car') {
        if (!(this.localCar === event.car && this.mySeat === 0)) this.vehicles.pushRemote(event.car, event.x, event.z, event.yaw, event.v, performance.now() / 1000);
      } else if (event.type === 'plane') this.applyPlane(event.plane);
      else if (event.type === 'pilot') this.applyPilot(event.id);
      else if (event.type === 'pilotno') {
        this.pendingPilot = false;
        this.hud.toast('L\'avion est déjà pris.');
      }
      else if (event.type === 'pose') this.remotes.upsert(event.id, event.name, event.pose, performance.now() / 1000, event.look);
      else if (event.type === 'look') this.remotes.setLook(event.id, event.look);
      else if (event.type === 'say') this.heard(event.id, event.v, event.e);
    });
    this.buildPodium();
    this.atmosphere = createAtmosphere(this.scene);
    this.graphics = createGraphics(this.renderer, this.scene, this.camera);
    this.applyTierScale(this.graphics.tier);
    this.bindGfx();
    this.bindSens();
    this.bindPointerLock();
    this.resize();
    if (params.reset) clearSave();
    this.collectedIds = loadSave();
    this.world.checkpoints.defs.forEach((def, index) => {
      if (this.collectedIds.includes(def.id)) this.world.checkpoints.setCollected(index, true);
    });
    const spawn = this.world.spots.spawn;
    this.player = createPlayer(spawn.x, spawn.z, spawn.yaw, this.world.collision);
    this.ladders = buildLadders(this.world.collision);
    this.climber = createClimber(this.ladders);
    this.followYaw = spawn.yaw + Math.PI;
    this.orbitYaw = this.followYaw;
    this.camYaw = this.followYaw;
    this.input = createInput(hud.joystick, hud.knob);
    this.hud.setCount(this.collectedCount(), this.world.checkpoints.defs.length);
    this.hud.onBriefing(() => {
      this.briefing = false;
      this.hud.hideBriefing();
    });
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
        orbit: this.orbitYaw,
        count: this.collectedCount(),
        total: this.world.checkpoints.defs.length,
        grounded: true,
        speed: 0,
        running: false,
        room: null,
        nick: this.net.name(),
        peers: [],
        remoteDebug: [],
        spots: this.world.spots,
        setStick: (x, y, run) => this.input.setVirtual({ x, y, run }),
        clearStick: () => this.input.setVirtual(null),
        jump: () => this.input.pulseJump(),
        dismiss: () => {
          this.briefing = false;
          this.hud.hideBriefing();
        },
        setMission: (seconds: number) => {
          this.missionTime = seconds;
          this.missionOver = false;
        },
        closeValves: (n: number) => {
          const total = this.world.checkpoints.defs.length;
          for (let i = 0; i < total; i++) this.world.checkpoints.setCollected(i, i < n);
          this.hud.setCount(this.collectedCount(), total);
          if (n >= total) this.winMission();
        },
        sayLine: (id) => this.sayLine(id as VoiceId),
        doEmote: (name) => this.playEmote(name as EmoteName),
        foreman: () => this.life.triggerForeman(),
        life: () => this.life.debug(),
        bubbles: 0,
        lookCode: 0,
        muted: false,
        inside: false,
        indoor: false,
        climb: { ladder: null, y: 0 },
        use: () => this.useAction(),
        visits: () => this.visits.state(),
        visitPrompt: () => this.visits.nearest(this.player.x, this.player.z)?.label ?? null,
        honk: () => this.honk(),
        carState: { local: -1, seat: -1 },
        cars: () => Array.from({ length: CAR_COUNT }, (_, i) => ({ ...this.vehicles.pose(i), seats: [...this.vehicles.seatsOf(i)] })),
        lec: { doors: SDC_DOORS },
        say: this.sayStats,
        place: (x, y, z, yaw) => {
          this.player.place(x, y, z, yaw);
          this.lookYaw = 0;
          this.lookYawTarget = 0;
          this.pitchTarget = this.restPitch;
          this.shotPitch = null;
          this.shotDist = 0;
          this.followYaw = this.player.yaw + Math.PI;
          this.orbitYaw = this.followYaw;
          this.camYaw = this.followYaw;
          this.syncBody();
        },
        nudgeLook: (dx: number, dy: number) => {
          const scale = this.sens / 32;
          const sens = 0.00115 * scale;
          this.orbitYaw -= dx * sens;
          this.pitchTarget = Math.max(0.18, Math.min(1.15, this.pitchTarget + dy * sens));
          this.camYaw = this.orbitYaw;
          this.lookHold = FOOT_RECENTER_HOLD;
        },
        setLook: (yaw: number) => {
          this.lookYaw = yaw;
          this.lookYawTarget = yaw;
          this.lookHold = 60;
          this.camYaw = this.followYaw + this.lookYaw;
        },
        frame: (pitch: number, look: number, dist: number) => {
          this.camPitch = pitch;
          this.pitchTarget = pitch;
          this.shotPitch = pitch;
          this.shotDist = dist;
          this.lookYaw = look;
          this.lookYawTarget = look;
          this.lookHold = 60;
          this.camYaw = this.followYaw + this.lookYaw;
          this.shotSnap = true;
        },
        overview: (x: number | null, z = 0, height = 60, fov = 0) => {
          this.overview = x === null ? null : { x, z, h: height, fov };
          // a narrow field of view from high up gives a near-orthographic plan view
          this.camera.fov = x !== null && fov > 0 ? fov : this.baseFov;
          this.camera.far = x !== null ? Math.max(420, height + 60) : 420;
          this.camera.near = x !== null ? Math.max(0.08, height - 80) : 0.08;
          this.camera.updateProjectionMatrix();
        },
        valvePositions: () => this.world.checkpoints.defs.map((d) => ({ id: d.id, x: d.x, y: d.y, z: d.z })),
        audio: () => this.audio.stats(),
        ladders: () => this.ladders.map((l) => ({ id: l.id, x: l.x, z: l.z, base: l.base, top: l.top, deck: l.deck, speed: CLIMB_SPEED })),
        navGrid: (sx: number, sz: number) => {
          const col = this.world.collision;
          const S = 0.5;
          const x0 = FENCE.minX - 30;
          const z0 = FENCE.minZ - 6;
          const nx = Math.ceil((FENCE.maxX - FENCE.minX + 60) / S);
          const nz = Math.ceil((FENCE.maxZ - FENCE.minZ + 50) / S);
          const grid = new Uint8Array(nx * nz);
          const feet = new Float32Array(nx * nz);
          const q: number[] = [];
          const start = Math.round((sx - x0) / S) + Math.round((sz - z0) / S) * nx;
          grid[start] = 1;
          feet[start] = col.support(sx, sz, 0.3, false);
          q.push(start);
          while (q.length) {
            const c = q.pop() as number;
            const cx = c % nx;
            const cz = (c - cx) / nx;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const ix = cx + dx;
              const iz = cz + dz;
              if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
              const n = ix + iz * nx;
              if (grid[n]) continue;
              const wx = x0 + ix * S;
              const wz = z0 + iz * S;
              const fy = col.support(wx, wz, feet[c], false);
              if (fy < feet[c] - 0.6 || col.blocked(wx, wz, fy)) continue;
              grid[n] = insideControl(wx, wz, 0.2) || visitAt(wx, wz, 0.2) !== null ? 2 : 1;
              feet[n] = fy;
              q.push(n);
            }
          }
          let bin = '';
          for (let i = 0; i < grid.length; i++) bin += String.fromCharCode(grid[i]);
          return { x0, z0, S, nx, nz, data: btoa(bin) };
        },
        blockedHere: () => this.world.collision.blocked(this.player.x, this.player.z, this.player.y),
        reach: (sx: number, sz: number) => {
          const col = this.world.collision;
          const S = 0.4;
          const x0 = FENCE.minX - 30;
          const z0 = FENCE.minZ - 6;
          const nx = Math.ceil((FENCE.maxX - FENCE.minX + 60) / S);
          const nz = Math.ceil((FENCE.maxZ - FENCE.minZ + 50) / S);
          const seen = new Uint8Array(nx * nz);
          const feet = new Float32Array(nx * nz);
          const q: number[] = [];
          const start = Math.round((sx - x0) / S) + Math.round((sz - z0) / S) * nx;
          seen[start] = 1;
          feet[start] = col.support(sx, sz, 0.3, false);
          q.push(start);
          let cells = 0;
          while (q.length) {
            const c = q.pop() as number;
            cells += 1;
            const cx = c % nx;
            const cz = (c - cx) / nx;
            for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const ix = cx + dx;
              const iz = cz + dz;
              if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
              const n = ix + iz * nx;
              if (seen[n]) continue;
              const wx = x0 + ix * S;
              const wz = z0 + iz * S;
              const fy = col.support(wx, wz, feet[c], false);
              if (fy < feet[c] - 0.6 || col.blocked(wx, wz, fy)) continue;
              seen[n] = 1;
              feet[n] = fy;
              q.push(n);
            }
          }
          const ok = (x: number, z: number) => {
            const ix = Math.round((x - x0) / S);
            const iz = Math.round((z - z0) / S);
            return ix >= 0 && iz >= 0 && ix < nx && iz < nz && seen[ix + iz * nx] === 1;
          };
          const valves = this.world.checkpoints.defs.map((d) => {
            let best = 99;
            for (let ix = -6; ix <= 6; ix++) {
              for (let iz = -6; iz <= 6; iz++) {
                const x = d.x + ix * S;
                const z = d.z + iz * S;
                if (ok(x, z)) best = Math.min(best, Math.hypot(x - d.x, z - d.z));
              }
            }
            return { id: d.id, d: Math.round(best * 100) / 100 };
          });
          const spots: Record<string, boolean> = {};
          for (const v of VISITS) spots[`porte-${v.id}`] = ok(v.door?.x ?? v.maxX + 1.2, v.door?.z ?? (v.minZ + v.maxZ) / 2);
          for (const [k, d] of Object.entries(SDC_DOORS) as Array<[string, { x: number; z: number }]>) spots[`lec-${k}`] = ok(d.x, d.z);
          return { cells, valves, spots };
        },
        setMenuYaw: (yaw: number) => {
          this.menuYaw = yaw;
          this.menuSpin = 0;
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
        orbit: { get: () => this.orbitYaw },
        lookHold: { get: () => this.lookHold },
        playTime: { get: () => this.playTime },
        count: { get: () => this.collectedCount() },
        grounded: { get: () => this.player.grounded },
        room: { get: () => this.net.room() },
        nick: { get: () => this.net.name() },
        peers: { get: () => this.remotes.visible() },
        remoteDebug: { get: () => this.remotes.debug() },
        speed: { get: () => this.player.speed },
        running: { get: () => this.player.running },
        bubbles: { get: () => this.bubbles.active() },
        lookCode: { get: () => this.lookCode },
        muted: { get: () => this.audio.muted() },
        inside: { get: () => insideControl(this.player.x, this.player.z) },
        indoor: { get: () => insideLec(this.player.x, this.player.z) || visitAt(this.player.x, this.player.z, 0.2) !== null },
        climb: { get: () => ({ ladder: this.climber.ladder?.id ?? null, y: this.player.y }) },
        carState: { get: () => ({ local: this.localCar, seat: this.mySeat }) },
      });
      window.__nordchim = api;
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  start(mode: 'free' | 'mission' = 'mission'): void {
    if (this.playing) return;
    this.free = mode === 'free';
    this.playing = true;
    this.briefing = !this.free;
    this.missionOver = false;
    this.missionTime = 300;
    this.shake = 0;
    this.fire.clear();
    this.world.checkpoints.object.visible = !this.free;
    this.input.enable();
    this.multiSpawn();
    const touch = params.touch || mobile || window.matchMedia('(pointer: coarse)').matches;
    this.touchUi = touch;
    this.hud.begin(touch);
    this.hud.fail(false);
    this.hud.complete(false);
    this.hud.setCount(0, this.world.checkpoints.defs.length);
    this.hud.setTimer('5:00', false);
    this.hud.setClock(formatHour(this.hours));
    if (this.free) this.hud.hideBriefing();
    else this.hud.showBriefing();
    this.hud.showHint(
      this.free
        ? (touch
          ? 'Balade-toi dans l\'usine. Joystick à gauche, glisse à droite pour regarder.'
          : 'Clic pour capturer la souris, Échap pour le curseur (répliques et menus). ZQSD ou flèches pour marcher.')
        : touch
          ? 'Approche une vanne et appuie sur Vanne. Joystick à gauche, glisse à droite pour regarder.'
          : 'Clic pour la souris, Échap pour le curseur. E : vanne. Espace : sauter. ZQSD ou flèches pour marcher.',
    );
    window.setTimeout(() => this.hud.hideHint(), 9000);
  }

  replay(): void {
    clearSave();
    this.collectedIds = [];
    this.world.checkpoints.defs.forEach((_, index) => this.world.checkpoints.setCollected(index, false));
    const spawn = this.world.spots.spawn;
    this.player.place(spawn.x, 0, spawn.z, spawn.yaw);
    this.lookYaw = 0;
    this.lookYawTarget = 0;
    this.pitchTarget = this.restPitch;
    this.followYaw = spawn.yaw + Math.PI;
    this.orbitYaw = this.followYaw;
    this.camYaw = this.followYaw;
    this.hud.complete(false);
    this.hud.fail(false);
    this.briefing = !this.free;
    this.missionOver = false;
    this.missionTime = 300;
    this.world.checkpoints.object.visible = !this.free;
    this.shake = 0;
    this.fire.clear();
    this.hud.setTimer('5:00', false);
    if (this.free) this.hud.hideBriefing();
    else this.hud.showBriefing();
    this.hud.setCount(0, this.world.checkpoints.defs.length);
    if (this.life.ride.riding()) this.exitScooter();
    this.life.ride.reset();
    this.audio.setScooter(0, false);
    if (this.air.riding()) this.exitPlane(true);
    this.air.reset();
    this.audio.setPropeller(0, false);
    this.hud.setPilot(false);
    this.multiSpawn();
    this.syncBody();
  }

  toMenu(): void {
    if (this.life.ride.riding()) this.exitScooter();
    this.life.ride.reset();
    if (this.air.riding()) this.exitPlane(true);
    this.air.reset();
    this.audio.setPropeller(0, false);
    this.hud.setPilot(false);
    if (this.localCar >= 0) this.exitCar(true);
    this.hud.setUse(null);
    this.hud.setHorn(false);
    this.playing = false;
    this.briefing = false;
    this.missionOver = false;
    this.shake = 0;
    this.fire.clear();
    this.input.disable();
    if (document.pointerLockElement) document.exitPointerLock();
    this.world.checkpoints.object.visible = true;
    this.hud.fail(false);
    this.hud.complete(false);
    this.hud.hideBriefing();
    this.hud.showTitle();
    const spawn = this.world.spots.spawn;
    this.player.place(spawn.x, 0, spawn.z, spawn.yaw);
    this.syncBody();
  }

  private collectedCount(): number {
    return this.world.checkpoints.collected.filter(Boolean).length;
  }

  private applyTierScale(tier: Tier): void {
    const dpr = window.devicePixelRatio || 1;
    this.pr = tier === 'ultra'
      ? Math.min(dpr, mobile ? 1.25 : 1.5)
      : tier === 'moyen'
        ? Math.min(dpr, mobile ? 1.1 : 1.35)
        : Math.min(dpr, mobile ? 0.85 : 1);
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

  private bindSens(): void {
    const input = document.getElementById('sens-range') as HTMLInputElement | null;
    if (!input) return;
    input.value = String(this.sens);
    input.addEventListener('input', () => {
      const next = Number(input.value);
      if (!Number.isFinite(next)) return;
      this.sens = Math.max(12, Math.min(100, next));
      localStorage.setItem('butachimie-sens', String(this.sens));
    });
  }

  private bindPointerLock(): void {
    const canvas = this.renderer.domElement;
    const ui = '#gate, #hud, #sens, #lines, #tools, #wheel, #looks, #title, #briefing, #done, #fail, #multi, #use, #horn, #act, #jump, #gas, #brake, #plane-stick, #room-badge, button, a, input, textarea, label';
    const panelOpen = () => {
      const wheel = document.getElementById('wheel');
      const looks = document.getElementById('looks');
      return Boolean((wheel && !wheel.hidden) || (looks && !looks.hidden));
    };
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.playing || this.touchUi || this.briefing || this.missionOver) return;
      const target = event.target;
      if (target instanceof Element && target.closest(ui)) return;
      if (panelOpen()) return;
      if (!document.pointerLockElement) void canvas.requestPointerLock();
    });
    const unlock = () => {
      if (document.pointerLockElement) document.exitPointerLock();
    };
    document.getElementById('btn-wheel')?.addEventListener('click', unlock);
    document.getElementById('btn-look')?.addEventListener('click', unlock);
    document.getElementById('lines')?.addEventListener('pointerdown', unlock, true);
    document.getElementById('tools')?.addEventListener('pointerdown', unlock, true);
    document.getElementById('sens')?.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', (event) => {
      if (event.code === 'Escape') unlock();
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
    this.podium.position.set(mapSpawn.x, 0, mapSpawn.z);
    this.scene.add(this.podium);
    this.menuKey.position.set(mapSpawn.x - 1.4, 3.1, mapSpawn.z + 2.8);
    this.menuKey.target.position.set(mapSpawn.x, 1.1, mapSpawn.z);
    this.menuKey.castShadow = false;
    this.scene.add(this.menuKey, this.menuKey.target);
    const rim = new SpotLight(0x9ec4ff, 0, 10, Math.PI / 6, 0.8, 1);
    rim.position.set(mapSpawn.x + 1.6, 2.2, mapSpawn.z + 1.6);
    rim.target.position.set(mapSpawn.x, 1.2, mapSpawn.z);
    this.scene.add(rim, rim.target);
    this.menuKey.userData.rim = rim;
  }

  private presentMenu(dt: number): void {
    this.menuYaw += dt * this.menuSpin;
    this.podium.visible = true;
    this.character.root.position.set(mapSpawn.x, 0, mapSpawn.z);
    this.character.setYaw(this.menuYaw);
    const rim = this.menuKey.userData.rim as SpotLight | undefined;
    if (rim) rim.intensity = 12;
  }

  private multiSpawn(): void {
    if (!this.net.room()) return;
    const spawn = this.world.spots.spawn;
    const slot = this.net.slot();
    this.player.place(spawn.x + (slot % 4) * 1.7, 0, spawn.z + Math.floor(slot / 4) * 1.7, spawn.yaw);
    this.lookYaw = 0;
    this.lookYawTarget = 0;
    this.pitchTarget = this.restPitch;
    this.followYaw = spawn.yaw + Math.PI;
    this.orbitYaw = this.followYaw;
    this.camYaw = this.followYaw;
    this.syncBody();
  }

  private myId(): string {
    return this.net.id() ?? 'me';
  }

  /** Snapshot sent when joining a room: positions and seat holders of the cars. */
  private applyCars(list: Array<{ i: number; x: number; z: number; yaw: number; set: boolean; seats: Array<string | null> }>): void {
    if (this.life.ride.riding()) this.exitScooter();
    if (this.localCar >= 0) this.exitCar(false);
    for (let i = 0; i < CAR_COUNT; i++) {
      for (let s = 0; s < 4; s++) this.applySeat(i, s, null, true);
    }
    for (const car of list) {
      if (car.i < 0 || car.i >= CAR_COUNT) continue;
      if (car.set) this.vehicles.snap(car.i, car.x, car.z, car.yaw);
      car.seats.forEach((holder, seat) => {
        if (holder) this.applySeat(car.i, seat, holder, true);
      });
    }
  }

  private applySeat(car: number, seat: number, id: string | null, quiet = false): void {
    if (car < 0 || car >= CAR_COUNT || seat < 0 || seat > 3) return;
    const prev = this.vehicles.seatsOf(car)[seat];
    if (id !== null) {
      this.vehicles.clearSeatsOf(id);
      this.remotes.setSeat(id, null);
    }
    this.vehicles.setSeat(car, seat, id);
    if (id === null) {
      if (prev && prev !== this.myId()) this.remotes.setSeat(prev, null);
      else if (prev && prev === this.myId() && this.localCar === car && !this.pendingSeat) this.exitCar(false);
      return;
    }
    if (id === this.myId()) {
      this.pendingSeat = null;
      if (this.localCar !== car || this.mySeat !== seat) this.enterCar(car, seat);
      return;
    }
    this.remotes.setSeat(id, () => this.vehicles.seatWorld(car, seat));
    if (!quiet) this.audio.sfx('door', this.vehicles.pose(car));
  }

  private enterCar(car: number, seat: number): void {
    this.localCar = car;
    this.mySeat = seat;
    this.vehicles.setSeat(car, seat, this.myId());
    this.audio.sfx('door');
    const p = this.vehicles.pose(car);
    this.player.place(p.x, 0, p.z, p.yaw);
    this.player.speed = 0;
    this.lookYaw = 0;
    this.lookYawTarget = 0;
    this.orbitYaw = this.player.yaw + Math.PI;
    this.followYaw = this.orbitYaw;
    this.camYaw = this.orbitYaw;
    this.hud.toast(seat === 0
      ? 'Au volant : ZQSD ou flèches, H klaxon, F pour descendre.'
      : 'Passager : F pour descendre.');
  }

  /** Steps out of the car. `notify` tells the server (false when the server asked). */
  private exitCar(notify: boolean): void {
    const car = this.localCar;
    if (car < 0) return;
    const seat = this.mySeat;
    const p = this.vehicles.pose(car);
    this.localCar = -1;
    this.mySeat = -1;
    this.vehicles.setSeat(car, seat, null);
    this.world.collision.setVehicles(this.vehicles.boxes(-1));
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    const spots: Array<[number, number]> = seat % 2 === 0
      ? [[2.0, 0], [-2.0, 0], [0, -2.9], [0, 2.9]]
      : [[-2.0, 0], [2.0, 0], [0, -2.9], [0, 2.9]];
    let spot: [number, number] | null = null;
    for (const [lx, lz] of spots) {
      const x = p.x + lx * c + lz * s;
      const z = p.z - lx * s + lz * c;
      if (!this.world.collision.blocked(x, z, 0)) {
        spot = [x, z];
        break;
      }
    }
    const at = spot ?? [p.x + 2.2 * c, p.z - 2.2 * s];
    this.player.place(at[0], 0, at[1], p.yaw);
    this.audio.sfx('door');
    if (notify) {
      if (seat === 0) this.net.sendCar(car, p.x, p.z, p.yaw, 0, true);
      this.net.sendSeat(car, -1);
    }
    this.audio.setEngine(car, undefined, 0, false);
  }

  private indoorAt(x: number, z: number): boolean {
    return insideLec(x, z) || visitAt(x, z, 0) !== null;
  }

  private enterScooter(): void {
    this.life.ride.mount();
    const p = this.life.ride.pose();
    this.player.place(p.x, 0, p.z, p.yaw);
    this.player.speed = 0;
    this.lookYaw = 0;
    this.lookYawTarget = 0;
    this.orbitYaw = this.player.yaw + Math.PI;
    this.followYaw = this.orbitYaw;
    this.camYaw = this.orbitYaw;
    this.hud.toast('Scooter : ZQSD ou joystick pour conduire, F pour descendre.');
  }

  private exitScooter(): void {
    if (!this.life.ride.riding()) return;
    const at = this.life.ride.dismount(this.world.collision);
    this.player.place(at.x, at.y, at.z, at.yaw);
    this.player.speed = 0;
    this.audio.setScooter(0, false);
  }

  private enterPlane(): void {
    this.air.mount();
    const p = this.air.pose();
    this.player.place(p.x, p.y, p.z, p.yaw);
    this.player.speed = 0;
    this.lookYaw = 0;
    this.lookYawTarget = 0;
    this.orbitYaw = this.player.yaw + Math.PI;
    this.followYaw = this.orbitYaw;
    this.camYaw = this.orbitYaw;
    this.hud.showHint(
      this.touchUi
        ? 'Maintiens GAZ, puis tire le joystick vers le haut'
        : 'Maintiens Maj ou Espace pour les gaz, ZQSD pour diriger (haut = cabrer).',
    );
    window.setTimeout(() => this.hud.hideHint(), 6000);
    this.net.sendPlane(p, true);
  }

  private exitPlane(force = false): boolean {
    if (!this.air.riding()) return false;
    const p = this.air.pose();
    if (!force && (p.flying || Math.abs(p.speed) > 5 || p.y > 0.6)) {
      this.hud.toast('Atterrissez et arrêtez-vous pour descendre.');
      return false;
    }
    const at = this.air.dismount();
    this.player.place(at.x, at.y, at.z, at.yaw);
    this.player.speed = 0;
    this.audio.setPropeller(0, false);
    this.net.sendPilot(false);
    this.net.sendPlane(this.air.pose(), true);
    return true;
  }

  private applyPilot(id: string | null): void {
    const me = this.myId();
    const prev = this.air.remotePilot();
    if (prev && prev !== id && prev !== me) this.remotes.setSeat(prev, null);
    this.air.setRemotePilot(id && id !== me ? id : null);
    if (id && id !== me) this.remotes.setSeat(id, () => this.air.seatWorld());
    if (id === me) {
      this.pendingPilot = false;
      if (!this.air.riding()) this.enterPlane();
    } else if (this.air.riding() && id && id !== me) {
      this.exitPlane(true);
    }
    if (!id && prev) this.pendingPilot = false;
  }

  private applyPlane(plane: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; v: number; flying: boolean; pilot: string | null }): void {
    if (plane.pilot !== undefined) this.applyPilot(plane.pilot);
    if (this.air.riding()) return;
    this.air.applyRemote({
      x: plane.x, y: plane.y, z: plane.z, yaw: plane.yaw,
      pitch: plane.pitch, roll: plane.roll, speed: plane.v, flying: plane.flying,
    });
  }

  /** Contextual button / F key: get in or out of a car, the scooter or the plane. */
  private useAction(): void {
    if (!this.playing || this.briefing || this.missionOver) return;
    if (this.air.riding()) {
      this.exitPlane();
      return;
    }
    if (this.life.ride.riding()) {
      this.exitScooter();
      return;
    }
    if (this.localCar >= 0) {
      this.exitCar(true);
      return;
    }
    const car = this.vehicles.nearest(this.player.x, this.player.z);
    const scoot = this.life.ride.near(this.player.x, this.player.z);
    const planeNear = this.air.near(this.player.x, this.player.z) || (this.air.occupied() && Math.hypot(this.player.x - this.air.pose().x, this.player.z - this.air.pose().z) < 4.2);
    if (planeNear && !this.air.occupied()) {
      const p = this.air.pose();
      const dP = Math.hypot(this.player.x - p.x, this.player.z - p.z);
      const dS = scoot ? Math.hypot(this.player.x - this.life.ride.pose().x, this.player.z - this.life.ride.pose().z) : 99;
      if ((!car || dP <= car.d + 0.15) && dP <= dS) {
        if (this.net.online()) {
          this.pendingPilot = true;
          this.net.sendPilot(true);
        } else this.enterPlane();
        return;
      }
    }
    if (scoot) {
      const p = this.life.ride.pose();
      const dS = Math.hypot(this.player.x - p.x, this.player.z - p.z);
      if (!car || dS <= car.d + 0.15) {
        this.enterScooter();
        return;
      }
    }
    const near = car;
    if (!near) {
      this.visits.nearest(this.player.x, this.player.z)?.run();
      return;
    }
    if (this.net.online()) {
      this.pendingSeat = { car: near.car, seat: near.seat, at: performance.now() };
      this.net.sendSeat(near.car, near.seat);
    } else {
      this.applySeat(near.car, near.seat, this.myId());
    }
  }

  private honk(): void {
    if (this.localCar < 0 || this.mySeat !== 0) return;
    const now = performance.now();
    if (now - this.lastHorn < 700) return;
    this.lastHorn = now;
    this.audio.sfx('horn');
    this.net.sendSay({ e: 'horn' });
  }

  private carFrame(dt: number, input: FrameInput): void {
    this.hud.setPilot(this.air.riding());
    if (this.pendingSeat && performance.now() - this.pendingSeat.at > 2500) this.pendingSeat = null;
    if (this.air.riding()) {
      if (!this.briefing && !this.missionOver) {
        const result = this.air.drive(dt, {
          throttle: input.gas,
          steer: input.moveX,
          pitch: input.moveY,
          brake: input.brake,
          keyGas: input.keyGas,
        }, this.world.collision);
        if (result === 'crash') {
          this.audio.sfx('bump');
          this.shake = Math.max(this.shake, 0.35);
          this.hud.toast('L\'avion reprend la piste.');
        }
        this.net.sendPlane(this.air.pose());
      }
      const p = this.air.pose();
      this.player.place(p.x, p.y, p.z, p.yaw);
      this.player.speed = Math.abs(p.speed);
    } else if (this.life.ride.riding()) {
      if (!this.briefing && !this.missionOver) {
        const impact = this.life.ride.drive(dt, { throttle: input.moveY, steer: input.moveX }, this.world.collision, (x, z) => this.indoorAt(x, z));
        if (impact > 2.5) {
          this.audio.sfx('bump');
          this.shake = Math.max(this.shake, Math.min(0.3, impact * 0.025));
        }
      }
      const p = this.life.ride.pose();
      this.player.place(p.x, 0, p.z, p.yaw);
      this.player.speed = Math.abs(p.speed);
    } else if (this.localCar >= 0) {
      const car = this.localCar;
      if (this.mySeat === 0 && !this.briefing && !this.missionOver) {
        const impact = this.vehicles.drive(car, dt, { throttle: input.moveY, steer: input.moveX }, this.world.collision);
        if (impact > 2.5) {
          this.audio.sfx('bump');
          this.shake = Math.max(this.shake, Math.min(0.3, impact * 0.025));
        }
        const p = this.vehicles.pose(car);
        this.net.sendCar(car, p.x, p.z, p.yaw, p.speed);
      }
      const p = this.vehicles.pose(car);
      this.player.place(p.x, 0, p.z, p.yaw);
      this.player.speed = 0;
    }
    this.vehicles.update(dt, performance.now() / 1000, this.mySeat === 0 ? this.localCar : -1);
    const extra = [this.life.ride.box(), this.air.box()].filter((b): b is NonNullable<typeof b> => b !== null);
    this.world.collision.setVehicles([...this.vehicles.boxes(this.localCar), ...extra]);
    const engines = this.vehicles.engines();
    engines.forEach((e, i) => {
      const mine = i === this.localCar;
      this.audio.setEngine(i, mine ? undefined : { x: e.x, z: e.z }, Math.abs(e.speed) / 13.5, e.running);
    });
    const scootEng = this.life.ride.engine();
    this.audio.setScooter(Math.abs(scootEng.speed) / 18, scootEng.running);
    const prop = this.air.engine();
    this.audio.setPropeller(Math.abs(prop.speed) / 34, prop.running);
    this.air.update(dt);
    // contextual button
    let label: string | null = null;
    if (this.playing && !this.briefing && !this.missionOver) {
      if (this.air.riding()) {
        const p = this.air.pose();
        label = p.flying || Math.abs(p.speed) > 5 || p.y > 0.6 ? 'Atterrir pour descendre' : 'Descendre';
      } else if (this.life.ride.riding() || this.localCar >= 0) label = 'Descendre';
      else if (this.air.occupied() && Math.hypot(this.player.x - this.air.pose().x, this.player.z - this.air.pose().z) < 5) label = 'Avion occupé';
      else if (this.air.near(this.player.x, this.player.z)) label = 'Monter dans l\'avion';
      else if (this.life.ride.near(this.player.x, this.player.z)) {
        const car = this.vehicles.nearest(this.player.x, this.player.z);
        const p = this.life.ride.pose();
        const dS = Math.hypot(this.player.x - p.x, this.player.z - p.z);
        label = !car || dS <= car.d + 0.15 ? 'Prendre le scooter' : 'Monter';
      } else if (this.vehicles.nearest(this.player.x, this.player.z)) label = 'Monter';
      else label = this.visits.nearest(this.player.x, this.player.z)?.label ?? null;
    }
    this.visits.update(dt, this.player.x, this.player.z);
    this.hud.setUse(label);
    this.hud.setHorn(this.localCar >= 0 && this.mySeat === 0 && this.playing);
  }

  /** Line button or wheel phrase: voice, bubble over Jeff, and a message to the others. */
  private sayLine(id: VoiceId): boolean {
    if (!this.playing || !(LINES.includes(id) || WHEEL_PHRASES.includes(id))) return false;
    const now = performance.now();
    if (now - this.lastSay < 2000) return false;
    this.lastSay = now;
    this.talk.cooldown(2000);
    this.audio.unlock();
    this.audio.voice(id);
    this.bubbles.show('me', VOICES[id].text, () => ({ x: this.player.x, y: this.player.y + 2.5, z: this.player.z }), 2600, 'me');
    this.net.sendSay({ v: id });
    this.sayStats.sent += 1;
    return true;
  }

  private playEmote(name: EmoteName): void {
    if (!this.playing) return;
    const now = performance.now();
    if (now - this.lastSay < 2000) return;
    this.lastSay = now;
    this.talk.cooldown(2000);
    this.extras.emote(name);
    if (name === 'clap') this.audio.sfx('clap');
    this.net.sendSay({ e: name });
    this.sayStats.sent += 1;
  }

  /** Someone else said a line or played an emote. */
  private heard(id: string, v: string | null, e: string | null): void {
    const where = this.remotes.where(id);
    if (!where) return;
    const at = { x: where.x, z: where.z };
    if (v && v in VOICES && (LINES.includes(v as VoiceId) || WHEEL_PHRASES.includes(v as VoiceId))) {
      const voice = v as VoiceId;
      this.audio.voice(voice, at);
      this.bubbles.show(`peer-${id}`, VOICES[voice].text, () => {
        const r = this.remotes.where(id);
        return r ? { x: r.x, y: r.y + 2.5, z: r.z } : null;
      }, 2600, 'peer');
      this.sayStats.heard += 1;
      this.sayStats.last = voice;
    }
    if (e === 'horn') {
      for (let i = 0; i < CAR_COUNT; i++) {
        if (this.vehicles.seatsOf(i)[0] === id) this.audio.sfx('horn', this.vehicles.pose(i));
      }
      return;
    }
    if (e === 'dance' || e === 'clap' || e === 'wave') {
      this.remotes.emote(id, e);
      if (e === 'clap') this.audio.sfx('clap', at);
      this.sayStats.heard += 1;
      this.sayStats.last = e;
    }
  }

  private surface(): Surface {
    const { x, y, z } = this.player;
    if (insideControl(x, z, 0.2)) return 'tile';
    if (y > 0.6) return 'metal';
    const gate = this.world.life.gate;
    if (z > gate.z + 3.2 && Math.abs(x - gate.x) > 5) return 'grass';
    if (z > gate.z + 8) return 'grass';
    return 'concrete';
  }

  private soundFrame(dt: number): void {
    const audio = this.audio;
    const dir = this.scratch;
    this.camera.getWorldDirection(dir);
    const lec = insideLec(this.player.x, this.player.z);
    audio.listen(this.player.x, this.player.z, dir.x, dir.z, lec, lec || visitAt(this.player.x, this.player.z, 0.2) !== null);
    const mission = this.playing && !this.free && !this.missionOver;
    audio.setAlarm(mission ? (this.missionTime <= 30 ? 1 : 0.45) : 0);
    if (this.playing && this.localCar < 0 && !this.life.ride.riding() && !this.air.riding() && !this.briefing && !this.missionOver && this.player.grounded && this.player.speed > 0.8) {
      this.stride += this.player.speed * dt;
      const every = this.player.running ? 2.9 : 2.1;
      if (this.stride >= every) {
        this.stride = 0;
        audio.step(this.surface(), this.player.running);
      }
    } else {
      this.stride = Math.min(this.stride, 1);
    }
    audio.tick(dt);
  }

  private publish(present: boolean): void {
    const speed = present ? this.player.speed : 0;
    const anim = this.air.riding() || this.life.ride.riding() ? 'idle' : speed < 0.45 ? 'idle' : this.player.running ? 'run' : 'walk';
    this.net.sendPose({
      x: this.player.x,
      y: this.player.y,
      z: this.player.z,
      yaw: this.player.yaw,
      anim,
      present,
    });
  }

  private syncBody(): void {
    this.podium.visible = false;
    const rim = this.menuKey.userData.rim as SpotLight | undefined;
    if (rim) rim.intensity = 0;
    if (this.air.riding()) {
      const seat = this.air.seatWorld();
      this.character.root.position.set(seat.x, seat.y, seat.z);
      this.character.setYaw(seat.yaw);
      return;
    }
    if (this.life.ride.riding()) {
      const seat = this.life.ride.seatWorld();
      this.character.root.position.set(seat.x, seat.y, seat.z);
      this.character.setYaw(seat.yaw);
      return;
    }
    if (this.localCar >= 0) {
      const seat = this.vehicles.seatWorld(this.localCar, this.mySeat);
      this.character.root.position.set(seat.x, seat.y, seat.z);
      this.character.setYaw(seat.yaw);
      return;
    }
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
      if (this.playing && !this.free && !this.briefing && !this.missionOver) {
        this.missionTime = Math.max(0, this.missionTime - dt);
        const urgent = this.missionTime > 0 && this.missionTime <= 30;
        this.hud.setTimer(formatMission(this.missionTime), urgent);
        if (this.missionTime <= 0) this.explode();
      }
      if (this.playing && !this.briefing && !this.missionOver) {
        const scale = this.sens / 32;
        const sens = (window.matchMedia('(pointer: coarse)').matches ? 0.0022 : 0.00115) * scale;
        const lookMoving = Math.abs(input.lookX) + Math.abs(input.lookY) > 0;
        // Cars keep the previous rule (pointer lock counts as looking). On foot,
        // pointer lock alone must not freeze the camera: only mouse motion, the
        // look pad, or the gamepad stick count as manipulating the view.
        const looking = input.lookHeld || lookMoving;
        const footLooking = input.lookPad || lookMoving;
        if (this.localCar >= 0 || this.life.ride.riding() || this.air.riding() || this.shotPitch !== null) {
          // cars, scooter, plane and scripted shots keep the previous follow + look-offset camera
          if (looking && this.shotPitch === null) {
            this.lookYawTarget = Math.max(-1.15, Math.min(1.15, this.lookYawTarget - input.lookX * sens));
            this.pitchTarget = Math.max(0.22, Math.min(1.05, this.pitchTarget + input.lookY * sens));
            this.lookHold = 0.45;
          } else {
            this.lookHold = Math.max(0, this.lookHold - dt);
          }
          if (!looking && this.lookHold <= 0 && this.shotPitch === null) {
            this.lookYawTarget = dampAngle(this.lookYawTarget, 0, 3, dt);
            this.pitchTarget = damp(this.pitchTarget, this.restPitch, 2, dt);
          }
          this.lookYaw = dampAngle(this.lookYaw, this.lookYawTarget, 8, dt);
          if (this.shotPitch === null) this.camPitch = damp(this.camPitch, this.pitchTarget, 8, dt);
          this.followYaw = dampAngle(this.followYaw, this.player.yaw + Math.PI, this.localCar >= 0 || this.life.ride.riding() || this.air.riding() ? 2.4 : 3.2, dt);
          this.camYaw = this.followYaw + this.lookYaw;
        } else if (footLooking) {
          this.orbitYaw -= input.lookX * sens;
          this.pitchTarget = Math.max(0.18, Math.min(1.15, this.pitchTarget + input.lookY * sens));
          this.lookHold = FOOT_RECENTER_HOLD;
          this.camYaw = this.orbitYaw;
          this.followYaw = this.orbitYaw;
          this.camPitch = damp(this.camPitch, this.pitchTarget, 10, dt);
        } else {
          this.lookHold = Math.max(0, this.lookHold - dt);
          if (this.lookHold <= 0 && input.mag > 0.18) {
            this.orbitYaw = dampAngle(this.orbitYaw, this.player.yaw + Math.PI, FOOT_RECENTER_LAMBDA, dt);
          }
          this.camYaw = dampAngle(this.camYaw, this.orbitYaw, 12, dt);
          this.followYaw = this.orbitYaw;
          this.camPitch = damp(this.camPitch, this.pitchTarget, 8, dt);
        }
        this.world.simulate(dt, this.player.x, this.player.z);
        if (this.localCar < 0 && !this.life.ride.riding() && !this.air.riding()) {
          const indoor = insideLec(this.player.x, this.player.z) || visitAt(this.player.x, this.player.z, 0.2) !== null;
          if (!this.climber.step(dt, input, this.player, this.camYaw)) this.player.step(dt, input, this.world.collision, this.camYaw, indoor);
        }
        if (!this.free && this.localCar < 0 && !this.life.ride.riding() && !this.air.riding()) this.operate(input);
        else if (this.playing && !this.briefing && !this.missionOver && input.act && (this.life.ride.riding() || this.air.riding())) this.useAction();
      } else {
        this.world.simulate(dt, 0, 30);
      }
      if (this.playing) this.carFrame(dt, input);
      if (this.playing) this.syncBody();
      else this.presentMenu(dt);
      this.publish(this.playing);
      this.remotes.step(dt, this.playing, performance.now() / 1000);
      if (this.playing) {
        this.life.update(dt, {
          x: this.player.x,
          y: this.player.y,
          z: this.player.z,
          mission: !this.free,
          briefing: this.briefing,
        });
      }
      this.soundFrame(dt);
      const seated = this.playing && (this.localCar >= 0 || this.life.ride.riding() || this.air.riding());
      this.character.update({
        dt,
        sit: seated,
        speed: this.playing && !seated ? this.player.speed : 0,
        moving: this.playing && !seated && this.player.speed > 0.2,
        grounded: true,
        vy: this.playing ? this.player.vy : 0,
        running: this.playing && this.player.running,
      });
      this.updateCamera(dt);
      const focus = this.scratch.set(this.player.x, this.player.y + 1.2, this.player.z);
      this.atmosphere.update(this.hours, focus, dt);
      if (this.overview && this.scene.fog && 'far' in this.scene.fog) {
        this.scene.fog.near = 5000;
        this.scene.fog.far = 9000;
      }
      aimFill(this.atmosphere.fill, this.camera.position, focus);
      this.world.update(dt, this.atmosphere.night);
      this.graphics.syncShadows(this.atmosphere.sun, focus.y);
      if (this.playing) {
        this.hud.setClock(formatHour(this.hours));
        this.drawMap();
        this.drawMarkers();
        this.drawNames();
        this.bubbles.update(performance.now());
        this.adapt(dt);
      } else {
        for (const child of this.hud.names.children) (child as HTMLElement).hidden = true;
        this.bubbles.clear();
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

  private operate(input: FrameInput): void {
    const index = this.world.checkpoints.indexNear(this.player.x, this.player.y, this.player.z);
    this.hud.setActHot(index >= 0 || (!this.climber.ladder && this.climber.near(this.player) !== null) || this.life.ride.near(this.player.x, this.player.z) || this.air.near(this.player.x, this.player.z));
    if (!input.act) return;
    if (index < 0) {
      if (this.life.ride.near(this.player.x, this.player.z) || this.air.near(this.player.x, this.player.z)) this.useAction();
      return;
    }
    const def = this.world.checkpoints.defs[index];
    this.world.checkpoints.setCollected(index, true);
    this.collectedIds.push(def.id);
    const total = this.world.checkpoints.defs.length;
    this.hud.setCount(this.collectedCount(), total);
    this.hud.toast(`Vanne manœuvrée · ${this.collectedCount()}/${total}`);
    this.audio.confirm();
    navigator.vibrate?.(18);
    if (this.collectedCount() === total) this.winMission();
  }

  private winMission(): void {
    if (this.missionOver) return;
    this.missionOver = true;
    this.hud.win(formatMission(this.missionTime));
  }

  private explode(): void {
    if (this.missionOver) return;
    this.missionOver = true;
    this.shake = 1.7;
    this.hud.boom();
    this.fire.clear();
    for (let i = 0; i < 8; i++) {
      const flame = new Mesh(
        new ConeGeometry(0.35 + (i % 3) * 0.15, 1.6, 8),
        new MeshBasicMaterial({ color: i % 2 ? 0xff5a1f : 0xffd27a }),
      );
      flame.position.set(this.player.x + (i - 4) * 0.35, 0.9, this.player.z + (i % 3) * 0.3);
      this.fire.add(flame);
      const smoke = new Mesh(
        new CylinderGeometry(0.5, 0.2, 1.2, 8),
        new MeshBasicMaterial({ color: 0x4a403c, transparent: true, opacity: 0.55 }),
      );
      smoke.position.set(this.player.x + (i - 4) * 0.4, 2.2, this.player.z);
      this.fire.add(smoke);
    }
    window.setTimeout(() => this.hud.fail(true), 1400);
  }

  private updateCamera(dt: number): void {
    if (this.overview) {
      // debug top view (captures compared with the plans)
      this.camera.position.set(this.overview.x, this.overview.h, this.overview.z + 0.001);
      this.camera.lookAt(this.overview.x, 0, this.overview.z);
      return;
    }
    const px = this.player.x;
    const py = this.player.y;
    const pz = this.player.z;
    if (!this.playing) {
      this.desired.set(mapSpawn.x - 1.3, 1.55, mapSpawn.z + 3.8);
      this.look.set(mapSpawn.x, 1.05, mapSpawn.z);
      this.menuKey.intensity = 28;
    } else {
      this.menuKey.intensity = 0;
      const inside = insideControl(px, pz, 0.4) || visitAt(px, pz, 0.4) !== null;
      const dist = this.shotDist > 0 ? this.shotDist : this.air.riding() ? (this.air.pose().flying ? 16 : 11) : this.localCar >= 0 ? 9 : this.life.ride.riding() ? 7.2 : inside ? 3.9 : 6.6;
      if (this.shotPitch !== null) this.camPitch = this.shotPitch;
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
    if (this.camPos.lengthSq() === 0 || this.shotSnap) this.camPos.copy(this.desired);
    else this.camPos.lerp(this.desired, k);
    this.shotSnap = false;
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const mag = this.shake * 0.45;
      this.camera.position.x += Math.sin(this.shake * 90) * mag;
      this.camera.position.y += Math.cos(this.shake * 70) * mag * 0.6;
    }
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
    const x0 = bounds.minX;
    const x1 = bounds.maxX;
    const z0 = bounds.minZ;
    const z1 = Math.max(bounds.maxZ, 92);
    const px = (x: number) => ((x - x0) / (x1 - x0)) * w;
    const py = (z: number) => ((z - z0) / (z1 - z0)) * h;
    const fill = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      ctx.fillRect(px(minX), py(minZ), px(maxX) - px(minX), py(maxZ) - py(minZ));
    };
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#6d7870';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8d949c';
    fill(FENCE.minX, FENCE.maxX, FENCE.minZ, FENCE.maxZ);
    ctx.fillStyle = '#b7bdc4';
    for (const pad of pads) fill(pad.minX, pad.maxX, pad.minZ, pad.maxZ);
    ctx.fillStyle = '#3a4046';
    for (const road of roads) fill(road.minX, road.maxX, road.minZ, road.maxZ);
    ctx.fillStyle = '#1a4c56';
    fill(zones.pit.minX, zones.pit.maxX, zones.pit.minZ, zones.pit.maxZ);
    ctx.fillStyle = '#5c656e';
    const units = [zones.sdc, zones.synthese, zones.distillation, zones.mixte1, zones.mixte2, zones.labo];
    for (const zone of units) fill(zone.minX, zone.maxX, zone.minZ, zone.maxZ);
    ctx.strokeStyle = '#2b3036';
    ctx.lineWidth = 1;
    for (const zone of units) ctx.strokeRect(px(zone.minX), py(zone.minZ), px(zone.maxX) - px(zone.minX), py(zone.maxZ) - py(zone.minZ));
    ctx.fillStyle = '#4a78b8';
    for (const v of VISITS) fill(v.minX, v.maxX, v.minZ, v.maxZ);
    if (w >= 140) {
      ctx.fillStyle = 'rgba(244, 241, 234, 0.85)';
      ctx.font = '700 9px Barlow, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = (t: string, r: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
        ctx.fillText(t, px((r.minX + r.maxX) / 2), py((r.minZ + r.maxZ) / 2));
      label('LEC', zones.sdc);
      label('SYNTHÈSE', zones.synthese);
      label('DISTILLATION', zones.distillation);
      label('MIXTE', zones.mixte1);
      label('MIXTE', zones.mixte2);
      label('6000', zones.pit);
      for (const v of VISITS) label(v.title, v);
    }
    if (!this.free) for (let i = 0; i < this.world.checkpoints.defs.length; i++) {
      const d = this.world.checkpoints.defs[i];
      const done = this.world.checkpoints.collected[i];
      ctx.fillStyle = done ? '#3ecf8e' : 'rgba(255, 70, 50, 0.35)';
      ctx.beginPath();
      ctx.arc(px(d.x), py(d.z), done ? 4 : 12, 0, Math.PI * 2);
      ctx.fill();
      if (!done) {
        ctx.fillStyle = '#ffd15a';
        ctx.beginPath();
        ctx.arc(px(d.x), py(d.z), 3, 0, Math.PI * 2);
        ctx.fill();
      }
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
    for (const peer of this.remotes.visible()) {
      ctx.fillStyle = '#7eb6ff';
      ctx.beginPath();
      ctx.arc(px(peer.x), py(peer.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawNames(): void {
    const host = this.hud.names;
    const items: Array<{ name: string; x: number; y: number; z: number; me: boolean }> = [{
      name: this.net.name(),
      x: this.player.x,
      y: this.player.y + 2.05,
      z: this.player.z,
      me: true,
    }];
    for (const peer of this.remotes.visible()) {
      items.push({ name: peer.name, x: peer.x, y: peer.y + 2.05, z: peer.z, me: false });
    }
    while (host.children.length < items.length) {
      const el = document.createElement('div');
      el.className = 'nameplate';
      host.appendChild(el);
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (let i = 0; i < host.children.length; i++) {
      const el = host.children[i] as HTMLElement;
      const item = items[i];
      if (!item) {
        el.hidden = true;
        continue;
      }
      this.scratch.set(item.x, item.y, item.z).project(this.camera);
      const behind = this.scratch.z > 1;
      const sx = (this.scratch.x * 0.5 + 0.5) * w;
      const sy = (-this.scratch.y * 0.5 + 0.5) * h;
      if (behind || sx < -80 || sy < -40 || sx > w + 80 || sy > h + 40) {
        el.hidden = true;
        continue;
      }
      el.hidden = false;
      el.classList.toggle('me', item.me);
      if (el.textContent !== item.name) el.textContent = item.name;
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
    }
  }

  private drawMarkers(): void {
    const host = this.hud.markers;
    if (this.free) {
      for (const child of host.children) (child as HTMLElement).hidden = true;
      return;
    }
    const defs = this.world.checkpoints.defs;
    const bounds = visitAt(this.player.x, this.player.z);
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
