/**
 * Échelles praticables : celles des colonnes de 55 A et de la colonne de 55 B
 * (rails côté est de la virole, voir equipment.ts addColumn).
 *
 * Interaction : au pied de l'échelle, avancer vers elle (clavier, joystick, manette)
 * ou appuyer sur E / bouton action pour s'y accrocher ; avancer = monter, reculer =
 * descendre, saut = lâcher. En tête de la colonne HIGH_COLUMN on débarque sur la
 * plateforme ; depuis la trémie, reculer vers l'échelle ou E pour redescendre.
 */
import type { Collision } from './collision';
import type { FrameInput } from './input';
import type { Player } from './player';
import { column55b, columnLadderX, columns55aNorth, columns55aSouth, columnSize, HIGH_COLUMN, type GearPoint } from './layout';

export const CLIMB_SPEED = 2.6;
const GRAB = 0.75;
const OFF = 0.32;

export type Ladder = {
  id: string;
  /** Where Jeff's body hangs while climbing (just off the rungs). */
  x: number;
  z: number;
  /** Unit vector from Jeff to the rungs. */
  fx: number;
  fz: number;
  yaw: number;
  base: number;
  /** Highest feet height: deck level, or a handhold below the top of the rails. */
  top: number;
  deck: boolean;
};

function columnLadder(id: string, g: GearPoint, h: number, rc: number, deck: number | null): Ladder {
  const x = columnLadderX(g, rc) + OFF;
  return { id, x, z: g.z, fx: -1, fz: 0, yaw: Math.atan2(-1, 0), base: 0, top: deck ?? h - 1 - 1.7, deck: deck !== null };
}

export function buildLadders(col: Collision): Ladder[] {
  const list: Ladder[] = [];
  columns55aNorth.forEach((g, i) => {
    const { h, rc } = columnSize(g);
    list.push(columnLadder(`55a-n${i + 1}`, g, h, rc, null));
  });
  columns55aSouth.forEach((g, i) => {
    const { h, rc } = columnSize(g);
    const high = g === HIGH_COLUMN.g;
    list.push(columnLadder(high ? '55a-tete' : `55a-s${i + 1}`, g, h, rc, high ? HIGH_COLUMN.deckY : null));
  });
  list.push(columnLadder('55b-col', column55b, 20, 1.25, null));
  for (const l of list) l.base = col.support(l.x, l.z, 0.4, false);
  // keep only ladders whose foot is free of other equipment
  return list.filter((l) => !col.blocked(l.x, l.z, l.base));
}

export type Climber = {
  ladder: Ladder | null;
  /** Returns true when the climber drove the player this frame (skip normal walking). */
  step: (dt: number, input: FrameInput, player: Player, camYaw: number) => boolean;
  near: (player: Player) => Ladder | null;
  release: () => void;
};

export function createClimber(ladders: Ladder[]): Climber {
  let cool = 0;
  const climber: Climber = {
    ladder: null,
    release() {
      climber.ladder = null;
      cool = 0.4;
    },
    near(player) {
      for (const l of ladders) {
        if (Math.hypot(player.x - l.x, player.z - l.z) > GRAB) continue;
        if (Math.abs(player.y - l.base) < 0.6) return l;
        if (l.deck && Math.abs(player.y - l.top) < 0.5) return l;
      }
      return null;
    },
    step(dt, input, player, camYaw) {
      const wishX = -Math.sin(camYaw) * input.moveY + Math.cos(camYaw) * input.moveX;
      const wishZ = -Math.cos(camYaw) * input.moveY - Math.sin(camYaw) * input.moveX;
      const mag = Math.min(1, Math.hypot(wishX, wishZ));
      let l = climber.ladder;
      if (!l) {
        cool = Math.max(0, cool - dt);
        if (cool > 0 || !player.grounded) return false;
        const n = climber.near(player);
        if (!n) return false;
        const toward = mag > 0.3 ? (wishX * n.fx + wishZ * n.fz) / mag : 0;
        const atTop = n.deck && Math.abs(player.y - n.top) < 0.5;
        // at the bottom: push into the rungs; at the deck hatch: step back out over the ladder
        const grab = input.act || (atTop ? toward < -0.55 : toward > 0.55);
        if (!grab) return false;
        climber.ladder = l = n;
        if (atTop) player.y = n.top - 0.05;
      }
      // a teleport (respawn, debug place) away from the ladder lets go
      if (Math.hypot(player.x - l.x, player.z - l.z) > 1.6) {
        climber.release();
        return false;
      }
      if (input.jump) {
        climber.release();
        player.vx = -l.fx * 3;
        player.vz = -l.fz * 3;
        player.vy = 3;
        player.grounded = false;
        cool = 0.8;
        return true;
      }
      let v = mag > 0.25 ? (wishX * l.fx + wishZ * l.fz) : input.moveY;
      if (Math.abs(v) < 0.25) v = input.moveY;
      v = Math.max(-1, Math.min(1, v));
      if (Math.abs(v) < 0.15) v = 0;
      const k = 1 - Math.exp(-14 * dt);
      player.x += (l.x - player.x) * k;
      player.z += (l.z - player.z) * k;
      player.y += v * CLIMB_SPEED * dt;
      player.yaw = l.yaw;
      player.vx = 0;
      player.vz = 0;
      player.vy = 0;
      player.grounded = true;
      player.running = false;
      player.speed = Math.abs(v) * CLIMB_SPEED;
      if (player.y >= l.top) {
        player.y = l.top;
        if (l.deck) {
          // step off onto the head deck, standing on the hatch grating
          player.x = l.x;
          player.z = l.z;
          climber.release();
        }
      } else if (player.y <= l.base && v < 0) {
        player.y = l.base;
        player.x = l.x - l.fx * 0.2;
        player.z = l.z - l.fz * 0.2;
        climber.release();
      }
      return true;
    },
  };
  return climber;
}
