// Two browsers: A drives a car, B boards as a passenger and sees/rides it.
// Needs the game on GAME_URL (vite preview) and the server on :4732.
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-sdc';
const launch = {
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alpha = await puppeteer.launch(launch);
const beta = await puppeteer.launch(launch);
const fail = (m) => { throw new Error(m); };
try {
  const a = await alpha.newPage();
  const b = await beta.newPage();
  for (const p of [a, b]) {
    p.on('pageerror', (e) => console.error('pageerror', e.message));
    await p.setViewport({ width: 1280, height: 720 });
    await p.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
    await p.goto(`${origin}/?debug=1&gfx=bas&ws=ws://127.0.0.1:4732`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  }
  await a.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 90000 });
  await b.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 90000 });
  await a.type('#nick', 'Maxime');
  await a.$eval('#multi-create', (x) => x.click());
  await a.waitForFunction(() => { const c = document.querySelector('#multi-code-view')?.textContent?.trim() ?? ''; return c.length === 4 && c !== '----'; }, { timeout: 20000 });
  const code = await a.$eval('#multi-code-view', (el) => el.textContent.trim());
  await b.type('#nick', 'Léa');
  await b.type('#multi-code', code);
  await b.$eval('#multi-join', (x) => x.click());
  await b.waitForFunction(() => !document.querySelector('#multi-room')?.hidden, { timeout: 20000 });
  await a.$eval('#mode-free', (x) => x.click());
  await b.$eval('#mode-free', (x) => x.click());
  await b.waitForFunction(() => (window.__nordchim?.peers.length ?? 0) > 0, { timeout: 15000 });
  await wait(1500);

  // A boards car 0 as driver
  await a.evaluate(() => { window.__nordchim.place(-54.9, 0, 7.9, Math.PI); });
  await wait(800);
  await a.evaluate(() => window.__nordchim.use());
  await b.waitForFunction(() => window.__nordchim.cars()[0].seats[0] !== null, { timeout: 8000 });
  // B stands beside the car and boards: nearest free seat
  await b.evaluate(() => { window.__nordchim.place(-54.9, 0, 7.9, Math.PI); });
  await wait(800);
  await b.evaluate(() => window.__nordchim.use());
  await b.waitForFunction(() => window.__nordchim.carState.local === 0, { timeout: 8000 });
  const seatB = await b.evaluate(() => window.__nordchim.carState.seat);
  if (seatB === 0) fail('B a pris la place du conducteur');
  await a.waitForFunction(() => window.__nordchim.cars()[0].seats.filter(Boolean).length === 2, { timeout: 8000 });
  console.log('B passager, siège', seatB);

  // A drives; B must see the car move and ride with it
  const startPose = await b.evaluate(() => { const c = window.__nordchim.cars()[0]; return [c.x, c.z]; });
  const startX = startPose[1];
  await a.evaluate(() => window.__nordchim.setStick(0, -1, false));
  await a.waitForFunction((p0) => { const c = window.__nordchim.cars()[0]; return Math.hypot(c.x - p0[0], c.z - p0[1]) > 4; }, { timeout: 90000 }, startPose);
  const stateA = await a.evaluate(() => window.__nordchim.cars()[0]);
  await wait(500);
  const seenB = await b.evaluate(() => ({ car: window.__nordchim.cars()[0], me: [window.__nordchim.x, window.__nordchim.z] }));
  const peerSeenByB = await b.evaluate(() => window.__nordchim.peers[0]);
  await a.evaluate(() => window.__nordchim.clearStick());
  await b.screenshot({ path: `${out}/deux-onglets-passager.png` });
  await a.screenshot({ path: `${out}/deux-onglets-conducteur.png` });
  const moved = Math.hypot(stateA.x - startPose[0], stateA.z - startPose[1]);
  console.log(JSON.stringify({ startZ: startX, driverZ: stateA.z, bSeesCarZ: seenB.car.z, bMe: seenB.me, peer: peerSeenByB }));
  if (moved < 0.5) fail('la voiture n’a pas bougé côté conducteur');
  if (Math.hypot(seenB.car.x - stateA.x, seenB.car.z - stateA.z) > 3) fail(`voiture désynchronisée : ${seenB.car.z} vs ${stateA.z}`);
  if (Math.hypot(seenB.me[0] - seenB.car.x, seenB.me[1] - seenB.car.z) > 3) fail('le passager n’est pas dans la voiture');

  // driver steps out: seat freed, car stopped, B still in car as a passenger
  await a.evaluate(() => window.__nordchim.use());
  await b.waitForFunction(() => window.__nordchim.cars()[0].seats[0] === null, { timeout: 8000 });
  await wait(600);
  const stopped = await b.evaluate(() => window.__nordchim.cars()[0]);
  if (Math.abs(stopped.speed) > 0.5) fail('la voiture roule encore sans conducteur');
  // B leaves
  await b.evaluate(() => window.__nordchim.use());
  await a.waitForFunction(() => window.__nordchim.cars()[0].seats.every((s) => s === null), { timeout: 8000 });
  // A re-enters, then A's tab closes: the seat must be freed server-side for B
  await a.evaluate(() => { window.__nordchim.place(-54.9, 0, 7.9, Math.PI); });
  await wait(500);
  await a.evaluate(() => window.__nordchim.use());
  await b.waitForFunction(() => window.__nordchim.cars().some((c) => c.seats.some(Boolean)), { timeout: 8000 });
  await a.close();
  await b.waitForFunction(() => window.__nordchim.cars().every((c) => c.seats.every((s) => s === null)), { timeout: 20000 });
  console.log(JSON.stringify({ ok: true, code, seatB, moved: Number(moved.toFixed(1)) }));
} finally {
  await Promise.all([
    Promise.race([alpha.close(), wait(4000)]),
    Promise.race([beta.close(), wait(4000)]),
  ]);
}
