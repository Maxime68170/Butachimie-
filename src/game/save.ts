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
