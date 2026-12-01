const KEY = 'nordchim.v1';

export function loadSave(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as { ids?: unknown };
    if (!Array.isArray(data.ids)) return [];
    return data.ids.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function writeSave(ids: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ids }));
  } catch {
    /* private mode */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

const LOOK_KEY = 'nordchim.look';

/** Packed look (see persona.ts): helmet | vest << 3 | accessories << 6. */
export function loadLookCode(): number {
  try {
    const raw = localStorage.getItem(LOOK_KEY);
    const n = raw === null ? 0 : Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(511, Math.floor(n))) : 0;
  } catch {
    return 0;
  }
}

export function writeLookCode(code: number): void {
  try {
    localStorage.setItem(LOOK_KEY, String(code));
  } catch {
    /* private mode */
  }
}
