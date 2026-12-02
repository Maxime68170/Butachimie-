import type { Collision } from './collision';
import type { FrameInput } from './input';
import { damp, dampAngle } from './math';

const GRAVITY = 20;
const JUMP = 7.05;
const WALK = 6.2;
const RUN = 12.4;

export type Player = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  speed: number;
  running: boolean;
  step: (dt: number, input: FrameInput, col: Collision, camYaw: number, indoor?: boolean) => void;
  place: (x: number, y: number, z: number, yaw?: number) => void;
};

export function createPlayer(x0: number, z0: number, yaw0: number, col: Collision): Player {
  const player: Player = {
    x: x0,
    y: col.support(x0, z0, 0, false),
    z: z0,
    yaw: yaw0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    speed: 0,
    running: false,
    step(dt, input, world, camYaw, indoor = false) {
      const slices = Math.max(1, Math.ceil(dt / 0.016));
      const h = dt / slices;
      let jump = input.jump;
      for (let i = 0; i < slices; i++) integrate(h, input, world, camYaw, jump && i === 0, indoor);
      jump = false;
      player.speed = Math.hypot(player.vx, player.vz);
    },
    place(x, y, z, yaw) {
      player.x = x;
      player.z = z;
      player.y = Math.max(y, col.support(x, z, y, false));
      player.vx = 0;
      player.vy = 0;
      player.vz = 0;
      player.grounded = true;
      if (yaw !== undefined) player.yaw = yaw;
    },
  };

  let coyote = 0;
  let jumpBuffer = 0;

  function integrate(dt: number, input: FrameInput, world: Collision, camYaw: number, jump: boolean, indoor = false): void {
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    const wishX = fx * input.moveY + rx * input.moveX;
    const wishZ = fz * input.moveY + rz * input.moveX;
    const raw = Math.hypot(wishX, wishZ);
    const mag = Math.min(1, raw);
    const inv = raw > 0.001 ? 1 / raw : 0;
    const nx = wishX * inv;
    const nz = wishZ * inv;
    // Indoors Jeff can only walk, even if sprint is held (keyboard, stick or pad).
    const running = !indoor && input.run && mag > 0.2;
    player.running = running;
    const target = (running ? RUN : WALK) * mag;
    // Short accel when starting, so walking is less binary. Braking is instant:
    // no slide once the keyboard, stick or gamepad is released.
    const response = player.grounded ? (running ? 4.0 : 2.6) : 1.6;
    if (mag < 0.05) {
      player.vx = 0;
      player.vz = 0;
    } else {
      player.vx = damp(player.vx, nx * target, response, dt);
      player.vz = damp(player.vz, nz * target, response, dt);
    }

    if (jump) jumpBuffer = 0.14;
    if (jumpBuffer > 0 && (player.grounded || coyote > 0)) {
      player.vy = JUMP;
      player.grounded = false;
      coyote = 0;
      jumpBuffer = 0;
    }
    jumpBuffer = Math.max(0, jumpBuffer - dt);

    if (world.blocked(player.x, player.z, player.y)) nudge(world, player);

    let dx = player.vx * dt;
    let dz = player.vz * dt;
    const pieces = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    dx /= pieces;
    dz /= pieces;
    for (let i = 0; i < pieces; i++) {
      if (!world.blocked(player.x + dx, player.z, player.y)) player.x += dx;
      else player.vx = 0;
      if (!world.blocked(player.x, player.z + dz, player.y)) player.z += dz;
      else player.vz = 0;
    }

    const rising = player.vy > 0.15;
    if (!player.grounded) {
      player.vy = Math.max(-28, player.vy - GRAVITY * dt);
      const next = player.y + player.vy * dt;
      if (player.vy > 0 && world.blocked(player.x, player.z, next)) {
        player.vy = 0;
      } else {
        player.y = next;
      }
      const support = world.support(player.x, player.z, player.y, rising);
      if (player.vy <= 0 && player.y <= support) {
        player.y = support;
        player.vy = 0;
        player.grounded = true;
      }
    } else {
      const support = world.support(player.x, player.z, player.y, false);
      if (support < player.y - 0.42) {
        player.grounded = false;
        coyote = 0.14;
      } else {
        player.y = support;
        player.vy = 0;
      }
    }

    if (player.grounded) coyote = 0.14;
    else coyote = Math.max(0, coyote - dt);

    if (player.speed > 0.45 && mag > 0.1) {
      const facing = Math.atan2(player.vx, player.vz);
      player.yaw = dampAngle(player.yaw, facing, 4.6, dt);
    }
  }

  return player;
}

function nudge(world: Collision, player: Player): void {
  const steps = [0.3, -0.3, 0.6, -0.6, 1];
  for (const d of steps) {
    if (!world.blocked(player.x + d, player.z, player.y)) {
      player.x += d;
      return;
    }
    if (!world.blocked(player.x, player.z + d, player.y)) {
      player.z += d;
      return;
    }
  }
}
