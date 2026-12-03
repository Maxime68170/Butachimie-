// Mission HCN: best complete route from START through the 10 valves, measured on the game's own
// collision grid (navGrid), running outdoors (12.4 m/s), walking only in buildings (6.2 m/s), plus the
// ladder up/down time for valves on a column head deck. Fails if it does not fit well within 5:00.
import puppeteer from 'puppeteer-core';

const chrome = process.env.CHROME || '/opt/google/chrome/chrome';
const origin = process.env.GAME_URL || 'http://127.0.0.1:4731';
const RUN = 12.4;
const WALK = 6.2;
/** Turns, accelerations and lining up on each valve: real routes are slower than the grid's. */
const SLACK = 1.35;
const LIMIT = 300;
const browser = await puppeteer.launch({
  executablePath: chrome, headless: true, protocolTimeout: 600000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error('pageerror', e.message); failed = true; });
  await page.evaluateOnNewDocument(() => { localStorage.clear(); window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 60); });
  await page.goto(`${origin}/?debug=1&gfx=low`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__nordchim?.ready === true, { timeout: 180000 });
  const spawn = await page.evaluate(() => window.__nordchim.spots.spawn);
  const grid = await page.evaluate((x, z) => window.__nordchim.navGrid(x, z), spawn.x, spawn.z);
  const valves = await page.evaluate(() => window.__nordchim.valvePositions());
  const ladders = await page.evaluate(() => window.__nordchim.ladders());
  const cells = Uint8Array.from(Buffer.from(grid.data, 'base64'));
  const { x0, z0, S, nx, nz } = grid;
  const idx = (x, z) => Math.round((x - x0) / S) + Math.round((z - z0) / S) * nx;
  const nearestFree = (x, z, r = 2.2) => {
    let best = -1;
    let bd = Infinity;
    for (let dx = -r; dx <= r; dx += S) for (let dz = -r; dz <= r; dz += S) {
      const i = idx(x + dx, z + dz);
      if (cells[i] && Math.hypot(dx, dz) < bd) { bd = Math.hypot(dx, dz); best = i; }
    }
    return { i: best, d: bd };
  };
  // nodes: START, then each valve (high valves: the foot of their ladder plus a fixed climb cost)
  const nodes = [{ id: 'START', ...nearestFree(spawn.x, spawn.z), extra: 0 }];
  for (const v of valves) {
    if (v.y > 1) {
      const l = ladders.filter((q) => q.deck).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
      if (!l) { console.log('FAIL pas d\'échelle pour', v.id); failed = true; continue; }
      const climb = (l.top - l.base) / l.speed;
      const deckWalk = (2 * Math.hypot(l.x - v.x, l.z - v.z) * 1.4) / WALK;
      // grab + step-off + operate: 1.5 s
      nodes.push({ id: v.id, ...nearestFree(l.x, l.z, 0.8), extra: 2 * climb + deckWalk + 1.5, climb });
    } else {
      // the valve is operated within 1.7 m (indexNear)
      nodes.push({ id: v.id, ...nearestFree(v.x, v.z, 1.6), extra: 0.4 });
    }
  }
  for (const n of nodes) {
    if (n.i < 0) { console.log('FAIL injoignable à pied', n.id); failed = true; }
  }
  // Dijkstra (seconds) from each node over the 8-neighbour grid
  const cost = (c) => (c === 2 ? 1 / WALK : 1 / RUN);
  const dijkstra = (src) => {
    const dist = new Float64Array(cells.length).fill(Infinity);
    dist[src] = 0;
    const heap = [[0, src]];
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const steps = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (heap.length) {
      const [d, c] = pop();
      if (d > dist[c]) continue;
      const cx = c % nx;
      const cz = (c - cx) / nx;
      for (const [dx, dz, w] of steps) {
        const ix = cx + dx;
        const iz = cz + dz;
        if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
        const n = ix + iz * nx;
        if (!cells[n]) continue;
        if (dx && dz && (!cells[cx + dx + cz * nx] || !cells[cx + (cz + dz) * nx])) continue;
        const nd = d + w * S * (cost(cells[c]) + cost(cells[n])) / 2;
        if (nd < dist[n]) { dist[n] = nd; push([nd, n]); }
      }
    }
    return dist;
  };
  const N = nodes.length;
  const T = nodes.map((a) => { const dist = dijkstra(a.i); return nodes.map((b) => dist[b.i]); });
  // Held-Karp over the valves (start fixed at START, open path)
  const V = N - 1;
  const full = (1 << V) - 1;
  const dp = Array.from({ length: 1 << V }, () => new Float64Array(V).fill(Infinity));
  const par = Array.from({ length: 1 << V }, () => new Int8Array(V).fill(-1));
  for (let j = 0; j < V; j++) dp[1 << j][j] = T[0][j + 1] + nodes[j + 1].extra;
  for (let m = 1; m <= full; m++) for (let j = 0; j < V; j++) {
    if (!(m & (1 << j)) || dp[m][j] === Infinity) continue;
    for (let k = 0; k < V; k++) {
      if (m & (1 << k)) continue;
      const nm = m | (1 << k);
      const v = dp[m][j] + T[j + 1][k + 1] + nodes[k + 1].extra;
      if (v < dp[nm][k]) { dp[nm][k] = v; par[nm][k] = j; }
    }
  }
  let end = 0;
  for (let j = 1; j < V; j++) if (dp[full][j] < dp[full][end]) end = j;
  const best = dp[full][end];
  const order = [];
  for (let m = full, j = end; j >= 0;) { order.unshift(nodes[j + 1].id); const p = par[m][j]; m &= ~(1 << j); j = p; }
  const climbs = nodes.filter((n) => n.climb).map((n) => `${n.id} ${n.climb.toFixed(1)} s par sens`);
  console.log('ordre', order.join(' → '));
  console.log('escalade', climbs.join(', ') || 'aucune');
  console.log(`meilleur trajet idéal ${best.toFixed(1)} s, avec marge x${SLACK} : ${(best * SLACK).toFixed(1)} s (limite ${LIMIT} s)`);
  if (!(best * SLACK < LIMIT * 0.6)) { console.log('FAIL trajet trop long'); failed = true; }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
