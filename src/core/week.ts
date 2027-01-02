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
  /** Whole minutes. 0 means its share of the week came to less than one. */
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
 * What one item key names for certain, and what to call it. A Push and Roll key
 * is a level, and a lander key a mission, which is a level. A Make 10 key is a question, which more than one
 * level may ask, so its level is not known.
 */
const TRIED = new Map([
  // A Mirror Blocks key is a level and a picture: the level is what is counted.
  ['mirror-blocks', { key: /^mirror-blocks:\d+(?=:)/, one: 'level', many: 'levels' }],
  ['make10', { key: /^.+$/, one: 'different question', many: 'different questions' }],
  ['push-roll', { key: /^push-roll:\d+$/, one: 'level', many: 'levels' }],
  ['lander', { key: /^lander:m\d+$/, one: 'level', many: 'levels' }],
]);

function triedText(gameId: string, keys: string[]): string {
  const kind = TRIED.get(gameId);
  // What the pattern matches is what is counted, or the whole key where it matches only a part of no meaning.
  const named = kind ? keys.flatMap((k) => kind.key.exec(k) ?? []) : [];
  const count = new Set(named).size;
  return !kind || count === 0 ? '-' : `${count} ${count === 1 ? kind.one : kind.many}`;
}

/**
 * Null when the attempts do not say which game they were. The week's minutes,
 * the sum of the days, are shared out among the games, so the games add up to
 * the days exactly.
 */
export function gameWeek(attempts: PlayedAttempt[], now: number): Week | null {
  const week = minutesPerDay(attempts, now);
  const start = week[0].day;
  const today = new Date(now);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const recent = attempts.filter((a) => a.ts >= start);
  if (recent.some((a) => !a.gameId)) return null;

  const games = new Map<string, { days: Set<string>; ms: number; keys: string[] }>();
  const game = (id: string) => {
    let g = games.get(id);
    if (!g) games.set(id, (g = { days: new Set(), ms: 0, keys: [] }));
    return g;
  };
  // Days come from the attempts' own times: a pause that starts before midnight adds no day.
  for (const a of recent) {
    if (a.ts >= tomorrow) continue;
    const g = game(a.gameId!);
    g.days.add(new Date(a.ts).toDateString());
    if (a.itemKey) g.keys.push(a.itemKey);
  }
  for (const piece of playPieces(attempts)) {
    const ms = overlapMs(piece, start, tomorrow);
    if (ms > 0) game(piece.attempt.gameId!).ms += ms;
  }

  const minutes = week.reduce((sum, d) => sum + d.minutes, 0);
  const total = [...games.values()].reduce((sum, g) => sum + g.ms, 0);
  // Whole minutes for each, and the ones left over to those that lost most by rounding down.
  const shares = new Map(
    [...games].map(([id, g]) => {
      const exact = total > 0 ? (g.ms / total) * minutes : 0;
      return [id, { whole: Math.floor(exact), rest: exact % 1 }];
    }),
  );
  let left = minutes - [...shares.values()].reduce((sum, s) => sum + s.whole, 0);
  for (const s of [...shares.values()].sort((a, b) => b.rest - a.rest)) if (left-- > 0) s.whole++;

  const known = CATALOG.map((g) => g.id);
  // A game this page has not heard of yet still has its minutes, so the sum holds.
  const order = [...known, ...[...games.keys()].filter((id) => !known.includes(id))];
  const rows = order.flatMap((id) => {
    const g = games.get(id);
    if (!g) return [];
    const title = CATALOG.find((k) => k.id === id)?.title ?? 'Another game';
    return [{ title, days: g.days.size, minutes: shares.get(id)!.whole, tried: triedText(id, g.keys) }];
  });
  return { rows, notPlayed: CATALOG.filter((g) => !games.has(g.id)).map((g) => g.title) };
}
