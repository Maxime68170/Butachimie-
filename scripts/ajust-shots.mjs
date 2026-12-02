// Captures of the "ajustements-site" batch: rotated buildings, parking, Jeff seated, LEC offices and NPCs.
// Usage: node scripts/ajust-shots.mjs [outDir] [only,prefix,...]   (GAME_URL defaults to the local dev server)
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-ajust';
const only = (process.argv[3] || '').split(',').filter(Boolean);
const want = (n) => !only.length || only.some((o) => n.startsWith(o));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 900000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const W = 1280, H = 720;
const open = async (extra = '', hud = false) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: W, height: H });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=13${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  if (!hud) {
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const keep = new Set();
      for (let n = canvas; n; n = n.parentElement) keep.add(n);
      for (const el of document.body.querySelectorAll('*')) {
        if (!keep.has(el) && !el.closest('canvas') && [...keep].some((k) => k.contains(el)) && !el.contains(canvas)) el.style.visibility = 'hidden';
      }
    });
  }
  return page;
};
const FOV = 12;
const tan = Math.tan((FOV / 2) * Math.PI / 180);
try {
  const page = await open('&lecroof=0');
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
  // design (lx, lz) of a building -> world, for the three rotated rooms (see visits.ts: X = -69.1 - lz, Z = wcz + lx)
  const lab = (lx, lz) => [-69.1 - lz, -57.6 + lx];
  const caf = (lx, lz) => [-69.1 - lz, -16 + lx];
  const ves = (lx, lz) => [-69.1 - lz, 10 + lx];
  await top('batiments-vue-dessus', -100, -40, -72, 22);
  await top('site-vue-dessus-bitume', -116, 116, -76, 104);
  await ground('labo-entree-fosse', -60, -57.6, -Math.PI / 2, 0.14, 7);
  await ground('cafeteria-entree-fosse', -60, -16, -Math.PI / 2 - 0.3, 0.14, 7);
  await ground('vestiaires-entree-fosse', -60, 10, -Math.PI / 2 + 0.3, 0.14, 7);
  await ground('parking-ouest-lec', -58, 24, Math.PI - 0.15, 0.2, 7);
  await ground('parking-vue-lec', -64, 4, -0.9, 0.22, 8);
  await ground('facade-lec', -33.5, 50, Math.PI, 0.12, 9);
  await ground('facade-fosse', 0, -1, Math.PI, 0.12, 9);
  await ground('facade-55A', 63, -27.5, 0, 0.3, 7);
  await ground('facade-55B', 66, -26, Math.PI, 0.12, 9);
  await ground('facade-mixtes', 67, 8.5, 0, 0.25, 7);
  await ground('facade-guard', -48, 70, -Math.PI / 2 + 0.4, 0.15, 7);
  {
    const [x, z] = lab(0, 1.4); await ground('labo-interieur-laborantins', x, z, -Math.PI / 2, 0.12, 3.8);
    const [x2, z2] = lab(3.2, 5.2); await ground('labo-interieur-fond', x2, z2, -Math.PI / 2 - 0.4, 0.2, 4.2);
    const [x3, z3] = lab(-6.2, 3.2); await ground('labo-sapin', x3, z3, Math.PI / 2 + 0.5, 0.1, 4.2);
    const [c1, c2] = caf(0, 1.6); await ground('cafeteria-interieur', c1, c2, -Math.PI / 2, 0.15, 3.8);
    const [d1, d2] = caf(-3.6, 1.5); await ground('cafeteria-dame-cantine', d1, d2, -2.43, 0.12, 2.8, -0.6);
    const [t1, t2] = caf(4.0, 3.0); await ground('cafeteria-sapin', t1, t2, -Math.PI / 2 + 1.0, 0.1, 4.6);
    const [v1, v2] = ves(0, 1.6); await ground('vestiaires-interieur-plafond', v1, v2, -Math.PI / 2, 0.15, 3.8);
  }
  await ground('lec-sapin-ouest', -44.4, 34.4, -Math.PI / 2, 0.12, 3.6);
  await ground('lec-sapin-est', -22.7, 34.4, Math.PI / 2, 0.12, 3.6);
  await ground('lec-ecrans-pnj-face', -40.2, 27.0, Math.PI, 0.1, 3.0);
  await ground('lec-couloir-bureaux', -46.5, 9.5, Math.PI / 2, 0.08, 4.0);
  await ground('lec-bureaux-vue', -33.5, 9.6, Math.PI, 0.05, 3.2);
  await page.close();
  if (want('lec-pnj') || want('npc') || want('jeff')) {
    const hp = await open('', true);
    const talk = async (name, x, z, yaw, pitch, dist, ms = 1500, look = 0) => {
      if (!want(name)) return;
      await hp.evaluate((x, z, yaw, pitch, dist, look) => { window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist); }, x, z, yaw, pitch, dist, look);
      await wait(ms);
      await hp.screenshot({ path: `${out}/${name}.png` });
      console.log('shot', name);
    };
    await talk('npc-lec-amj-vire', -28.0, 10.8, -2.26, 0.1, 2.6, 1500, -0.6);
    await talk('npc-lec-fabrication-vire', -22.5, 10.8, -2.55, 0.1, 2.6, 1500, -0.6);
    { const [x, z] = lab(-2.5, 0.8); await talk('npc-labo-laborantin', x, z, -2.26, 0.1, 2.8, 1500, -0.6); }
    { const [x, z] = caf(-3.6, 1.5); await talk('npc-cafeteria-dame', x, z, -2.43, 0.12, 2.8, 1500, -0.6); }
    // Jeff sits in the first parked car
    if (want('jeff')) {
      await hp.evaluate(() => { window.__nordchim.place(-54.9, 0, 7.9, Math.PI); });
      await wait(800);
      await hp.evaluate(() => window.__nordchim.use());
      await wait(1500);
      console.log('car', JSON.stringify(await hp.evaluate(() => window.__nordchim.carState)));
      for (const [name, look, pitch, dist] of [['jeff-assis-voiture-cote', 1.5, 0.12, 3.2], ['jeff-assis-voiture-avant', 2.6, 0.1, 3.0], ['jeff-assis-voiture-dessus', 1.0, 0.75, 4.2]]) {
        await hp.evaluate((p, l, d) => window.__nordchim.frame(p, l, d), pitch, look, dist);
        await wait(2500);
        await hp.screenshot({ path: `${out}/${name}.png` });
        console.log('shot', name);
      }
    }
    await hp.close();
  }
} finally {
  await browser.close();
}
