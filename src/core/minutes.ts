/** Minutes played per day, worked out from the attempt log. Pure: no storage, no clock. */

const MINUTE = 60 * 1000;
/** Attempts this close together are one stretch of play: the gap was animation or a menu. */
export const JOIN_GAP_MS = 2 * MINUTE;
/** A longer attempt is a device left on the sofa. */
export const MAX_ATTEMPT_MS = 5 * MINUTE;

/** An attempt's `ts` is when it finished; `responseMs` is how long it took. */
export interface Played {
  ts: number;
  responseMs: number;
}

export interface DayMinutes {
  /** Local midnight at the start of the day. */
  day: number;
  /** Whole minutes, and at least 1 on a day with any play. */
  minutes: number;
}

/** A slice of play time, and the attempt it is counted for. */
export interface PlayPiece<T> {
  from: number;
  to: number;
  attempt: T;
}

/**
 * All the time that counts as play, cut into pieces that do not overlap. A pause
 * inside a stretch goes to the attempt that ends it.
 */
export function playPieces<T extends Played>(attempts: T[]): PlayPiece<T>[] {
  const spans = attempts
    .map((attempt) => ({ from: attempt.ts - Math.min(Math.max(attempt.responseMs, 0), MAX_ATTEMPT_MS), attempt }))
    .sort((a, b) => a.from - b.from);
  const stretches: { from: number; to: number; attempts: T[] }[] = [];
  for (const { from, attempt } of spans) {
    const last = stretches.at(-1);
    if (last && from - last.to <= JOIN_GAP_MS) {
      last.to = Math.max(last.to, attempt.ts);
      last.attempts.push(attempt);
    } else stretches.push({ from, to: attempt.ts, attempts: [attempt] });
  }
  return stretches.flatMap((stretch) => {
    let from = stretch.from;
    const pieces: PlayPiece<T>[] = [];
    for (const attempt of stretch.attempts.sort((a, b) => a.ts - b.ts)) {
      if (attempt.ts > from) pieces.push({ from, to: attempt.ts, attempt });
      from = Math.max(from, attempt.ts);
    }
    return pieces;
  });
}

/** How much of a piece of play falls between two times. */
export const overlapMs = (piece: { from: number; to: number }, from: number, to: number): number =>
  Math.max(0, Math.min(piece.to, to) - Math.max(piece.from, from));

/** The last `days` local days, oldest first and today last. */
export function minutesPerDay(attempts: Played[], now: number, days = 7): DayMinutes[] {
  const pieces = playPieces(attempts);
  const today = new Date(now);
  // Built from the calendar, not by adding 24 hours, so clock changes do not shift a day.
  const midnight = (offset: number) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).getTime();
  return Array.from({ length: days }, (_, i) => {
    const day = midnight(i - days + 1);
    const end = midnight(i - days + 2);
    const ms = pieces.reduce((sum, piece) => sum + overlapMs(piece, day, end), 0);
    return { day, minutes: ms > 0 ? Math.max(1, Math.round(ms / MINUTE)) : 0 };
  });
}
