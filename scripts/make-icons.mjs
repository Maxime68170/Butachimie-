import { deflateSync } from 'node:zlib';

console.error('Les icônes de public/ sont le logo Butachimie. Ce script ne les régénère plus.');
process.exit(0);
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(root, { recursive: true });

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 4 + 1);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function draw(size) {
  const data = Buffer.alloc(size * size * 4);
  const set = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const s = a / 255;
    data[i] = r * s + data[i] * (1 - s);
    data[i + 1] = g * s + data[i + 1] * (1 - s);
    data[i + 2] = b * s + data[i + 2] * (1 - s);
    data[i + 3] = 255;
  };
  const fill = (x0, y0, x1, y1, col) => {
    const a = Math.max(0, Math.floor(x0));
    const b = Math.min(size - 1, Math.ceil(x1));
    const c = Math.max(0, Math.floor(y0));
    const d = Math.min(size - 1, Math.ceil(y1));
    for (let y = c; y <= d; y++) {
      for (let x = a; x <= b; x++) set(x, y, col[0], col[1], col[2], col[3] ?? 255);
    }
  };
  const circle = (cx, cy, rad, col) => {
    const r2 = rad * rad;
    const x0 = Math.max(0, Math.floor(cx - rad));
    const x1 = Math.min(size - 1, Math.ceil(cx + rad));
    const y0 = Math.max(0, Math.floor(cy - rad));
    const y1 = Math.min(size - 1, Math.ceil(cy + rad));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) set(x, y, col[0], col[1], col[2], col[3] ?? 255);
      }
    }
  };

  const bg = [12, 20, 30, 255];
  const steel = [198, 206, 214, 255];
  const blue = [31, 79, 190, 255];
  const yellow = [226, 179, 28, 255];
  const orange = [227, 111, 20, 255];
  const white = [244, 247, 248, 255];
  const dark = [18, 24, 32, 255];

  fill(0, 0, size, size, bg);
  // ground
  fill(0, size * 0.72, size, size, [20, 32, 44, 255]);
  // column
  const cx = size * 0.36;
  fill(cx - size * 0.045, size * 0.16, cx + size * 0.045, size * 0.74, steel);
  fill(cx - size * 0.09, size * 0.28, cx + size * 0.09, size * 0.32, blue);
  fill(cx - size * 0.09, size * 0.46, cx + size * 0.09, size * 0.5, yellow);
  fill(cx - size * 0.11, size * 0.68, cx + size * 0.11, size * 0.74, [90, 98, 108, 255]);
  // sphere tank
  circle(size * 0.7, size * 0.5, size * 0.16, steel);
  fill(size * 0.66, size * 0.62, size * 0.68, size * 0.74, steel);
  fill(size * 0.72, size * 0.62, size * 0.74, size * 0.74, steel);
  fill(size * 0.54, size * 0.48, size * 0.86, size * 0.515, blue);
  // hard hat
  const hx = size * 0.5;
  const hy = size * 0.78;
  circle(hx, hy, size * 0.11, white);
  fill(hx - size * 0.11, hy, hx + size * 0.11, hy + size * 0.12, bg);
  fill(hx - size * 0.16, hy - size * 0.01, hx + size * 0.16, hy + size * 0.035, yellow);
  circle(hx - size * 0.105, hy - size * 0.01, size * 0.045, orange);
  circle(hx + size * 0.105, hy - size * 0.01, size * 0.045, orange);
  circle(hx - size * 0.105, hy - size * 0.01, size * 0.022, dark);
  circle(hx + size * 0.105, hy - size * 0.01, size * 0.022, dark);
  // brim ridge
  fill(hx - size * 0.015, size * 0.66, hx + size * 0.015, hy - size * 0.06, white);
  return data;
}

const files = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['apple-touch-icon.png', 180],
  ['favicon.png', 32],
];

for (const [name, size] of files) {
  writeFileSync(join(root, name), encodePNG(size, size, draw(size)));
  console.log('wrote', name, size);
}
