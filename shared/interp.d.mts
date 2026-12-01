export type AnimName = 'idle' | 'walk' | 'run';

export type Sample = {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimName;
};

export type InterpPose = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimName;
};

export const INTERP_DELAY: number;

export function lerpAngle(a: number, b: number, t: number): number;

export function createBuffer(): Sample[];

export function pushSample(buffer: Sample[], sample: Sample): void;

export function sampleAt(buffer: Sample[], time: number): InterpPose | null;
