// Site captures: plan views (near-orthographic) of the whole site and of each unit, plus ground views.
// Usage: node scripts/site-shots.mjs [outDir] [only]   (GAME_URL defaults to the local preview)
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-site';
const only = (process.argv[3] || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.some((o) => n.startsWith(o));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const W = 1280, H = 720;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: W, height: H });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=13&lecroof=0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  // hide the HUD (keep only the 3D canvas)
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const keep = new Set();
    for (let n = canvas; n; n = n.parentElement) keep.add(n);
    for (const el of document.body.querySelectorAll('*')) {
      if (!keep.has(el) && !el.closest('canvas') && [...keep].some((k) => k.contains(el)) && !el.contains(canvas)) el.style.visibility = 'hidden';
    }
  });
  const FOV = 12;
  const tan = Math.tan((FOV / 2) * Math.PI / 180);
  // plan view framing a rect [x0,x1]x[z0,z1]
  const top = async (name, x0, x1, z0, z1) => {
    if (!want(name)) return;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const hNeeded = Math.max((z1 - z0) / 2 / tan, (x1 - x0) / 2 / (tan * W / H)) * 1.04;
    await page.evaluate((cx, cz, h, f) => { window.__nordchim.place(cx, 0, cz, 0); window.__nordchim.overview(cx, cz, h, f); }, cx, cz, hNeeded, FOV);
    await wait(5000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log('shot', name, JSON.stringify({ x0, x1, z0, z1 }));
  };
  const ground = async (name, x, z, yaw, pitch, dist, look = 0) => {
    if (!want(name)) return;
    await page.evaluate((x, z, yaw, pitch, dist, look) => {
      window.__nordchim.overview(null); window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist);
    }, x, z, yaw, pitch, dist, look);
    await wait(5000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log('shot', name);
  };
  await top('site-vue-dessus', -116, 116, -76, 104);
  await top('55A-vue-dessus', 30, 96, -23, 4.5);
  await top('55B-vue-dessus', 30, 96, -66, -31.1);
  await top('mixtes-vue-dessus', 30, 100, 14, 36);
  await top('fosse-vue-dessus', -16, 16, -56, -12);
  await top('entree-vue-dessus', -62, -18, 34, 70);
  await ground('55A-sol', 50, 8.5, Math.PI + 0.35, 0.18, 6);
  await ground('55A-sol-allee', 92, -11, -Math.PI / 2 - 0.2, 0.12, 5);
  await ground('55B-sol', 60, -28, Math.PI - 0.3, 0.18, 6);
  await ground('mixtes-sol', 44, 41, Math.PI + 0.4, 0.2, 7);
  await ground('fosse-sol', 0, -15.2, Math.PI, 0.62, 6);
  await ground('fosse-plongee', 8.2, -34, -Math.PI / 2, 0.85, 4.5);
  await ground('entree-sol', -38, 84, Math.PI + 0.2, 0.2, 7);
  await ground('lec-parking-sol', -30, 47, Math.PI - 0.5, 0.2, 7);
  await ground('labo-cafeteria-sol', -63, -6, -0.6 + Math.PI, 0.2, 7);
} finally {
  await browser.close();
}
