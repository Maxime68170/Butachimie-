// Walk in and out of the three rotated visit buildings (labo, Restaurette, vestiaires).
// Needs a build served on GAME_URL.
import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// World bounds of each rotated room (visits.ts) and the east-facing door.
const ROOMS = [
  { id: 'labo', minX: -81.1, maxX: -69.1, minZ: -65.1, maxZ: -50.1, doorX: -67.9, doorZ: -57.6 },
  { id: 'cantine', minX: -81.1, maxX: -69.1, minZ: -23.5, maxZ: -8.5, doorX: -67.9, doorZ: -16 },
  { id: 'vestiaires', minX: -81.1, maxX: -69.1, minZ: 2.5, maxZ: 17.5, doorX: -67.9, doorZ: 10 },
];
const inside = (r, x, z) => x > r.minX + 0.4 && x < r.maxX - 0.4 && z > r.minZ + 0.4 && z < r.maxZ - 0.4;

test('Jeff entre et sort des bâtiments pivotés (labo, Restaurette, vestiaires)', { timeout: 600000 }, async () => {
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
    const reach = await page.evaluate((sx, sz) => window.__nordchim.reach(sx, sz).spots, -52, 84);
    console.log('reach', JSON.stringify(reach));
    for (const key of ['porte-labo', 'porte-cantine', 'porte-vestiaires']) {
      assert.equal(reach[key], true, `${key} inaccessible depuis le spawn`);
    }
    for (const r of ROOMS) {
      // entrance faces east: walk west to enter (inX = -1)
      const yawIn = Math.atan2(-1, 0);
      await page.evaluate((x, z, yaw) => { window.__nordchim.clearStick(); window.__nordchim.place(x, 0, z, yaw); }, r.doorX + 6, r.doorZ, yawIn);
      await wait(400);
      let pos = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
      assert.equal(inside(r, pos.x, pos.z), false, `${r.id}: départ déjà dedans`);
      await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
      let entered = false;
      for (let i = 0; i < 160 && !entered; i++) {
        await wait(150);
        pos = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
        if (inside(r, pos.x, pos.z) && r.maxX - pos.x > 3) entered = true;
      }
      await page.evaluate(() => window.__nordchim.clearStick());
      assert.ok(entered, `${r.id}: n'est pas entré (x=${pos.x.toFixed(2)}, z=${pos.z.toFixed(2)})`);
      await page.evaluate((x, z, yaw) => window.__nordchim.place(x, 0, z, yaw), r.doorX - 4, r.doorZ, yawIn + Math.PI);
      await wait(400);
      await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
      let left = false;
      for (let i = 0; i < 160 && !left; i++) {
        await wait(150);
        pos = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
        if (!inside(r, pos.x, pos.z) && pos.x - r.maxX > 3) left = true;
      }
      await page.evaluate(() => window.__nordchim.clearStick());
      assert.ok(left, `${r.id}: n'est pas sorti (x=${pos.x.toFixed(2)}, z=${pos.z.toFixed(2)})`);
      console.log('ok', r.id);
    }
  } finally {
    await browser.close();
  }
});
