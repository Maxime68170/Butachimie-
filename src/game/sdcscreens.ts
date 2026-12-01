import { CanvasTexture, SRGBColorSpace } from 'three';

/** Four light synoptic screens shared by every monitor and video panel of the LEC. */
export const SCREEN_W = 512;
export const SCREEN_H = 288;
const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';

type Painter = (ctx: CanvasRenderingContext2D, t: number) => void;

function header(ctx: CanvasRenderingContext2D, title: string, right: string): void {
  ctx.fillStyle = '#0a1016';
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  ctx.fillStyle = '#001489';
  ctx.fillRect(0, 0, SCREEN_W, 30);
  ctx.fillStyle = '#faca30';
  ctx.fillRect(0, 0, 8, 30);
  ctx.font = `700 22px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 18, 16);
  ctx.fillStyle = '#cfe3f2';
  ctx.font = `600 18px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(right, SCREEN_W - 12, 16);
  ctx.textAlign = 'left';
}

function pipe(ctx: CanvasRenderingContext2D, pts: number[][], t: number, color: string): void {
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#17323f';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.setLineDash([10, 10]);
  ctx.lineDashOffset = -t * 26;
  ctx.stroke();
  ctx.setLineDash([]);
}

function vessel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, level: number, tag: string): void {
  ctx.fillStyle = '#0f2230';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a89c8';
  ctx.fillRect(x + 2, y + h - 2 - (h - 4) * level, w - 4, (h - 4) * level);
  ctx.strokeStyle = '#7fd4ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#e8f6ff';
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(tag, x + w / 2, y - 9);
  ctx.textAlign = 'left';
}

function valve(ctx: CanvasRenderingContext2D, x: number, y: number, open: boolean): void {
  ctx.fillStyle = open ? '#3ecf8e' : '#e0453a';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 7);
  ctx.lineTo(x + 9, y + 7);
  ctx.lineTo(x + 9, y - 7);
  ctx.lineTo(x - 9, y + 7);
  ctx.closePath();
  ctx.fill();
}

const synoptic: Painter = (ctx, t) => {
  header(ctx, 'SYNOPTIQUE  ·  T-301 / S-201', '12:47');
  pipe(ctx, [[40, 210], [150, 210], [150, 120], [255, 120]], t, '#58e0a8');
  pipe(ctx, [[330, 150], [440, 150], [440, 230], [300, 230]], t * 0.8, '#f0c14a');
  pipe(ctx, [[255, 215], [255, 260], [480, 260]], t * 1.2, '#58e0a8');
  vessel(ctx, 120, 150, 60, 90, 0.5 + Math.sin(t * 0.7) * 0.12, 'T-301');
  vessel(ctx, 255, 70, 76, 120, 0.62 + Math.cos(t * 0.5) * 0.1, 'S-201');
  ctx.strokeStyle = '#7fd4ff';
  ctx.fillStyle = '#123246';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(440, 190, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(440, 190);
  ctx.lineTo(440 + Math.cos(t * 6) * 18, 190 + Math.sin(t * 6) * 18);
  ctx.stroke();
  valve(ctx, 85, 210, true);
  valve(ctx, 395, 150, Math.sin(t * 0.4) > -0.6);
  valve(ctx, 380, 230, true);
  ctx.fillStyle = '#b6ff9a';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(`${(82 + Math.sin(t) * 3).toFixed(1)} t/h`, 24, 62);
  ctx.fillText(`${(146 + Math.cos(t * 0.8) * 1.2).toFixed(1)} °C`, 24, 92);
  ctx.fillStyle = '#7d8b96';
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText('P  4.2 bar', 24, 116);
};

const trends: Painter = (ctx, t) => {
  header(ctx, 'TENDANCES  ·  2 h', 'PV / SP');
  ctx.strokeStyle = '#173040';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) {
    ctx.beginPath();
    ctx.moveTo(20 + i * 38, 48);
    ctx.lineTo(20 + i * 38, 270);
    ctx.stroke();
  }
  for (let j = 0; j <= 5; j++) {
    ctx.beginPath();
    ctx.moveTo(20, 48 + j * 44);
    ctx.lineTo(400, 48 + j * 44);
    ctx.stroke();
  }
  const lines: Array<[string, number, number, number, number]> = [
    ['#58e0a8', 150, 34, 1.3, 0.5],
    ['#f0c14a', 190, 26, 0.9, 0.9],
    ['#49c2ff', 110, 22, 1.7, 0.3],
  ];
  ctx.lineWidth = 3;
  for (const [color, mid, amp, speed, phase] of lines) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= 38; i++) {
      const y = mid + Math.sin(t * speed + i * 0.32 + phase) * amp + Math.sin(i * 0.9 + t * 0.4) * 6;
      if (i) ctx.lineTo(20 + i * 10, y);
      else ctx.moveTo(20, y);
    }
    ctx.stroke();
  }
  ctx.font = `700 21px ${FONT}`;
  const tags: Array<[string, string, string]> = [
    ['TIC-301', `${(146 + Math.sin(t) * 2).toFixed(1)}`, '#58e0a8'],
    ['FIC-210', `${(82 + Math.cos(t) * 3).toFixed(1)}`, '#f0c14a'],
    ['PIC-112', `${(4.2 + Math.sin(t * 0.6) * 0.2).toFixed(2)}`, '#49c2ff'],
  ];
  tags.forEach(([name, value, color], i) => {
    ctx.fillStyle = color;
    ctx.fillText(name, 414, 70 + i * 62);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, 420, 96 + i * 62);
  });
};

const alarms: Painter = (ctx, t) => {
  header(ctx, 'JOURNAL D’ALARMES', `${3 + (Math.floor(t / 4) % 3)} actives`);
  const rows: Array<[string, string, string, string]> = [
    ['12:44:09', 'AH-H2-201', 'H2 HAUT  ZONE 55 B', 'ACK'],
    ['12:41:52', 'PAL-114', 'PRESSION BASSE  V-114', 'ACK'],
    ['12:38:17', 'LAH-301', 'NIVEAU HAUT  T-301', '---'],
    ['12:30:03', 'TAH-402', 'TEMP. HAUTE  E-402', '---'],
    ['12:21:40', 'XA-007', 'DÉFAUT POMPE P-210', '---'],
    ['12:05:11', 'AH-HCN-01', 'HCN  DÉTECTEUR  LEC', 'OK'],
  ];
  ctx.font = `600 19px ${FONT}`;
  rows.forEach(([time, tag, msg, state], i) => {
    const y = 40 + i * 40;
    const blink = i === 0 && Math.sin(t * 5) > 0;
    ctx.fillStyle = i === 0 ? (blink ? '#c62828' : '#4a1818') : i < 3 ? '#4a3a12' : '#111c26';
    ctx.fillRect(10, y, SCREEN_W - 20, 34);
    ctx.fillStyle = '#cfe3f2';
    ctx.fillText(time, 18, y + 18);
    ctx.fillStyle = '#ffd15a';
    ctx.fillText(tag, 108, y + 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(msg, 214, y + 18);
    ctx.fillStyle = state === 'OK' ? '#58e0a8' : '#9db2c2';
    ctx.fillText(state, 462, y + 18);
  });
};

const overview: Painter = (ctx, t) => {
  header(ctx, 'COLONNES  ·  HMD', 'MARCHE');
  const names = ['C-101', 'C-102', 'C-103', 'C-104'];
  names.forEach((name, i) => {
    const x = 30 + i * 118;
    const level = 0.55 + Math.sin(t * (0.6 + i * 0.17) + i) * 0.12;
    ctx.fillStyle = '#0f2230';
    ctx.fillRect(x, 54, 40, 150);
    ctx.fillStyle = '#1a89c8';
    ctx.fillRect(x + 2, 202 - 146 * level, 36, 146 * level);
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 54, 40, 150);
    ctx.fillStyle = '#e8f6ff';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText(name, x - 2, 226);
    ctx.fillStyle = '#b6ff9a';
    ctx.fillText(`${(level * 100).toFixed(0)} %`, x + 46, 80 + (i % 2) * 24);
  });
  ctx.fillStyle = '#111c26';
  ctx.fillRect(14, 240, SCREEN_W - 28, 38);
  ctx.fillStyle = '#58e0a8';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(`HCN  ${(0.6 + Math.sin(t * 0.9) * 0.2).toFixed(1)} ppm`, 26, 260);
  ctx.fillStyle = '#9db2c2';
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText('TOUTES ZONES OK', 300, 260);
};

const painters: Painter[] = [synoptic, trends, alarms, overview];

export type Screens = {
  textures: CanvasTexture[];
  /** Repaint the next screen; one per call to spread the upload cost. */
  tick: (time: number) => void;
};

export function createScreens(): Screens {
  const contexts: CanvasRenderingContext2D[] = [];
  const textures = painters.map((paint, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = SCREEN_W;
    canvas.height = SCREEN_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponible');
    paint(ctx, i * 1.7);
    contexts.push(ctx);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  });
  let next = 0;
  return {
    textures,
    tick(time) {
      painters[next](contexts[next], time + next * 1.7);
      textures[next].needsUpdate = true;
      next = (next + 1) % painters.length;
    },
  };
}
