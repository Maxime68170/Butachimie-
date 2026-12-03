// Pointer-look: camera yaw is unbounded and does not spring back while idle.
// Once Jeff walks, the camera eases back behind him after a short look hold.
// Keyboard / virtual stick still move Jeff. Needs GAME_URL.
import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

async function boot(page) {
  await page.setViewport({ width: 640, height: 400 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('butachimie-sens', '32');
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
  });
  await page.goto(`${origin}/?debug=1&gfx=bas`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(1500);
}

async function quarterTurn(page) {
  await page.evaluate(() => window.__nordchim.place(0, 0, 47, 0));
  await wait(200);
  const start = await page.evaluate(() => ({ orbit: window.__nordchim.orbit, yaw: window.__nordchim.yaw, cam: window.__nordchim.cam }));
  const want = start.orbit - Math.PI / 2;
  for (let i = 0; i < 12; i++) {
    const cur = await page.evaluate(() => window.__nordchim.orbit);
    const err = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
    if (Math.abs(err) < 0.02) break;
    await page.evaluate((e) => window.__nordchim.nudgeLook(e / 0.00115, 0), err);
    await wait(30);
  }
  const mid = await page.evaluate(() => ({ orbit: window.__nordchim.orbit, yaw: window.__nordchim.yaw, cam: window.__nordchim.cam }));
  return { start, mid, turned: ang(mid.orbit, start.orbit) };
}

test('la souris oriente la caméra en continu, ZQSD déplace Jeff', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);
    await page.evaluate(() => window.__nordchim.place(0, 0, 47, 0));
    await wait(200);
    const start = await page.evaluate(() => ({ cam: window.__nordchim.cam, orbit: window.__nordchim.orbit, x: window.__nordchim.x, z: window.__nordchim.z }));
    assert.ok(typeof start.orbit === 'number', 'orbit manquant');
    // two large nudges: previously clamped at ±1.15 rad
    await page.evaluate(() => { window.__nordchim.nudgeLook(2000, 0); window.__nordchim.nudgeLook(2000, 0); });
    await wait(200);
    const mid = await page.evaluate(() => ({ cam: window.__nordchim.cam, orbit: window.__nordchim.orbit }));
    const turned = ang(mid.orbit, start.orbit);
    console.log('tour', start.orbit, mid.orbit, 'delta', turned.toFixed(3));
    assert.ok(turned > 1.2, `la caméra reste limitée (${turned.toFixed(3)} rad)`);
    // idle: must not spring back to the previous yaw
    await wait(800);
    const later = await page.evaluate(() => window.__nordchim.orbit);
    const drift = ang(later, mid.orbit);
    console.log('dérive au repos', drift.toFixed(3));
    assert.ok(drift < 0.15, `la caméra revient toute seule (${drift.toFixed(3)} rad)`);
    // Reposition so the walk is a straight line (orbit resets with place)
    await page.evaluate(() => { window.__nordchim.clearStick(); window.__nordchim.place(0, 0, 47, 0); });
    await wait(200);
    const originPos = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z }));
    await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
    await wait(5000);
    await page.evaluate(() => window.__nordchim.clearStick());
    await wait(80);
    const stopped = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z, speed: window.__nordchim.speed }));
    const walked = Math.hypot(stopped.x - originPos.x, stopped.z - originPos.z);
    console.log('marche', walked.toFixed(2), 'vitesse', Number(stopped.speed).toFixed(3));
    assert.ok(walked > 2, `Jeff n'a pas avancé (${walked.toFixed(2)} m)`);
    assert.ok(stopped.speed < 0.02, `Jeff glisse encore (vitesse ${Number(stopped.speed).toFixed(3)})`);
    await wait(800);
    const afterStop = await page.evaluate(() => ({ x: window.__nordchim.x, z: window.__nordchim.z, speed: window.__nordchim.speed }));
    const slide = Math.hypot(afterStop.x - stopped.x, afterStop.z - stopped.z);
    console.log('glissade', slide.toFixed(3), 'vitesse', Number(afterStop.speed).toFixed(3));
    assert.ok(slide < 0.02, `glissade après relâchement (${slide.toFixed(3)} m)`);
    assert.ok(afterStop.speed < 0.02, `vitesse non nulle après l'arrêt (${Number(afterStop.speed).toFixed(3)})`);
  } finally {
    await browser.close();
  }
});

test('après un quart de tour, la caméra revient vite derrière Jeff dès qu\'il marche', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);
    const { start, mid, turned } = await quarterTurn(page);
    console.log('quart de tour', turned.toFixed(3), JSON.stringify({ start, mid }));
    assert.ok(turned > 1.4 && turned < 1.8, `ce n'est pas un quart de tour (${turned.toFixed(3)} rad)`);

    const t0 = await page.evaluate(() => window.__nordchim.playTime);
    await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
    let firstMove = null;
    let behindAt = null;
    let last = mid;
    for (let i = 0; i < 200; i++) {
      await wait(50);
      last = await page.evaluate(() => {
        const behind = window.__nordchim.yaw + Math.PI;
        const oerr = Math.abs(Math.atan2(Math.sin(window.__nordchim.orbit - behind), Math.cos(window.__nordchim.orbit - behind)));
        const cerr = Math.abs(Math.atan2(Math.sin(window.__nordchim.cam - behind), Math.cos(window.__nordchim.cam - behind)));
        return { oerr, cerr, orbit: window.__nordchim.orbit, yaw: window.__nordchim.yaw, cam: window.__nordchim.cam, hold: window.__nordchim.lookHold, playTime: window.__nordchim.playTime };
      });
      const elapsed = last.playTime - t0;
      if (firstMove === null && ang(last.orbit, mid.orbit) > 0.03) firstMove = elapsed;
      if (behindAt === null && last.oerr < 0.10 && last.cerr < 0.10) {
        behindAt = elapsed;
        break;
      }
    }
    await page.evaluate(() => window.__nordchim.clearStick());
    console.log('recentrage', JSON.stringify({ firstMove, behindAt, oerr: last.oerr, cerr: last.cerr, hold: last.hold }));
    assert.ok(firstMove !== null, "la caméra n'a pas commencé à recentrer");
    // Hold is 0.22 s of game time: must not yank immediately, must not wait the old 0.7 s.
    assert.ok(firstMove >= 0.14, `recentrage trop tôt, la caméra se bat avec le joueur (${firstMove.toFixed(3)} s)`);
    assert.ok(firstMove <= 0.40, `délai de recentrage encore trop long (${firstMove.toFixed(3)} s)`);
    assert.ok(behindAt !== null, "la caméra n'est pas revenue derrière Jeff");
    // Before the change, catch-up alone (no hold) took ~1.65 s to reach 0.10 rad.
    assert.ok(behindAt <= 0.90, `recentrage trop lent (${behindAt.toFixed(3)} s)`);
  } finally {
    await browser.close();
  }
});

test('pendant qu\'on oriente la vue en marchant, la caméra ne recentre pas', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);
    const { mid, turned } = await quarterTurn(page);
    assert.ok(turned > 1.4);
    await page.evaluate(() => window.__nordchim.setStick(0, 1, false));
    // Keep feeding look input while walking — the orbit must stay with the player.
    for (let i = 0; i < 16; i++) {
      await page.evaluate(() => window.__nordchim.nudgeLook(80, 0));
      await wait(40);
    }
    await page.evaluate(() => window.__nordchim.clearStick());
    const end = await page.evaluate(() => ({ orbit: window.__nordchim.orbit, yaw: window.__nordchim.yaw }));
    const behind = end.yaw + Math.PI;
    const oerr = ang(end.orbit, behind);
    const kept = ang(end.orbit, mid.orbit);
    console.log('look+marche', JSON.stringify({ oerr, kept, orbit: end.orbit, yaw: end.yaw }));
    // Jeff may turn under the camera; what matters is that orbit followed the nudges
    // instead of easing back behind him (16 nudges of 80 px ≈ 1.47 rad).
    assert.ok(kept > 1.2, `la visée en marchant est ignorée ou recentrée (${kept.toFixed(3)} rad)`);
  } finally {
    await browser.close();
  }
});

test('à l\'intérieur on ne peut que marcher, à l\'extérieur on peut courir', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);

    const sampleSpeed = async (x, z, yaw) => {
      await page.evaluate((x, z, yaw) => {
        window.__nordchim.clearStick();
        window.__nordchim.place(x, 0, z, yaw);
      }, x, z, yaw);
      await wait(200);
      await page.evaluate(() => window.__nordchim.setStick(0, 1, true));
      const t0 = await page.evaluate(() => window.__nordchim.playTime);
      let last = { speed: 0, running: false, indoor: false, elapsed: 0, x: 0, z: 0 };
      for (let i = 0; i < 80; i++) {
        await wait(40);
        last = await page.evaluate((t0) => ({
          speed: window.__nordchim.speed,
          running: window.__nordchim.running,
          indoor: window.__nordchim.indoor,
          elapsed: window.__nordchim.playTime - t0,
          x: window.__nordchim.x,
          z: window.__nordchim.z,
        }), t0);
        // Reach target speed without running into distant obstacles.
        if (last.elapsed >= 0.7) break;
      }
      await page.evaluate(() => window.__nordchim.clearStick());
      return last;
    };

    // LEC east-west corridor, sprint held
    const inside = await sampleSpeed(-46.5, 15.85, Math.PI / 2);
    console.log('sprint intérieur', JSON.stringify(inside));
    assert.ok(inside.indoor, "Jeff n'est pas détecté à l'intérieur du LEC");
    assert.ok(inside.running === false, `animation de course à l'intérieur (running=${inside.running})`);
    assert.ok(inside.speed > 4.5 && inside.speed < 7.4, `vitesse intérieure ${inside.speed.toFixed(2)} (attendu ~6.2 marche)`);

    // Yard, same sprint input
    const outside = await sampleSpeed(0, 47, 0);
    console.log('sprint extérieur', JSON.stringify(outside));
    assert.ok(!outside.indoor, 'Jeff est encore marqué indoor dehors');
    assert.ok(outside.running === true, `pas d'animation de course à l'extérieur (running=${outside.running})`);
    assert.ok(outside.speed > 10.5, `vitesse extérieure ${outside.speed.toFixed(2)} (attendu ~12.4 course)`);
  } finally {
    await browser.close();
  }
});

test("échelles : avancer vers l'échelle fait grimper, débarquement sur la plateforme, E pour redescendre, saut pour lâcher", { timeout: 600000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);
    const ladders = await page.evaluate(() => window.__nordchim.ladders());
    console.log('échelles', ladders.length, ladders.map((l) => l.id).join(' '));
    assert.ok(ladders.length >= 8, `trop peu d'échelles praticables (${ladders.length})`);
    const deck = ladders.find((l) => l.deck);
    assert.ok(deck, 'pas d\'échelle desservant une plateforme de tête');
    const st = () => page.evaluate(() => ({ ...window.__nordchim.climb, x: window.__nordchim.x, z: window.__nordchim.z, grounded: window.__nordchim.grounded }));
    const until = async (pred, ms) => {
      const t0 = Date.now();
      let s = await st();
      while (!pred(s) && Date.now() - t0 < ms) { await wait(60); s = await st(); }
      return s;
    };

    // 1) virtual stick (same path as the gamepad stick): walk into the ladder from 0.6 m out, keep pushing
    await page.evaluate((x, z) => window.__nordchim.place(x, 0, z, -Math.PI / 2), deck.x + 0.6, deck.z);
    await wait(200);
    const t0 = await page.evaluate(() => window.__nordchim.playTime);
    await page.evaluate(() => window.__nordchim.setStick(0, 1, true));
    const hooked = await until((s) => s.ladder === deck.id, 15000);
    assert.equal(hooked.ladder, deck.id, `Jeff ne s'accroche pas à l'échelle : ${JSON.stringify(hooked)}`);
    const mid = await until((s) => s.y > 4, 40000);
    assert.ok(mid.ladder === deck.id && Math.hypot(mid.x - deck.x, mid.z - deck.z) < 0.3, `montée hors de l'échelle : ${JSON.stringify(mid)}`);
    const top = await until((s) => s.ladder === null && s.y > deck.top - 0.2, 90000);
    const t1 = await page.evaluate(() => window.__nordchim.playTime);
    await page.evaluate(() => window.__nordchim.clearStick());
    console.log('sommet', JSON.stringify(top), `montée ${(t1 - t0).toFixed(1)} s pour ${deck.top.toFixed(1)} m`);
    assert.ok(top.ladder === null && Math.abs(top.y - deck.top) < 0.15, `pas de débarquement sur la plateforme : ${JSON.stringify(top)}`);
    await wait(800);
    const stand = await st();
    assert.ok(Math.abs(stand.y - deck.top) < 0.15 && stand.grounded, `Jeff ne tient pas sur la plateforme : ${JSON.stringify(stand)}`);
    // the guard-rail holds: running outward from the deck does not drop Jeff
    await page.evaluate((x, y, z) => window.__nordchim.place(x, y, z, Math.PI), deck.x - 1.0, deck.top, deck.z - 1.2);
    await page.evaluate(() => window.__nordchim.setStick(0, 1, true));
    await wait(1500);
    await page.evaluate(() => window.__nordchim.clearStick());
    const rail = await st();
    console.log('garde-corps', JSON.stringify(rail));
    assert.ok(Math.abs(rail.y - deck.top) < 0.15, `Jeff passe le garde-corps : ${JSON.stringify(rail)}`);

    // 2) keyboard: back on the hatch, E grabs the ladder, S climbs down to the ground
    await page.evaluate((x, y, z) => window.__nordchim.place(x, y, z, Math.PI / 2), deck.x, deck.top, deck.z);
    await wait(500);
    await page.keyboard.press('KeyE');
    const grab = await until((s) => s.ladder === deck.id, 15000);
    assert.equal(grab.ladder, deck.id, `E ne fait pas reprendre l'échelle : ${JSON.stringify(grab)}`);
    await page.keyboard.down('KeyS');
    const down = await until((s) => s.ladder === null && s.y < 0.6, 90000);
    await page.keyboard.up('KeyS');
    console.log('pied', JSON.stringify(down));
    assert.ok(down.ladder === null && down.y < 0.6, `descente incomplète : ${JSON.stringify(down)}`);

    // 3) keyboard on a plain column ladder: W climbs, release = hold on, jump lets go and Jeff lands
    const plain = ladders.find((l) => !l.deck);
    await page.evaluate((x, z) => window.__nordchim.place(x, 0, z, -Math.PI / 2), plain.x + 0.5, plain.z);
    await wait(200);
    await page.keyboard.down('KeyW');
    await until((s) => s.y > 3, 40000);
    await page.keyboard.up('KeyW');
    await wait(400);
    const hold = await st();
    assert.ok(hold.ladder === plain.id && hold.y > 2.5, `Jeff glisse de l'échelle : ${JSON.stringify(hold)}`);
    await wait(400);
    const still = await st();
    assert.ok(Math.abs(still.y - hold.y) < 0.05, 'Jeff bouge sur l\'échelle sans commande');
    await page.keyboard.press('Space');
    const land = await until((s) => s.ladder === null && s.grounded && s.y < 0.6, 30000);
    console.log('lâcher', JSON.stringify(land));
    assert.ok(land.ladder === null && land.y < 0.6, `le saut ne fait pas lâcher l'échelle : ${JSON.stringify(land)}`);
  } finally {
    await browser.close();
  }
});

test('fuites et vapeurs coupées dans les bâtiments, normales dehors', { timeout: 180000 }, async () => {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
      '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=640,400', '--autoplay-policy=no-user-gesture-required'],
  });
  try {
    const page = await browser.newPage();
    await boot(page);
    await page.evaluate(() => { if (window.__nordchim.muted) window.__nordchim.toggleMute?.(); window.__nordchim.sayLine('l1'); });
    const probe = async (x, z) => {
      await page.evaluate((x, z) => window.__nordchim.place(x, 0.2, z, 0), x, z);
      await wait(900);
      return page.evaluate(() => ({ indoor: window.__nordchim.indoor, ...window.__nordchim.audio() }));
    };
    const out1 = await probe(0, 47);
    const lec = await probe(-46.5, 15.85);
    const labo = await probe(-75.1, -57.6);
    const out2 = await probe(0, 47);
    console.log('dehors', JSON.stringify(out1), 'LEC', JSON.stringify(lec), 'labo', JSON.stringify(labo), 'retour', JSON.stringify(out2));
    assert.ok(out1.leakTarget === 1 && !out1.indoor, `fuites coupées dehors : ${JSON.stringify(out1)}`);
    assert.ok(lec.indoor && lec.leakTarget === 0, `fuites encore actives au LEC : ${JSON.stringify(lec)}`);
    assert.ok(labo.indoor && labo.leakTarget === 0, `fuites encore actives au labo : ${JSON.stringify(labo)}`);
    assert.ok(out2.leakTarget === 1, `fuites pas revenues dehors : ${JSON.stringify(out2)}`);
    if (lec.running) {
      assert.ok(lec.leak < 0.02 && labo.leak < 0.02, `volume fuite/vapeur intérieur ${lec.leak} / ${labo.leak}`);
      assert.ok(out1.leak > 0.98 && out2.leak > 0.98, `volume fuite/vapeur dehors ${out1.leak} / ${out2.leak}`);
    } else {
      console.log('AudioContext suspendu : seules les consignes de volume sont vérifiées');
    }
  } finally {
    await browser.close();
  }
});
