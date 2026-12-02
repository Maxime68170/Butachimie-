import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--window-size=1280,720'] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => { window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16); });
  await page.goto('http://127.0.0.1:4731/?debug=1&gfx=bas&hour=13', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  await page.$eval('#mode-free', (b) => b.click());
  await wait(2000);
  const spots = [['amj', -30.5, 9.6], ['fabrication', -24.5, 9.6], ['laborantin', -71.6, -62.0], ['cantine', -73.0, -21.8]];
  for (const [n, x, z] of spots) {
    await page.evaluate((x, z) => window.__nordchim.place(x, 0, z, 0), x, z);
    await wait(2500);
    const r = await page.evaluate(() => ({ cool: window.__nordchim.life().bubbles, text: [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /viré|échantillons|lunettes|mon grand|choucroute/i.test(e.textContent)).map((e) => e.textContent) }));
    console.log(n, JSON.stringify(r));
  }
  // piquet CGT à l'entrée : le premier cri est « On les emmerde ! »
  await page.evaluate(() => window.__nordchim.place(-40, 0, 66, Math.PI));
  await wait(3000);
  const picket = await page.evaluate(() => ({
    cool: window.__nordchim.life().bubbles,
    text: [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /emmerde|lâche rien|CGT|Tous ensemble/i.test(e.textContent || '')).map((e) => e.textContent),
  }));
  console.log('picket', JSON.stringify(picket));
  if (!picket.text.some((t) => /On les emmerde !/.test(t || ''))) {
    throw new Error('le piquet CGT n\'a pas crié « On les emmerde ! » : ' + JSON.stringify(picket));
  }
} finally { await browser.close(); }
