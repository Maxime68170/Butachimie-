import './style.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import { createAudio } from './game/audio';
import { loadLogo } from './game/brand';
import { loadSurfaces } from './game/pbr';
import { loadWorker } from './game/worker';
import { Game } from './game/game';
import { createHud } from './game/hud';
import { createLobby } from './game/lobby';
import { createNet } from './game/net';
import { params } from './game/params';
import { unlockGate } from './game/gate';

const canvas = document.querySelector('canvas');
if (!canvas) throw new Error('Canvas introuvable');

document.addEventListener('touchmove', (event) => {
  const target = event.target as HTMLElement | null;
  if (target && target.closest('#gate, input, textarea, label, select')) return;
  if (event.cancelable) event.preventDefault();
}, { passive: false });
document.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('keydown', (event) => {
  const tag = (event.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (!document.documentElement.classList.contains('gate-ok')) return;
  if (!document.body.classList.contains('playing') && (event.code === 'Enter' || event.code === 'Space')) {
    event.preventDefault();
    document.getElementById('mode-mission')?.dispatchEvent(new MouseEvent('click'));
  }
});

async function boot(): Promise<void> {
  if (document.fonts) await document.fonts.ready;
  await loadLogo();
  await Promise.all([loadSurfaces(), loadWorker().catch((error) => console.warn(error))]);
  const hud = createHud();
  const audio = createAudio();
  try {
    const net = createNet();
    createLobby(net, hud);
    const game = new Game(canvas as HTMLCanvasElement, hud, audio, net);
    const start = (mode: 'free' | 'mission') => {
      document.body.classList.add('playing');
      document.body.classList.toggle('free', mode === 'free');
      audio.unlock();
      game.start(mode);
    };
    hud.onMode(start);
    hud.onReplay(() => game.replay());
    hud.onMenu(() => {
      document.body.classList.remove('playing', 'free');
      game.toMenu();
    });
    hud.setReady();
    if (params.autostart) start('mission');
  } catch (error) {
    console.error(error);
    hud.showError("Impossible de démarrer le rendu 3D sur cet appareil.");
  }
}

void unlockGate().then(() => boot());

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
