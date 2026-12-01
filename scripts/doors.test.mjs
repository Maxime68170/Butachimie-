// Jeff walks into and out of the LEC control room through each of its four doors.
// Needs a build served on GAME_URL (npm run build && npm run preview).
// Usage: node --test scripts/doors.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('Jeff enters and leaves the LEC through all four doors', { timeout: 600000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 640, height: 400 });
    await page.evaluateOnNewDocument(() => {
      window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
    });
    await page.goto(`${origin}/?debug=1&gfx=bas`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
    await page.$eval('#mode-free', (b) => b.click());
    await wait(1500);
    // door centres come from the room itself: the LEC centre and half sizes
    const geo = await page.evaluate(() => window.__nordchim.lec);
    assert.ok(geo, 'window.__nordchim.lec manquant');
    const results = [];
    for (const [id, door] of Object.entries(geo.doors)) {
      const yawIn = Math.atan2(door.inX, door.inZ);
      // ---- enter: start 7 m outside the door, walk straight in
      await page.evaluate((x, z, yaw) => {
        window.__nordchim.clearStick();
        window.__nordchim.place(x, 0, z, yaw);
      }, door.x - door.inX * 7, door.z - door.inZ * 7, yawIn);
      await wait(400);
      assert.equal(await page.evaluate(() => window.__nordchim.inside), false, `${id}: départ déjà dedans`);
      await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
      let entered = false;
      for (let i = 0; i < 160 && !entered; i++) {
        await wait(150);
        const s = await page.evaluate(() => ({ inside: window.__nordchim.inside, x: window.__nordchim.x, z: window.__nordchim.z }));
        // 3 m past the wall line: really inside, not just clipping the doorway
        const depth = (s.x - door.x) * door.inX + (s.z - door.z) * door.inZ;
        if (s.inside && depth > 3) entered = true;
      }
      await page.evaluate(() => window.__nordchim.clearStick());
      assert.ok(entered, `${id}: n'est pas entré`);
      // ---- leave: start 4 m inside on the door axis, walk straight out
      await page.evaluate((x, z, yaw) => window.__nordchim.place(x, 0, z, yaw),
        door.x + door.inX * 4, door.z + door.inZ * 4, yawIn + Math.PI);
      await wait(400);
      await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
      let left = false;
      for (let i = 0; i < 160 && !left; i++) {
        await wait(150);
        const s = await page.evaluate(() => ({ inside: window.__nordchim.inside, x: window.__nordchim.x, z: window.__nordchim.z }));
        const depth = (s.x - door.x) * door.inX + (s.z - door.z) * door.inZ;
        if (!s.inside && depth < -3) left = true;
      }
      await page.evaluate(() => window.__nordchim.clearStick());
      assert.ok(left, `${id}: n'est pas sorti`);
      results.push(id);
    }
    assert.deepEqual(results.sort(), ['e', 'n', 's', 'w']);
  } finally {
    await browser.close();
  }
});
