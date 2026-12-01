import type { Hud } from './hud';
import { loadNick, saveNick, type Net } from './net';

export function createLobby(net: Net, hud: Hud): void {
  const nick = must<HTMLInputElement>('nick');
  const setup = must<HTMLElement>('multi-setup');
  const roomBox = must<HTMLElement>('multi-room');
  const codeView = must<HTMLElement>('multi-code-view');
  const status = must<HTMLElement>('multi-status');
  const createBtn = must<HTMLButtonElement>('multi-create');
  const joinBtn = must<HTMLButtonElement>('multi-join');
  const leaveBtn = must<HTMLButtonElement>('multi-leave');
  const codeInput = must<HTMLInputElement>('multi-code');
  const badge = must<HTMLButtonElement>('room-badge');

  const stored = loadNick();
  if (stored) nick.value = stored;
  net.setName(nick.value);

  const paint = () => {
    const snap = net.snapshot();
    status.textContent = snap.message;
    status.classList.toggle('error', snap.tone === 'error');
    status.classList.toggle('ok', snap.tone === 'ok');
    const busy = snap.phase === 'connecting' || snap.phase === 'reconnecting';
    const inRoom = snap.phase === 'ready' && Boolean(snap.room);
    setup.hidden = inRoom;
    roomBox.hidden = !inRoom;
    createBtn.disabled = busy;
    joinBtn.disabled = busy;
    nick.disabled = busy || inRoom;
    codeInput.disabled = busy;
    if (snap.room) codeView.textContent = snap.room;
    if (inRoom && snap.room) {
      const noun = snap.players > 1 ? 'joueurs' : 'joueur';
      badge.hidden = false;
      badge.textContent = `Partie ${snap.room} · ${snap.players} ${noun}`;
    } else {
      badge.hidden = true;
    }
  };

  nick.addEventListener('input', () => {
    saveNick(nick.value);
    net.setName(nick.value);
  });
  nick.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
  });
  createBtn.addEventListener('click', () => {
    net.setName(nick.value);
    saveNick(nick.value);
    net.create();
  });
  joinBtn.addEventListener('click', () => {
    net.setName(nick.value);
    saveNick(nick.value);
    net.join(codeInput.value);
  });
  codeInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    net.setName(nick.value);
    saveNick(nick.value);
    net.join(codeInput.value);
  });
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
  leaveBtn.addEventListener('click', () => net.leave());
  badge.addEventListener('click', () => {
    const code = net.snapshot().room;
    if (!code) return;
    const done = () => hud.toast('Code copié');
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(() => hud.toast(code));
      return;
    }
    hud.toast(code);
  });

  net.subscribe((event) => {
    if (event.type === 'lost') hud.toast('Connexion perdue. Tu continues en solo.');
    paint();
  });
  paint();
}

function must<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Élément manquant : ${id}`);
  return el as T;
}
