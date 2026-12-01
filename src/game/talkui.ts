import { VOICES, WHEEL_PHRASES, type VoiceId } from './audio';
import {
  ACCESSORIES,
  EMOTE_LABEL,
  EMOTES,
  HELMETS,
  VESTS,
  type EmoteName,
  type Look,
} from './persona';

export type TalkUi = {
  onSay: (cb: (id: VoiceId) => void) => void;
  onEmote: (cb: (name: EmoteName) => void) => void;
  onLook: (cb: (look: Look) => void) => void;
  onMute: (cb: () => boolean) => void;
  setLook: (look: Look) => void;
  setMuted: (muted: boolean) => void;
  /** Greys the three line buttons for `ms` (anti-spam feedback). */
  cooldown: (ms: number) => void;
  closePanels: () => void;
};

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function createTalkUi(): TalkUi {
  const lines = Array.from(document.querySelectorAll<HTMLButtonElement>('#lines .line'));
  const mute = document.getElementById('btn-mute') as HTMLButtonElement;
  const wheelBtn = document.getElementById('btn-wheel') as HTMLButtonElement;
  const lookBtn = document.getElementById('btn-look') as HTMLButtonElement;
  const wheel = document.getElementById('wheel') as HTMLElement;
  const looks = document.getElementById('looks') as HTMLElement;
  let sayCb: (id: VoiceId) => void = () => {};
  let emoteCb: (name: EmoteName) => void = () => {};
  let lookCb: (look: Look) => void = () => {};
  let muteCb: () => boolean = () => false;
  let look: Look = { helmet: 0, vest: 0, acc: 0 };
  let waitTimer = 0;

  const guard = (el: HTMLElement) => {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).tagName === 'BUTTON') e.preventDefault();
    });
  };
  for (const el of [...lines, mute, wheelBtn, lookBtn, wheel, looks]) guard(el);

  function closePanels(): void {
    wheel.hidden = true;
    looks.hidden = true;
    wheelBtn.classList.remove('on');
    lookBtn.classList.remove('on');
  }

  for (const button of lines) {
    button.addEventListener('click', () => {
      sayCb(button.dataset.say as VoiceId);
      button.blur();
    });
  }
  mute.addEventListener('click', () => {
    const muted = muteCb();
    mute.textContent = muted ? '🔇' : '🔊';
    mute.setAttribute('aria-label', muted ? 'Remettre le son' : 'Couper le son');
    mute.blur();
  });

  // phrases and gestures
  const phrases = document.createElement('div');
  phrases.className = 'row';
  for (const id of WHEEL_PHRASES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.textContent = VOICES[id].text;
    b.addEventListener('click', () => {
      sayCb(id);
      closePanels();
    });
    phrases.appendChild(b);
  }
  const gestures = document.createElement('div');
  gestures.className = 'row';
  for (const name of EMOTES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.textContent = EMOTE_LABEL[name];
    b.addEventListener('click', () => {
      emoteCb(name);
      closePanels();
    });
    gestures.appendChild(b);
  }
  const h1 = document.createElement('h3');
  h1.textContent = 'Phrases';
  const h2 = document.createElement('h3');
  h2.textContent = 'Gestes';
  wheel.append(h1, phrases, h2, gestures);

  // customisation
  const swatches = (kind: 'helmet' | 'vest'): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'row';
    const list = kind === 'helmet' ? HELMETS : VESTS;
    list.forEach((entry, index) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.className = 'sw';
      b.dataset.index = String(index);
      b.setAttribute('aria-label', entry.name);
      const color = entry.color;
      if (color === null) {
        b.textContent = '✕';
        b.style.background = 'rgba(255,255,255,0.08)';
      } else {
        b.style.background = hex(color);
      }
      b.addEventListener('click', () => {
        look = { ...look, [kind]: index };
        refresh();
        lookCb(look);
      });
      row.appendChild(b);
    });
    return row;
  };
  const helmetRow = swatches('helmet');
  const vestRow = swatches('vest');
  const accRow = document.createElement('div');
  accRow.className = 'row';
  for (const acc of ACCESSORIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = 'chip';
    b.dataset.bit = String(acc.bit);
    b.textContent = acc.name;
    b.addEventListener('click', () => {
      look = { ...look, acc: look.acc ^ acc.bit };
      refresh();
      lookCb(look);
    });
    accRow.appendChild(b);
  }
  const h3a = document.createElement('h3');
  h3a.textContent = 'Casque';
  const h3b = document.createElement('h3');
  h3b.textContent = 'Gilet';
  const h3c = document.createElement('h3');
  h3c.textContent = 'Accessoires';
  looks.append(h3a, helmetRow, h3b, vestRow, h3c, accRow);

  function refresh(): void {
    helmetRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', Number(b.dataset.index) === look.helmet));
    vestRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', Number(b.dataset.index) === look.vest));
    accRow.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', (look.acc & Number(b.dataset.bit)) !== 0));
  }
  refresh();

  wheelBtn.addEventListener('click', () => {
    const open = wheel.hidden;
    closePanels();
    wheel.hidden = !open;
    wheelBtn.classList.toggle('on', open);
    wheelBtn.blur();
  });
  lookBtn.addEventListener('click', () => {
    const open = looks.hidden;
    closePanels();
    looks.hidden = !open;
    lookBtn.classList.toggle('on', open);
    lookBtn.blur();
  });

  return {
    onSay: (cb) => { sayCb = cb; },
    onEmote: (cb) => { emoteCb = cb; },
    onLook: (cb) => { lookCb = cb; },
    onMute: (cb) => { muteCb = cb; },
    setLook(next) {
      look = next;
      refresh();
    },
    setMuted(muted) {
      mute.textContent = muted ? '🔇' : '🔊';
      mute.setAttribute('aria-label', muted ? 'Remettre le son' : 'Couper le son');
    },
    cooldown(ms) {
      for (const b of lines) b.classList.add('wait');
      window.clearTimeout(waitTimer);
      waitTimer = window.setTimeout(() => lines.forEach((b) => b.classList.remove('wait')), ms);
    },
    closePanels,
  };
}
