// Captures du ronfleur au LEC, de l'opérateur « tension », de la reine de la queue et du cowboy AMJ.
// Usage: node scripts/ronfleur-shots.mjs [outDir] [prefix]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-ronfleur';
const prefix = process.argv[3] || 'apres';
mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const W = 1280, H = 720;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=13`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const keep = new Set();
    for (let n = canvas; n; n = n.parentElement) keep.add(n);
    for (const el of document.body.querySelectorAll('*')) {
      if (!keep.has(el) && !el.closest('canvas') && [...keep].some((k) => k.contains(el)) && !el.contains(canvas)) el.style.visibility = 'hidden';
    }
  });
  const ground = async (name, x, z, yaw, pitch, dist, look = 0) => {
    await page.evaluate((x, z, yaw, pitch, dist, look) => {
      window.__nordchim.overview(null); window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist);
    }, x, z, yaw, pitch, dist, look);
    await wait(4000);
    const file = `${out}/${prefix}-${name}.png`;
    await page.screenshot({ path: file });
    console.log('shot', file);
  };
  // From the south airlock, looking north-east at the east hall and the sleeper
  const entranceYaw = Math.atan2(-25.44 - (-30.2), 26.85 - 33.4);
  await ground('entree-lec', -30.2, 33.4, entranceYaw, 0.18, 3.4);
  // Workstation / hall view, a few metres south of the chair
  const posteYaw = Math.atan2(-25.44 - (-25.5), 26.85 - 29.6);
  await ground('poste', -25.5, 29.6, posteYaw, 0.22, 3.2);
  // Close view
  const closeYaw = Math.atan2(-25.44 - (-25.2), 26.85 - 28.15);
  await ground('proche', -25.2, 28.15, closeYaw, 0.12, 2.15);
  // Tension NPC, from a little south-east
  const tensYaw = Math.atan2(-23.85 - (-22.4), 27.35 - 29.0);
  await ground('tension', -22.4, 29.0, tensYaw, 0.15, 2.6);
  // Queen: stand near her current position
  const queen = await page.evaluate(() => window.__nordchim.life().queen);
  const qx = queen?.x ?? -35.5, qz = queen?.z ?? 15.85;
  const qYaw = Math.atan2(qx - (qx + 2.4), qz - (qz + 2.2));
  await ground('reine-queue', qx + 2.4, qz + 2.2, qYaw, 0.16, 3.0);
  // Cowboy in the AMJ office, standing in the doorway looking at the desk
  await ground('cowboy-amj', -30.5, 11.4, Math.PI, 0.12, 3.0);
} finally { await browser.close(); }
