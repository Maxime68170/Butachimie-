import type { PerspectiveCamera } from 'three';
import { Vector3 } from 'three';

/** Speech bubbles in the HUD, pinned above a world point that may move. */
export type Bubbles = {
  /** Shows (or replaces) the bubble `key` for `ms`. `where` is read every frame. */
  show: (key: string, text: string, where: () => { x: number; y: number; z: number } | null, ms?: number, tone?: 'me' | 'npc' | 'peer') => void;
  update: (now: number) => void;
  clear: () => void;
  active: () => number;
};

const MAX = 8;

export function createBubbles(host: HTMLElement, camera: PerspectiveCamera): Bubbles {
  const items = new Map<string, { el: HTMLElement; until: number; where: () => { x: number; y: number; z: number } | null }>();
  const scratch = new Vector3();
  return {
    show(key, text, where, ms = 2600, tone = 'npc') {
      let item = items.get(key);
      if (!item) {
        if (items.size >= MAX) {
          const oldest = items.keys().next().value;
          if (oldest !== undefined) {
            items.get(oldest)?.el.remove();
            items.delete(oldest);
          }
        }
        const el = document.createElement('div');
        el.className = 'bubble';
        host.appendChild(el);
        el.style.display = 'none';
        item = { el, until: 0, where };
        items.set(key, item);
      }
      item.el.textContent = text;
      item.el.className = `bubble ${tone}`;
      item.where = where;
      item.until = performance.now() + ms;
    },
    update(now) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const [key, item] of items) {
        const point = item.where();
        if (now >= item.until || !point) {
          item.el.remove();
          items.delete(key);
          continue;
        }
        scratch.set(point.x, point.y, point.z).project(camera);
        const sx = (scratch.x * 0.5 + 0.5) * w;
        const sy = (-scratch.y * 0.5 + 0.5) * h;
        if (scratch.z > 1 || sx < -120 || sx > w + 120 || sy < -60 || sy > h + 60) {
          item.el.style.display = 'none';
          continue;
        }
        item.el.style.display = '';
        const fade = Math.min(1, (item.until - now) / 250);
        item.el.style.opacity = String(fade);
        item.el.style.left = `${Math.max(70, Math.min(w - 70, sx))}px`;
        item.el.style.top = `${sy}px`;
      }
    },
    clear() {
      for (const item of items.values()) item.el.remove();
      items.clear();
    },
    active: () => items.size,
  };
}
