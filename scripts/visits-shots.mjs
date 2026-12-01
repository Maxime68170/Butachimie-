// Captures of the three visitable rooms (LABO, VESTIAIRES, CANTINE) and their interactions.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/visits-shots.mjs [outDir] [only]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-sdc';
const only = process.argv[3] || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=14`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  const place = (x, z, yaw, pitch, dist, look = 0) => page.evaluate((x, z, yaw, pitch, dist, look) => {
    window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist);
  }, x, z, yaw, pitch, dist, look);
  const shot = async (n, settle = 3000) => { await wait(settle); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const prompt = () => page.evaluate(() => ({ use: document.getElementById('use').hidden ? null : document.getElementById('use').textContent, p: window.__nordchim.visitPrompt() }));
  const use = async (settle = 1500) => { await page.evaluate(() => window.__nordchim.use()); await wait(settle); };
  const S = 76;

  if (!only || only === 'ext') {
    await place(-50, 62, 0, 0.12, 5.5);
    await shot('salles-exterieur-vue-ensemble', 4000);
    await place(-70, 71.5, 0, 0.1, 5);
    await shot('labo-exterieur-porte', 3500);
    await place(-50, 71.5, 0, 0.1, 5);
    await shot('vestiaires-exterieur-porte', 3000);
    await place(-30, 71.5, 0, 0.1, 5);
    await shot('cantine-exterieur-porte', 3000);
  }
  if (!only || only === 'labo') {
    const cx = -70;
    await place(cx, S + 2.0, 0, 0.18, 3.6);
    await shot('labo-interieur-entree', 4000);
    await place(cx - 1.6, S + 5.6, Math.PI / 2 + 0.3, 0.2, 4.5, 0);
    await shot('labo-paillasses', 3000);
    await place(cx, S + 9.2, 0, 0.2, 3.8);
    await shot('labo-hottes-evier', 3000);
    // titration
    await place(cx - 2.6, S + 5.3, -Math.PI / 2, 0.45, 3.4);
    await wait(1500);
    console.log('labo prompt', JSON.stringify(await prompt()));
    await use(5500);
    await shot('labo-titrage-rose', 1500);
    // stirrer
    await place(cx + 2.4, S + 5.3, Math.PI / 2, 0.45, 3.4);
    await wait(1500);
    console.log('agitateur prompt', JSON.stringify(await prompt()));
    await use(2500);
    await shot('labo-agitateur', 800);
    // hood
    await place(cx - 2.0, S + 9.5, -Math.PI / 2, 0.22, 3.6);
    await wait(1500);
    console.log('hotte prompt', JSON.stringify(await prompt()));
    await use(3500);
    await shot('labo-hotte-ouverte', 800);
    // centrifuge
    await place(cx + 5.85, S + 5.2, 0, 0.35, 3.0);
    await wait(1500);
    console.log('centrifugeuse prompt', JSON.stringify(await prompt()));
    await place(cx + 5.85, S + 5.0, Math.PI, 0.3, 3.0);
    await use(2200);
    await shot('labo-centrifugeuse', 500);
  }
  if (!only || only === 'vest') {
    const cx = -50;
    await place(cx, S + 2.0, 0, 0.18, 3.6);
    await shot('vestiaires-interieur-entree', 4000);
    await place(cx - 4.2, S + 5.0, Math.PI / 2 + 0.2, 0.2, 4.0);
    await shot('vestiaires-casiers', 3000);
    // open a few lockers
    await place(cx - 5.0, S + 4.1, -Math.PI / 2, 0.15, 3.0);
    await wait(1500);
    console.log('casier prompt', JSON.stringify(await prompt()));
    await use(1200);
    await place(cx - 5.0, S + 4.55, -Math.PI / 2, 0.15, 3.0);
    await wait(500);
    await use(1200);
    await place(cx - 5.0, S + 5.05, -Math.PI / 2, 0.15, 3.0);
    await wait(500);
    await use(2500);
    await shot('vestiaires-casiers-ouverts', 500);
    await place(cx + 4.9, S + 8.05, Math.PI / 2, 0.15, 4.2);
    await wait(1200);
    console.log('douche prompt', JSON.stringify(await prompt()));
    await use(3000);
    await shot('vestiaires-douches', 800);
    await place(cx + 2.4, S + 10.0, 0, 0.1, 3.5);
    await wait(1500);
    console.log('miroir prompt', JSON.stringify(await prompt()));
    await shot('vestiaires-miroir-lavabos', 3000);
  }
  if (!only || only === 'cant') {
    const cx = -30;
    await place(cx, S + 2.0, 0, 0.18, 3.6);
    await shot('cantine-interieur-entree', 4000);
    await place(cx - 0.3, S + 5.6, Math.PI / 2 + 0.2, 0.22, 4.6);
    await shot('cantine-tables-self', 3000);
    await place(cx + 5.0, S + 7.1, Math.PI / 2, 0.2, 3.6, 0);
    await wait(1500);
    console.log('distributeur prompt', JSON.stringify(await prompt()));
    await use(1800);
    await shot('cantine-distributeur-canette', 300);
    await place(cx - 4.6, S + 2.8, Math.PI / 2, 0.15, 3.0);
    await wait(1200);
    console.log('plateau prompt', JSON.stringify(await prompt()));
    await shot('cantine-self-plateaux', 2000);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__nordchim.visits())).slice(0, 1200));
} finally {
  await browser.close();
}
