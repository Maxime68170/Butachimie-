import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const launch = {
  executablePath: chrome,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--window-size=1280,800',
  ],
};

const alpha = await puppeteer.launch(launch);
const beta = await puppeteer.launch(launch);

try {
  const a = await alpha.newPage();
  const b = await beta.newPage();
  a.on('pageerror', (error) => console.error('pageerror', error.message));
  b.on('pageerror', (error) => console.error('pageerror', error.message));
  a.on('console', (msg) => { if (msg.type() === 'error') console.error('console', msg.text()); });
  await a.setViewport({ width: 1280, height: 800 });
  await b.setViewport({ width: 1280, height: 800 });
  // Headless Chrome stops requestAnimationFrame; the game loop is driven by it.
  const pump = () => {
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
  };
  await a.evaluateOnNewDocument(pump);
  await b.evaluateOnNewDocument(pump);
  await a.goto(origin + '/?ws=ws://127.0.0.1:4732&debug=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await b.goto(origin + '/?ws=ws://127.0.0.1:4732&debug=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await a.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 90000 });
  await b.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 90000 });

  await a.type('#nick', 'Maxime');
  await a.$eval('#multi-create', (button) => button.click());
  await a.waitForFunction(() => {
    const code = document.querySelector('#multi-code-view')?.textContent?.trim() ?? '';
    return code.length === 4 && code !== '----';
  }, { timeout: 20000 });
  const code = await a.$eval('#multi-code-view', (el) => el.textContent.trim());

  await b.type('#nick', 'Léa');
  await b.type('#multi-code', code);
  await b.$eval('#multi-join', (button) => button.click());
  await b.waitForFunction(() => !document.querySelector('#multi-room')?.hidden, { timeout: 20000 });

  await a.$eval('#mode-free', (button) => button.click());
  await b.$eval('#mode-free', (button) => button.click());
  await b.waitForFunction(() => (window.__nordchim?.peers.length ?? 0) > 0, { timeout: 10000 });

  const before = await b.evaluate(() => window.__nordchim.peers[0]);
  if (before.name !== 'Maxime') throw new Error(`pseudo inattendu : ${before.name}`);

  await a.evaluate(() => {
    window.__nordchim.place(0, 0, 40, Math.PI);
    window.__nordchim.setStick(0, 1, true);
  });
  let speed = 0;
  for (let i = 0; i < 25 && speed < 8; i++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    speed = await a.evaluate(() => window.__nordchim.speed);
  }
  const local = await a.evaluate(() => ({
    x: window.__nordchim.x,
    z: window.__nordchim.z,
    speed: window.__nordchim.speed,
    running: window.__nordchim.running,
  }));
  const seen = await b.evaluate(() => {
    const peer = window.__nordchim.peers.find((item) => item.name === 'Maxime') ?? window.__nordchim.peers[0];
    const names = [...document.querySelectorAll('.nameplate')].map((el) => el.textContent);
    return { peer, names, room: window.__nordchim.room };
  });
  await a.evaluate(() => window.__nordchim.clearStick());
  const peer = seen.peer;
  const gap = Math.hypot((peer?.x ?? 0) - local.x, (peer?.z ?? 0) - local.z);
  if (!peer || peer.name !== 'Maxime') throw new Error(`pseudo inattendu : ${peer?.name}`);
  if (!Number.isFinite(peer.yaw)) throw new Error('orientation absente');
  if (gap > 3) {
    throw new Error(`positions éloignées de ${gap.toFixed(2)} (local ${local.z.toFixed(1)}, vu ${peer.z.toFixed(1)}, vitesse ${local.speed.toFixed(1)})`);
  }
  if (Math.abs(local.z - 40) < 1.5) throw new Error(`Maxime n’a pas avancé (z ${local.z.toFixed(1)}, vitesse ${local.speed.toFixed(1)})`);
  if (peer.anim !== 'run' && peer.anim !== 'walk') {
    throw new Error(`animation ${peer.anim} (vitesse ${local.speed.toFixed(1)}, course ${local.running})`);
  }
  if (!seen.names.includes('Maxime') || !seen.names.includes('Léa')) {
    throw new Error(`pseudos manquants : ${seen.names.join(', ')}`);
  }
  if (seen.room !== code) throw new Error('code de partie perdu');

  const seenByA = await a.evaluate(() => window.__nordchim.peers.map((item) => item.name));
  if (!seenByA.includes('Léa')) throw new Error(`Léa invisible pour Maxime : ${seenByA.join(', ')}`);

  console.log(JSON.stringify({
    ok: true,
    code,
    gap: Number(gap.toFixed(2)),
    anim: peer.anim,
    yaw: Number(peer.yaw.toFixed(3)),
    names: seen.names,
    speed: Number(local.speed.toFixed(2)),
    z: Number(local.z.toFixed(2)),
  }));
} finally {
  await Promise.all([
    Promise.race([alpha.close(), new Promise((resolve) => setTimeout(resolve, 4000))]),
    Promise.race([beta.close(), new Promise((resolve) => setTimeout(resolve, 4000))]),
  ]);
}
