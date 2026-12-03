import assert from 'node:assert/strict';
import test from 'node:test';
import { createBuffer, lerpAngle, pushSample, sampleAt } from '../shared/interp.mjs';
import { startServer } from '../server/index.mjs';
import { createHub, sanitizeName, SAY_VOICES } from '../server/rooms.mjs';

test('the clickable line l4 is on the multiplayer say whitelist', () => {
  assert.ok(SAY_VOICES.includes('l4'));
});

test('climbing a ladder: heights up to the column head deck are relayed and interpolated', () => {
  const hub = createHub({ graceMs: 1000 });
  const created = hub.create('Maxime');
  const joined = hub.join(created.code, 'Léa');
  // on the 55 A head-deck ladder: x/z fixed, y rising to 16.3 m
  const pose = hub.pose(created.code, joined.self.id, { x: 67.08, y: 16.3, z: 0.3, yaw: -1.57, anim: 'walk', present: true });
  assert.equal(pose.y, 16.3);
  const buffer = createBuffer();
  pushSample(buffer, { t: 0, x: 67.08, y: 4, z: 0.3, yaw: -1.57, anim: 'walk' });
  pushSample(buffer, { t: 0.2, x: 67.08, y: 4.52, z: 0.3, yaw: -1.57, anim: 'walk' });
  const mid = sampleAt(buffer, 0.1);
  assert.ok(Math.abs(mid.y - 4.26) < 0.01 && Math.abs(mid.x - 67.08) < 1e-6);
});

test('interpolation stays between snapshots and takes the short yaw', () => {
  const buffer = createBuffer();
  pushSample(buffer, { t: 1, x: 0, y: 0, z: 0, yaw: 3.1, anim: 'idle' });
  pushSample(buffer, { t: 1.2, x: 10, y: 2, z: -4, yaw: -3.1, anim: 'run' });
  const mid = sampleAt(buffer, 1.1);
  assert.ok(mid);
  assert.ok(Math.abs(mid.x - 5) < 1e-6);
  assert.ok(Math.abs(mid.y - 1) < 1e-6);
  assert.ok(Math.abs(mid.z - -2) < 1e-6);
  assert.equal(mid.anim, 'run');
  const straight = lerpAngle(3.1, -3.1, 0.5);
  assert.ok(Math.abs(straight) > 3, 'le yaw ne doit pas passer par 0');
  assert.ok(Math.abs(mid.yaw - straight) < 1e-6);
  const held = sampleAt(buffer, 5);
  assert.equal(held.x, 10);
  assert.equal(held.anim, 'run');
  pushSample(buffer, { t: 0.2, x: 99, y: 0, z: 0, yaw: 0, anim: 'walk' });
  const afterDrop = sampleAt(buffer, 5);
  assert.equal(afterDrop.x, 10);
});

test('a far snapshot snaps instead of sliding across the plant', () => {
  const buffer = createBuffer();
  pushSample(buffer, { t: 0, x: 0, y: 0, z: 0, yaw: 0, anim: 'idle' });
  pushSample(buffer, { t: 0.2, x: 40, y: 0, z: 0, yaw: 1, anim: 'walk' });
  const pose = sampleAt(buffer, 0.1);
  assert.equal(pose.x, 40);
  assert.equal(pose.anim, 'walk');
});

test('room codes, names, cap and grace', () => {
  const hub = createHub({ graceMs: 1000 });
  const created = hub.create('  <Maxime>  ');
  assert.equal(created.ok, true);
  assert.equal(created.self.name, 'Maxime');
  assert.equal(created.code.length, 4);
  assert.equal(sanitizeName('   '), 'Jeff');
  const joined = hub.join(created.code.toLowerCase(), 'Léa');
  assert.equal(joined.ok, true);
  assert.equal(joined.peers[0].name, 'Maxime');
  assert.equal(joined.self.slot, 1);
  const pose = hub.pose(created.code, joined.self.id, {
    x: 12.5, y: 1.25, z: -4, yaw: 1.2, anim: 'run', present: true,
  });
  assert.equal(pose.anim, 'run');
  assert.equal(pose.name, 'Léa');
  assert.equal(hub.pose(created.code, joined.self.id, { x: NaN, y: 0, z: 0, yaw: 0, anim: 'walk' }), null);
  assert.equal(hub.join('NOPE', 'X').error, 'room');
  let last = joined;
  for (let i = 0; i < 6; i++) last = hub.join(created.code, `J${i}`);
  assert.equal(last.ok, true);
  assert.equal(hub.join(created.code, 'trop').error, 'full');
  assert.equal(hub.markOffline(created.code, created.self.id, 500), true);
  assert.equal(hub.sweep(1000).length, 0);
  const resumed = hub.resume(created.code, created.self.id, 'Maxime');
  assert.equal(resumed.ok, true);
  assert.equal(resumed.self.slot, 0);
  hub.markOffline(created.code, created.self.id, 2000);
  const gone = hub.sweep(3000);
  assert.equal(gone.length, 1);
  assert.equal(gone[0].id, created.self.id);
});

test('two sockets share position, rotation, animation and name', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', graceMs: 800, sweepMs: 50 });
  try {
    const health = await fetch(`http://127.0.0.1:${srv.port}/health`);
    assert.equal(health.status, 200);
    const body = await health.json();
    assert.equal(body.ok, true);

    const a = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackA = track(a);
    await opened(a);
    a.send(JSON.stringify({ op: 'create', name: 'Maxime' }));
    const helloA = await trackA.waitFor((msg) => msg.op === 'hello');
    assert.equal(helloA.self.name, 'Maxime');
    assert.equal(helloA.room.length, 4);
    assert.equal(helloA.peers.length, 0);

    const b = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackB = track(b);
    await opened(b);
    b.send(JSON.stringify({ op: 'join', name: 'Léa', room: helloA.room }));
    const helloB = await trackB.waitFor((msg) => msg.op === 'hello');
    assert.equal(helloB.peers.length, 1);
    assert.equal(helloB.peers[0].name, 'Maxime');
    assert.equal(helloB.peers[0].id, helloA.self.id);
    const joined = await trackA.waitFor((msg) => msg.op === 'joined');
    assert.equal(joined.peer.name, 'Léa');

    b.send(JSON.stringify({
      op: 'state', x: 12.5, y: 1.25, z: -4, yaw: 1.2, anim: 'run', present: true,
    }));
    const snap = await trackA.waitFor((msg) => msg.op === 'state');
    assert.equal(snap.id, helloB.self.id);
    assert.equal(snap.name, 'Léa');
    assert.equal(snap.x, 12.5);
    assert.equal(snap.y, 1.25);
    assert.equal(snap.z, -4);
    assert.equal(snap.yaw, 1.2);
    assert.equal(snap.anim, 'run');
    assert.equal(snap.present, true);

    a.send(JSON.stringify({
      op: 'state', x: 3, y: 0, z: 108, yaw: -0.4, anim: 'walk', present: true,
    }));
    const back = await trackB.waitFor((msg) => msg.op === 'state');
    assert.equal(back.name, 'Maxime');
    assert.equal(back.anim, 'walk');
    assert.equal(back.x, 3);
    assert.equal(back.yaw, -0.4);

    await new Promise((resolve) => setTimeout(resolve, 50));
    b.send(JSON.stringify({ op: 'state', x: 'non', y: 0, z: 0, yaw: 0, anim: 'run', present: true }));
    b.send(JSON.stringify({ op: 'state', x: 1, y: 2, z: 3, yaw: 0.5, anim: 'idle', present: false }));
    const hidden = await trackA.waitFor((msg) => msg.op === 'state' && msg.x === 1);
    assert.equal(hidden.present, false);
    assert.equal(hidden.anim, 'idle');

    const stranger = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackC = track(stranger);
    await opened(stranger);
    stranger.send(JSON.stringify({ op: 'join', name: 'X', room: 'ZZZZ' }));
    const err = await trackC.waitFor((msg) => msg.op === 'error');
    assert.equal(err.reason, 'room');
    stranger.close();

    a.close();
    const resumed = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackR = track(resumed);
    await opened(resumed);
    resumed.send(JSON.stringify({
      op: 'resume', name: 'Maxime', room: helloA.room, id: helloA.self.id,
    }));
    const helloR = await trackR.waitFor((msg) => msg.op === 'hello');
    assert.equal(helloR.self.id, helloA.self.id);
    assert.equal(helloR.self.slot, helloA.self.slot);
    assert.equal(helloR.peers.some((peer) => peer.name === 'Léa'), true);
    resumed.close();

    const left = await trackB.waitFor((msg) => msg.op === 'left' && msg.id === helloA.self.id, 2500);
    assert.equal(left.id, helloA.self.id);
    b.close();
  } finally {
    await srv.close();
  }
});

test('voice lines, emotes and looks: relayed, validated, rate-limited', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', graceMs: 800, sweepMs: 50 });
  try {
    const a = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackA = track(a);
    await opened(a);
    a.send(JSON.stringify({ op: 'create', name: 'Maxime' }));
    const helloA = await trackA.waitFor((msg) => msg.op === 'hello');
    const b = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackB = track(b);
    await opened(b);
    b.send(JSON.stringify({ op: 'join', name: 'Léa', room: helloA.room }));
    const helloB = await trackB.waitFor((msg) => msg.op === 'hello');
    await trackA.waitFor((msg) => msg.op === 'joined');

    // a line from A reaches B only, tagged with A's id
    a.send(JSON.stringify({ op: 'say', v: 'l1' }));
    const said = await trackB.waitFor((msg) => msg.op === 'say');
    assert.equal(said.id, helloA.self.id);
    assert.equal(said.v, 'l1');
    // spam inside the window is dropped, not queued
    a.send(JSON.stringify({ op: 'say', v: 'l2' }));
    a.send(JSON.stringify({ op: 'say', v: 'l3' }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal(trackB.msgs.some((msg) => msg.op === 'say'), false, 'anti-spam');
    // unknown ids are rejected
    await new Promise((resolve) => setTimeout(resolve, 1700));
    a.send(JSON.stringify({ op: 'say', v: 'rm -rf' }));
    a.send(JSON.stringify({ op: 'say', e: 'fly' }));
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal(trackB.msgs.some((msg) => msg.op === 'say'), false, 'whitelist');
    // after the gap an emote goes through
    a.send(JSON.stringify({ op: 'say', e: 'dance' }));
    const emote = await trackB.waitFor((msg) => msg.op === 'say');
    assert.equal(emote.e, 'dance');
    assert.equal(emote.v, undefined);
    // the sender never gets its own echo
    assert.equal(trackA.msgs.some((msg) => msg.op === 'say'), false);

    // looks: packed integer, relayed and given to late joiners
    b.send(JSON.stringify({ op: 'look', look: 2 | (3 << 3) | (5 << 6) }));
    const look = await trackA.waitFor((msg) => msg.op === 'look');
    assert.equal(look.id, helloB.self.id);
    assert.equal(look.look, 2 | (3 << 3) | (5 << 6));
    b.send(JSON.stringify({ op: 'look', look: 9999 }));
    b.send(JSON.stringify({ op: 'look', look: 'x' }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(trackA.msgs.some((msg) => msg.op === 'look'), false);
    const c = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackC = track(c);
    await opened(c);
    c.send(JSON.stringify({ op: 'join', name: 'Zoé', room: helloA.room }));
    const helloC = await trackC.waitFor((msg) => msg.op === 'hello');
    const seenB = helloC.peers.find((peer) => peer.id === helloB.self.id);
    assert.equal(seenB.look, 2 | (3 << 3) | (5 << 6));
    // an old client never sends say/look and keeps working
    c.send(JSON.stringify({ op: 'state', x: 1, y: 0, z: 2, yaw: 0, anim: 'idle', present: true }));
    const st = await trackA.waitFor((msg) => msg.op === 'state');
    assert.equal(st.x, 1);
    a.close();
    b.close();
    c.close();
  } finally {
    await srv.close();
  }
});

test('cars: seats are claimed once, the driver streams, leaving frees the car', async () => {
  const srv = await startServer({ port: 0, host: '127.0.0.1', graceMs: 300, sweepMs: 50 });
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    const a = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackA = track(a);
    await opened(a);
    a.send(JSON.stringify({ op: 'create', name: 'Maxime' }));
    const helloA = await trackA.waitFor((msg) => msg.op === 'hello');
    assert.deepEqual(helloA.cars, [], 'untouched cars are not listed');
    const b = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackB = track(b);
    await opened(b);
    b.send(JSON.stringify({ op: 'join', name: 'Léa', room: helloA.room }));
    const helloB = await trackB.waitFor((msg) => msg.op === 'hello');
    await trackA.waitFor((msg) => msg.op === 'joined');

    // A takes the wheel, everybody hears it
    a.send(JSON.stringify({ op: 'seat', car: 0, seat: 0 }));
    const sa = await trackA.waitFor((msg) => msg.op === 'seat');
    const sb = await trackB.waitFor((msg) => msg.op === 'seat');
    assert.deepEqual([sa.car, sa.seat, sa.id], [0, 0, helloA.self.id]);
    assert.deepEqual(sb, sa);
    await pause(300);
    // B tries the same seat: refused, only B is told
    b.send(JSON.stringify({ op: 'seat', car: 0, seat: 0 }));
    await trackB.waitFor((msg) => msg.op === 'seatno');
    // B takes a passenger seat
    b.send(JSON.stringify({ op: 'seat', car: 0, seat: 2 }));
    const sb2 = await trackB.waitFor((msg) => msg.op === 'seat');
    assert.equal(sb2.id, helloB.self.id);
    assert.equal(sb2.seat, 2);
    // garbage is ignored
    for (const bad of [{ car: 9, seat: 0 }, { car: 0, seat: 7 }, { car: 'x', seat: 'y' }]) {
      b.send(JSON.stringify({ op: 'seat', ...bad }));
    }
    // only the driver streams the car; a passenger's car frames are ignored
    b.send(JSON.stringify({ op: 'car', car: 0, x: 5, z: 5, yaw: 1, v: 3 }));
    await pause(120);
    assert.equal(trackA.msgs.some((msg) => msg.op === 'car'), false, 'passenger cannot move the car');
    a.send(JSON.stringify({ op: 'car', car: 0, x: -70, z: 60, yaw: 3, v: 6 }));
    const frame = await trackB.waitFor((msg) => msg.op === 'car');
    assert.equal(frame.car, 0);
    assert.equal(frame.x, -70);
    assert.equal(frame.v, 6);
    a.send(JSON.stringify({ op: 'car', car: 0, x: 99999, z: 0, yaw: 0, v: 0 }));
    await pause(120);
    assert.equal(trackB.msgs.some((msg) => msg.op === 'car'), false, 'out of range refused');

    // a late joiner sees seats and the car pose
    const c = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    const trackC = track(c);
    await opened(c);
    c.send(JSON.stringify({ op: 'join', name: 'Zoé', room: helloA.room }));
    const helloC = await trackC.waitFor((msg) => msg.op === 'hello');
    const seen = helloC.cars.find((car) => car.i === 0);
    assert.deepEqual(seen.seats, [helloA.self.id, null, helloB.self.id, null]);
    assert.equal(seen.set, true);

    // the driver gets out: seat freed, car stopped (final frame with v 0)
    a.send(JSON.stringify({ op: 'seat', car: 0, seat: -1 }));
    const freed = await trackB.waitFor((msg) => msg.op === 'seat' && msg.seat === 0);
    assert.equal(freed.id, null);
    const stop = await trackB.waitFor((msg) => msg.op === 'car');
    assert.equal(stop.v, 0);

    // a passenger who disconnects frees the seat (after the grace period)
    c.send(JSON.stringify({ op: 'seat', car: 1, seat: 3 }));
    await trackB.waitFor((msg) => msg.op === 'seat' && msg.id === helloC.self.id);
    c.close();
    const gone = await trackB.waitFor((msg) => msg.op === 'seat' && msg.seat === 3 && msg.id === null, 3000);
    assert.equal(gone.car, 1);
    // an old client that never speaks about cars keeps working
    b.send(JSON.stringify({ op: 'state', x: 1, y: 0, z: 2, yaw: 0, anim: 'idle', present: true }));
    const st = await trackA.waitFor((msg) => msg.op === 'state');
    assert.equal(st.x, 1);
    a.close();
    b.close();
  } finally {
    await srv.close();
  }
});

function opened(ws) {
  if (ws.readyState === WebSocket.OPEN) return Promise.resolve();
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', () => reject(new Error('websocket')), { once: true });
  });
}

function track(ws) {
  const msgs = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.op === 'ping') {
      ws.send(JSON.stringify({ op: 'pong' }));
      return;
    }
    msgs.push(msg);
  });
  return {
    msgs,
    async waitFor(pred, timeout = 2000) {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const index = msgs.findIndex(pred);
        if (index >= 0) return msgs.splice(index, 1)[0];
        await new Promise((resolve) => setTimeout(resolve, 15));
      }
      throw new Error(`délai dépassé : ${JSON.stringify(msgs)}`);
    },
  };
}
