// Captures du poste de garde + livreur de tacos, et du LOCAL FUMEUR.
// Usage: node scripts/tacos-shots.mjs [outDir] [prefix]
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-tacos';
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
  const top = async (name, x0, x1, z0, z1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const FOV = 12;
    const tan = Math.tan((FOV / 2) * Math.PI / 180);
    const h = Math.max((z1 - z0) / 2 / tan, (x1 - x0) / 2 / (tan * W / H)) * 1.04;
    await page.evaluate((cx, cz, h, f) => { window.__nordchim.place(cx, 0, cz, 0); window.__nordchim.overview(cx, cz, h, f); }, cx, cz, h, FOV);
    await wait(4000);
    const file = `${out}/${prefix}-${name}.png`;
    await page.screenshot({ path: file });
    console.log('shot', file);
  };

  // Vue joueur depuis la route, vers le poste (nord) : on voit le panneau sud, le livreur et le scooter.
  await ground('poste-depuis-route', -48, 74, Math.PI, 0.12, 14, 0);
  // Plus près, face au livreur
  await ground('livreur-proche', -49.4, 68.8, 3.4, 0.06, 6.8, 0);
  // 3/4 scooter + livreur
  await ground('livreur-profil', -56.8, 67.4, 0.7, 0.08, 7.5, 0);
  // Panneau sud POSTE DE GARDE
  await ground('poste-enseigne-sud', -49.7, 63.5, Math.PI, 0.2, 8, 0.4);
  // Dessus entrée
  await top('entree-dessus', -58, -30, 52, 72);

  // LOCAL FUMEUR au sud de la Restaurette
  await ground('fumeur-depuis-est', -70, -4.2, -Math.PI / 2, 0.12, 10, 0);
  await ground('fumeur-proche', -74.5, -3.2, -Math.PI / 2, 0.08, 6, 0);
  await ground('fumeur-depuis-sud', -73.5, -0.8, -2.35, 0.12, 6.5, 0);
  await ground('restaurette-et-fumeur', -66.2, -7.2, -2.15, 0.1, 11, 0);
  await top('fumeur-dessus', -84, -66, -12, 4);
} finally {
  await browser.close();
}
