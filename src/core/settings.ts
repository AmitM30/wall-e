/** Small device-level switches, kept in localStorage so they load instantly. */

const KEY = 'wall-e.settings';

interface Settings {
  sound: boolean;
  voice: boolean;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { sound: true, voice: true, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    // localStorage can be blocked; fall through to defaults.
  }
  return { sound: true, voice: true };
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Nothing to do: the switch still applies for this session.
  }
}
