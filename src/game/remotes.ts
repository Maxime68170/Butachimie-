import { createBuffer, INTERP_DELAY, pushSample, sampleAt, type AnimName, type Sample } from '../../shared/interp.mjs';
import { createCharacter } from './character';
import { enhance, unpackLook, type EmoteName, type Extras } from './persona';
import type { Group, Scene } from 'three';

export type RemoteView = {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimName;
};

type Remote = {
  id: string;
  name: string;
  present: boolean;
  root: Group;
  buffer: Sample[];
  shown: RemoteView | null;
  setYaw: (yaw: number) => void;
  update: ReturnType<typeof createCharacter>['update'];
  extras: Extras;
  look: number;
  seat: (() => { x: number; y: number; z: number; yaw: number }) | null;
};

const SPEED: Record<AnimName, number> = { idle: 0, walk: 6.2, run: 12.4 };

export type Remotes = {
  upsert: (id: string, name: string, pose: { x: number; y: number; z: number; yaw: number; anim: string; present: boolean }, time: number, look?: number) => void;
  setLook: (id: string, look: number) => void;
  emote: (id: string, name: EmoteName) => void;
  /** Last shown position of a remote, or null when not visible. */
  where: (id: string) => RemoteView | null;
  /** Pins a remote player to a moving seat (or releases with null). */
  setSeat: (id: string, seat: (() => { x: number; y: number; z: number; yaw: number }) | null) => void;
  remove: (id: string) => void;
  clear: () => void;
  step: (dt: number, playing: boolean, now: number) => void;
  visible: () => RemoteView[];
  debug: () => Array<{ name: string; n: number; lastZ: number | null; shownZ: number | null; present: boolean }>;
};

export function createRemotes(scene: Scene): Remotes {
  const map = new Map<string, Remote>();

  function spawn(id: string, name: string): Remote {
    const character = createCharacter();
    const extras = enhance(character);
    character.root.visible = false;
    scene.add(character.root);
    const remote: Remote = {
      id,
      name,
      present: false,
      root: character.root,
      buffer: createBuffer(),
      shown: null,
      setYaw: character.setYaw,
      update: character.update,
      extras,
      look: 0,
      seat: null,
    };
    map.set(id, remote);
    return remote;
  }

  function animOf(value: string): AnimName {
    return value === 'walk' || value === 'run' ? value : 'idle';
  }

  return {
    upsert(id, name, pose, time, look) {
      const remote = map.get(id) ?? spawn(id, name);
      remote.name = name || remote.name;
      if (typeof look === 'number' && look !== remote.look) {
        remote.look = look;
        remote.extras.setLook(unpackLook(look));
      }
      if (!pose.present) {
        remote.present = false;
        remote.buffer.length = 0;
        remote.shown = null;
        remote.root.visible = false;
        return;
      }
      remote.present = true;
      pushSample(remote.buffer, {
        t: time,
        x: pose.x,
        y: pose.y,
        z: pose.z,
        yaw: pose.yaw,
        anim: animOf(pose.anim),
      });
    },
    setLook(id, look) {
      const remote = map.get(id);
      if (!remote || remote.look === look) return;
      remote.look = look;
      remote.extras.setLook(unpackLook(look));
    },
    emote(id, name) {
      map.get(id)?.extras.emote(name);
    },
    setSeat(id, seat) {
      const remote = map.get(id) ?? (seat ? spawn(id, 'Jeff') : null);
      if (remote) remote.seat = seat;
    },
    where(id) {
      return map.get(id)?.shown ?? null;
    },
    remove(id) {
      const remote = map.get(id);
      if (!remote) return;
      remote.root.removeFromParent();
      map.delete(id);
    },
    clear() {
      for (const remote of map.values()) remote.root.removeFromParent();
      map.clear();
    },
    step(dt, playing, now) {
      const renderTime = now - INTERP_DELAY;
      for (const remote of map.values()) {
        if (remote.seat && playing) {
          const seat = remote.seat();
          remote.present = true;
          remote.root.visible = true;
          remote.root.position.set(seat.x, seat.y, seat.z);
          remote.setYaw(seat.yaw);
          remote.update({ dt, speed: 0, moving: false, grounded: true, vy: 0, running: false, sit: true });
          remote.shown = { id: remote.id, name: remote.name, x: seat.x, y: seat.y, z: seat.z, yaw: seat.yaw, anim: 'idle' };
          continue;
        }
        if (!playing || !remote.present) {
          remote.root.visible = false;
          remote.shown = null;
          continue;
        }
        const pose = sampleAt(remote.buffer, renderTime);
        if (!pose) {
          remote.root.visible = false;
          remote.shown = null;
          continue;
        }
        const anim = animOf(pose.anim);
        remote.root.visible = true;
        remote.root.position.set(pose.x, pose.y, pose.z);
        remote.setYaw(pose.yaw);
        remote.update({
          dt,
          speed: SPEED[anim],
          moving: anim !== 'idle',
          grounded: true,
          vy: 0,
          running: anim === 'run',
        });
        remote.shown = { id: remote.id, name: remote.name, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, anim };
      }
    },
    visible() {
      const list: RemoteView[] = [];
      for (const remote of map.values()) {
        if (remote.shown) list.push(remote.shown);
      }
      return list;
    },
    debug() {
      const list: Array<{ name: string; n: number; lastZ: number | null; shownZ: number | null; present: boolean }> = [];
      for (const remote of map.values()) {
        const last = remote.buffer[remote.buffer.length - 1];
        list.push({
          name: remote.name,
          n: remote.buffer.length,
          lastZ: last ? last.z : null,
          shownZ: remote.shown ? remote.shown.z : null,
          present: remote.present,
        });
      }
      return list;
    },
  };
}
