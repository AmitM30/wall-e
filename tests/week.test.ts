import { describe, expect, it } from 'vitest';
import { minutesPerDay } from '../src/core/minutes';
import { gameWeek, type PlayedAttempt } from '../src/core/week';
import { weekHtml } from '../src/core/weekHtml';

const SEC = 1000;
const MIN = 60 * SEC;
/** Local time, the way a viewer's own calendar sees it. */
const at = (day: number, hour: number, minute = 0, second = 0) =>
  new Date(2027, 0, day, hour, minute, second).getTime();
const NOW = at(10, 18);

const make10 = (ts: number, responseMs = MIN, itemKey = 'make10:have7'): PlayedAttempt => ({
  ts,
  responseMs,
  gameId: 'make10',
  itemKey,
});
const lander = (ts: number, responseMs = MIN, mission = 1): PlayedAttempt => ({
  ts,
  responseMs,
  gameId: 'lander',
  itemKey: `lander:m${mission}`,
});

describe('this week, by game', () => {
  it('names every game as not played when there is no play', () => {
    expect(gameWeek([], NOW)).toEqual({ rows: [], notPlayed: ['Make 10', 'Mirror Blocks', 'Push and Roll', 'Lunar Lander'] });
  });

  it('gives each game played its days and minutes, in the order of the catalogue', () => {
    const week = gameWeek([lander(at(9, 9), 3 * MIN), make10(at(8, 9), 2 * MIN), make10(at(10, 9), MIN)], NOW)!;
    expect(week.rows.map((r) => [r.title, r.days, r.minutes])).toEqual([
      ['Make 10', 2, 3],
      ['Lunar Lander', 1, 3],
    ]);
    expect(week.notPlayed).toEqual(['Mirror Blocks', 'Push and Roll']);
  });

  it('counts the levels of Mirror Blocks tried, not its pictures', () => {
    const mirror = (itemKey: string) => ({ ...make10(at(10, 9)), gameId: 'mirror-blocks', itemKey });
    const keys = ['mirror-blocks:1:owl', 'mirror-blocks:1:cat', 'mirror-blocks:2:cat'];
    expect(gameWeek(keys.map(mirror), NOW)!.rows.map((r) => r.tried)).toEqual(['2 levels']);
  });

  it('counts the last seven days, today included, and nothing older', () => {
    const week = gameWeek([lander(at(3, 23, 50)), make10(at(4, 0, 30)), make10(at(10, 9))], NOW)!;
    expect(week.rows.map((r) => [r.title, r.days, r.minutes])).toEqual([['Make 10', 2, 2]]);
    expect(week.notPlayed).toEqual(['Mirror Blocks', 'Push and Roll', 'Lunar Lander']);
  });

  it('gives a pause between two games to the one that follows', () => {
    // 10:00 to 10:01 Make 10, then 10:02 to 10:03 Lunar Lander.
    const week = gameWeek([make10(at(10, 10, 1)), lander(at(10, 10, 3))], NOW)!;
    expect(week.rows.map((r) => r.minutes)).toEqual([1, 2]);
  });

  it('adds up to the minutes of each day, whatever the rounding', () => {
    // Twenty seconds each: the day shows 1 minute, and only one game can have it.
    const attempts = [make10(at(10, 10, 0, 20), 20 * SEC), lander(at(10, 10, 0, 40), 20 * SEC)];
    for (let n = 0; n < 40; n++) {
      const ts = at(4 + (n % 7), 9 + (n % 5), (n * 7) % 60, (n * 13) % 60);
      attempts.push(n % 3 ? make10(ts, (n % 11) * 17 * SEC) : lander(ts, (n % 13) * 29 * SEC));
    }
    for (const list of [attempts.slice(0, 2), attempts]) {
      const days = minutesPerDay(list, NOW).reduce((sum, d) => sum + d.minutes, 0);
      expect(gameWeek(list, NOW)!.rows.reduce((sum, r) => sum + r.minutes, 0)).toBe(days);
    }
    expect(gameWeek(attempts.slice(0, 2), NOW)!.rows.map((r) => [r.days, r.minutes])).toEqual([
      [1, 1],
      [1, 0],
    ]);
  });

  it('counts lander levels, and the different questions of Make 10, whose level is not known', () => {
    const week = gameWeek(
      [
        make10(at(10, 9), SEC, 'make5:have2'),
        make10(at(10, 9, 1), SEC, 'make10:have7'),
        make10(at(10, 9, 2), SEC, 'make10:have7'),
        lander(at(10, 11), SEC, 2),
        lander(at(9, 11), SEC, 2),
      ],
      NOW,
    )!;
    expect(week.rows.map((r) => r.tried)).toEqual(['2 different questions', '1 level']);
  });

  it('counts Push and Roll levels, however many tries each took', () => {
    const roll = (ts: number, level: number): PlayedAttempt => ({ ts, responseMs: SEC, gameId: 'push-roll', itemKey: `push-roll:${level}` });
    const week = gameWeek([roll(at(10, 9), 1), roll(at(10, 9, 1), 1), roll(at(10, 9, 2), 2)], NOW)!;
    expect(week.rows.map((r) => [r.title, r.tried])).toEqual([['Push and Roll', '2 levels']]);
  });

  it('keeps the minutes of a game it has not heard of', () => {
    const week = gameWeek([{ ts: at(10, 9), responseMs: MIN, gameId: 'mirror', itemKey: 'mirror:1' }], NOW)!;
    expect(week.rows).toEqual([{ title: 'Another game', days: 1, minutes: 1, tried: '-' }]);
  });

  it('shows no table when the sync service sends no game', () => {
    const old = [{ ts: at(10, 9), responseMs: MIN }];
    expect(gameWeek(old, NOW)).toBeNull();
    expect(weekHtml(old, NOW)).toBe('');
  });

  it('is written as a table and the line of games not played', () => {
    const html = weekHtml([make10(at(10, 9), SEC)], NOW);
    expect(html).toContain('<td>Make 10</td><td>1</td><td>1</td><td>1 different question</td>');
    expect(html).toContain('Not played this week: Mirror Blocks, Push and Roll, Lunar Lander.');
  });

  it('says on the parent page that it only knows about this device', () => {
    const html = weekHtml([make10(at(10, 9), SEC)], NOW, true);
    expect(html).toContain('This week on this device, by game');
    expect(html).toContain('Not played on this device this week: Mirror Blocks, Push and Roll, Lunar Lander.');
  });

  it('shares the minutes over the week, so a short game each day still shows', () => {
    const attempts = [4, 5, 6, 7, 8, 9, 10].flatMap((day) => [
      make10(at(day, 10, 0, 25), 25 * SEC),
      lander(at(day, 10, 5, 25), 5 * MIN),
      lander(at(day, 10, 10, 25), 5 * MIN),
    ]);
    expect(gameWeek(attempts, NOW)!.rows.map((r) => [r.days, r.minutes])).toEqual([
      [7, 3],
      [7, 67],
    ]);
  });

  it('gives no extra day for the pause before a game that starts after midnight', () => {
    // Make 10 ends at 23:59:30. Lunar Lander runs from 00:01, so the pause before it starts the day before.
    const week = gameWeek([make10(at(8, 23, 59, 30)), lander(at(9, 0, 2))], NOW)!;
    expect(week.rows.map((r) => r.days)).toEqual([1, 1]);
  });

  it('is not upset by a game id that every object has', () => {
    for (const gameId of ['constructor', '__proto__']) {
      const week = gameWeek([{ ts: at(10, 9), responseMs: MIN, gameId, itemKey: 'x' }], NOW)!;
      expect(week.rows).toEqual([{ title: 'Another game', days: 1, minutes: 1, tried: '-' }]);
    }
  });

  it('counts any Make 10 question', () => {
    const week = gameWeek([make10(at(10, 9), SEC, 'make7:have3'), make10(at(10, 9, 1), SEC, 'take9:gone4')], NOW)!;
    expect(week.rows[0].tried).toBe('2 different questions');
  });
});
