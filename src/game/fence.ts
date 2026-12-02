import { CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Batcher } from './batcher';
import type { Collision } from './collision';
import { mats } from './materials';

/** Chain-link mesh: one alpha-tested texture, world UVs (1 tile = 0.6 m). */
let mesh: MeshStandardMaterial | null = null;
function meshMat(): MeshStandardMaterial {
  if (mesh) return mesh;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(150,160,168,1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(64, 64);
    ctx.moveTo(64, 0);
    ctx.lineTo(0, 64);
    ctx.stroke();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  mesh = new MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: DoubleSide, roughness: 0.5, metalness: 0.6 });
  mesh.userData.uvScale = 1 / 0.6;
  return mesh;
}

/** Straight 2.2 m chain-link fence run along X or Z (x0,z0 to x1,z1), posts every 2.5 m, full collision. */
export function fenceRun(batch: Batcher, col: Collision, x0: number, z0: number, x1: number, z1: number): void {
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
  const a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const c = alongX ? z0 : x0;
  const len = a1 - a0;
  if (len < 0.2) return;
  const mid = (a0 + a1) / 2;
  const box = (m: MeshStandardMaterial, y: number, h: number, t: number, mode: 'cast' | 'none' = 'none') => {
    if (alongX) batch.box(m, mid, y, c, len, h, t, mode);
    else batch.box(m, c, y, mid, t, h, len, mode);
  };
  box(mats.steelDark, 2.15, 0.06, 0.06);
  box(mats.steelDark, 1.1, 0.05, 0.05);
  box(mats.steelDark, 0.12, 0.06, 0.06);
  box(meshMat(), 1.15, 2.0, 0.02);
  const n = Math.max(1, Math.round(len / 2.5));
  for (let i = 0; i <= n; i++) {
    const a = a0 + (len * i) / n;
    if (alongX) batch.box(mats.steelDark, a, 1.15, c, 0.1, 2.3, 0.1, 'none');
    else batch.box(mats.steelDark, c, 1.15, a, 0.1, 2.3, 0.1, 'none');
  }
  if (alongX) col.addBox(a0, a1, 0, 2.6, c - 0.1, c + 0.1);
  else col.addBox(c - 0.1, c + 0.1, 0, 2.6, a0, a1);
}
