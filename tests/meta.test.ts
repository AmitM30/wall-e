import { describe, expect, it } from 'vitest';
import { AVATARS, AVATAR_GRID, PALETTE, avatarAt, avatarSvg } from '../src/core/avatars';
import { CATALOG, ageDistance, fitsAge, gameById, gameStars, gamesFor, isLevelOpen, levelNumber, nextLevel } from '../src/core/catalog';
import { clampAge, cleanTag } from '../src/core/profiles';
import { BUILDINGS, PLACES, RANKS, buildingsOpened, mergeStars, nextBuildingAt, rankFor, totalStars } from '../src/core/stars';
import { TREAT_MAX, cleanTreat, treatState } from '../src/core/treats';
import { MAKE10_LEVELS, TAKE_LEVELS, levelItems, starsForLaunches } from '../src/games/make10/levels';
import { MISSIONS } from '../src/games/lander/missions';
import { autopilot, gentleSpeed, starsForFlight } from '../src/games/lander/physics';

describe('profiles', () => {
  it('cleans a tag down to safe characters and 12 letters', () => {
    expect(cleanTag('  Rocket   Kid!!  ')).toBe('Rocket Kid');
    expect(cleanTag('<b>x</b>')).toBe('bxb');
    expect(cleanTag('abcdefghijklmnopqrstuvwxyz')).toHaveLength(12);
    expect(cleanTag('आरव')).toBe('आरव');
  });

  it('keeps ages inside the supported range', () => {
    expect(clampAge(2)).toBe(4);
    expect(clampAge(40)).toBe(14);
    expect(clampAge(6.4)).toBe(6);
    expect(clampAge(Number.NaN)).toBe(4);
  });
});

describe('characters', () => {
  it('offers at least 15, each with a unique id and name', () => {
    expect(AVATARS.length).toBeGreaterThanOrEqual(15);
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(AVATARS.length);
    expect(new Set(AVATARS.map((a) => a.name)).size).toBe(AVATARS.length);
  });

  it('every character is a full grid drawn only from the palette', () => {
    for (const a of AVATARS) {
      expect(a.rows, a.id).toHaveLength(AVATAR_GRID);
      for (const row of a.rows) {
        expect(row, `${a.id}: "${row}"`).toHaveLength(AVATAR_GRID);
        for (const ch of row) expect(ch === '.' || ch in PALETTE, `${a.id}: "${ch}"`).toBe(true);
      }
      const filled = a.rows.join('').replace(/\./g, '').length;
      expect(filled, `${a.id} has enough pixels to read`).toBeGreaterThan(25);
    }
  });

  it('wraps any stored index onto a real character and renders it as SVG', () => {
    expect(avatarAt(AVATARS.length).id).toBe(AVATARS[0].id);
    expect(avatarAt(-1).id).toBe(AVATARS[AVATARS.length - 1].id);
    const svg = avatarSvg(0, 64);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<rect');
  });
});

describe('stars and rank', () => {
  it('keeps the best result per level and never loses stars', () => {
    let map = mergeStars({}, 'a', 2);
    map = mergeStars(map, 'a', 1);
    expect(map.a).toBe(2);
    map = mergeStars(map, 'a', 3);
    map = mergeStars(map, 'b', 9);
    expect(map).toEqual({ a: 3, b: 3 });
    expect(totalStars(map)).toBe(6);
  });

  it('ranks climb with stars and report progress to the next rank', () => {
    expect(rankFor(0).name).toBe('Cadet');
    expect(rankFor(3).name).toBe('Explorer');
    expect(rankFor(6).name).toBe('Explorer');
    expect(rankFor(7).name).toBe('Pilot');
    expect(rankFor(5).progress).toBeCloseTo(0.5);
    expect(rankFor(5).nextAt).toBe(7);
    const top = rankFor(999);
    expect(top.name).toBe(RANKS[RANKS.length - 1].name);
    expect(top.nextAt).toBeNull();
    expect(top.progress).toBe(1);
  });

  it('rank thresholds strictly increase', () => {
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].stars).toBeGreaterThan(RANKS[i - 1].stars);
  });

  it('opens Moon Base buildings as the family total crosses each threshold', () => {
    expect(buildingsOpened(0, 7)).toEqual([]);
    expect(buildingsOpened(7, 8)).toEqual(['Rocket pad']);
    expect(buildingsOpened(10, 26)).toEqual(['Fuel depot', 'Landing dock']);
    expect(nextBuildingAt(0)).toBe(BUILDINGS[0].stars);
    expect(nextBuildingAt(10_000)).toBeNull();
  });

  it('buildings get steadily harder, and the first takes more than one good level', () => {
    for (let i = 1; i < BUILDINGS.length; i++) expect(BUILDINGS[i].stars).toBeGreaterThan(BUILDINGS[i - 1].stars);
    expect(BUILDINGS[0].stars).toBeGreaterThan(3);
  });

  it('two children can complete the Moon Base with the levels that exist', () => {
    const maxPerChild = CATALOG.reduce((sum, g) => sum + g.levels.length * 3, 0);
    // The later places wait for games still to come.
    expect(PLACES[0].buildings.at(-1)!.stars).toBeLessThanOrEqual(maxPerChild * 2);
  });
});

describe('family treats', () => {
  it('tidies treat text and caps its length', () => {
    expect(cleanTreat('  pizza    night  ')).toBe('pizza night');
    expect(cleanTreat('x'.repeat(200))).toHaveLength(TREAT_MAX);
    expect(cleanTreat('   ')).toBe('');
  });

  it('stays wrapped until the family earns the building, then waits to be given', () => {
    const treat = { text: 'pizza night', given: false };
    expect(treatState(undefined, 8, 50)).toBe('none');
    expect(treatState({ text: '', given: false }, 8, 50)).toBe('none');
    expect(treatState(treat, 8, 7)).toBe('wrapped');
    expect(treatState(treat, 8, 8)).toBe('ready');
    expect(treatState({ ...treat, given: true }, 8, 8)).toBe('given');
    expect(treatState({ ...treat, given: true }, 8, 2)).toBe('wrapped');
  });
});

describe('catalogue', () => {
  it('shows every game, with the ones that fit the age first', () => {
    expect(gamesFor(5).map((g) => g.id)).toEqual(['make10', 'lander']);
    expect(gamesFor(11).map((g) => g.id)).toEqual(['lander', 'make10']);
    expect(gamesFor(8)).toHaveLength(CATALOG.length);
    expect(fitsAge(gameById('make10'), 6)).toBe(true);
    expect(fitsAge(gameById('make10'), 11)).toBe(false);
    expect(ageDistance(gameById('lander'), 6)).toBe(3);
  });

  it('opens a level only when the one before has enough stars', () => {
    const make10 = gameById('make10');
    expect(isLevelOpen(make10, {}, 0)).toBe(true);
    expect(isLevelOpen(make10, {}, 1)).toBe(false);
    expect(isLevelOpen(make10, { 'make10:1': 1 }, 1)).toBe(false);
    expect(isLevelOpen(make10, { 'make10:1': 2 }, 1)).toBe(true);
    expect(isLevelOpen(make10, { 'make10:6': 2 }, 2)).toBe(true);
    const lander = gameById('lander');
    expect(isLevelOpen(lander, { 'lander:1': 1 }, 1)).toBe(true);
    expect(gameStars(lander, { 'lander:1': 3, 'lander:2': 1, 'make10:1': 3 })).toBe(4);
  });

  it('goes from making 5 over 6 to 9 to making 10', () => {
    expect(gameById('make10').levels.map((l) => l.key)).toEqual([
      'make10:1',
      'make10:6',
      'make10:7',
      'make10:2',
      'make10:3',
      'make10:4',
      'make10:5',
      'make10:8',
      'make10:9',
    ]);
    expect(levelNumber('make10:1')).toBe(1);
    expect(levelNumber('make10:6')).toBe(2);
    expect(levelNumber('make10:5')).toBe(7);
    expect(levelNumber('lander:5')).toBe(9);
    expect(() => levelNumber('make10:99')).toThrow('Unknown level');
  });

  it('keeps every level open that a child had opened before the ladder grew', () => {
    const make10 = gameById('make10');
    const before = ['make10:1', 'make10:2', 'make10:3', 'make10:4', 'make10:5'];
    // Every set of stars a child can have had on the five levels of then, in whatever order they came.
    for (let n = 0; n < 4 ** before.length; n++) {
      const stars = Object.fromEntries(before.map((key, i) => [key, Math.floor(n / 4 ** i) % 4]));
      before.forEach((key, i) => {
        const wasOpen = i === 0 || stars[before[i - 1]] >= 2;
        if (wasOpen || stars[key] > 0) {
          expect(isLevelOpen(make10, stars, levelNumber(key) - 1), `${key} with ${JSON.stringify(stars)}`).toBe(true);
        }
      });
    }
  });

  it('opens a level with a star of its own, and one whose old neighbour has enough', () => {
    const make10 = gameById('make10');
    const open = (stars: Record<string, number>) => make10.levels.filter((_, i) => isLevelOpen(make10, stars, i)).map((l) => l.key);
    expect(open({})).toEqual(['make10:1']);
    expect(open({ 'make10:1': 1 })).toEqual(['make10:1']);
    // Known and accepted: two stars on Make 5 open the next level and "Nearly full".
    expect(open({ 'make10:1': 2 })).toEqual(['make10:1', 'make10:6', 'make10:2']);
    expect(open({ 'make10:4': 1 })).toEqual(['make10:1', 'make10:4']);
    for (const g of CATALOG) {
      for (const l of g.levels) if (l.wasAfter) expect(g.levels.map((k) => k.key)).toContain(l.wasAfter);
    }
  });

  it('points at the first open level that does not yet open the next one', () => {
    const make10 = gameById('make10');
    expect(nextLevel(make10, {})).toBe(0);
    // One star opens nothing, so the same level is still the one to play.
    expect(nextLevel(make10, { 'make10:1': 1 })).toBe(0);
    expect(nextLevel(make10, { 'make10:1': 2 })).toBe(1);
    expect(nextLevel(make10, { 'make10:1': 3, 'make10:6': 1 })).toBe(1);
    // With every star of the old ladder, the new levels are the ones to play.
    const old = { 'make10:1': 3, 'make10:2': 3, 'make10:3': 3, 'make10:4': 3, 'make10:5': 3 };
    expect(nextLevel(make10, old)).toBe(1);
    expect(nextLevel(make10, { ...old, 'make10:6': 2 })).toBe(2);
    const all = Object.fromEntries(make10.levels.map((l) => [l.key, 2]));
    expect(nextLevel(make10, all)).toBeNull();
    // Stars past a locked level, as a joined player can have: the first gap still comes first.
    expect(nextLevel(make10, { 'make10:3': 3 })).toBe(0);
    expect(nextLevel(gameById('lander'), { 'lander:1': 1 })).toBe(1);
  });

  it('level keys are unique and match each game', () => {
    const keys = CATALOG.flatMap((g) => g.levels.map((l) => l.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const g of CATALOG) for (const l of g.levels) expect(l.key.startsWith(`${g.id}:`)).toBe(true);
  });
});

describe('make-10 levels', () => {
  it('has one level definition per catalogue entry, each with items to play', () => {
    expect(Object.keys({ ...MAKE10_LEVELS, ...TAKE_LEVELS }).sort()).toEqual(gameById('make10').levels.map((l) => l.key).sort());
    for (const [key, level] of Object.entries(MAKE10_LEVELS)) {
      // Three of a size, so that a rocket need not be one of the last two.
      for (const target of level.targets) {
        expect(levelItems(level).filter((i) => i.target === target).length, `${key}, making ${target}`).toBeGreaterThanOrEqual(3);
      }
      for (const item of levelItems(level)) expect(level.targets).toContain(item.target);
    }
    const needs = (key: string) => [...new Set(levelItems(MAKE10_LEVELS[key]).map((i) => i.need))].sort();
    expect(['make10:1', 'make10:6', 'make10:7', 'make10:2', 'make10:3', 'make10:4', 'make10:5'].map(needs)).toEqual([
      [1, 2, 3, 4],
      [2, 3, 4],
      [3, 4, 5, 6],
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
    ]);
  });

  it('gives one star for finishing, two with at most one miss, three with none', () => {
    expect(starsForLaunches(0, 6)).toBe(1);
    expect(starsForLaunches(4, 6)).toBe(1);
    expect(starsForLaunches(5, 6)).toBe(2);
    expect(starsForLaunches(6, 6)).toBe(3);
    expect(starsForLaunches(0, 0)).toBe(0);
  });
});

describe('lander stars', () => {
  const m = MISSIONS[0];

  it('has one mission per catalogue entry', () => {
    expect(MISSIONS).toHaveLength(gameById('lander').levels.length);
  });

  it('gives no stars for a crash or a blown fuel budget', () => {
    expect(starsForFlight(m, 'crash', 9, 0.1)).toBe(0);
    expect(starsForFlight(m, 'overfuel', 0.5, 0.9)).toBe(0);
  });

  it('gives one star for safe, two for gentle, three for gentle and thrifty', () => {
    expect(starsForFlight(m, 'landed', 1.8, 0.9)).toBe(1);
    expect(starsForFlight(m, 'landed', 1.8, 0.1)).toBe(1);
    expect(starsForFlight(m, 'landed', gentleSpeed(m), 0.9)).toBe(2);
    expect(starsForFlight(m, 'landed', 0.8, m.par)).toBe(3);
  });

  it('three stars are reachable on every mission', () => {
    for (const mission of MISSIONS) {
      const run = autopilot(mission, 0.7 * gentleSpeed(mission));
      expect(run.speed, `mission ${mission.id} speed`).toBeLessThanOrEqual(gentleSpeed(mission));
      expect(run.usedFrac, `mission ${mission.id} fuel`).toBeLessThanOrEqual(mission.par);
      if (mission.fuelLimit !== undefined) expect(mission.par).toBeLessThanOrEqual(mission.fuelLimit);
    }
  });
});
