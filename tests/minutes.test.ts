import { describe, expect, it } from 'vitest';
import { minutesPerDay } from '../src/core/minutes';

const SEC = 1000;
const MIN = 60 * SEC;
/** Local time, the way a viewer's own calendar sees it. */
const at = (day: number, hour: number, minute = 0, second = 0) =>
  new Date(2027, 0, day, hour, minute, second).getTime();
const NOW = at(10, 18);

const play = (ts: number, responseMs: number) => ({ ts, responseMs });
const minutes = (attempts: { ts: number; responseMs: number }[], days = 7) =>
  minutesPerDay(attempts, NOW, days).map((d) => d.minutes);

describe('minutes per day', () => {
  it('lists the last seven local days, today last, and zero where nobody played', () => {
    const week = minutesPerDay([], NOW);
    expect(week.map((d) => d.day)).toEqual([4, 5, 6, 7, 8, 9, 10].map((d) => at(d, 0)));
    expect(week.every((d) => d.minutes === 0)).toBe(true);
  });

  it('joins attempts two minutes apart or less into one stretch', () => {
    // 10:00 to 10:01, then 10:03 to 10:04: the two minutes between count as play.
    expect(minutes([play(at(10, 10, 1), MIN), play(at(10, 10, 4), MIN)], 1)).toEqual([4]);
    // One second more and it is a break.
    expect(minutes([play(at(10, 10, 1), MIN), play(at(10, 10, 4, 1), MIN)], 1)).toEqual([2]);
  });

  it('counts one attempt as five minutes at most', () => {
    expect(minutes([play(at(10, 12), 3 * 60 * MIN)], 1)).toEqual([5]);
  });

  it('does not count overlapping attempts twice, whatever order they arrive in', () => {
    const a = play(at(10, 10, 4), 4 * MIN);
    const b = play(at(10, 10, 3), 1 * MIN);
    expect(minutes([a, b], 1)).toEqual([4]);
    expect(minutes([b, a], 1)).toEqual([4]);
  });

  it('shows at least one minute on a day with any play', () => {
    expect(minutes([play(at(9, 9), 12 * SEC)], 2)).toEqual([1, 0]);
  });

  it('splits play that runs past midnight between the two days', () => {
    // 23:58 to 00:03.
    expect(minutes([play(at(10, 0, 3), 5 * MIN)], 2)).toEqual([2, 3]);
  });

  it('leaves out play from before the first day shown', () => {
    expect(minutes([play(at(3, 23, 30), 5 * MIN), play(at(4, 0, 10), 5 * MIN)])).toEqual([5, 0, 0, 0, 0, 0, 0]);
  });
});
