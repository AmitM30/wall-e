/**
 * This week, by game: what a child played in the last 7 days, worked out from
 * the attempt log. Pure: no storage, no clock.
 */
import { CATALOG } from './catalog';
import { minutesPerDay, overlapMs, playPieces, type Played } from './minutes';

export interface PlayedAttempt extends Played {
  /** Missing from a sync service that is older than this page. */
  gameId?: string;
  itemKey?: string;
}

export interface GameWeek {
  title: string;
  days: number;
  /** Whole minutes. 0 means under a minute. */
  minutes: number;
  /** What the item keys tell for certain, in words. */
  tried: string;
}

export interface Week {
  /** The games played, in the order of the catalogue. */
  rows: GameWeek[];
  /** Names of the games with no play. */
  notPlayed: string[];
}

/**
 * What one item key names for certain, and what to call it. A lander key is a
 * mission, which is a level. A Make 10 key is a question, which more than one
 * level asks, so its level is not known.
 */
const TRIED: Record<string, { key: RegExp; one: string; many: string }> = {
  make10: { key: /^make(5|10):have\d+$/, one: 'different question', many: 'different questions' },
  lander: { key: /^lander:m\d+$/, one: 'level', many: 'levels' },
};

function triedText(gameId: string, keys: string[]): string {
  const kind = TRIED[gameId];
  const count = kind ? new Set(keys.filter((k) => kind.key.test(k))).size : 0;
  return count === 0 ? '-' : `${count} ${count === 1 ? kind.one : kind.many}`;
}

/**
 * Null when the attempts do not say which game they were. Each day's minutes
 * are shared out among its games, so the games add up to the days exactly.
 */
export function gameWeek(attempts: PlayedAttempt[], now: number): Week | null {
  const week = minutesPerDay(attempts, now);
  const today = new Date(now);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const recent = attempts.filter((a) => a.ts >= week[0].day);
  if (recent.some((a) => !a.gameId)) return null;

  const pieces = playPieces(attempts);
  const games = new Map<string, { days: number; minutes: number; keys: string[] }>();
  const game = (id: string) => {
    let g = games.get(id);
    if (!g) games.set(id, (g = { days: 0, minutes: 0, keys: [] }));
    return g;
  };

  week.forEach(({ day, minutes }, i) => {
    const end = week[i + 1]?.day ?? tomorrow;
    const ms = new Map<string, number>();
    for (const a of recent) if (a.ts >= day && a.ts < end) ms.set(a.gameId!, 0);
    for (const piece of pieces) {
      const part = overlapMs(piece, day, end);
      const id = piece.attempt.gameId!;
      if (part > 0) ms.set(id, (ms.get(id) ?? 0) + part);
    }
    const total = [...ms.values()].reduce((a, b) => a + b, 0);
    // Whole minutes for each, and the ones left over to those that lost most by rounding down.
    const shares = [...ms].map(([id, part]) => {
      const exact = total > 0 ? (part / total) * minutes : 0;
      return { id, whole: Math.floor(exact), rest: exact % 1 };
    });
    let left = minutes - shares.reduce((sum, s) => sum + s.whole, 0);
    for (const s of [...shares].sort((a, b) => b.rest - a.rest)) if (left-- > 0) s.whole++;
    for (const s of shares) {
      game(s.id).days++;
      game(s.id).minutes += s.whole;
    }
  });
  for (const a of recent) if (a.ts < tomorrow && a.itemKey) games.get(a.gameId!)?.keys.push(a.itemKey);

  const known = CATALOG.map((g) => g.id);
  // A game this page has not heard of yet still has its minutes, so the sum holds.
  const order = [...known, ...[...games.keys()].filter((id) => !known.includes(id))];
  const rows = order.flatMap((id) => {
    const g = games.get(id);
    if (!g) return [];
    const title = CATALOG.find((k) => k.id === id)?.title ?? 'Another game';
    return [{ title, days: g.days, minutes: g.minutes, tried: triedText(id, g.keys) }];
  });
  return { rows, notPlayed: CATALOG.filter((g) => !games.has(g.id)).map((g) => g.title) };
}
