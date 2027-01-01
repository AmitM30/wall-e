/** Minutes played per day, worked out from the attempt log. Pure: no storage, no clock. */

const MINUTE = 60 * 1000;
/** Attempts this close together are one stretch of play: the gap was animation or a menu. */
export const JOIN_GAP_MS = 2 * MINUTE;
/** A longer attempt is a device left on the sofa. */
export const MAX_ATTEMPT_MS = 5 * MINUTE;

export interface DayMinutes {
  /** Local midnight at the start of the day. */
  day: number;
  /** Whole minutes, and at least 1 on a day with any play. */
  minutes: number;
}

/**
 * The last `days` local days, oldest first and today last. An attempt's `ts`
 * is when it finished; `responseMs` is how long it took.
 */
export function minutesPerDay(
  attempts: { ts: number; responseMs: number }[],
  now: number,
  days = 7,
): DayMinutes[] {
  const spans = attempts
    .map((a) => ({ from: a.ts - Math.min(Math.max(a.responseMs, 0), MAX_ATTEMPT_MS), to: a.ts }))
    .sort((a, b) => a.from - b.from);
  const stretches: { from: number; to: number }[] = [];
  for (const span of spans) {
    const last = stretches.at(-1);
    if (last && span.from - last.to <= JOIN_GAP_MS) last.to = Math.max(last.to, span.to);
    else stretches.push(span);
  }

  const today = new Date(now);
  // Built from the calendar, not by adding 24 hours, so clock changes do not shift a day.
  const midnight = (offset: number) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).getTime();
  return Array.from({ length: days }, (_, i) => {
    const day = midnight(i - days + 1);
    const end = midnight(i - days + 2);
    let ms = 0;
    for (const s of stretches) ms += Math.max(0, Math.min(s.to, end) - Math.max(s.from, day));
    return { day, minutes: ms > 0 ? Math.max(1, Math.round(ms / MINUTE)) : 0 };
  });
}
