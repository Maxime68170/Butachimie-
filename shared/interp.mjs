/** Delay so a snapshot usually arrives before it is shown. */
export const INTERP_DELAY = 0.12;

const TELEPORT = 18;
const MAX_SAMPLES = 32;

/**
 * @param {number} a
 * @param {number} b
 * @param {number} t
 */
export function lerpAngle(a, b, t) {
  const tau = Math.PI * 2;
  let d = (b - a) % tau;
  if (d > Math.PI) d -= tau;
  else if (d < -Math.PI) d += tau;
  return a + d * t;
}

/** @returns {Array<{ t: number, x: number, y: number, z: number, yaw: number, anim: string }>} */
export function createBuffer() {
  return [];
}

/**
 * @param {Array<{ t: number, x: number, y: number, z: number, yaw: number, anim: string }>} buffer
 * @param {{ t: number, x: number, y: number, z: number, yaw: number, anim: string }} sample
 */
export function pushSample(buffer, sample) {
  const last = buffer[buffer.length - 1];
  if (last && sample.t < last.t - 1e-4) return;
  if (last && Math.abs(sample.t - last.t) <= 1e-4) buffer[buffer.length - 1] = sample;
  else buffer.push(sample);
  if (buffer.length > MAX_SAMPLES) buffer.splice(0, buffer.length - MAX_SAMPLES);
}

/**
 * Pose rendered at `time` (seconds, same clock as the samples).
 * Holds the newest sample when nothing newer has arrived — no extrapolation.
 * @param {Array<{ t: number, x: number, y: number, z: number, yaw: number, anim: string }>} buffer
 * @param {number} time
 */
export function sampleAt(buffer, time) {
  if (buffer.length === 0) return null;
  while (buffer.length > 2 && buffer[1].t <= time) buffer.shift();
  const a = buffer[0];
  if (buffer.length === 1 || time <= a.t) return poseOf(a);
  const b = buffer[1];
  if (time >= b.t) return poseOf(b);
  const span = b.t - a.t;
  if (span < 1e-4) return poseOf(b);
  const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (dist > TELEPORT) return poseOf(b);
  const u = (time - a.t) / span;
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    z: a.z + (b.z - a.z) * u,
    yaw: lerpAngle(a.yaw, b.yaw, u),
    anim: b.anim,
  };
}

/** @param {{ x: number, y: number, z: number, yaw: number, anim: string }} sample */
function poseOf(sample) {
  return { x: sample.x, y: sample.y, z: sample.z, yaw: sample.yaw, anim: sample.anim };
}
