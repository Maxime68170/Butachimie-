// Pointer-look: camera yaw is unbounded and does not spring back while idle.
// Keyboard / virtual stick still move Jeff. Needs GAME_URL.
import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('la souris oriente la caméra en continu, ZQSD déplace Jeff', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 400 });
    await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
    await page.goto(`${origin}/?debug=1&gfx=bas`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
    await page.$eval('#mode-free', (b) => b.click());
    await wait(1500);
    // Rue sud, large allée dégagée
    await page.evaluate(() => window.__nordchim.place(0, 0, 47, 0));
    await wait(200);
    const start = await page.evaluate(() => ({ cam: window.__nordchim.cam, orbit: window.__nordchim.orbit, x: window.__nordchim.x, z: window.__nordchim.z }));
    assert.ok(typeof start.orbit === 'number', 'orbit manquant');
    // two large nudges: previously clamped at ±1.15 rad
    await page.evaluate(() => { window.__nordchim.nudgeLook(2000, 0); window.__nordchim.nudgeLook(2000, 0); });
    await wait(200);
    const mid = await page.evaluate(() => ({ cam: window.__nordchim.cam, orbit: window.__nordchim.orbit }));
    const turned = Math.abs(Math.atan2(Math.sin(mid.orbit - start.orbit), Math.cos(mid.orbit - start.orbit)));
    console.log('tour', start.orbit, mid.orbit, 'delta', turned.toFixed(3));
    assert.ok(turned > 1.2, `la caméra reste limitée (${turned.toFixed(3)} rad)`);
    // idle: must not spring back to the previous yaw
    await wait(800);
    const later = await page.evaluate(() => window.__nordchim.orbit);
    const drift = Math.abs(Math.atan2(Math.sin(later - mid.orbit), Math.cos(later - mid.orbit)));
    console.log('dérive au repos', drift.toFixed(3));
    assert.ok(drift < 0.15, `la caméra revient toute seule (${drift.toFixed(3)} rad)`);
    // Reposition so the walk is a straight line (orbit resets with place)
    await page.evaluate(() => { window.__nordchim.clearStick(); window.__nordchim.place(0, 0, 47, 0); });
    await wait(200);
    const originPos = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
    await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
    await wait(5000);
    await page.evaluate(() => window.__nordchim.clearStick());
    const end = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
    const walked = Math.hypot(end.x - originPos.x, end.z - originPos.z);
    console.log('marche', walked.toFixed(2));
    assert.ok(walked > 2, `Jeff n'a pas avancé (${walked.toFixed(2)} m)`);
  } finally {
    await browser.close();
  }
});
