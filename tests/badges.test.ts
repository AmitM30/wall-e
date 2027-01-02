import { describe, expect, it } from 'vitest';
import { AVATAR_GRID, PALETTE } from '../src/core/avatars';
import { BADGES, badgeNews, earnedBadges, newBadges } from '../src/core/badges';
import { CATALOG, gameById, levelNumber } from '../src/core/catalog';
import type { StarMap } from '../src/core/stars';

const earned = (stars: StarMap) => earnedBadges(stars).map((b) => b.id);
const fresh = (before: StarMap, after: StarMap) => newBadges(before, after).map((b) => b.id);

describe('badges', () => {
  it('sit on the sash in this order, each with its own id and name', () => {
    expect(BADGES.map((b) => b.name)).toEqual([
      'Making 5',
      'Making 10',
      'Perfect ten',
      'Plotter',
      'Four quarters',
      'First roll',
      'Perfect stop',
      'First landing',
      'Feather landing',
      'Fuel saver',
      'Mars pilot',
      'Heavy lifter',
    ]);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    for (const b of BADGES) expect(b.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('count only levels that exist', () => {
    const keys = CATALOG.flatMap((g) => g.levels.map((l) => l.key));
    for (const b of BADGES) {
      expect(b.levels.length, b.id).toBeGreaterThan(0);
      for (const key of b.levels) expect(keys, b.id).toContain(key);
    }
  });

  it('say how to earn them, with the stars they really take', () => {
    for (const b of BADGES) {
      expect(b.how, b.id).toMatch(/^Get .+\.$/);
      expect(b.how, b.id).toContain(`${b.stars} star`);
    }
  });

  it('name the stop on the path that gives them', () => {
    const how = (id: string) => BADGES.find((b) => b.id === id)?.how;
    expect(how('making-5')).toBe('Get 2 stars on Make 10, level 1.');
    expect(how('making-10')).toBe('Get 2 stars on Make 10, level 7.');
    for (const b of BADGES.filter((k) => k.levels.length === 1)) {
      expect(b.how, b.id).toMatch(new RegExp(`(level|mission) ${levelNumber(b.levels[0])}\\.$`));
    }
  });

  it('are full pictures drawn only from the palette', () => {
    for (const b of BADGES) {
      expect(b.rows, b.id).toHaveLength(AVATAR_GRID);
      for (const row of b.rows) {
        expect(row, `${b.id}: "${row}"`).toHaveLength(AVATAR_GRID);
        for (const ch of row) expect(ch === '.' || ch in PALETTE, `${b.id}: "${ch}"`).toBe(true);
      }
    }
  });
});

describe('earning badges', () => {
  it('starts with none', () => {
    expect(earned({})).toEqual([]);
  });

  it.each([
    ['making-5', 'make10:1', 2],
    ['making-10', 'make10:5', 2],
    ['plotter', 'pixel-plotter:1', 2],
    ['four-quarters', 'pixel-plotter:3', 2],
    ['first-roll', 'push-roll:1', 1],
    ['first-landing', 'lander:1', 1],
    ['mars-pilot', 'lander:4', 1],
    ['heavy-lifter', 'lander:5', 1],
  ])('%s needs %s with %i stars, and one fewer is not enough', (id, level, stars) => {
    expect(earned({ [level]: stars })).toContain(id);
    expect(earned({ [level]: stars - 1 })).not.toContain(id);
    // The same stars on every other level do not count.
    const others = CATALOG.flatMap((g) => g.levels).filter((l) => l.key !== level);
    expect(earned(Object.fromEntries(others.map((l) => [l.key, 3])))).not.toContain(id);
  });

  it.each([
    ['perfect-ten', 'make10', 3],
    ['perfect-stop', 'push-roll', 3],
    ['feather-landing', 'lander', 2],
    ['fuel-saver', 'lander', 3],
  ])('%s comes from any level of %s with %i stars, and one fewer is not enough', (id, game, stars) => {
    for (const level of gameById(game).levels) expect(earned({ [level.key]: stars }), level.key).toContain(id);
    expect(earned(Object.fromEntries(gameById(game).levels.map((l) => [l.key, stars - 1])))).not.toContain(id);
    const others = CATALOG.filter((g) => g.id !== game).flatMap((g) => g.levels);
    expect(earned(Object.fromEntries(others.map((l) => [l.key, 3])))).not.toContain(id);
  });

  it('gives all of them for three stars everywhere, in sash order', () => {
    const all = CATALOG.flatMap((g) => g.levels.map((l) => [l.key, 3] as const));
    expect(earned(Object.fromEntries(all.reverse()))).toEqual(BADGES.map((b) => b.id));
  });
});

describe('new badges', () => {
  it('are only the ones a result has just added', () => {
    expect(fresh({}, { 'make10:1': 3 })).toEqual(['making-5', 'perfect-ten']);
    expect(fresh({ 'make10:1': 2 }, { 'make10:1': 3 })).toEqual(['perfect-ten']);
    expect(fresh({}, { 'lander:1': 3 })).toEqual(['first-landing', 'feather-landing', 'fuel-saver']);
    expect(fresh({ 'lander:1': 3 }, { 'lander:1': 3, 'lander:4': 3 })).toEqual(['mars-pilot']);
  });

  it('are none when a level is played again, or adds nothing', () => {
    expect(fresh({ 'make10:1': 3 }, { 'make10:1': 3 })).toEqual([]);
    expect(fresh({ 'make10:1': 3 }, { 'make10:1': 3, 'make10:2': 3 })).toEqual([]);
    expect(fresh({}, { 'make10:1': 1 })).toEqual([]);
  });

  it('are named aloud, one after the other', () => {
    const words = badgeNews(newBadges({}, { 'make10:1': 3 })).map((l) => l.text);
    expect(words.join(' ')).toBe('New badge! Making 5. Perfect ten.');
  });
});
