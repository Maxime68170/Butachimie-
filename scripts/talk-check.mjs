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

  const waitBubble = async (place, re, label, timeout = 20000) => {
    await page.evaluate((fn) => {
      const [x, y, z, yaw] = fn;
      window.__nordchim.place(x, y, z, yaw);
    }, place);
    // Poll on a timer so the game's rAF is not starved (headless + tight
    // waitForFunction can freeze the clock and the global talk queue).
    const t0 = Date.now();
    let data = { cool: [], text: [] };
    while (Date.now() - t0 < timeout) {
      await wait(150);
      data = await page.evaluate((src) => {
        const text = [...document.querySelectorAll('.bubble')].map((e) => e.textContent || '');
        const cool = window.__nordchim.life().bubbles;
        return { cool, text, hit: text.some((t) => new RegExp(src, 'i').test(t)) };
      }, re);
      if (data.hit) {
        console.log(label, JSON.stringify(data));
        return data;
      }
    }
    throw new Error(label + ' : délai dépassé, bulles = ' + JSON.stringify(data));
  };

  // Cowboy in the AMJ office (replaces « T'es viré ! »)
  const amj = await waitBubble([-30.5, 0, 9.6, 0], 'YIIIHAAAAA', 'amj');
  if (!amj.text.some((t) => /YIIIHAAAAA/i.test(t || ''))) {
    throw new Error('le cowboy AMJ n\'a pas crié « YIIIHAAAAA ! » : ' + JSON.stringify(amj));
  }
  if (amj.text.some((t) => /T'es viré !/.test(t || ''))) {
    throw new Error('AMJ dit encore « T\'es viré ! » : ' + JSON.stringify(amj));
  }

  // Responsable fabrication keeps « T'es viré ! »
  const fab = await waitBubble([-24.5, 0, 9.6, 0], "T'es viré !", 'fabrication');
  if (!fab.text.some((t) => /T'es viré !/.test(t || ''))) {
    throw new Error('le responsable fabrication n\'a pas dit « T\'es viré ! » : ' + JSON.stringify(fab));
  }

  const lab = await waitBubble([-71.6, 0, -62.0, 0], 'échantillons|lunettes', 'laborantin');
  if (!lab.text.some((t) => /échantillons|lunettes/i.test(t || ''))) {
    throw new Error('le laborantin n\'a pas parlé : ' + JSON.stringify(lab));
  }
  const cantine = await waitBubble([-73.0, 0, -21.8, 0], 'mon grand|choucroute', 'cantine');
  if (!cantine.text.some((t) => /mon grand|choucroute/i.test(t || ''))) {
    throw new Error('la cantine n\'a pas parlé : ' + JSON.stringify(cantine));
  }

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

  // Opérateur à côté du ronfleur : « Christophe, c'est l'heure de la tension ! »
  const tension = await waitBubble([-21.0, 0, 30.5, Math.PI], "Christophe, c'est l'heure de la tension", 'tension');
  if (!tension.text.some((t) => /Christophe, c'est l'heure de la tension/i.test(t || ''))) {
    throw new Error('l\'opérateur n\'a pas appelé Christophe : ' + JSON.stringify(tension));
  }

  // Reine de la queue : elle se déplace, ne reste pas coincée, et crie sa réplique
  const q0 = await page.evaluate(() => window.__nordchim.life().queen);
  const t0 = await page.evaluate(() => window.__nordchim.playTime);
  for (let i = 0; i < 80; i++) {
    await wait(50);
    const t = await page.evaluate(() => window.__nordchim.playTime);
    if (t - t0 >= 2.0) break;
  }
  const q1 = await page.evaluate(() => window.__nordchim.life().queen);
  const moved = Math.hypot((q1.x ?? 0) - (q0.x ?? 0), (q1.z ?? 0) - (q0.z ?? 0));
  console.log('queen-move', JSON.stringify({ q0, q1, moved }));
  if (moved < 0.8) throw new Error('la reine de la queue ne s\'est pas déplacée (' + moved.toFixed(2) + ' m) : ' + JSON.stringify({ q0, q1 }));
  if (q1.blocked) throw new Error('la reine de la queue est bloquée dans un mur : ' + JSON.stringify(q1));

  const queen = await waitBubble([q1.x + 1.6, 0, q1.z + 1.6, Math.PI], 'Bonjooouuur|reine de la queue', 'queen', 45000);
  if (!queen.text.some((t) => /Bonjooouuur|reine de la queue/i.test(t || ''))) {
    throw new Error('la reine de la queue n\'a pas parlé : ' + JSON.stringify(queen));
  }
} finally { await browser.close(); }
