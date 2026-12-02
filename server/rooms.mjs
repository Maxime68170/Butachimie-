const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = 8;
const MAX_ROOMS = 400;
/** Voice lines and wheel phrases a player may shout, and the emotes they may play. */
export const SAY_VOICES = ['l1', 'l2', 'l3', 'l4', 'e1', 'e2', 'e3', 'e4', 'e5'];
export const SAY_EMOTES = ['dance', 'clap', 'wave', 'horn'];
export const CAR_COUNT = 3;
export const CAR_SEATS = 4;
const SEAT_GAP_MS = 250;
/** Minimum gap between two say messages of one player (anti-spam). */
export const SAY_GAP_MS = 1800;
const LOOK_GAP_MS = 400;

/** @param {unknown} raw */
export function sanitizeName(raw) {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'Jeff';
}

/** @param {unknown} raw */
export function sanitizeCode(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^ABCDEFGHJKMNPQRSTUVWXYZ23456789]/g, '')
    .slice(0, 4);
}

/**
 * @param {unknown} value
 * @param {number} min
 * @param {number} max
 */
function finite(value, min, max) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

/** @param {unknown} yaw */
function wrapYaw(yaw) {
  const n = typeof yaw === 'number' ? yaw : Number(yaw);
  if (!Number.isFinite(n)) return null;
  const tau = Math.PI * 2;
  let y = n % tau;
  if (y <= -Math.PI) y += tau;
  else if (y > Math.PI) y -= tau;
  return y;
}

function makeCars() {
  return Array.from({ length: CAR_COUNT }, () => ({
    x: 0, z: 0, yaw: 0, speed: 0, set: false, seatAt: 0,
    /** @type {Array<string | null>} */
    seats: Array.from({ length: CAR_SEATS }, () => null),
  }));
}

/** @param {{ cars: ReturnType<typeof makeCars> }} room */
function carsView(room) {
  return room.cars
    .map((c, i) => ({ i, x: c.x, z: c.z, yaw: c.yaw, set: c.set, seats: [...c.seats] }))
    .filter((c) => c.set || c.seats.some(Boolean));
}

/**
 * Frees every seat held by `id`; a freed driver seat stops the car where it is.
 * @param {{ cars: ReturnType<typeof makeCars> }} room
 * @param {string} id
 */
function freeSeats(room, id) {
  const msgs = [];
  room.cars.forEach((car, i) => {
    car.seats.forEach((holder, s) => {
      if (holder !== id) return;
      car.seats[s] = null;
      msgs.push({ op: 'seat', car: i, seat: s, id: null });
      if (s === 0) {
        car.speed = 0;
        if (car.set) msgs.push({ op: 'car', car: i, x: car.x, z: car.z, yaw: car.yaw, v: 0 });
      }
    });
  });
  return msgs;
}

/**
 * @param {{ graceMs?: number }} [options]
 */
export function createHub(options = {}) {
  const graceMs = options.graceMs ?? 25000;
  /** @type {Map<string, { code: string, players: Map<string, Player> }>} */
  const rooms = new Map();
  let seq = 0;

  /**
   * @param {string} name
   * @returns {Player}
   */
  function makePlayer(name) {
    seq += 1;
    const rnd = Math.random().toString(36).slice(2, 7);
    return {
      id: `${seq.toString(36)}${rnd}`,
      name,
      slot: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      anim: 'idle',
      present: false,
      online: true,
      goneAt: 0,
      look: 0,
      sayAt: 0,
      lookAt: 0,
    };
  }

  /** @param {Player} player */
  function view(player) {
    return {
      id: player.id,
      name: player.name,
      slot: player.slot,
      x: player.x,
      y: player.y,
      z: player.z,
      yaw: player.yaw,
      anim: player.anim,
      present: player.present,
      look: player.look,
    };
  }

  /**
   * @param {{ players: Map<string, Player> }} room
   * @param {string} except
   */
  function peersOf(room, except) {
    /** @type {ReturnType<typeof view>[]} */
    const list = [];
    for (const player of room.players.values()) {
      if (player.id !== except) list.push(view(player));
    }
    return list;
  }

  /**
   * @param {{ players: Map<string, Player> }} room
   * @param {string} name
   */
  function add(room, name) {
    const used = new Set();
    for (const player of room.players.values()) used.add(player.slot);
    let slot = 0;
    while (used.has(slot)) slot += 1;
    const player = makePlayer(name);
    player.slot = slot;
    room.players.set(player.id, player);
    return player;
  }

  function freshCode() {
    for (let n = 0; n < 12; n++) {
      let code = '';
      for (let i = 0; i < 4; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      if (!rooms.has(code)) return code;
    }
    return '';
  }

  /**
   * @param {string} code
   * @param {{ players: Map<string, Player> }} room
   */
  function destroyIfEmpty(code, room) {
    if (room.players.size === 0) rooms.delete(code);
  }

  return {
    /** @param {unknown} name */
    create(name) {
      if (rooms.size >= MAX_ROOMS) return { ok: false, error: 'busy' };
      const code = freshCode();
      if (!code) return { ok: false, error: 'busy' };
      const room = { code, players: new Map(), cars: makeCars() };
      rooms.set(code, room);
      const self = add(room, sanitizeName(name));
      return { ok: true, code, self: view(self), peers: [], cars: [] };
    },

    /**
     * @param {unknown} rawCode
     * @param {unknown} name
     */
    join(rawCode, name) {
      const code = sanitizeCode(rawCode);
      if (code.length !== 4) return { ok: false, error: 'room' };
      const room = rooms.get(code);
      if (!room) return { ok: false, error: 'room' };
      if (room.players.size >= MAX_PLAYERS) return { ok: false, error: 'full' };
      const self = add(room, sanitizeName(name));
      return { ok: true, code, self: view(self), peers: peersOf(room, self.id), cars: carsView(room) };
    },

    /**
     * @param {unknown} rawCode
     * @param {unknown} id
     * @param {unknown} name
     */
    resume(rawCode, id, name) {
      const code = sanitizeCode(rawCode);
      const room = rooms.get(code);
      const player = room?.players.get(String(id ?? ''));
      if (!room || !player) return { ok: false, error: 'resume' };
      player.online = true;
      player.goneAt = 0;
      player.name = sanitizeName(name);
      return { ok: true, code, self: view(player), peers: peersOf(room, player.id), cars: carsView(room) };
    },

    /**
     * @param {string} code
     * @param {string} id
     * @param {Record<string, unknown>} raw
     */
    pose(code, id, raw) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!player || !player.online) return null;
      const x = finite(raw.x, -220, 220);
      const y = finite(raw.y, -8, 90);
      const z = finite(raw.z, -220, 220);
      const yaw = wrapYaw(raw.yaw);
      if (x === null || y === null || z === null || yaw === null) return null;
      const anim = raw.anim === 'walk' || raw.anim === 'run' ? raw.anim : 'idle';
      player.x = x;
      player.y = y;
      player.z = z;
      player.yaw = yaw;
      player.anim = anim;
      player.present = Boolean(raw.present);
      return { op: 'state', ...view(player) };
    },

    /**
     * A voice line or an emote. Returns the message to relay, or null when it
     * is unknown, malformed or too soon after the previous one.
     * @param {string} code
     * @param {string} id
     * @param {Record<string, unknown>} raw
     * @param {number} now
     */
    say(code, id, raw, now) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!player || !player.online) return null;
      const v = typeof raw.v === 'string' && SAY_VOICES.includes(raw.v) ? raw.v : null;
      const e = typeof raw.e === 'string' && SAY_EMOTES.includes(raw.e) ? raw.e : null;
      if (!v && !e) return null;
      if (now - player.sayAt < SAY_GAP_MS) return null;
      player.sayAt = now;
      /** @type {Record<string, unknown>} */
      const out = { op: 'say', id: player.id };
      if (v) out.v = v;
      if (e) out.e = e;
      return out;
    },

    /**
     * Claim (seat 0..3) or leave (seat -1) a seat. `msgs` go to everybody in the
     * room, the sender included; `ok` is false when the seat is taken.
     * @param {string} code
     * @param {string} id
     * @param {Record<string, unknown>} raw
     * @param {number} now
     */
    seat(code, id, raw, now) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!room || !player || !player.online) return { ok: false, msgs: [] };
      const car = finite(raw.car, 0, CAR_COUNT - 1);
      const seat = finite(raw.seat, -1, CAR_SEATS - 1);
      if (car === null || seat === null || !Number.isInteger(car) || !Number.isInteger(seat)) return { ok: false, msgs: [] };
      const c = room.cars[car];
      if (now - c.seatAt < SEAT_GAP_MS && seat >= 0 && c.seats[seat] !== id) return { ok: false, msgs: [] };
      if (seat < 0) return { ok: true, msgs: freeSeats(room, id) };
      if (c.seats[seat] === id) return { ok: true, msgs: [{ op: 'seat', car, seat, id }] };
      const taken = c.seats[seat];
      if (taken !== null && room.players.get(taken)?.online) return { ok: false, msgs: [] };
      const msgs = freeSeats(room, id);
      if (taken !== null) c.seats[seat] = null;
      c.seats[seat] = id;
      c.seatAt = now;
      msgs.push({ op: 'seat', car, seat, id });
      return { ok: true, msgs };
    },

    /**
     * Driver state of a car. Only the holder of seat 0 may move it.
     * @param {string} code
     * @param {string} id
     * @param {Record<string, unknown>} raw
     */
    car(code, id, raw) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!room || !player || !player.online) return null;
      const index = finite(raw.car, 0, CAR_COUNT - 1);
      if (index === null || !Number.isInteger(index)) return null;
      const car = room.cars[index];
      if (car.seats[0] !== id) return null;
      const x = finite(raw.x, -220, 220);
      const z = finite(raw.z, -220, 220);
      const yaw = wrapYaw(raw.yaw);
      const v = finite(raw.v, -40, 40);
      if (x === null || z === null || yaw === null || v === null) return null;
      car.x = x;
      car.z = z;
      car.yaw = yaw;
      car.speed = v;
      car.set = true;
      return { op: 'car', car: index, x, z, yaw, v };
    },

    /**
     * Frees the seats of a player who left or lost the connection.
     * @param {string} code
     * @param {string} id
     */
    release(code, id) {
      const room = rooms.get(code);
      return room ? freeSeats(room, id) : [];
    },

    /**
     * Packed look: helmet colour (0-7) | vest (0-7) << 3 | accessories (0-7) << 6.
     * @param {string} code
     * @param {string} id
     * @param {Record<string, unknown>} raw
     * @param {number} now
     */
    look(code, id, raw, now) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!player || !player.online) return null;
      const value = finite(raw.look, 0, 511);
      if (value === null || !Number.isInteger(value)) return null;
      if (now - player.lookAt < LOOK_GAP_MS) return null;
      player.lookAt = now;
      player.look = value;
      return { op: 'look', id: player.id, look: value };
    },

    /**
     * @param {string} code
     * @param {string} id
     * @param {number} now
     */
    markOffline(code, id, now) {
      const room = rooms.get(code);
      const player = room?.players.get(id);
      if (!player) return false;
      player.online = false;
      player.goneAt = now;
      return true;
    },

    /**
     * @param {string} code
     * @param {string} id
     */
    drop(code, id) {
      const room = rooms.get(code);
      if (!room) return false;
      const had = room.players.delete(id);
      destroyIfEmpty(code, room);
      return had;
    },

    /** @param {number} now */
    sweep(now) {
      /** @type {Array<{ code: string, id: string }>} */
      const removed = [];
      for (const [code, room] of rooms) {
        for (const player of [...room.players.values()]) {
          if (!player.online && player.goneAt && now - player.goneAt >= graceMs) {
            room.players.delete(player.id);
            removed.push({ code, id: player.id });
          }
        }
        destroyIfEmpty(code, room);
      }
      return removed;
    },

    roomCount() {
      return rooms.size;
    },
  };
}

/**
 * @typedef {object} Player
 * @property {string} id
 * @property {string} name
 * @property {number} slot
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} yaw
 * @property {'idle' | 'walk' | 'run'} anim
 * @property {boolean} present
 * @property {boolean} online
 * @property {number} goneAt
 * @property {number} look
 * @property {number} sayAt
 * @property {number} lookAt
 */
