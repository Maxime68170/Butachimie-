export type Hud = {
  setReady: () => void;
  showError: (message: string) => void;
  onPlay: (cb: () => void) => void;
  begin: (touch: boolean) => void;
  setCount: (n: number, total: number) => void;
  toast: (text: string) => void;
  complete: (show: boolean) => void;
  onReplay: (cb: () => void) => void;
  setClock: (text: string) => void;
  showHint: (text: string) => void;
  hideHint: () => void;
  map: HTMLCanvasElement;
  markers: HTMLElement;
  setTouch: (on: boolean) => void;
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
  const play = must<HTMLButtonElement>('play');
  const hud = must<HTMLElement>('hud');
  const count = must<HTMLElement>('count');
  const total = must<HTMLElement>('total');
  const bar = must<HTMLElement>('bar');
  const counter = must<HTMLElement>('counter');
  const toastEl = must<HTMLElement>('toast');
  const hint = must<HTMLElement>('hint');
  const clock = must<HTMLElement>('clock');
  const done = must<HTMLElement>('done');
  const replay = must<HTMLButtonElement>('replay');
  const map = must<HTMLCanvasElement>('map');
  const markers = must<HTMLElement>('markers');
  const joystick = must<HTMLElement>('joystick');
  const knob = must<HTMLElement>('knob');
  let toastTimer = 0;

  return {
    map,
    markers,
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
    onPlay(cb) {
      play.addEventListener('click', cb);
    },
    begin(touch: boolean) {
      title.hidden = true;
      hud.hidden = false;
      document.body.classList.toggle('touch', touch);
      joystick.hidden = !touch;
      must<HTMLElement>('jump').hidden = !touch;
    },
    setTouch(on: boolean) {
      document.body.classList.toggle('touch', on);
      joystick.hidden = !on;
      must<HTMLElement>('jump').hidden = !on;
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
    onReplay(cb) {
      replay.addEventListener('click', cb);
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
