// Captures of the LEC 514 control room: outside with the four doors, and inside.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/sdc-shots.mjs [outDir]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-sdc';
const gfx = process.env.GFX || 'ultra';

// LEC (zones.sdc in layout.ts) centre
const CX = -62.64;
const CZ = 43.56;

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => {
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
  });
  await page.goto(`${origin}/?debug=1&gfx=${gfx}&hour=${process.env.HOUR || 14}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
  await page.$eval('#mode-free', (b) => b.click());
  await new Promise((r) => setTimeout(r, 3000));
  const shots = JSON.parse(process.env.SHOTS || 'null') || [
    ['ext-nord', CX, 21, 0, 0.22, 8, 0],
    ['ext-sud', CX, 66, Math.PI, 0.22, 8, 0],
    ['ext-est', -39, CZ, -Math.PI / 2, 0.22, 8, 0],
    ['ext-ouest', -87, CZ, Math.PI / 2, 0.22, 8, 0],
    ['ext-vue-ensemble', -30, 20, -2.4, 0.5, 22, 0],
    ['int-centre-nord', CX, CZ + 1, Math.PI, 0.2, 3.9, 0],
    ['int-murs-ecrans', CX + 8.4, CZ - 5.5, Math.PI, 0.12, 4.2, 0],
    ['int-ilot-face', CX - 8.4, CZ + 4.5, 0, 0.2, 4.5, 0],
    ['int-ilot-arc', CX + 8.4, CZ + 6.2, Math.PI, 0.45, 6.5, 0],
    ['int-ouest-est', CX - 11, CZ, -Math.PI / 2, 0.2, 4.2, 0],
  ];
  for (const [name, x, z, yaw, pitch, dist, look] of shots) {
    await page.evaluate((x, z, yaw, pitch, dist, look) => {
      window.__nordchim.place(x, 0, z, yaw);
      window.__nordchim.setLook(look);
      window.__nordchim.frame(pitch, look, dist);
    }, x, z, yaw, pitch, dist, look);
    await new Promise((r) => setTimeout(r, Number(process.env.WAIT || 4500)));
    await page.screenshot({ path: `${out}/${name}.png` });
    const info = await page.evaluate(() => ({ fps: window.__nordchim.fps, tris: window.__nordchim.tris, draws: window.__nordchim.draws }));
    console.log(name, JSON.stringify(info));
  }
} finally {
  await browser.close();
}
