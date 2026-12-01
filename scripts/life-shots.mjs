// Captures of the HUD buttons, bubbles, foreman, customisation and emotes.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/life-shots.mjs <scene> [outDir]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const scene = process.argv[2] || 'hud';
const out = process.argv[3] || '/workspace/captures-sdc';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = Number(process.env.W || 1280);
const H = Number(process.env.H || 720);

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `--window-size=${W},${H}`, '--autoplay-policy=no-user-gesture-required'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: W, height: H, hasTouch: Boolean(process.env.TOUCH), isMobile: Boolean(process.env.TOUCH) });
  await page.evaluateOnNewDocument(() => {
    window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16);
  });
  await page.goto(`${origin}/?debug=1&gfx=${process.env.GFX || 'ultra'}&hour=${process.env.HOUR || 14}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  const api = (fn, ...args) => page.evaluate(fn, ...args);
  const shot = async (name) => { await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
  const place = (x, z, yaw, pitch, dist) => api((x, z, yaw, pitch, dist) => {
    window.__nordchim.place(x, 0, z, yaw);
    window.__nordchim.setLook(0);
    window.__nordchim.frame(pitch, 0, dist);
  }, x, z, yaw, pitch, dist);

  if (scene === 'hud') {
    await place(7.4, 68, Math.PI, 0.3, 6);
    await wait(1500);
    await page.click('#lines .line[data-say="l1"]');
    await page.waitForFunction(() => document.querySelector('#bubbles .bubble')?.style.left, { timeout: 20000 });
    await shot('boutons-repliques');
    await wait(2200);
    await page.click('#btn-wheel');
    await wait(400);
    await shot('menu-phrases-gestes');
    await page.click('#btn-wheel');
    await page.click('#btn-look');
    await page.click('#looks .sw[data-index="3"]');
    await page.click('#looks .chip[data-bit="2"]');
    await wait(300);
    await shot('menu-personnalisation');
  } else if (scene === 'foreman') {
    await place(72.9, 2.2, Math.PI, 0.18, 5);
    await wait(800);
    await api(() => window.__nordchim.foreman());
    await page.waitForFunction(() => window.__nordchim.life().foreman === 'shout', { timeout: 90000 });
    await page.waitForFunction(() => [...document.querySelectorAll('#bubbles .bubble')].some((b) => b.style.left && b.textContent.length > 4), { timeout: 30000 });
    await shot('contremaitre-crie');
    console.log(JSON.stringify(await api(() => window.__nordchim.life())));
  } else if (scene === 'persona2') {
    await place(7.4, 68, Math.PI, 0.1, 2.6);
    await page.click('#btn-look');
    await page.click('#looks .sw[data-index="1"]');
    await page.evaluate(() => document.querySelectorAll('#looks .row')[1].querySelectorAll('button')[2].click());
    await page.evaluate(() => document.querySelectorAll('#looks .row')[2].querySelectorAll('button').forEach((b) => b.click()));
    await page.click('#btn-look');
    for (const [name, look] of [['avant', Math.PI], ['cote', Math.PI / 2], ['arriere', 0]]) {
      await api((look) => window.__nordchim.frame(0.1, look, 2.6), look);
      await wait(1500);
      await shot(`jeff-detail-${name}`);
    }
  } else if (scene === 'persona') {
    // Jeff close up with look + emotes
    await place(7.4, 68, Math.PI, 0.12, 3.2);
    const looks = [[0, 0, 0], [3, 1, 3], [4, 4, 5], [2, 7, 7]];
    let i = 0;
    for (const [h, v, a] of looks) {
      await page.click('#btn-look');
      await page.click(`#looks .sw[data-index="${h}"]`);
      // vest row has the second set of swatches
      await page.evaluate((v) => document.querySelectorAll('#looks .row')[1].querySelectorAll('button')[v].click(), v);
      await page.evaluate((a) => document.querySelectorAll('#looks .row')[2].querySelectorAll('button').forEach((b) => {
        const on = (a & Number(b.dataset.bit)) !== 0; if (on !== b.classList.contains('sel')) b.click();
      }), a);
      await page.click('#btn-look');
      await wait(900);
      await shot(`jeff-look-${i++}`);
    }
    for (const name of ['wave', 'clap', 'dance']) {
      await api((n) => window.__nordchim.doEmote(n), name);
      await wait(6500);
      await shot(`jeff-emote-${name}`);
      await wait(9000);
    }
  }
} finally {
  await browser.close();
}
