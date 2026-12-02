// Captures avant/après des « fantômes » dans la cour à l'est du LEC.
// Usage: node scripts/fantomes-shots.mjs [outDir] [prefix]
import puppeteer from 'puppeteer-core';
const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-fantomes';
const prefix = process.argv[3] || 'avant';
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
  // Vue du dessus de la cour entre LEC et les unités : c'est là que les props « fuient ».
  await top('cour-dessus', -25, 20, -8, 36);
  // Comme la photo iPhone : juste à l'est du LEC, regard vers l'est (unités).
  await ground('lec-est', -12, 20, Math.PI / 2, 0.16, 9, 0);
  await ground('lec-est-proche', -8, 18, Math.PI / 2, 0.12, 6, 0);
  await ground('lec-est-sud', -12, 28, Math.PI / 2, 0.18, 10, 0);
  await ground('lec-est-nord', -10, 10, Math.PI / 2, 0.14, 8, 0);
  // Zoom sur le panneau MENU DU JOUR (coords design, ~x=-7, z=3.4)
  await ground('menu-du-jour', -14, 3.4, Math.PI / 2, 0.1, 5, 0);
  // Distributeurs (coords design, ~x=6.65, z=7-9)
  await ground('distributeurs', 0, 8, Math.PI / 2, 0.08, 5, 0);
  // Vérifier que le mobilier est bien dans la Restaurette une fois parenté au bâtiment
  await ground('restaurette-entree', -62, -16, -Math.PI / 2, 0.12, 8, 0);
  await ground('restaurette-interieur', -72, -16, -Math.PI / 2, 0.12, 5, 0);
} finally {
  await browser.close();
}
