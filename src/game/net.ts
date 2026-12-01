export type AnimName = 'idle' | 'walk' | 'run';

export type Pose = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  anim: AnimName;
  present: boolean;
};

export type Phase = 'idle' | 'connecting' | 'ready' | 'reconnecting' | 'offline';

export type NetSnapshot = {
  url: string | null;
  phase: Phase;
  room: string | null;
  slot: number;
  name: string;
  players: number;
  message: string;
  tone: 'muted' | 'ok' | 'error';
};

type PeerMsg = Pose & { id: string; name: string; slot: number; look?: number };

export type NetEvent =
  | { type: 'status' }
  | { type: 'hello' }
  | { type: 'pose'; id: string; name: string; pose: Pose; look: number }
  | { type: 'say'; id: string; v: string | null; e: string | null }
  | { type: 'look'; id: string; look: number }
  | { type: 'left'; id: string }
  | { type: 'cleared' }
  | { type: 'lost' };

type Listener = (event: NetEvent) => void;

type Intent =
  | { kind: 'create' }
  | { kind: 'join'; room: string }
  | { kind: 'resume'; room: string; id: string };

const SEND_MS = 80;
const KEEPALIVE_MS = 500;
const CONNECT_MS = 15000;
const MAX_TRIES = 3;

export function resolveWsUrl(): string | null {
  const query = new URLSearchParams(location.search).get('ws');
  if (query) return query.trim();
  try {
    const stored = localStorage.getItem('butachimie-ws');
    if (stored) return stored.trim();
  } catch {
    /* private mode */
  }
  const env = import.meta.env.VITE_WS_URL;
  if (typeof env === 'string' && env.trim()) return env.trim();
  if (import.meta.env.DEV) {
    const host = location.hostname || '127.0.0.1';
    return `ws://${host}:4732`;
  }
  return null;
}

export function loadNick(): string {
  try {
    return localStorage.getItem('butachimie-nick') ?? '';
  } catch {
    return '';
  }
}

export function saveNick(name: string): void {
  try {
    localStorage.setItem('butachimie-nick', name);
  } catch {
    /* ignore */
  }
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function playersLabel(count: number, room: string): string {
  const noun = count > 1 ? 'joueurs' : 'joueur';
  return `Partie ${room} · ${count} ${noun}.`;
}

export type Net = {
  snapshot: () => NetSnapshot;
  subscribe: (cb: Listener) => () => void;
  setName: (name: string) => void;
  name: () => string;
  room: () => string | null;
  slot: () => number;
  online: () => boolean;
  create: () => void;
  join: (code: string) => void;
  leave: () => void;
  sendPose: (pose: Pose) => void;
  /** Voice line (ids l1..l3, e1..e5) or emote (dance, clap, wave). Dropped when offline. */
  sendSay: (msg: { v?: string; e?: string }) => void;
  /** Packed look (helmet | vest << 3 | accessories << 6), resent on every (re)connection. */
  sendLook: (look: number) => void;
};

export function createNet(url: string | null = resolveWsUrl()): Net {
  let phase: Phase = url ? 'idle' : 'offline';
  let message = url
    ? 'Deux joueurs : un crée la partie, l\'autre entre le code. Sans serveur, la ronde solo fonctionne quand même.'
    : 'Serveur multijoueur non configuré. La ronde solo reste disponible.';
  let tone: NetSnapshot['tone'] = url ? 'muted' : 'error';
  let room: string | null = null;
  let id: string | null = null;
  let slot = 0;
  let name = 'Jeff';
  let players = 0;
  const known = new Set<string>();
  let socket: WebSocket | null = null;
  let intent: Intent | null = null;
  let intentional = false;
  let tries = 0;
  let connectTimer = 0;
  let retryTimer = 0;
  let lastSend = 0;
  let lastPose: Pose | null = null;
  let pending: Pose | null = null;
  let myLook = 0;
  const listeners = new Set<Listener>();

  function emit(event: NetEvent): void {
    for (const cb of listeners) cb(event);
  }

  function setStatus(next: Phase, text: string, nextTone: NetSnapshot['tone']): void {
    phase = next;
    message = text;
    tone = nextTone;
    emit({ type: 'status' });
  }

  function fail(text: string, lost: boolean): void {
    window.clearTimeout(connectTimer);
    window.clearTimeout(retryTimer);
    intentional = true;
    const current = socket;
    socket = null;
    current?.close();
    const hadRoom = room !== null;
    room = null;
    id = null;
    slot = 0;
    players = 0;
    known.clear();
    intent = null;
    pending = null;
    lastPose = null;
    emit({ type: 'cleared' });
    setStatus('offline', text, 'error');
    if (lost && hadRoom) emit({ type: 'lost' });
    intentional = false;
  }

  function describeReady(): void {
    if (!room) return;
    const extra = players > 1
      ? ' Choisis un mode : vous vous verrez dans l\'usine.'
      : ' Envoie le code, puis choisis un mode.';
    setStatus('ready', `${playersLabel(players, room)}${extra}`, 'ok');
  }

  function applyHello(msg: { room?: string; self?: PeerMsg; peers?: PeerMsg[] }): void {
    const self = msg.self;
    if (!self || typeof msg.room !== 'string') return;
    room = msg.room;
    id = self.id;
    slot = self.slot ?? 0;
    known.clear();
    for (const peer of msg.peers ?? []) known.add(peer.id);
    players = 1 + known.size;
    tries = 0;
    phase = 'ready';
    emit({ type: 'cleared' });
    for (const peer of msg.peers ?? []) emitPose(peer);
    emit({ type: 'hello' });
    if (myLook) sendRaw({ op: 'look', look: myLook });
    describeReady();
    lastSend = 0;
    flush();
  }

  function emitPose(peer: PeerMsg): void {
    const anim: AnimName = peer.anim === 'walk' || peer.anim === 'run' ? peer.anim : 'idle';
    emit({
      type: 'pose',
      id: peer.id,
      name: peer.name || 'Jeff',
      pose: {
        x: peer.x,
        y: peer.y,
        z: peer.z,
        yaw: peer.yaw,
        anim,
        present: Boolean(peer.present),
      },
      look: typeof peer.look === 'number' ? peer.look : 0,
    });
  }

  function sendRaw(payload: object): void {
    if (socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(payload));
  }

  function helloPayload(): object {
    if (!intent) return { op: 'create', name };
    if (intent.kind === 'create') return { op: 'create', name };
    if (intent.kind === 'join') return { op: 'join', name, room: intent.room };
    return { op: 'resume', name, room: intent.room, id: intent.id };
  }

  function scheduleRetry(): void {
    if (intentional || !intent) return;
    if (tries >= MAX_TRIES) {
      const lost = intent.kind === 'resume';
      fail(
        lost
          ? 'Connexion perdue. Tu continues en solo.'
          : 'Serveur injoignable. La ronde solo reste disponible.',
        lost,
      );
      return;
    }
    tries += 1;
    const wait = intent.kind === 'resume' ? Math.min(4000, 400 * tries) : 800;
    setStatus(
      intent.kind === 'resume' ? 'reconnecting' : 'connecting',
      'Connexion… si le serveur dormait, ça peut prendre une minute.',
      'muted',
    );
    window.clearTimeout(retryTimer);
    retryTimer = window.setTimeout(() => open(), wait);
  }

  function open(): void {
    if (!url || !intent) return;
    if (location.protocol === 'https:' && url.startsWith('ws://')) {
      fail('Une page https exige un serveur wss://. La ronde solo reste disponible.', false);
      return;
    }
    window.clearTimeout(connectTimer);
    const previous = socket;
    const ws = new WebSocket(url);
    socket = ws;
    if (previous && previous !== ws) previous.close();
    connectTimer = window.setTimeout(() => {
      if (socket === ws && phase !== 'ready') ws.close();
    }, CONNECT_MS);
    ws.addEventListener('open', () => {
      if (socket !== ws) return;
      sendRaw(helloPayload());
    });
    ws.addEventListener('message', (event) => {
      if (socket !== ws || typeof event.data !== 'string') return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      const op = msg.op;
      if (op === 'ping') {
        sendRaw({ op: 'pong' });
        return;
      }
      if (op === 'pong') return;
      if (op === 'error') {
        const reason = String(msg.reason ?? '');
        const text = reason === 'room'
          ? 'Code inconnu. Vérifie les 4 caractères. La ronde solo reste disponible.'
          : reason === 'full'
            ? 'Cette partie est pleine (8 joueurs). La ronde solo reste disponible.'
            : reason === 'busy'
              ? 'Le serveur est saturé. La ronde solo reste disponible.'
              : 'La partie a expiré. Tu continues en solo.';
        fail(text, reason === 'resume');
        return;
      }
      if (op === 'hello') {
        window.clearTimeout(connectTimer);
        applyHello(msg as { room?: string; self?: PeerMsg; peers?: PeerMsg[] });
        if (id && room) intent = { kind: 'resume', room, id };
        return;
      }
      if (op === 'joined') {
        const peer = msg.peer as PeerMsg | undefined;
        if (!peer?.id) return;
        if (!known.has(peer.id)) known.add(peer.id);
        players = 1 + known.size;
        emitPose(peer);
        describeReady();
        return;
      }
      if (op === 'left') {
        const gone = String(msg.id ?? '');
        if (!gone) return;
        known.delete(gone);
        players = Math.max(1, 1 + known.size);
        emit({ type: 'left', id: gone });
        if (phase === 'ready' && room) describeReady();
        return;
      }
      if (op === 'say') {
        const from = String(msg.id ?? '');
        const v = typeof msg.v === 'string' ? msg.v : null;
        const e = typeof msg.e === 'string' ? msg.e : null;
        if (from && (v || e)) emit({ type: 'say', id: from, v, e });
        return;
      }
      if (op === 'look') {
        const from = String(msg.id ?? '');
        if (from && typeof msg.look === 'number') emit({ type: 'look', id: from, look: msg.look });
        return;
      }
      if (op === 'state') {
        const peer = msg as unknown as PeerMsg;
        if (!peer.id) return;
        emitPose(peer);
      }
    });
    ws.addEventListener('close', () => {
      if (socket !== ws) return;
      socket = null;
      window.clearTimeout(connectTimer);
      if (intentional) return;
      scheduleRetry();
    });
    ws.addEventListener('error', () => {
      if (socket === ws) ws.close();
    });
  }

  function begin(next: Intent): void {
    if (!url) {
      setStatus('offline', 'Serveur multijoueur non configuré. La ronde solo reste disponible.', 'error');
      return;
    }
    intentional = true;
    window.clearTimeout(retryTimer);
    socket?.close();
    socket = null;
    intentional = false;
    intent = next;
    tries = 0;
    room = null;
    id = null;
    players = 0;
    known.clear();
    emit({ type: 'cleared' });
    setStatus('connecting', 'Connexion au serveur…', 'muted');
    open();
  }

  function flush(): void {
    const pose = pending;
    if (!pose || phase !== 'ready' || socket?.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    const samePresent = lastPose?.present === pose.present;
    const still = lastPose
      && Math.abs(pose.x - lastPose.x) < 0.02
      && Math.abs(pose.y - lastPose.y) < 0.02
      && Math.abs(pose.z - lastPose.z) < 0.02
      && Math.abs(pose.yaw - lastPose.yaw) < 0.02
      && pose.anim === lastPose.anim;
    if (samePresent && still && now - lastSend < KEEPALIVE_MS) return;
    if (samePresent && now - lastSend < SEND_MS) return;
    lastSend = now;
    lastPose = pose;
    sendRaw({
      op: 'state',
      x: round(pose.x),
      y: round(pose.y),
      z: round(pose.z),
      yaw: round(pose.yaw),
      anim: pose.anim,
      present: pose.present,
    });
  }

  const wake = () => {
    if (document.visibilityState === 'hidden') return;
    if (!intent || intentional) return;
    if (phase === 'ready' && socket?.readyState === WebSocket.OPEN) return;
    if (phase === 'connecting') return;
    tries = Math.min(tries, MAX_TRIES - 1);
    if (id && room) intent = { kind: 'resume', room, id };
    open();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);

  return {
    snapshot() {
      return { url, phase, room, slot, name, players, message, tone };
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    setName(next) {
      const trimmed = next.replace(/[\u0000-\u001f]/g, '').replace(/[<>]/g, '').trim().slice(0, 16);
      name = trimmed || 'Jeff';
    },
    name: () => name,
    room: () => room,
    slot: () => slot,
    online: () => phase === 'ready' && socket?.readyState === WebSocket.OPEN,
    create() {
      begin({ kind: 'create' });
    },
    join(code) {
      const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      if (clean.length < 4) {
        setStatus('idle', 'Le code fait 4 caractères.', 'error');
        return;
      }
      begin({ kind: 'join', room: clean });
    },
    leave() {
      const current = socket;
      intentional = true;
      window.clearTimeout(connectTimer);
      window.clearTimeout(retryTimer);
      if (current?.readyState === WebSocket.OPEN) {
        current.send(JSON.stringify({ op: 'leave' }));
      }
      current?.close();
      socket = null;
      room = null;
      id = null;
      slot = 0;
      players = 0;
      known.clear();
      intent = null;
      pending = null;
      lastPose = null;
      intentional = false;
      emit({ type: 'cleared' });
      setStatus('idle', 'Partie quittée. La ronde solo reste disponible.', 'muted');
    },
    sendPose(pose) {
      pending = pose;
      flush();
    },
    sendSay(msg) {
      if (phase !== 'ready') return;
      sendRaw({ op: 'say', ...msg });
    },
    sendLook(look) {
      myLook = look;
      if (phase === 'ready') sendRaw({ op: 'look', look });
    },
  };
}
