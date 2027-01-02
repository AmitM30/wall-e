import { describe, expect, it } from 'vitest';
import { CATALOG, PATHS, gamesOn, hasEnoughStars, nextGame, nextLevel, type GameEntry } from '../src/core/catalog';
import { FIRST_X, TILE_W, maxSlide, nearestStop, nextStop, restingStop, rowBoxes, slideStops, slideTo, tileX } from '../src/core/hubRows';
import { IDEAS, NOT_AN_IDEA, ideaPaths, ideaState, type Idea } from '../src/core/ideas';
import { ideasHtml } from '../src/core/ideasHtml';
import { gameGate, type Kept } from '../src/core/newGames';
import type { StarMap } from '../src/core/stars';

const physics = gamesOn('physics');
const next = (stars: StarMap, age: number, games: GameEntry[] = physics, isOpen?: (g: GameEntry) => boolean) => {
  const i = nextGame(games, stars, age, isOpen);
  return i === null ? null : games[i].id;
};
/** This many stars on a game, three to a level, from its first level on. */
const stars = (game: string, count: number): StarMap =>
  Object.fromEntries(
    CATALOG.find((g) => g.id === game)!.levels.flatMap((l, i) => (count > 3 * i ? [[l.key, Math.min(3, count - 3 * i)]] : [])),
  );

describe('learning paths', () => {
  it('has every game on a path, each with its own place on it', () => {
    for (const path of PATHS) {
      const orders = gamesOn(path.id).map((g) => g.order);
      expect(orders).toEqual([...new Set(orders)].sort((a, b) => a - b));
    }
    expect(PATHS.flatMap((p) => gamesOn(p.id))).toEqual(CATALOG);
    expect(physics.map((g) => g.id)).toEqual(['push-roll', 'lander']);
  });

  it('starts a child with no stars on a path at the game that fits their age best', () => {
    expect(next({}, 5)).toBe('push-roll');
    expect(next({}, 8)).toBe('push-roll');
    // Both fit at 10: the earlier one.
    expect(next({}, 10)).toBe('push-roll');
    expect(next({}, 11)).toBe('lander');
    expect(next({}, 11, gamesOn('numbers'))).toBe('make10');
    // Stars on another path say nothing about this one.
    expect(next(stars('make10', 5), 11)).toBe('lander');
  });

  it('then marks the first game without two thirds of its stars, whatever the age', () => {
    // Push and Roll has 15 stars to get: 10 are enough.
    expect(next(stars('push-roll', 8), 11)).toBe('push-roll');
    expect(next(stars('push-roll', 9), 8)).toBe('push-roll');
    expect(hasEnoughStars(physics[0], stars('push-roll', 10))).toBe(true);
    expect(next(stars('push-roll', 10), 8)).toBe('lander');
    // Stars only on the second game, at an age that starts at the first: the first is still to do.
    expect(next(stars('lander', 27), 8)).toBe('push-roll');
    expect(next(stars('lander', 1), 8)).toBe('push-roll');
  });

  it('does not send an older child back to the games before the one they started at', () => {
    expect(next(stars('lander', 1), 11)).toBe('lander');
    expect(next(stars('lander', 17), 11)).toBe('lander');
    // The start has enough: the games before it are still left alone.
    expect(next(stars('lander', 18), 11)).toBeNull();
    expect(next(stars('lander', 27), 11)).toBeNull();
  });

  it('goes by the order of the path once a child has played a game before the start', () => {
    expect(next({ ...stars('lander', 1), ...stars('push-roll', 1) }, 11)).toBe('push-roll');
    expect(next({ ...stars('lander', 18), ...stars('push-roll', 1) }, 11)).toBe('push-roll');
    expect(next({ ...stars('lander', 1), ...stars('push-roll', 10) }, 11)).toBe('lander');
  });

  it('moves the start on a birthday, unless the child has played what comes before', () => {
    // Both games fit at 10, so the first is the start. At 11 only the lander fits.
    expect(next(stars('lander', 1), 10)).toBe('push-roll');
    expect(next(stars('lander', 1), 11)).toBe('lander');
    expect(next(stars('push-roll', 1), 10)).toBe('push-roll');
    expect(next(stars('push-roll', 1), 11)).toBe('push-roll');
  });

  it('has nothing to skip on a path that starts at its first game', () => {
    for (const age of [5, 7, 11, 13]) {
      expect(next({}, age, gamesOn('numbers'))).toBe('make10');
      expect(next(stars('make10', 5), age, gamesOn('numbers'))).toBe('make10');
    }
    // A path with no open game has nothing to point at.
    expect(next({}, 8, [])).toBeNull();
  });

  it('marks nothing once every game has enough', () => {
    expect(next({ ...stars('push-roll', 10), ...stars('lander', 18) }, 8)).toBeNull();
    expect(next({ ...stars('push-roll', 10), ...stars('lander', 17) }, 8)).toBe('lander');
  });
});

describe('what the hub marks, among the games that are open', () => {
  /** As the hub does it: the gate says which games are open, and only one of those is marked. */
  const hub = (age: number, got: StarMap, kept: Kept = {}, games: GameEntry[] = CATALOG) => {
    const gate = gameGate({ games, age, stars: got, practised: {}, kept, today: '2027-01-02' });
    const isOpen = (g: GameEntry) => gate.open.has(g.id);
    const row = games.filter((g) => g.path === 'physics');
    return { open: row.filter(isOpen).map((g) => g.id), marked: next(got, age, row, isOpen), kept: gate.kept };
  };

  it('points at no easier game while the one that fits the age is still wrapped', () => {
    // A game for 9 to 12 that comes before the lander in the catalogue: a new child of 11 has it open, and the lander wrapped.
    const plot: GameEntry = { ...physics[1], id: 'plot', path: 'art', order: 40, minAge: 9, maxAge: 12, levels: [{ key: 'plot:1', name: 'Plot' }] };
    const games = [...gamesOn('numbers'), plot, ...physics];
    const first = hub(11, {}, {}, games);
    expect(first).toMatchObject({ open: ['push-roll'], marked: null });
    // Once it is open it is marked, and one star in the easier game would bring the mark there.
    expect(hub(11, { 'plot:1': 3, 'lander:1': 1 }, first.kept, games)).toMatchObject({ open: ['push-roll', 'lander'], marked: 'lander' });
    expect(hub(11, { 'push-roll:1': 1 }, first.kept, games)).toMatchObject({ marked: 'push-roll' });
  });

  it('stays on the lander for a child of 11 after a first landing', () => {
    const first = hub(11, {});
    expect(first).toMatchObject({ open: ['push-roll', 'lander'], marked: 'lander' });
    expect(hub(11, stars('lander', 1), first.kept)).toMatchObject({ marked: 'lander' });
  });

  it('marks Push and Roll for a child of 8, whose lander is wrapped', () => {
    expect(hub(8, {})).toMatchObject({ open: ['push-roll'], marked: 'push-roll' });
    expect(hub(8, stars('push-roll', 10))).toMatchObject({ open: ['push-roll'], marked: null });
  });

  it('moves to the lander on a birthday only for a child who has not played what comes before', () => {
    const ten = hub(10, {});
    expect(ten).toMatchObject({ open: ['push-roll'], marked: 'push-roll' });
    expect(hub(11, {}, ten.kept)).toMatchObject({ open: ['push-roll', 'lander'], marked: 'lander' });
    expect(hub(11, stars('push-roll', 3), ten.kept)).toMatchObject({ marked: 'push-roll' });
  });
});

describe('the next level inside a game', () => {
  it('is marked in every game the hub can mark, whatever its stars', () => {
    for (const game of CATALOG) {
      const silent: StarMap[] = [];
      // Every mix of no, one, two and three stars on its levels.
      for (let mix = 0; mix < 4 ** game.levels.length; mix++) {
        const got = Object.fromEntries(game.levels.map((l, i) => [l.key, Math.floor(mix / 4 ** i) % 4]));
        if (!hasEnoughStars(game, got) && nextLevel(game, got) === null) silent.push(got);
      }
      expect(silent.slice(0, 3), game.id).toEqual([]);
    }
    // Over half a million mixes: a busy machine needs more than the usual five seconds.
  }, 30_000);

  it('is the first with fewer than 2 stars when every level is open and the game is still short', () => {
    const [roll] = physics;
    const ones = Object.fromEntries(roll.levels.map((l) => [l.key, 1]));
    expect(nextLevel(roll, ones)).toBe(0);
    expect(nextLevel(roll, { ...ones, 'push-roll:1': 2 })).toBe(1);
    // With two thirds, one star everywhere else is nothing to point at.
    const enough = { ...stars('push-roll', 12), 'push-roll:5': 1 };
    expect(nextLevel(roll, enough)).toBeNull();
  });

  it('can still be marked in a game the hub has moved on from', () => {
    // 12 of 15 stars is enough, and the last level has not been tried.
    const got = stars('push-roll', 12);
    expect(hasEnoughStars(physics[0], got)).toBe(true);
    expect(nextLevel(physics[0], got)).toBe(4);
  });
});

describe('ideas', () => {
  const known = CATALOG.flatMap((g) => g.levels.map((l) => l.key));
  const named = (name: string): Idea => IDEAS.find((i) => i.name === name)!;

  it('puts every level in one idea, or leaves it out on purpose', () => {
    // A new level goes into an idea in core/ideas.ts, or into NOT_AN_IDEA.
    const used = [...IDEAS.flatMap((i) => i.levels), ...NOT_AN_IDEA];
    expect([...used].sort()).toEqual([...known].sort());
  });

  it('keeps each idea on the path of its games, in teaching order', () => {
    for (const idea of IDEAS) {
      for (const key of idea.levels) expect(CATALOG.find((g) => g.id === key.split(':')[0])?.path, key).toBe(idea.path);
    }
    expect(ideaPaths().map((p) => p.name)).toEqual(['Numbers', 'Physics']);
    expect(ideaPaths().flatMap((p) => p.ideas.map((i) => i.name))).toEqual([
      'Making 5',
      'Making 6 to 9',
      'Making 10',
      'Take away',
      'Making 20',
      'Push',
      'Friction',
      'Heavy and light',
      'Slope and speed',
      'Gravity',
      'Force',
      'Newtons',
      'Net force and mass',
    ]);
  });

  it('is learned with two stars on its last level, and practised before that', () => {
    const six = named('Making 6 to 9');
    expect(ideaState(six, {})).toBe('not met');
    expect(ideaState(six, { 'make10:6': 3 })).toBe('practising');
    expect(ideaState(six, { 'make10:7': 1 })).toBe('practising');
    expect(ideaState(six, { 'make10:7': 2 })).toBe('learned');
    expect(ideaState(named('Making 10'), { 'make10:2': 3, 'make10:3': 3, 'make10:4': 3 })).toBe('practising');
    expect(ideaState(named('Push'), { 'push-roll:2': 3 })).toBe('not met');
  });

  it('says in one line that a child has met none yet', () => {
    for (const got of [{}, { 'lander:1': 3 }] as StarMap[]) {
      expect(ideasHtml(got)).toBe('<h3>Ideas, in order</h3><p>No ideas met yet.</p>');
    }
    expect(ideasHtml({ 'make10:1': 1 })).toContain('<em>not met</em>');
  });

  it('writes each state in words', () => {
    const html = ideasHtml({ 'make10:1': 2, 'push-roll:1': 1 });
    expect(html).toContain('<li class="learned"><i aria-hidden="true"></i><span>Making 5</span><em>learned</em></li>');
    expect(html).toContain('<span>Push</span><em>practising</em>');
    expect(html).toContain('<span>Friction</span><em>not met</em>');
    expect(html).not.toContain('Art');
  });
});

describe('the rows on the hub', () => {
  it('fit between the badge and the buildings, high enough to tap', () => {
    for (const count of [1, 2, 3]) {
      const { tops, h } = rowBoxes(count);
      expect(tops).toHaveLength(count);
      expect(h).toBeGreaterThanOrEqual(84);
      // The pill on a tile stands 11 above it, and the badge ends at 108.
      expect(tops[0] - 11).toBeGreaterThan(108);
      expect(tops[count - 1] + h).toBeLessThanOrEqual(435);
      // A tile's "Next for you" glow ends 14 below it. The place's name begins at 465.
      expect(465 - (tops[count - 1] + h + 14)).toBeGreaterThanOrEqual(16);
      tops.slice(1).forEach((top, i) => expect(top - 11).toBeGreaterThan(tops[i] + h));
    }
    expect(rowBoxes(2).h).toBeGreaterThan(rowBoxes(3).h);
  });

  it('slide only when there are more games than fit', () => {
    for (const count of [1, 2, 3]) expect(maxSlide(count)).toBe(0);
    expect(tileX(2) + TILE_W / 2).toBeLessThanOrEqual(1008);
    expect(maxSlide(4)).toBeGreaterThan(0);
    // The fourth shows at the screen's edge, so that nobody takes three for all there are.
    expect(tileX(3) - TILE_W / 2).toBeLessThan(1024 - 30);
  });

  it('brings every game fully into view, one arrow tap at a time', () => {
    for (let count = 1; count <= 8; count++) {
      const seen = new Set<number>();
      let x = 0;
      for (const _ of slideStops(count)) {
        for (let i = 0; i < count; i++) {
          if (tileX(i) - TILE_W / 2 - x >= FIRST_X && tileX(i) + TILE_W / 2 - x <= 1008) seen.add(i);
        }
        x = nextStop(count, x, 1);
      }
      expect(seen.size, `${count} games`).toBe(count);
      expect(x).toBe(maxSlide(count));
      expect(nextStop(count, 0, -1)).toBe(0);
    }
  });

  it('moves one tile for a short flick, and settles back from less', () => {
    const [first, second, third, last] = slideStops(6);
    expect(restingStop(6, 40, 40)).toBe(second);
    expect(restingStop(6, second - 60, -60)).toBe(first);
    expect(restingStop(6, second + 40, 40)).toBe(third);
    expect(restingStop(6, 39, 39)).toBe(first);
    // A longer drag goes on to the stop ahead of the finger, and stays on one it has reached.
    expect(restingStop(6, 300, 300)).toBe(third);
    expect(restingStop(6, second, second)).toBe(second);
    // Nothing goes past either end.
    expect(restingStop(6, 0, -100)).toBe(0);
    expect(restingStop(6, maxSlide(6), 100)).toBe(maxSlide(6));
    expect(last).toBe(maxSlide(6));
    expect(restingStop(6, last - 50, -50)).toBe(third);
  });

  it('starts with the next game in view', () => {
    for (let count = 4; count <= 8; count++) {
      for (let i = 0; i < count; i++) {
        const x = slideTo(count, i);
        expect(slideStops(count)).toContain(x);
        expect(tileX(i) - TILE_W / 2 - x).toBeGreaterThanOrEqual(FIRST_X);
        expect(tileX(i) + TILE_W / 2 - x).toBeLessThanOrEqual(1008);
      }
    }
    expect(slideTo(6, null)).toBe(0);
    expect(nearestStop(6, 300)).toBe(slideStops(6)[1]);
  });
});
