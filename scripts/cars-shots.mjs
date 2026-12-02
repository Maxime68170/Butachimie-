// Parked cars in front of the LEC, a drive, then stepping out.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/cars-shots.mjs [outDir]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-sdc';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 900000,
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: Number(process.env.W || 1280), height: Number(process.env.H || 720) });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=${process.env.GFX || 'ultra'}&hour=14`, { waitUntil: 'domcontentloaded', timeout: 400000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 400000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  const api = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = async (n) => { await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
  const place = (x, z, yaw, pitch, dist, look = 0) => api((x, z, yaw, pitch, dist, look) => {
    window.__nordchim.place(x, 0, z, yaw); window.__nordchim.setLook(look); window.__nordchim.frame(pitch, look, dist);
  }, x, z, yaw, pitch, dist, look);

  await place(-62.6, 76, Math.PI, 0.22, 7);
  await wait(3500);
  await shot('voitures-devant-lec');
  await place(-69, 70.5, Math.PI, 0.25, 4.2, 0.7);
  await wait(3000);
  await shot('voitures-logo-detail');
  // get in car 0
  await place(-42.7, 47.5, Math.PI, 0.3, 6);
  await wait(1000);
  console.log('near prompt', await api(() => document.getElementById('use').textContent + ' hidden=' + document.getElementById('use').hidden));
  await api(() => window.__nordchim.use());
  await wait(800);
  console.log('state', JSON.stringify(await api(() => window.__nordchim.carState)));
  await api(() => { window.__nordchim.frame(0.35, 0, 9); });
  const before = await api(() => window.__nordchim.cars()[0]);
  // reverse out of the parking slot, then drive forward turning right (east)
  await api(() => window.__nordchim.setStick(0, -1, false));
  await page.waitForFunction(() => window.__nordchim.cars()[0].z > 70.5, { timeout: 400000 });
  await api(() => window.__nordchim.setStick(0.8, 1, false));
  await page.waitForFunction(() => { const c = window.__nordchim.cars()[0]; return c.yaw < 1.9 && c.speed > 3; }, { timeout: 400000 });
  await api(() => window.__nordchim.setStick(0, 1, false));
  await page.waitForFunction(() => window.__nordchim.cars()[0].speed > 5, { timeout: 400000 });
  await wait(1500);
  await shot('trajet-en-voiture');
  const mid = await api(() => window.__nordchim.cars()[0]);
  await api(() => window.__nordchim.setStick(0.6, 1, false));
  await wait(3500);
  await shot('trajet-en-voiture-2');
  await api(() => window.__nordchim.setStick(0, -1, false));
  await page.waitForFunction(() => Math.abs(window.__nordchim.cars()[0].speed) < 0.3, { timeout: 400000 });
  await api(() => window.__nordchim.clearStick());
  await wait(800);
  await api(() => window.__nordchim.use());
  await wait(800);
  console.log(JSON.stringify({ before, mid, after: await api(() => window.__nordchim.cars()[0]), state: await api(() => window.__nordchim.carState), me: await api(() => [window.__nordchim.x, window.__nordchim.z]) }));
  await shot('descendu');
} finally {
  await browser.close();
}
