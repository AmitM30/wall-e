/**
 * The family code the progress page remembers, so a parent types it once.
 * Apart from the game's own storage: this page also runs on devices nobody plays on.
 */

const KEY = 'wall-e.progressCode';

export function savedCode(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveCode(code: string): void {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // It still works for this visit; the parent types it again next time.
  }
}

export function forgetCode(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
