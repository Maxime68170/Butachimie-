// Jeff in Butachimie blue: front / side / back and close-ups.
// Usage: GAME_URL=http://127.0.0.1:4731 node scripts/jeff-shots.mjs [outDir] [prefix]
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const out = process.argv[2] || '/workspace/captures-sdc';
const prefix = process.argv[3] || 'jeff-bleu';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('console', m.text()); });
  await page.setViewport({ width: 1000, height: 760 });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto(`${origin}/?debug=1&gfx=ultra&hour=12`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 120000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2500);
  await page.addStyleTag({ content: '#hud, #lines, #tools, #minimap, .panel, #use, #horn { display: none !important; }' });
  const api = (fn, ...a) => page.evaluate(fn, ...a);
  await api(() => window.__nordchim.place(7.4, 0, 68, Math.PI));
  const views = [['avant', Math.PI, 0.1, 2.7], ['cote', Math.PI / 2, 0.1, 2.7], ['arriere', 0, 0.1, 2.7], ['buste-avant', Math.PI - 0.5, 0.08, 1.45], ['buste-arriere', 0.5, 0.08, 1.5], ['manche', Math.PI / 2 + 0.3, 0.05, 1.3]];
  for (const [name, look, pitch, dist] of views) {
    await api((look, pitch, dist) => window.__nordchim.frame(pitch, look, dist), look, pitch, dist);
    await wait(2200);
    await page.screenshot({ path: `${out}/${prefix}-${name}.png` });
    console.log('shot', name);
  }
} finally {
  await browser.close();
}
