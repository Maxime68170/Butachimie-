/**
 * Small local scenes around the plant. Everything here is cosmetic, local to
 * each player (never networked), cheap (a few meshes, updates paused when far)
 * and good-natured: a German foreman hidden behind a distillation column, a
 * sleeping operator, a talking coffee machine, a factory cat, a truck horn, the
 * striker chants, the guard asking for the badge and the control-room operators.
 */
import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';
import type { AudioBus, VoiceId } from './audio';
import { VOICE_PRELUDE, VOICES } from './audio';
import { createCharacter, type Character } from './character';
import { columns55aSouth } from './layout';
import { addMoustache, enhance, type Extras } from './persona';
import type { Collision } from './collision';
import { createDelivery, type DeliveryRide } from './delivery';
import { CREW } from './picket';
import { GUARD } from './entrance';
import { createSmokers } from './smokers';
import { createQueueQueen, createTensionNpc } from './ronfleur';
import { createFosseWalker } from './fossewalk';

export type Pt = { x: number; z: number };

export type LifeSpots = {
  gate: Pt;
  fires: Pt[];
  coffee: Pt;
  sleeper: Pt;
  operators: Pt[];
  /** People who answer with a short line when approached: LEC bosses, lab technicians, canteen lady. */
  talkers: Array<Pt & { voices: VoiceId[]; r: number; h: number; turn?: (px: number, pz: number) => void; gap?: number; follow?: number }>;
};

export type LifeCtx = {
  audio: AudioBus;
  bubble: (key: string, text: string, where: () => { x: number; y: number; z: number } | null, ms?: number) => void;
  shake: (seconds: number) => void;
  collision: Collision;
};

export type PlayerState = { x: number; y: number; z: number; mission: boolean; briefing: boolean };

export type Life = {
  object: Group;
  update: (dt: number, p: PlayerState) => void;
  debug: () => Record<string, unknown>;
  /** Test hook: force the foreman to show up now. */
  triggerForeman: () => void;
  /** Taco scooter (local): mount, drive, courier chase. */
  ride: DeliveryRide;
};

const dist = (a: Pt, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

function std(color: number, rough = 0.7): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness: rough });
}

let talkUntil = 0;

/** Real time: bubbles and the one-at-a-time queue are in wall seconds, not game time. */
const wallNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

function say(ctx: LifeCtx, key: string, id: VoiceId, at: Pt, h: number, text?: string): void {
  const spoken = text ?? VOICES[id].text;
  const ms = Math.max(2200, spoken.length * 75) + (VOICE_PRELUDE[id] ?? 0) * 1000;
  talkUntil = Math.max(talkUntil, wallNow() + ms / 1000 + 0.25);
  ctx.audio.voice(id, at);
  ctx.bubble(key, spoken, () => ({ x: at.x, y: h, z: at.z }), ms);
}

export function createLife(spots: LifeSpots, ctx: LifeCtx): Life {
  const object = new Group();
  const talkN: number[] = [];
  const talkFollowUntil: number[] = [];
  const cool: Record<string, number> = {};
  const ready = (name: string, now: number, gap: number): boolean => {
    if (wallNow() < talkUntil) return false;
    if ((cool[name] ?? 0) > now) return false;
    cool[name] = now + gap;
    // Reserve the global slot until say() fills in the real duration.
    talkUntil = wallNow() + 4.8;
    return true;
  };
  let clock = 0;

  // ----- gate guard, standing in front of the guard post
  const guardAt: Pt = { x: GUARD.x + 4.0 + 0.9, z: GUARD.z + 1.2 };
  const guard = createCharacter({
    simple: true,
    gear: false,
    skin: std(0xe0b090, 0.6),
    cloth: std(0x1c2230, 0.8),
    hair: std(0x2a211c, 0.8),
    shoes: std(0x15120f, 0.7),
    vest: std(0xe8f20a, 0.7),
  });
  guard.root.position.set(guardAt.x, 0, guardAt.z);
  guard.setYaw(0.35);
  object.add(guard.root);
  let guardTalk = 0;

  // Desk guard visible through the glass (the booth itself stays solid).
  const deskAt = { x: GUARD.x - 0.15, z: GUARD.z };
  const deskGuard = createCharacter({
    simple: true,
    gear: false,
    pose: 'sit',
    skin: std(0xc68642, 0.6),
    cloth: std(0x1d3a6e, 0.8),
    hair: std(0x2a211c, 0.8),
    shoes: std(0x15120f, 0.7),
    vest: std(0xe8f20a, 0.7),
  });
  deskGuard.root.position.set(deskAt.x, 0, deskAt.z);
  deskGuard.setYaw(Math.PI / 2);
  object.add(deskGuard.root);

  const delivery = createDelivery(ctx.collision);
  object.add(delivery.object);
  let courierTalk = 0;

  const smokers = createSmokers(ctx.collision);
  object.add(smokers.object);
  const smokeN: number[] = [];

  const tension = createTensionNpc();
  object.add(tension.object);
  const queen = createQueueQueen(ctx.collision);
  object.add(queen.object);
  const fosse = createFosseWalker(ctx.collision);
  object.add(fosse.object);

  // ----- German foreman behind a distillation column, ordinary site clothing
  const col = columns55aSouth[4];
  const home: Pt = { x: col.x - 0.5, z: col.z - 2.05 };
  const foreman: Character = createCharacter();
  const foremanFx: Extras = enhance(foreman);
  foremanFx.setLook({ helmet: 0, vest: 1, acc: 0 });
  addMoustache(foreman);
  foreman.root.scale.setScalar(1.04);
  foreman.root.position.set(home.x, 0, home.z);
  foreman.setYaw(Math.PI);
  object.add(foreman.root);
  type FState = 'hidden' | 'out' | 'shout' | 'back';
  let fstate: FState = 'hidden';
  let ft = 0;
  let fgx = 0;
  let fgz = 0;
  let fpath: Pt[] = [];
  const fpos: Pt = { ...home };

  function foremanGo(path: Pt[]): void {
    fpath = path;
  }

  function foremanWalk(dt: number, px: number, pz: number, face: boolean): boolean {
    const next = fpath[0];
    if (!next) {
      foreman.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      return true;
    }
    const dx = next.x - fpos.x;
    const dz = next.z - fpos.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, 3.4 * dt);
    if (d > 0.001) {
      fpos.x += (dx / d) * step;
      fpos.z += (dz / d) * step;
      foreman.setYaw(face ? Math.atan2(px - fpos.x, pz - fpos.z) : Math.atan2(dx, dz));
    }
    if (d - step < 0.05) fpath.shift();
    foreman.root.position.set(fpos.x, 0, fpos.z);
    foreman.update({ dt, speed: 3.4, moving: true, grounded: true, vy: 0, running: false });
    return fpath.length === 0;
  }

  function startForeman(px: number, pz: number): void {
    fstate = 'out';
    ft = 0;
    fgx = col.x - 2.35;
    fgz = col.z + 1.5;
    foremanGo([{ x: col.x - 2.35, z: col.z - 0.5 }, { x: fgx, z: fgz }]);
    void px;
    void pz;
  }

  function foremanUpdate(dt: number, p: PlayerState): void {
    const near = dist(home, p.x, p.z);
    if (fstate === 'hidden') {
      if (near < 40) foreman.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      if (near < 7 && ready('foreman', clock, 28)) {
        startForeman(p.x, p.z);
      }
      return;
    }
    ft += dt;
    if (fstate === 'out') {
      const arrived = foremanWalk(dt, p.x, p.z, false);
      if (arrived || ft > 4) {
        fstate = 'shout';
        ft = 0;
        foremanFx.emote('rage');
        say(ctx, 'foreman', 'g1', fpos, 2.15);
      }
    } else if (fstate === 'shout') {
      foreman.setYaw(Math.atan2(p.x - fpos.x, p.z - fpos.z));
      foreman.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      if (ft > 5.6) {
        fstate = 'back';
        ft = 0;
        foremanFx.emote(null);
        foremanGo([{ x: col.x - 2.35, z: col.z - 0.5 }, { ...home }]);
      }
    } else {
      const arrived = foremanWalk(dt, p.x, p.z, false);
      if (arrived || ft > 6) {
        fstate = 'hidden';
        fpos.x = home.x;
        fpos.z = home.z;
        foreman.root.position.set(home.x, 0, home.z);
        foreman.setYaw(Math.PI);
      }
    }
  }

  // ----- factory cat crossing the avenue inside the gate
  const cat = new Group();
  const catFur = std(0xd98a3a, 0.9);
  const catWhite = std(0xf1ece2, 0.9);
  const body = new Mesh(new CapsuleGeometry(0.1, 0.34, 4, 8), catFur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.25;
  const head = new Mesh(new SphereGeometry(0.09, 10, 8), catFur);
  head.position.set(0, 0.34, 0.27);
  const snout = new Mesh(new SphereGeometry(0.045, 8, 6), catWhite);
  snout.position.set(0, 0.32, 0.34);
  const earGeo = new ConeGeometry(0.03, 0.07, 4);
  const earL = new Mesh(earGeo, catFur);
  earL.position.set(0.05, 0.43, 0.26);
  const earR = earL.clone();
  earR.position.x = -0.05;
  const tail = new Mesh(new CylinderGeometry(0.015, 0.022, 0.38, 6), catFur);
  tail.position.set(0, 0.36, -0.32);
  tail.rotation.x = -0.6;
  const legs: Mesh[] = [];
  for (const [x, z] of [[0.06, 0.15], [-0.06, 0.15], [0.06, -0.15], [-0.06, -0.15]]) {
    const leg = new Mesh(new BoxGeometry(0.04, 0.17, 0.04), catWhite);
    leg.position.set(x, 0.1, z);
    cat.add(leg);
    legs.push(leg);
  }
  cat.add(body, head, snout, earL, earR, tail);
  cat.visible = false;
  object.add(cat);
  const catLane = 46.5;
  const catX0 = spots.gate.x - 7;
  const catX1 = spots.gate.x + 8;
  let catT = -1;
  let catMeow = false;

  // ----- truck: comes down the avenue to the gate, honks, backs away
  const truck = new Group();
  const cab = new Mesh(new BoxGeometry(2.5, 2.4, 2.2), std(0xc9d1d6, 0.5));
  cab.position.set(0, 1.9, 3.6);
  const glassM = new Mesh(new BoxGeometry(2.3, 0.9, 0.06), std(0x16222c, 0.15));
  glassM.position.set(0, 2.25, 4.72);
  const trailer = new Mesh(new BoxGeometry(2.6, 3.0, 6.4), std(0x1c3f9c, 0.6));
  trailer.position.set(0, 2.45, -0.4);
  const chassis = new Mesh(new BoxGeometry(2.4, 0.4, 9.2), std(0x20242a, 0.7));
  chassis.position.set(0, 0.7, 0.5);
  truck.add(cab, glassM, trailer, chassis);
  const tyre = std(0x111214, 0.9);
  for (const z of [-2.4, -0.8, 3.7]) {
    for (const x of [-1.15, 1.15]) {
      const w = new Mesh(new CylinderGeometry(0.55, 0.55, 0.35, 14), tyre);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.55, z);
      truck.add(w);
    }
  }
  for (const x of [-0.8, 0.8]) {
    const lamp = new Mesh(new BoxGeometry(0.3, 0.2, 0.05), new MeshBasicMaterial({ color: 0xfff2c0 }));
    lamp.position.set(x, 1.2, 4.72);
    truck.add(lamp);
  }
  truck.visible = false;
  object.add(truck);
  const truckX = spots.gate.x;
  const truckStop = spots.gate.z - 9;
  const truckFar = spots.gate.z - 15; // appears on the south street, behind the LEC parking
  let truckState: 'idle' | 'in' | 'wait' | 'out' = 'idle';
  let truckZ = truckFar;
  let truckWait = 0;
  let truckHonked = false;

  let coffeeN = 0;
  let snoreAt = 0;
  let opN = 0;
  let chantN = 0;

  return {
    object,
    triggerForeman() {
      cool.foreman = 0;
      if (fstate === 'hidden') startForeman(0, 0);
    },
    ride: delivery,
    debug() {
      return { foreman: fstate, foremanAt: { ...fpos }, home, truck: truckState, truckZ, cat: catT, courier: delivery.at, smokers: smokers.npcs.map((n) => n.at), tension: { ...tension.at }, queen: { x: queen.at.x, z: queen.at.z, blocked: queen.blocked() }, fosse: { x: fosse.at.x, z: fosse.at.z }, bubbles: Object.keys(cool) };
    },
    update(dt, p) {
      clock += dt;
      const outside = p.z > spots.gate.z + 1;
      // guard
      const dg = dist(guardAt, p.x, p.z);
      if (dg < 40) guard.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      if (dg < 6.5 && ready('guard', clock, 24)) {
        guard.setYaw(Math.atan2(p.x - guardAt.x, p.z - guardAt.z));
        say(ctx, 'guard', guardTalk++ % 2 === 0 ? 'b1' : 'b2', guardAt, 2.1);
      }
      const dd = dist(deskAt, p.x, p.z);
      if (dd < 40) deskGuard.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false });
      // taco courier in front of the post (runs after Jeff if the scooter is taken)
      delivery.update(dt, p.x, p.z);
      const dc = dist(delivery.at, p.x, p.z);
      const stole = delivery.cry();
      if ((stole || delivery.chasing()) && ready('courier-chase', clock, stole ? 0.05 : 8)) {
        say(ctx, 'courier', 't4', delivery.at, 2.05);
      } else if (delivery.idle() && dc < 7 && ready('courier', clock, 16)) {
        say(ctx, 'courier', (['t1', 't2', 't3'] as const)[courierTalk++ % 3], delivery.at, 2.05);
      }
      smokers.update(dt, p.x, p.z);
      smokers.npcs.forEach((who, i) => {
        const near = dist(who.at, p.x, p.z) < who.r;
        if (near && who.turn) who.character.setYaw(Math.atan2(p.x - who.at.x, p.z - who.at.z));
        if (near && ready('smoke' + i, clock, 14)) {
          const id = who.voices[(smokeN[i] = (smokeN[i] ?? 0) + 1) % who.voices.length];
          window.setTimeout(() => say(ctx, 'smoke' + i, id, who.at, who.h), 280);
        }
      });
      // foreman
      foremanUpdate(dt, p);
      // strikers
      const crewMid = { x: spots.gate.x, z: spots.gate.z + 5 };
      if (dist(crewMid, p.x, p.z) < 17 && ready('chant', clock, 8.5)) {
        const member = CREW[(chantN * 3 + 1) % CREW.length];
        const at = { x: spots.gate.x + member.x, z: spots.gate.z + member.z };
        say(ctx, 'chant', (['s4', 's1', 's2', 's3'] as const)[chantN % 4], at, 2.25);
        chantN += 1;
      }
      // sleeper
      if (dist(spots.sleeper, p.x, p.z) < 14 && clock > snoreAt) {
        snoreAt = clock + 4;
        ctx.bubble('snore', 'Zzz…', () => ({ x: spots.sleeper.x, y: 1.55, z: spots.sleeper.z }), 2200);
      }
      // coffee machine
      if (dist(spots.coffee, p.x, p.z) < 3.4 && ready('coffee', clock, 32)) {
        ctx.audio.sfx('coffee', spots.coffee);
        const id: VoiceId = coffeeN++ % 2 === 0 ? 'c1' : 'c2';
        window.setTimeout(() => say(ctx, 'coffee', id, spots.coffee, 1.75), 600);
      }
      // standing operator by the photo sleeper (before the generic sitters, so his line wins)
      tension.update(dt, p.x, p.z);
      if (dist(tension.at, p.x, p.z) < 6.5 && ready('tension', clock, 16)) {
        say(ctx, 'tension', 'h1', tension.at, 1.85);
      }
      // control-room operators
      for (const op of spots.operators) {
        if (op === spots.sleeper) continue;
        if (dist(op, p.x, p.z) < 4.2 && !p.briefing && ready('operator', clock, 38)) {
          const id: VoiceId = p.mission ? (['o1', 'o3', 'o2'] as const)[opN % 3] : 'e1';
          opN += 1;
          say(ctx, 'operator', id, op, 1.7);
          break;
        }
      }
      // plant worker patrolling the pads around the Fosse 6000
      fosse.update(dt, p.x, p.z);
      if (dist(fosse.at, p.x, p.z) < 7 && !p.briefing && ready('fosse', clock, 9)) {
        say(ctx, 'fosse', 'fo1', fosse.at, 1.85);
      }
      // woman patrolling the LEC corridors: every ~17 s in earshot, and when the player comes close
      queen.update(dt, p.x, p.z);
      {
        const dq = dist(queen.at, p.x, p.z);
        const wantClose = dq < 8 && (cool['queen-near'] ?? 0) <= clock;
        const wantBeat = dq < 36 && (cool['queen'] ?? 0) <= clock;
        if ((wantClose || wantBeat) && ready('queen-say', clock, 0.05)) {
          if (wantClose) cool['queen-near'] = clock + 10;
          if (wantBeat) cool['queen'] = clock + 17;
          say(ctx, 'queen', 'q1', queen.at, 1.85);
        }
      }
      // office talkers (cowboy in AMJ, fabrication "T'es viré !", lab, canteen)
      spots.talkers.forEach((who, ti) => {
        const near = dist(who, p.x, p.z) < who.r;
        if (near) who.turn?.(p.x, p.z);
        if (near && !p.briefing && wallNow() >= (talkFollowUntil[ti] ?? 0) && ready('talk' + ti, clock, who.gap ?? 9)) {
          const id = who.voices[(talkN[ti] = (talkN[ti] ?? 0) + 1) % who.voices.length];
          const follow = who.follow ?? 0;
          window.setTimeout(() => {
            say(ctx, 'talk' + ti, id, who, who.h);
            if (follow > 0) {
              const spoken = VOICES[id].text;
              const sec = (Math.max(2200, spoken.length * 75) + (VOICE_PRELUDE[id] ?? 0) * 1000) / 1000;
              talkFollowUntil[ti] = wallNow() + sec + follow;
            }
          }, 350);
        }
      });
      // cat
      const catNear = Math.hypot(spots.gate.x - p.x, catLane - p.z) < 26;
      if (catT < 0 && catNear && clock > 6 && ready('cat', clock, 50)) {
        catT = 0;
        catMeow = false;
      }
      if (catT >= 0) {
        catT += dt;
        const dur = 6.5;
        const k = catT / dur;
        const x = catX0 + (catX1 - catX0) * k;
        cat.visible = true;
        cat.position.set(x, 0.1, catLane);
        cat.rotation.y = Math.PI / 2;
        const swing = Math.sin(catT * 11);
        legs[0].rotation.x = swing * 0.6;
        legs[3].rotation.x = swing * 0.6;
        legs[1].rotation.x = -swing * 0.6;
        legs[2].rotation.x = -swing * 0.6;
        tail.rotation.z = Math.sin(catT * 3) * 0.3;
        if (!catMeow && k > 0.45) {
          catMeow = true;
          ctx.audio.sfx('meow', { x, z: catLane });
          ctx.bubble('cat', 'Miaou !', () => ({ x: cat.position.x, y: 0.75, z: catLane }), 1800);
        }
        if (k >= 1) {
          catT = -1;
          cat.visible = false;
        }
      }
      // truck
      if (truckState === 'idle') {
        if (outside && dist(spots.gate, p.x, p.z) < 32 && clock > 12 && ready('truck', clock, 85)) {
          truckState = 'in';
          truckZ = truckFar;
          truckHonked = false;
          truck.visible = true;
        }
      } else {
        truck.position.set(truckX, 0, truckZ);
        if (truckState === 'in') {
          truckZ = Math.min(truckStop, truckZ + 9 * dt);
          if (truckZ >= truckStop) {
            truckState = 'wait';
            truckWait = 0;
          }
        } else if (truckState === 'wait') {
          truckWait += dt;
          if (!truckHonked && truckWait > 0.4) {
            truckHonked = true;
            const at = { x: truckX, z: truckZ + 4 };
            ctx.audio.sfx('horn', at);
            const d = dist(at, p.x, p.z);
            if (d < 45) ctx.shake(0.32 * Math.max(0.35, 1 - d / 45));
          }
          if (truckWait > 3.2) truckState = 'out';
        } else {
          truckZ -= 6 * dt;
          if (truckZ <= truckFar) {
            truckState = 'idle';
            truck.visible = false;
          }
        }
      }
    },
  };
}
