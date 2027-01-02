import { describe, expect, it } from 'vitest';
import { CATALOG, PATHS, gameById, type GameEntry, type PathId } from '../src/core/catalog';
import { dayOf, gameGate, mergeKept, toUnwrap, type Facts, type Gate, type Kept } from '../src/core/newGames';
import type { StarMap } from '../src/core/stars';

const AGES = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const MON = '2027-01-04';
const TUE = '2027-01-05';

/** This many stars on a game, three to a level, from its first level on. */
const starsOn = (game: GameEntry, count: number): StarMap =>
  Object.fromEntries(game.levels.flatMap((l, i) => (count > 3 * i ? [[l.key, Math.min(3, count - 3 * i)]] : [])));
/** Just enough on a game. */
const enough = (id: string, games = CATALOG): StarMap => {
  const game = games.find((g) => g.id === id)!;
  return starsOn(game, game.levels.length * 2);
};

const gate = (age: number, stars: StarMap = {}, more: Partial<Facts> = {}): Gate =>
  gameGate({ games: CATALOG, age, stars, practised: {}, kept: {}, today: MON, ...more });
const open = (g: Gate, games = CATALOG) => games.filter((x) => g.open.has(x.id)).map((x) => x.id);

describe('children who have stars from before', () => {
  // Every mix of none, one star, just enough and all, on each of the four games.
  const amounts = (g: GameEntry) => [0, 1, g.levels.length * 2, g.levels.length * 3];
  const mixes = CATALOG.reduce<StarMap[]>(
    (all, g) => all.flatMap((m) => amounts(g).map((n) => ({ ...m, ...starsOn(g, n) }))),
    [{}],
  );
  const has = (id: string, stars: StarMap) => Object.keys(stars).some((k) => k.startsWith(`${id}:`));

  it('never wraps a game with a star in it, at any age', () => {
    expect(mixes).toHaveLength(256);
    for (const age of AGES) {
      for (const stars of mixes) {
        const g = gate(age, stars);
        for (const { id } of CATALOG.filter((x) => has(x.id, stars))) expect(g.open.has(id), `${id} at ${age}`).toBe(true);
        // And there is always something to play.
        expect(g.open.size).toBeGreaterThan(0);
      }
    }
  });

  it('keeps them open through every change of age, up and down', () => {
    for (const stars of mixes) {
      let kept: Kept = {};
      for (const age of [...AGES, ...[...AGES].reverse()]) {
        const g = gate(age, stars, { kept });
        for (const { id } of CATALOG.filter((x) => has(x.id, stars))) expect(g.open.has(id), `${id} at ${age}`).toBe(true);
        kept = g.kept;
      }
    }
  });

  it('opens them on a new device as the stars arrive by sync', () => {
    for (const age of AGES) {
      for (const stars of mixes) {
        // The hub was drawn once before the sync answered.
        const before = gate(age);
        const after = gate(age, stars, { kept: before.kept });
        for (const { id } of CATALOG.filter((x) => has(x.id, stars))) expect(after.open.has(id), `${id} at ${age}`).toBe(true);
        for (const id of before.open) expect(after.open.has(id), `${id} at ${age} locked again`).toBe(true);
      }
    }
  });

  it('keeps a game that was practised but never starred, such as a lander that only crashed', () => {
    expect(gate(5, starsOn(gameById('make10'), 3)).open.has('lander')).toBe(false);
    const g = gate(5, starsOn(gameById('make10'), 3), { practised: { lander: MON } });
    expect(g.open.has('lander')).toBe(true);
  });

  it('counts a star on a level that only a newer version has', () => {
    expect(gate(5, { 'lander:99': 1 }).open.has('lander')).toBe(true);
  });
});

describe('the rule', () => {
  it('opens one game of their own age to a new child, and every easier one', () => {
    const table = Object.fromEntries(AGES.map((age) => [age, open(gate(age))]));
    expect(table).toMatchObject({
      4: ['make10'],
      6: ['make10'],
      7: ['make10'],
      8: ['make10', 'push-roll'],
      // From 9 the Art game comes before the Physics ones.
      9: ['make10', 'pixel-plotter'],
      10: ['make10', 'pixel-plotter'],
      11: ['make10', 'pixel-plotter', 'push-roll'],
      13: ['make10', 'pixel-plotter', 'push-roll', 'lander'],
      14: ['make10', 'pixel-plotter', 'push-roll', 'lander'],
    });
  });

  it('names the next game by age only, and never promises one for older children', () => {
    expect(gate(5)).toMatchObject({ next: null, tomorrow: false });
    expect(gate(7)).toMatchObject({ next: 'push-roll', tomorrow: false });
    expect(gate(8)).toMatchObject({ next: null });
    expect(gate(9)).toMatchObject({ next: 'push-roll', tomorrow: false });
    expect(gate(11)).toMatchObject({ next: 'lander', tomorrow: false });
    // Even with everything for their age done.
    expect(gate(5, enough('make10'))).toMatchObject({ next: null, tomorrow: false });
  });

  it('wraps the next one until the day after two thirds', () => {
    const short = starsOn(gameById('make10'), 17);
    expect(gate(7, short)).toMatchObject({ next: 'push-roll', tomorrow: false });
    const today = gate(7, enough('make10'), { practised: { make10: MON } });
    expect(today).toMatchObject({ next: 'push-roll', tomorrow: true, after: ['make10'] });
    expect(today.open.has('push-roll')).toBe(false);
    const morning = gate(7, enough('make10'), { practised: { make10: MON }, kept: today.kept, today: TUE });
    expect(morning.open.has('push-roll')).toBe(true);
    expect(morning).toMatchObject({ next: null, tomorrow: false });
    expect(toUnwrap(morning)).toEqual(['push-roll']);
  });

  it('turns over at midnight on the device', () => {
    expect(dayOf(new Date(2027, 0, 4, 23, 59, 59).getTime())).toBe(MON);
    expect(dayOf(new Date(2027, 0, 5, 0, 0, 0).getTime())).toBe(TUE);
  });

  it('stays open once open: replaying the finished game, a clock set back, a later day', () => {
    let g = gate(7, enough('make10'), { practised: { make10: MON } });
    g = gate(7, enough('make10'), { practised: { make10: MON }, kept: g.kept, today: TUE });
    for (const today of [TUE, MON, '2026-12-01']) {
      expect(gate(7, enough('make10'), { practised: { make10: today }, kept: g.kept, today }).open.has('push-roll')).toBe(true);
    }
  });

  it('does not count a clock that was once ahead against the child', () => {
    const ahead = gate(7, enough('make10'), { today: '2030-06-01' });
    const right = gate(7, enough('make10'), { practised: { make10: '2030-06-01' }, kept: ahead.kept });
    expect(right).toMatchObject({ tomorrow: true });
    expect(gate(7, enough('make10'), { kept: right.kept, today: TUE }).open.has('push-roll')).toBe(true);
  });

  it('stays wrapped when the clock is set back before it opened', () => {
    const first = gate(7, enough('make10'), { today: TUE });
    expect(gate(7, enough('make10'), { kept: first.kept, today: MON }).open.has('push-roll')).toBe(false);
  });

  it('takes the last day practised for a child who finished on another device', () => {
    // Finished yesterday elsewhere, and seen here only now.
    expect(gate(7, enough('make10'), { practised: { make10: MON }, today: TUE }).open.has('push-roll')).toBe(true);
    // Finished today elsewhere: tomorrow.
    expect(gate(7, enough('make10'), { practised: { make10: TUE }, today: TUE })).toMatchObject({ tomorrow: true });
  });

  it('opens by a parent, with the games before it, and keeps the first game open', () => {
    const g = gate(5, {}, { kept: { open: ['lander'] } });
    expect(open(g)).toEqual(['make10', 'push-roll', 'lander']);
    // A child of 7 whose parent opened the other path keeps Make 10, played or not.
    const before = gate(7);
    const after = gate(7, starsOn(gameById('push-roll'), 3), { kept: { ...before.kept, open: [...before.kept.open!, 'push-roll'] } });
    expect(after.open.has('make10')).toBe(true);
  });

  it('opens every game before an open one on the same path', () => {
    expect(open(gate(5, starsOn(gameById('lander'), 1)))).toContain('push-roll');
  });

  it('opens an easier game at once when a child grows out of it', () => {
    const at7 = gate(7, starsOn(gameById('make10'), 3));
    const at8 = gate(8, starsOn(gameById('make10'), 3), { kept: at7.kept });
    expect(at8.open.has('push-roll')).toBe(true);
    expect(toUnwrap(at8)).toEqual(['push-roll']);
  });
});

/** Several games on each path, as the catalogue will have. */
const made = (id: string, path: PathId, order: number, minAge: number, maxAge: number): GameEntry => ({
  id,
  scene: 'Make10',
  title: id,
  path,
  order,
  minAge,
  maxAge,
  unlockStars: 1,
  levels: [1, 2, 3].map((n) => ({ key: `${id}:${n}`, name: 'x' })),
});
const MANY = [
  made('make', 'numbers', 10, 4, 7),
  made('hop', 'numbers', 20, 5, 8),
  made('pattern', 'numbers', 30, 5, 8),
  made('float', 'physics', 10, 4, 7),
  made('push', 'physics', 20, 7, 10),
];

describe('a longer catalogue', () => {
  const at = (age: number, stars: StarMap, kept: Kept, today: string) =>
    gameGate({ games: MANY, age, stars, practised: {}, kept, today });

  it('brings one game a day, Numbers first, then Physics', () => {
    let kept: Kept = {};
    let stars: StarMap = {};
    const opened: string[] = [];
    for (let day = 1; day <= 5; day++) {
      const today = `2027-02-0${day}`;
      const morning = at(7, stars, kept, today);
      const fresh = open(morning, MANY).filter((id) => !opened.includes(id));
      expect(fresh).toHaveLength(1);
      opened.push(...fresh);
      // Play the new one to two thirds, the same day. Nothing more opens before tomorrow.
      stars = { ...stars, ...enough(fresh[0], MANY) };
      const evening = at(7, stars, morning.kept, today);
      expect(open(evening, MANY)).toEqual(open(morning, MANY));
      expect(evening.tomorrow).toBe(day < 5);
      kept = evening.kept;
    }
    expect(opened).toEqual(['make', 'hop', 'pattern', 'float', 'push']);
  });

  it('waits for the game that unwrapped last, even when a later one in the order is done', () => {
    // From before: stars on the last game of all. The first wrapped one comes the next day.
    const stars = { ...enough('push', MANY), ...enough('make', MANY) };
    const first = at(7, stars, {}, MON);
    expect(first.tomorrow).toBe(true);
    const morning = at(7, stars, first.kept, TUE);
    expect(open(morning, MANY)).toEqual(['make', 'hop', 'float', 'push']);
    // 'push' has long been done, but 'hop' is new and untouched.
    const later = at(7, stars, morning.kept, '2027-01-09');
    expect(later.open.has('pattern')).toBe(false);
    expect(later.tomorrow).toBe(false);
  });

  it('only waits for the last open game of the age', () => {
    const g = at(7, { ...enough('make', MANY), 'hop:1': 1 }, {}, MON);
    expect(g).toMatchObject({ next: 'pattern', tomorrow: false, after: ['hop'] });
  });

  it('leaves no child without a game of their age', () => {
    expect(open(at(9, {}, {}, MON), MANY)).toEqual(['make', 'hop', 'pattern', 'float', 'push']);
    expect(open(at(6, {}, {}, MON), MANY)).toEqual(['make']);
  });

  it('waits for the last open game too, when the one that unwrapped last is done', () => {
    const stars = { ...enough('make', MANY), ...enough('hop', MANY), 'float:1': 1 };
    const g = at(7, stars, { latest: 'hop', reached: { make: MON, hop: MON } }, TUE);
    expect(g.after).toEqual(['float', 'hop']);
    expect(g.open.has('pattern')).toBe(false);
    expect(g.tomorrow).toBe(false);
  });

  it('opens the first game of a new child whose parent has opened another', () => {
    expect(open(at(7, {}, { open: ['push'] }, MON), MANY)).toContain('make');
  });

  it('keeps the promise of tomorrow through an "Open now" on a later game', () => {
    const today = at(7, enough('make', MANY), {}, MON);
    expect(today).toMatchObject({ next: 'hop', tomorrow: true });
    const parent = { ...today.kept, open: [...today.kept.open!, 'float'] };
    // The same day the promise still stands, for the same game.
    expect(at(7, enough('make', MANY), parent, MON)).toMatchObject({ next: 'hop', tomorrow: true });
    const morning = at(7, enough('make', MANY), parent, TUE);
    expect(morning.open.has('hop')).toBe(true);
    expect(toUnwrap(morning)).toContain('hop');
    expect(morning.open.has('pattern')).toBe(false);
  });

  it('drops a promise that a lowered age no longer fits', () => {
    const today = gate(9, enough('push-roll'));
    expect(today).toMatchObject({ next: 'pixel-plotter', tomorrow: true });
    const corrected = gate(6, enough('push-roll'), { kept: today.kept });
    expect(corrected).toMatchObject({ next: null, tomorrow: false });
    expect(gate(6, enough('push-roll'), { kept: corrected.kept, today: TUE }).open.has('pixel-plotter')).toBe(false);
  });

  it('keeps the promise of another day however late the child comes back', () => {
    const today = at(7, enough('make', MANY), {}, MON);
    const parent = { ...today.kept, open: [...today.kept.open!, 'push'] };
    expect(at(7, enough('make', MANY), parent, '2027-03-01').open.has('hop')).toBe(true);
  });
});

/** The catalogue with the three games that are coming. */
const coming = (id: string, path: PathId, order: number): GameEntry => ({
  ...made(id, path, order, 4, 7),
  levels: [1, 2, 3, 4, 5, 6].map((n) => ({ key: `${id}:${n}`, name: 'x' })),
});
const pathAt = (g: GameEntry) => PATHS.findIndex((p) => p.id === g.path);
const COMING = [
  ...CATALOG,
  coming('moon-hopper', 'numbers', 20),
  coming('pattern-path', 'numbers', 30),
  coming('mirror-blocks', 'art', 10),
].sort((a, b) => pathAt(a) - pathAt(b) || a.order - b.order);

describe('the three coming games, for a family that has had this version a week', () => {
  const NEW = ['moon-hopper', 'pattern-path', 'mirror-blocks'];
  const at = (games: GameEntry[], stars: StarMap, kept: Kept, today: string) =>
    gameGate({ games, age: 5, stars, practised: {}, kept, today });
  /** A week of the hub being drawn, before the new games arrive. */
  const week = (stars: StarMap) => {
    let g = at(CATALOG, stars, {}, '2027-03-01');
    for (let day = 2; day <= 7; day++) g = at(CATALOG, stars, g.kept, `2027-03-0${day}`);
    return g.kept;
  };
  const some = starsOn(gameById('make10'), 3);

  it('unwraps Moon Hopper when it arrives for a child who has finished Make 10', () => {
    const g = at(COMING, enough('make10'), week(enough('make10')), '2027-03-08');
    expect(NEW.filter((id) => g.open.has(id))).toEqual(['moon-hopper']);
    expect(toUnwrap(g)).toEqual(['moon-hopper']);
  });

  it('wraps all three for a child who has not', () => {
    const g = at(COMING, some, week(some), '2027-03-08');
    expect(NEW.filter((id) => g.open.has(id))).toEqual([]);
    expect(g).toMatchObject({ next: 'moon-hopper', tomorrow: false });
  });

  it('keeps each promise with "Open now" in between, one game a day', () => {
    const arrives = at(COMING, some, week(some), '2027-03-08');
    let stars = enough('make10');
    const evening = at(COMING, stars, arrives.kept, '2027-03-08');
    expect(evening).toMatchObject({ next: 'moon-hopper', tomorrow: true });
    // A parent opens Mirror Blocks at once.
    const parent = { ...evening.kept, open: [...evening.kept.open!, 'mirror-blocks'] };
    const morning = at(COMING, stars, parent, '2027-03-09');
    expect(NEW.filter((id) => morning.open.has(id))).toEqual(['moon-hopper', 'mirror-blocks']);
    expect(toUnwrap(morning)).toEqual(['moon-hopper', 'mirror-blocks']);
    // Then Pattern Path waits for the games before it in the usual way.
    const seen = { ...morning.kept, wrapped: morning.kept.wrapped!.filter((id) => !toUnwrap(morning).includes(id)) };
    stars = { ...stars, ...enough('moon-hopper', COMING), ...enough('mirror-blocks', COMING) };
    const done = at(COMING, stars, seen, '2027-03-09');
    expect(done).toMatchObject({ next: 'pattern-path', tomorrow: true });
    expect(toUnwrap(at(COMING, stars, done.kept, '2027-03-10'))).toEqual(['pattern-path']);
  });
});

describe('two players who are one child', () => {
  const hop = { game: 'hop', day: MON };
  const float = { game: 'float', day: TUE };

  it('keeps the older of two promises, whichever player made it', () => {
    expect(mergeKept({ promised: hop }, { promised: float }).promised).toEqual(hop);
    expect(mergeKept({ promised: float }, { promised: hop }).promised).toEqual(hop);
    expect(mergeKept({}, { promised: float }).promised).toEqual(float);
  });

  it('drops a promise of a game the other player has open', () => {
    expect(mergeKept({ promised: hop }, { open: ['hop'] }).promised).toBeUndefined();
    expect(mergeKept({ promised: hop }, { open: ['hop'], promised: float }).promised).toEqual(float);
  });

  it('keeps everything open, the earlier day, and does not unwrap what was seen', () => {
    const a: Kept = { reached: { make10: TUE }, open: ['make10'], wrapped: ['push-roll', 'lander'] };
    const b: Kept = { reached: { make10: MON }, open: ['make10', 'push-roll'], wrapped: ['lander'], latest: 'push-roll' };
    expect(mergeKept(a, b)).toEqual({
      reached: { make10: MON },
      open: ['make10', 'push-roll'],
      wrapped: ['lander'],
      latest: 'push-roll',
    });
  });
});
