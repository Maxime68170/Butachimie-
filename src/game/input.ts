export type FrameInput = {
  moveX: number;
  moveY: number;
  mag: number;
  run: boolean;
  jump: boolean;
  act: boolean;
  lookX: number;
  lookY: number;
  /** Finger or mouse button is holding a look drag, or the pointer is locked. */
  lookHeld: boolean;
  /** Finger is on the on-screen look pad. Pointer lock alone is not this. */
  lookPad: boolean;
  /** Dedicated throttle: GAZ button, Shift, Space, or right trigger (0..1). */
  gas: number;
  /** Dedicated brake: FREIN button (0..1). */
  brake: number;
  /** Keyboard forward, used as taxi throttle if no dedicated gas. */
  keyGas: number;
};

type Stick = { x: number; y: number; mag: number; active: boolean };

export type Input = {
  enable: () => void;
  disable: () => void;
  read: () => FrameInput;
  setVirtual: (stick: { x: number; y: number; run?: boolean } | null) => void;
  pulseJump: () => void;
};

// KeyboardEvent.code is the physical key: KeyW is Z on an AZERTY keyboard.
const KEY_FWD = new Set(['KeyW', 'ArrowUp']);
const KEY_BACK = new Set(['KeyS', 'ArrowDown']);
const KEY_LEFT = new Set(['KeyA', 'ArrowLeft']);
const KEY_RIGHT = new Set(['KeyD', 'ArrowRight']);
const UI_SEL = '#gate, #done, #fail, #title, #briefing, #hud, #sens, #lines, #tools, #wheel, #looks, #multi, #use, #horn, #act, #jump, #gas, #brake, #plane-stick, #room-badge, button, a, input, textarea, label';

export function createInput(joystick: HTMLElement, knob: HTMLElement): Input {
  let enabled = false;
  const keys = new Set<string>();
  let shift = false;
  let spaceHeld = false;
  let gasHeld = false;
  let brakeHeld = false;
  let jumpEdge = false;
  let actEdge = false;
  let lookX = 0;
  let lookY = 0;
  let virtual: { x: number; y: number; run: boolean } | null = null;
  let padJump = false;
  let padAct = false;

  const pointers = new Map<number, { zone: 'move' | 'look'; x: number; y: number; ox: number; oy: number }>();
  const stick: Stick = { x: 0, y: 0, mag: 0, active: false };

  const radius = () => (window.innerHeight < 430 ? 46 : 54);

  function placeJoystick(clientX: number, clientY: number, dx: number, dy: number): void {
    joystick.hidden = false;
    joystick.style.left = `${clientX}px`;
    joystick.style.top = `${clientY}px`;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function hideStick(): void {
    stick.x = 0;
    stick.y = 0;
    stick.mag = 0;
    stick.active = false;
    knob.style.transform = 'translate(0px, 0px)';
  }

  function onDown(e: PointerEvent): void {
    if (!enabled) return;
    const target = e.target;
    if (target instanceof Element && target.closest('#act')) {
      actEdge = true;
      return;
    }
    if (target instanceof Element && target.closest('#jump')) {
      jumpEdge = true;
      e.preventDefault();
      return;
    }
    if (target instanceof Element && target.closest(UI_SEL)) return;
    e.preventDefault();
    const left = e.clientX < window.innerWidth * 0.46;
    const zone = left ? 'move' : 'look';
    if (zone === 'move' && [...pointers.values()].some((p) => p.zone === 'move')) return;
    pointers.set(e.pointerId, { zone, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
    if (zone === 'move') {
      stick.active = true;
      placeJoystick(e.clientX, e.clientY, 0, 0);
    }
  }

  function onMove(e: PointerEvent): void {
    if (document.pointerLockElement) {
      lookX += e.movementX;
      lookY += e.movementY;
      return;
    }
    const p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    if (p.zone === 'look') {
      lookX += e.clientX - p.x;
      lookY += e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      return;
    }
    const r = radius();
    let dx = e.clientX - p.ox;
    let dy = e.clientY - p.oy;
    const mag = Math.hypot(dx, dy);
    const clamped = Math.min(mag, r);
    const ndx = mag > 0 ? (dx / mag) * clamped : 0;
    const ndy = mag > 0 ? (dy / mag) * clamped : 0;
    const raw = clamped / r;
    const dead = 0.16;
    if (raw < dead) {
      stick.x = 0;
      stick.y = 0;
      stick.mag = 0;
    } else {
      const scaled = (raw - dead) / (1 - dead);
      stick.x = (ndx / r) * (scaled / Math.max(raw, 0.001));
      stick.y = (-ndy / r) * (scaled / Math.max(raw, 0.001));
      stick.mag = scaled;
    }
    stick.active = true;
    placeJoystick(p.ox, p.oy, ndx, ndy);
  }

  function onUp(e: PointerEvent): void {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p?.zone === 'move') hideStick();
  }

  function onKey(e: KeyboardEvent, down: boolean): void {
    if (!enabled) return;
    if (KEY_FWD.has(e.code) || KEY_BACK.has(e.code) || KEY_LEFT.has(e.code) || KEY_RIGHT.has(e.code)) {
      e.preventDefault();
      if (down) keys.add(e.code);
      else keys.delete(e.code);
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shift = down;
    if (e.code === 'Space') {
      e.preventDefault();
      spaceHeld = down;
      if (down) jumpEdge = true;
    }
    if (down && e.code === 'KeyE') {
      e.preventDefault();
      actEdge = true;
    }
  }

  window.addEventListener('pointerdown', onDown, { capture: true });
  window.addEventListener('pointermove', onMove, { capture: true });
  window.addEventListener('pointerup', onUp, { capture: true });
  window.addEventListener('pointercancel', onUp, { capture: true });
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('blur', () => {
    keys.clear();
    shift = false;
    spaceHeld = false;
    gasHeld = false;
    brakeHeld = false;
    document.getElementById('gas')?.classList.remove('held');
    document.getElementById('brake')?.classList.remove('held');
    pointers.clear();
    hideStick();
  });

  function bindHold(id: string, set: (on: boolean) => void): void {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e: PointerEvent) => {
      if (!enabled) return;
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
      set(true);
      el.classList.add('held');
    };
    const off = () => {
      set(false);
      el.classList.remove('held');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
  }
  bindHold('gas', (on) => { gasHeld = on; });
  bindHold('brake', (on) => { brakeHeld = on; });

  return {
    enable() {
      enabled = true;
    },
    disable() {
      enabled = false;
      keys.clear();
      spaceHeld = false;
      gasHeld = false;
      brakeHeld = false;
      document.getElementById('gas')?.classList.remove('held');
      document.getElementById('brake')?.classList.remove('held');
      pointers.clear();
      hideStick();
    },
    setVirtual(stickIn) {
      virtual = stickIn ? { x: stickIn.x, y: stickIn.y, run: Boolean(stickIn.run) } : null;
    },
    pulseJump() {
      jumpEdge = true;
    },
    read() {
      let mx = 0;
      let my = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      let mag = Math.hypot(mx, my);
      if (mag > 1) {
        mx /= mag;
        my /= mag;
        mag = 1;
      }
      let run = shift;
      if (stick.active && stick.mag > mag) {
        mx = stick.x;
        my = stick.y;
        mag = stick.mag;
        run = run || stick.mag > 0.82;
      }
      if (virtual) {
        mx = virtual.x;
        my = virtual.y;
        mag = Math.min(1, Math.hypot(mx, my));
        run = run || virtual.run;
      }
      const gp = typeof navigator !== 'undefined' ? navigator.getGamepads?.().find((g) => g) : null;
      if (gp) {
        const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
        const lx = dead(gp.axes[0] ?? 0);
        const ly = dead(-(gp.axes[1] ?? 0));
        const lmag = Math.min(1, Math.hypot(lx, ly));
        if (lmag > mag) {
          mx = lx;
          my = ly;
          mag = lmag;
        }
        if (lmag > 0.82 || gp.buttons[6]?.pressed || gp.buttons[7]?.pressed) run = true;
        const rx = dead(gp.axes[2] ?? 0);
        const ry = dead(gp.axes[3] ?? gp.axes[5] ?? 0);
        lookX += rx * 24;
        lookY += ry * 24;
        const a = Boolean(gp.buttons[0]?.pressed);
        const x = Boolean(gp.buttons[2]?.pressed || gp.buttons[1]?.pressed);
        if (a && !padJump) jumpEdge = true;
        if (x && !padAct) actEdge = true;
        padJump = a;
        padAct = x;
      }
      const lookPad = [...pointers.values()].some((p) => p.zone === 'look');
      const lookHeld = Boolean(document.pointerLockElement) || lookPad;
      let gas = 0;
      if (gasHeld || spaceHeld || shift) gas = 1;
      if (gp) {
        const rt = gp.buttons[7];
        const rv = rt ? (typeof rt.value === 'number' ? rt.value : (rt.pressed ? 1 : 0)) : 0;
        if (rv > 0.12) gas = Math.max(gas, Math.min(1, rv));
      }
      const frame: FrameInput = {
        moveX: mx,
        moveY: my,
        mag,
        run,
        jump: jumpEdge,
        act: actEdge,
        lookX,
        lookY,
        lookHeld,
        lookPad,
        gas,
        brake: brakeHeld ? 1 : 0,
        keyGas: keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0,
      };
      jumpEdge = false;
      actEdge = false;
      lookX = 0;
      lookY = 0;
      return frame;
    },
  };
}
