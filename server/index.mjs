import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { createHub, sanitizeCode, sanitizeName } from './rooms.mjs';

/**
 * WebSocket room server. `perMessageDeflate` stays off: Safari on iPhone
 * drops compressed frames and the socket dies silently.
 *
 * @param {{ port?: number, host?: string, graceMs?: number, sweepMs?: number }} [options]
 */
export function startServer(options = {}) {
  const port = options.port ?? (Number(process.env.PORT) || 4732);
  const host = options.host ?? process.env.HOST ?? '0.0.0.0';
  const graceMs = options.graceMs ?? (Number(process.env.GRACE_MS) || 25000);
  const sweepMs = options.sweepMs ?? 5000;
  const hub = createHub({ graceMs });
  /** @type {Map<string, { ws: import('ws').WebSocket, code: string, id: string }>} */
  const sockets = new Map();

  /** @param {import('ws').WebSocket} ws @param {object} msg */
  function send(ws, msg) {
    if (ws.readyState === 1) ws.send(JSON.stringify(msg));
  }

  /**
   * @param {string} code
   * @param {string} exceptId
   */
  function others(code, exceptId) {
    /** @type {Array<{ ws: import('ws').WebSocket, code: string, id: string }>} */
    const list = [];
    for (const entry of sockets.values()) {
      if (entry.code === code && entry.id !== exceptId && entry.ws.readyState === 1) list.push(entry);
    }
    return list;
  }

  const server = http.createServer((req, res) => {
    const url = req.url?.split('?')[0];
    if (req.method === 'GET' && (url === '/' || url === '/health')) {
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'access-control-allow-origin': '*',
        'cache-control': 'no-store',
      });
      res.end(JSON.stringify({ ok: true, service: 'butachimie-multi', rooms: hub.roomCount() }));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('introuvable');
  });

  const wss = new WebSocketServer({
    server,
    perMessageDeflate: false,
    maxPayload: 2048,
  });

  wss.on('connection', (ws) => {
    /** @type {{ code: string, id: string } | null} */
    let ctx = null;
    ws._seen = Date.now();

    ws.on('message', (data, isBinary) => {
      ws._seen = Date.now();
      if (isBinary) return;
      const text = typeof data === 'string' ? data : data.toString('utf8');
      if (text.length > 800) return;
      /** @type {Record<string, unknown> | null} */
      let msg = null;
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') msg = parsed;
      } catch {
        return;
      }
      if (!msg || typeof msg.op !== 'string') return;

      if (msg.op === 'pong') return;
      if (msg.op === 'ping') {
        send(ws, { op: 'pong' });
        return;
      }

      if (msg.op === 'leave') {
        if (!ctx) return;
        const { code, id } = ctx;
        const freed = hub.release(code, id);
        hub.drop(code, id);
        sockets.delete(id);
        ctx = null;
        for (const entry of others(code, id)) {
          for (const msg of freed) send(entry.ws, msg);
          send(entry.ws, { op: 'left', id });
        }
        return;
      }

      if (!ctx && (msg.op === 'create' || msg.op === 'join' || msg.op === 'resume')) {
        const name = sanitizeName(msg.name);
        const result = msg.op === 'create'
          ? hub.create(name)
          : msg.op === 'join'
            ? hub.join(sanitizeCode(msg.room), name)
            : hub.resume(sanitizeCode(msg.room), msg.id, name);
        if (!result.ok) {
          send(ws, { op: 'error', reason: result.error });
          return;
        }
        const prev = sockets.get(result.self.id);
        ctx = { code: result.code, id: result.self.id };
        sockets.set(result.self.id, { ws, code: result.code, id: result.self.id });
        if (prev && prev.ws !== ws) prev.ws.close();
        send(ws, { op: 'hello', room: result.code, self: result.self, peers: result.peers, cars: result.cars, plane: result.plane });
        if (msg.op !== 'resume') {
          for (const entry of others(result.code, result.self.id)) {
            send(entry.ws, { op: 'joined', peer: result.self });
          }
        }
        return;
      }

      if (ctx && msg.op === 'seat') {
        const result = hub.seat(ctx.code, ctx.id, msg, Date.now());
        if (!result.ok) {
          send(ws, { op: 'seatno', car: msg.car, seat: msg.seat });
          return;
        }
        for (const entry of sockets.values()) {
          if (entry.code === ctx.code) for (const out of result.msgs) send(entry.ws, out);
        }
        return;
      }

      if (ctx && msg.op === 'car') {
        const now = Date.now();
        if (now - (ws._carAt ?? 0) < 40) return;
        const relay = hub.car(ctx.code, ctx.id, msg);
        if (!relay) return;
        ws._carAt = now;
        for (const entry of others(ctx.code, ctx.id)) send(entry.ws, relay);
        return;
      }

      if (ctx && msg.op === 'pilot') {
        const result = hub.pilot(ctx.code, ctx.id, msg, Date.now());
        if (!result.ok) {
          send(ws, { op: 'pilotno' });
          return;
        }
        for (const entry of sockets.values()) {
          if (entry.code === ctx.code) for (const out of result.msgs) send(entry.ws, out);
        }
        return;
      }

      if (ctx && msg.op === 'plane') {
        const now = Date.now();
        if (now - (ws._planeAt ?? 0) < 40) return;
        const relay = hub.plane(ctx.code, ctx.id, msg);
        if (!relay) return;
        ws._planeAt = now;
        for (const entry of others(ctx.code, ctx.id)) send(entry.ws, relay);
        return;
      }

      if (ctx && (msg.op === 'say' || msg.op === 'look')) {
        const relay = msg.op === 'say'
          ? hub.say(ctx.code, ctx.id, msg, Date.now())
          : hub.look(ctx.code, ctx.id, msg, Date.now());
        if (!relay) return;
        for (const entry of others(ctx.code, ctx.id)) send(entry.ws, relay);
        return;
      }

      if (ctx && msg.op === 'state') {
        const now = Date.now();
        if (now - (ws._poseAt ?? 0) < 40) return;
        const relay = hub.pose(ctx.code, ctx.id, msg);
        if (!relay) return;
        ws._poseAt = now;
        for (const entry of others(ctx.code, ctx.id)) send(entry.ws, relay);
      }
    });

    const detach = () => {
      if (!ctx) return;
      const { code, id } = ctx;
      ctx = null;
      if (sockets.get(id)?.ws !== ws) return;
      sockets.delete(id);
      hub.markOffline(code, id, Date.now());
      for (const out of hub.release(code, id)) {
        for (const entry of others(code, id)) send(entry.ws, out);
      }
    };

    ws.on('close', detach);
    ws.on('error', () => {
      try { ws.close(); } catch { /* already closing */ }
    });
  });

  const sweepTimer = setInterval(() => {
    const removed = hub.sweep(Date.now());
    for (const item of removed) {
      for (const entry of others(item.code, item.id)) send(entry.ws, { op: 'left', id: item.id });
    }
  }, sweepMs);

  const pingTimer = setInterval(() => {
    const now = Date.now();
    for (const ws of wss.clients) {
      if (ws.readyState !== 1) continue;
      if (now - (ws._seen ?? now) > 45000) {
        ws.terminate();
        continue;
      }
      send(ws, { op: 'ping' });
    }
  }, 15000);

  sweepTimer.unref?.();
  pingTimer.unref?.();

  /** @returns {Promise<void>} */
  const close = () => new Promise((resolve, reject) => {
    clearInterval(sweepTimer);
    clearInterval(pingTimer);
    for (const client of wss.clients) client.terminate();
    wss.close();
    server.close((err) => (err ? reject(err) : resolve()));
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const address = server.address();
      const bound = typeof address === 'object' && address ? address.port : port;
      resolve({ port: bound, close, hub });
    });
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const running = await startServer();
  const shown = hostLabel(process.env.HOST || '0.0.0.0', running.port);
  console.log(`Butachimie multijoueur sur ${shown}`);
}

/** @param {string} host @param {number} port */
function hostLabel(host, port) {
  return `ws://${host}:${port}`;
}
