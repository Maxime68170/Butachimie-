import puppeteer from 'puppeteer-core';
const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-corrections';
const only = (process.argv[3] || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.some((o) => n.startsWith(o));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const W = 1280, H = 720;
const open = async () => {
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=13&lecroof=0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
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
  return page;
};
const FOV = 12;
const tan = Math.tan((FOV / 2) * Math.PI / 180);
try {
  const page = await open();
  const top = async (name, x0, x1, z0, z1) => {
    if (!want(name)) return;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const h = Math.max((z1 - z0) / 2 / tan, (x1 - x0) / 2 / (tan * W / H)) * 1.04;
    await page.evaluate((cx, cz, h, f) => { window.__nordchim.place(cx, 0, cz, 0); window.__nordchim.overview(cx, cz, h, f); }, cx, cz, h, FOV);
    await wait(5000);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log('shot', name);
  };
  const ground = async (name, x, z, yaw, pitch, dist, look = 0) => {
    if (!want(name)) return;
    await page.evaluate((x, z, yaw, pitch, dist, look) => {
      window.__nordchim.overview(null); window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist);
    }, x, z, yaw, pitch, dist, look);
    await wait(4500);
    await page.screenshot({ path: `${out}/${name}.png` });
    console.log('shot', name);
  };
  await top('vue-dessus', -116, 116, -76, 104);
  await top('vue-dessus-ouest', -100, -40, -72, 22);
  // right/east of LEC: look toward the units from the LEC east door, and the floating mid-air tags
  await ground('lec-est-avant', -10, 20, Math.PI / 2, 0.18, 12, 0);
  await ground('lec-est-allee', -8, 8, Math.PI / 2, 0.12, 10, 0);
  await ground('tag-55A-flottant', 64.8, 2.0, Math.PI, 0.45, 14, 0);
  await ground('tag-55B-flottant', 71.8, -48, Math.PI, 0.45, 14, 0);
  await ground('tag-mixte1-flottant', 39.2, 28, 0, 0.4, 12, 0);
  await ground('murs-labo-reserve', -62, -44, -Math.PI / 2, 0.12, 9, 0);
  await ground('restaurette-entree', -60, -16, -Math.PI / 2, 0.14, 7);
  await ground('labo-entree', -60, -57.6, -Math.PI / 2, 0.14, 7);
  await ground('fosse-sud', 0, -6, Math.PI, 0.12, 10);
  await ground('facade-distillation', 63, 8, Math.PI, 0.1, 8);
  await ground('facade-synthese', 71, -28, Math.PI, 0.1, 10);
  await ground('facade-mixte', 70, 40, Math.PI, 0.1, 8);
} finally {
  await browser.close();
}
