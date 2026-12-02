// LEC captures: top view without roof (compare with plans/lec-plan.png) and interior views.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/lec-shots.mjs [outDir] [only]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-lec';
const only = process.argv[3] || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const open = async (extra) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=14${extra}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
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
try {
  const first = await open(only === 'top' || !only ? '&lecroof=0' : '');
  const lec = await first.evaluate(() => window.__nordchim.lec);
  const minX = lec.doors.w.x, maxX = lec.doors.e.x, minZ = lec.doors.n.z, maxZ = lec.doors.s.z;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  console.log('LEC', JSON.stringify({ minX, maxX, minZ, maxZ }));
  if (!only || only === 'top') {
    const page = first;
    await page.evaluate((cx, cz) => { window.__nordchim.place(cx, 0, cz + 6, 0); window.__nordchim.overview(cx, cz, 34); }, cx, cz);
    await wait(6000);
    await page.screenshot({ path: `${out}/lec-vue-dessus.png` });
    console.log('shot top');
  }
  await first.close();
  if (!only || only === 'in') {
    const page = await open('');
    const place = (x, z, yaw, pitch, dist, look = 0) => page.evaluate((x, z, yaw, pitch, dist, look) => {
      window.__nordchim.place(x, 0, z, yaw); window.__nordchim.frame(pitch, look, dist);
    }, x, z, yaw, pitch, dist, look);
    const shot = async (n, settle = 3500) => { await wait(settle); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', n); };
    const X = (lx) => minX + lx;
    const Z = (lz) => minZ + lz;
    await place(X(14.2), Z(21.5), -Math.PI / 2 - 0.5, 0.25, 4.2);
    await shot('lec-moitie-ouest', 5000);
    await place(X(8.4), Z(17.4), Math.PI, 0.12, 3.0);
    await shot('lec-table-ecrans-haut');
    await place(X(8.4), Z(22.0), 0, 0.15, 3.2);
    await shot('lec-ecrans-bas');
    await place(X(33 - 14.2), Z(21.5), Math.PI / 2 + 0.5, 0.25, 4.2);
    await shot('lec-moitie-est');
    await place(X(9.3), Z(9.4), Math.PI, 0.15, 3.4);
    await shot('lec-couloir-bureaux');
    await place(X(7.45), Z(5.6), Math.PI, 0.2, 2.6);
    await shot('lec-bureau-chef');
    await place(X(16.5), Z(28.8), Math.PI, 0.15, 3.0);
    await shot('lec-sas-sud');
    await page.close();
  }
} finally {
  await browser.close();
}
