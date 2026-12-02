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
  const waitBubble = async (place, re, label) => {
    await page.evaluate((fn) => {
      const [x, y, z, yaw] = fn;
      window.__nordchim.place(x, y, z, yaw);
    }, place);
    const found = await page.waitForFunction((src) => {
      const text = [...document.querySelectorAll('.bubble')].map((e) => e.textContent || '');
      const cool = window.__nordchim.life().bubbles;
      return text.some((t) => new RegExp(src, 'i').test(t)) ? { cool, text } : null;
    }, { timeout: 8000 }, re);
    const data = await found.jsonValue();
    console.log(label, JSON.stringify(data));
    return data;
  };

  // piquet CGT à l'entrée : le premier cri est « On les emmerde ! »
  const picket = await waitBubble([-40, 0, 66, Math.PI], 'On les emmerde !', 'picket');
  if (!picket.text.some((t) => /On les emmerde !/.test(t || ''))) {
    throw new Error('le piquet CGT n\'a pas crié « On les emmerde ! » : ' + JSON.stringify(picket));
  }

  // Livreur de tacos devant le poste de garde
  const courier = await waitBubble([-51.2, 0, 67.2, Math.PI], 'tacos|équipe B ADN|pas de gauche', 'courier');
  if (!courier.text.some((t) => /tacos|équipe B ADN|pas de gauche/i.test(t || ''))) {
    throw new Error('le livreur de tacos n\'a pas parlé : ' + JSON.stringify(courier));
  }

  // Fumeurs au LOCAL FUMEUR, au sud de la Restaurette
  const smokers = await waitBubble([-78.5, 0, -1.2, Math.PI], "paquet|pause, c'est la loi|clope|quatorze euros", 'smokers');
  if (!smokers.text.some((t) => /paquet|pause, c'est la loi|clope|quatorze euros/i.test(t || ''))) {
    throw new Error('les fumeurs n\'ont pas parlé : ' + JSON.stringify(smokers));
  }

  // Phrase cliquable du joueur : « J'm'en bats les couilles ! »
  const hasL4 = await page.$('#lines .line[data-say="l4"]');
  if (!hasL4) throw new Error('bouton l4 manquant dans #lines');
  await page.click('#lines .line[data-say="l4"]');
  await wait(800);
  const line = await page.evaluate(() => ({
    label: document.querySelector('#lines .line[data-say="l4"]')?.textContent,
    text: [...document.querySelectorAll('.bubble')].map((e) => e.textContent),
  }));
  console.log('l4', JSON.stringify(line));
  if (!/J'm'en bats les couilles !/.test(line.label || '')) {
    throw new Error('libellé l4 incorrect : ' + JSON.stringify(line));
  }
  if (!line.text.some((t) => /J'm'en bats les couilles !/.test(t || ''))) {
    throw new Error('la phrase l4 n\'est pas apparue en bulle : ' + JSON.stringify(line));
  }
} finally { await browser.close(); }
