export type Hud = {
  setReady: () => void;
  showError: (message: string) => void;
  onMode: (cb: (mode: 'free' | 'mission') => void) => void;
  onMenu: (cb: () => void) => void;
  showTitle: () => void;
  begin: (touch: boolean) => void;
  setCount: (n: number, total: number) => void;
  toast: (text: string) => void;
  complete: (show: boolean) => void;
  fail: (show: boolean) => void;
  win: (timeLeft: string) => void;
  showBriefing: () => void;
  hideBriefing: () => void;
  onBriefing: (cb: () => void) => void;
  setTimer: (text: string, urgent: boolean) => void;
  setActHot: (on: boolean) => void;
  boom: () => void;
  onReplay: (cb: () => void) => void;
  setClock: (text: string) => void;
  showHint: (text: string) => void;
  hideHint: () => void;
  map: HTMLCanvasElement;
  markers: HTMLElement;
  names: HTMLElement;
  bubbles: HTMLElement;
  /** Contextual action button: text or null to hide. */
  setUse: (text: string | null) => void;
  onUse: (cb: () => void) => void;
  setHorn: (on: boolean) => void;
  onHorn: (cb: () => void) => void;
  setTouch: (on: boolean) => void;
  /** Show plane throttle buttons and hide jump while Jeff is flying (touch only). */
  setPilot: (on: boolean) => void;
  joystick: HTMLElement;
  knob: HTMLElement;
};

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Élément manquant : ${id}`);
  return el as T;
}

export function createHud(): Hud {
  const boot = must<HTMLElement>('boot');
  const title = must<HTMLElement>('title');
  const playMission = must<HTMLButtonElement>('mode-mission');
  const playFree = must<HTMLButtonElement>('mode-free');
  const hud = must<HTMLElement>('hud');
  const count = must<HTMLElement>('count');
  const total = must<HTMLElement>('total');
  const bar = must<HTMLElement>('bar');
  const counter = must<HTMLElement>('counter');
  const toastEl = must<HTMLElement>('toast');
  const hint = must<HTMLElement>('hint');
  const clock = must<HTMLElement>('clock');
  const done = must<HTMLElement>('done');
  const failEl = must<HTMLElement>('fail');
  const briefing = must<HTMLElement>('briefing');
  const timer = must<HTMLElement>('timer');
  const act = must<HTMLButtonElement>('act');
  const flash = must<HTMLElement>('flash');
  const winTime = must<HTMLElement>('win-time');
  const replay = must<HTMLButtonElement>('replay');
  const replayFail = must<HTMLButtonElement>('replay-fail');
  const map = must<HTMLCanvasElement>('map');
  const markers = must<HTMLElement>('markers');
  const names = must<HTMLElement>('names');
  const bubbles = must<HTMLElement>('bubbles');
  const use = must<HTMLButtonElement>('use');
  const horn = must<HTMLButtonElement>('horn');
  const joystick = must<HTMLElement>('joystick');
  const knob = must<HTMLElement>('knob');
  const gas = must<HTMLButtonElement>('gas');
  const brake = must<HTMLButtonElement>('brake');
  const planeStick = must<HTMLElement>('plane-stick');
  let toastTimer = 0;
  let piloting = false;

  function syncPilot(): void {
    const touch = document.body.classList.contains('touch');
    document.body.classList.toggle('piloting', piloting);
    const show = piloting && touch;
    gas.hidden = !show;
    brake.hidden = !show;
    planeStick.hidden = !show;
    if (touch) must<HTMLElement>('jump').hidden = piloting;
  }

  return {
    map,
    markers,
    names,
    bubbles,
    setUse(text) {
      use.hidden = text === null;
      if (text !== null && use.textContent !== text) use.textContent = text;
    },
    onUse(cb) {
      use.addEventListener('click', () => {
        cb();
        use.blur();
      });
    },
    setHorn(on) {
      horn.hidden = !on;
    },
    onHorn(cb) {
      horn.addEventListener('click', () => {
        cb();
        horn.blur();
      });
    },
    joystick,
    knob,
    setReady() {
      boot.classList.add('hide');
    },
    showError(message: string) {
      boot.classList.remove('hide');
      boot.classList.add('error');
      const text = boot.querySelector('p');
      if (text) text.textContent = message;
    },
    onMode(cb) {
      playMission.addEventListener('click', () => cb('mission'));
      playFree.addEventListener('click', () => cb('free'));
    },
    onMenu(cb) {
      must<HTMLButtonElement>('menu-win').addEventListener('click', cb);
      must<HTMLButtonElement>('menu-fail').addEventListener('click', cb);
    },
    showTitle() {
      title.hidden = false;
      hud.hidden = true;
      document.body.classList.remove('playing', 'free');
      piloting = false;
      syncPilot();
    },
    begin(touch: boolean) {
      title.hidden = true;
      hud.hidden = false;
      document.body.classList.toggle('touch', touch);
      joystick.hidden = !touch;
      must<HTMLElement>('jump').hidden = !touch;
      act.hidden = !touch;
      syncPilot();
    },
    setTouch(on: boolean) {
      document.body.classList.toggle('touch', on);
      joystick.hidden = !on;
      must<HTMLElement>('jump').hidden = !on;
      act.hidden = !on;
      syncPilot();
    },
    setPilot(on: boolean) {
      piloting = on;
      if (!on) {
        gas.classList.remove('held');
        brake.classList.remove('held');
      }
      syncPilot();
    },
    setCount(n, totalN) {
      count.textContent = String(n);
      total.textContent = String(totalN);
      bar.style.width = `${totalN ? (n / totalN) * 100 : 0}%`;
      counter.classList.remove('pop');
      void counter.offsetWidth;
      counter.classList.add('pop');
    },
    toast(text) {
      toastEl.textContent = text;
      toastEl.classList.add('show');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
    },
    complete(show) {
      done.hidden = !show;
    },
    fail(show) {
      failEl.hidden = !show;
    },
    win(timeLeft) {
      winTime.textContent = `Temps restant : ${timeLeft}`;
      done.hidden = false;
    },
    showBriefing() {
      briefing.hidden = false;
    },
    hideBriefing() {
      briefing.hidden = true;
    },
    onBriefing(cb) {
      must<HTMLButtonElement>('brief-go').addEventListener('click', cb);
    },
    setTimer(text, urgent) {
      timer.textContent = text;
      timer.classList.toggle('pulse', urgent);
    },
    setActHot(on) {
      act.classList.toggle('hot', on);
    },
    boom() {
      flash.classList.remove('boom');
      void flash.offsetWidth;
      flash.classList.add('boom');
    },
    onReplay(cb) {
      replay.addEventListener('click', cb);
      replayFail.addEventListener('click', cb);
    },
    setClock(text) {
      clock.textContent = text;
    },
    showHint(text) {
      hint.hidden = false;
      hint.textContent = text;
    },
    hideHint() {
      hint.hidden = true;
    },
  };
}
