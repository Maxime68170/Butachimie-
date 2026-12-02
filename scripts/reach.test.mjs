// Walkability check: flood-fill from the spawn; every valve must be within 1.5 m of
// reachable ground, LEC doors and visit-room doors reachable. Usage: node scripts/reach.test.mjs
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error('pageerror', e.message); failed = true; });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 50); });
  await page.goto(`${origin}/?debug=1&gfx=low`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  const spawn = await page.evaluate(() => window.__nordchim.spots.spawn);
  const r = await page.evaluate((x, z) => window.__nordchim.reach(x, z), spawn.x, spawn.z);
  console.log('cells', r.cells);
  for (const v of r.valves) {
    const ok = v.d <= 1.5;
    if (!ok) failed = true;
    console.log(ok ? 'ok  ' : 'FAIL', 'vanne', v.id, 'à', v.d, 'm du sol accessible');
  }
  for (const [k, ok] of Object.entries(r.spots)) {
    if (!ok) failed = true;
    console.log(ok ? 'ok  ' : 'FAIL', k);
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
