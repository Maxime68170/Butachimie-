const q = new URLSearchParams(location.search);

function num(name: string, fallback: number): number {
  const raw = q.get(name);
  if (raw === null || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export const params = {
  shot: q.get('shot'),
  autostart: q.has('autostart') || q.has('shot'),
  touch: q.has('touch'),
  debug: q.has('debug') || q.has('shot') || import.meta.env.DEV,
  reset: q.has('reset'),
  fps: q.has('fps'),
  hour: num('hour', q.get('shot') === 'night' ? 21.6 : 16.55),
  gfx: q.get('gfx'),
};

export const mobile = window.matchMedia('(pointer: coarse)').matches
  || /iPhone|iPad|Android/i.test(navigator.userAgent);
