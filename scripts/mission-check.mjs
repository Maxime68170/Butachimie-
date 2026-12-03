// Mission HCN smoke test on the new layout: mission mode, timer 5:00, each of the 10 valves operated
// with the E key from walkable ground (or from the column head deck for the high valve), win; foreman hidden behind his column; cars at the LEC parking.
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error('pageerror', e.message); failed = true; });
  await page.evaluateOnNewDocument(() => { localStorage.clear(); window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 30); });
  await page.goto(`${origin}/?debug=1&gfx=low`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  await page.$eval('#mode-mission', (b) => b.click());
  await wait(1500);
  await page.evaluate(() => window.__nordchim.dismiss());
  const timer = await page.evaluate(() => document.body.innerText.match(/\b[45]:\d\d\b/)?.[0] ?? null);
  console.log('minuteur affiché', timer);
  const defs = await page.evaluate(() => window.__nordchim.spots && window.__nordchim.reach(window.__nordchim.spots.spawn.x, window.__nordchim.spots.spawn.z).valves);
  console.log('vannes', defs.length);
  const positions = await page.evaluate(() => window.__nordchim.valvePositions?.() ?? null);
  if (!positions) throw new Error('valvePositions() manquant');
  const spread = {};
  for (const v of positions) spread[v.id.split('-')[0]] = (spread[v.id.split('-')[0]] ?? 0) + 1;
  console.log('répartition', JSON.stringify(spread), 'en hauteur', positions.filter((v) => v.y > 1).map((v) => `${v.id}@${v.y}m`).join(', '));
  if (positions.length !== 10 || !positions.some((v) => v.y > 5)) { console.log('FAIL 10 vannes dont une en hauteur attendues'); failed = true; }
  let n = 0;
  // a high valve cannot be operated from the ground below it
  for (const v of positions.filter((q) => q.y > 1)) {
    await page.evaluate((x, z) => window.__nordchim.place(x, 0.2, z, 0), v.x + 0.6, v.z + 0.6);
    await wait(400);
    await page.keyboard.press('KeyE');
    await wait(400);
    if ((await page.evaluate(() => window.__nordchim.count)) !== 0) { console.log('FAIL vanne en hauteur manœuvrée depuis le sol', v.id); failed = true; }
  }
  for (const v of positions) {
    let ok = false;
    for (const [dx, dz] of [[0, 0], [0, 1.1], [0, -1.1], [1.1, 0], [-1.1, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]]) {
      await page.evaluate((x, y, z) => window.__nordchim.place(x, y, z, 0), v.x + dx, v.y + 0.2, v.z + dz);
      await wait(400);
      const blocked = await page.evaluate(() => window.__nordchim.blockedHere?.() ?? false);
      if (blocked) continue;
      await page.keyboard.press('KeyE');
      await wait(400);
      const c = await page.evaluate(() => window.__nordchim.count);
      if (c > n) { n = c; ok = true; break; }
    }
    if (!ok) failed = true;
    console.log(ok ? 'ok  ' : 'FAIL', v.id, `${n}/10`);
  }
  await wait(800);
  const end = await page.evaluate(() => document.body.innerText.includes('HCN') || document.body.innerText.toLowerCase().includes('bravo') || document.body.innerText.toLowerCase().includes('mission'));
  console.log('écran de fin présent', end, 'count', await page.evaluate(() => window.__nordchim.count));
  const life = await page.evaluate(() => window.__nordchim.life());
  console.log('contremaître', JSON.stringify({ foreman: life.foreman, home: life.home }));
  const cars = await page.evaluate(() => window.__nordchim.cars().map((c) => ({ x: +c.x.toFixed(1), z: +c.z.toFixed(1) })));
  console.log('voitures', JSON.stringify(cars));
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
