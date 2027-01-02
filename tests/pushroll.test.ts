import { describe, expect, it } from 'vitest';
import { gameById } from '../src/core/catalog';
import { skillById } from '../src/core/skills';
import { START_LINES } from '../src/games/pushroll/lines';
import { PUSHROLL_LEVELS, levelStars, onPad, padStars, pickPads, solvingClicks, type Pad } from '../src/games/pushroll/levels';
import { CLICKS, TRACK_END, roll, type Ground, type Track } from '../src/games/pushroll/physics';

const flat = (ground: Ground, start: Track['start'] = 'launcher'): Track => ({ start, zones: [{ from: 0, ground }] });
const distance = (track: Track, clicks: number, mass = 1) => roll(track, clicks, mass).x;

/** Every pad a level can ask for, not only those of one game. */
const allPads = Object.entries(PUSHROLL_LEVELS).flatMap(([key, level]) =>
  level.pads.flatMap((choice, i) =>
    choice.distances.map((_, n) => {
      const pads = pickPads(level, () => n / choice.distances.length);
      return { name: `${key}, pad ${i + 1}, ${pads[i].distance}`, pad: pads[i] as Pad };
    }),
  ),
);

describe('push and roll physics', () => {
  it('goes one post for one click on grass with an empty cart', () => {
    for (let clicks = 1; clicks <= CLICKS; clicks++) expect(distance(flat('grass'), clicks)).toBeCloseTo(clicks, 9);
  });

  it('goes twice as far with twice the pull', () => {
    for (const ground of ['ice', 'grass', 'sand'] as const) {
      expect(distance(flat(ground), 6)).toBeCloseTo(2 * distance(flat(ground), 3), 9);
    }
  });

  it('goes half as far with twice the friction, or twice the mass', () => {
    expect(distance(flat('grass'), 5)).toBeCloseTo(distance(flat('ice'), 5) / 2, 9);
    expect(distance(flat('sand'), 5)).toBeCloseTo(distance(flat('grass'), 5) / 2, 9);
    expect(distance(flat('grass'), 10, 2)).toBeCloseTo(distance(flat('grass'), 10) / 2, 9);
  });

  it('goes twice as far from twice the height, whatever the load', () => {
    const ramp = flat('grass', 'ramp');
    expect(distance(ramp, 8)).toBeCloseTo(2 * distance(ramp, 4), 9);
    expect(distance(ramp, 8, 2)).toBeCloseTo(distance(ramp, 8), 9);
  });

  it('loses on a strip of sand what the strip is long', () => {
    const track: Track = {
      start: 'ramp',
      zones: [
        { from: 0, ground: 'grass' },
        { from: 2, ground: 'sand' },
        { from: 4, ground: 'grass' },
      ],
    };
    expect(distance(track, 1)).toBeCloseTo(1, 9);
    // It stops in the sand, where every click is worth half a post.
    expect(distance(track, 4)).toBeCloseTo(3, 9);
    expect(distance(track, 9)).toBeCloseTo(7, 9);
  });

  it('is stopped by the bale at the end of the track', () => {
    const cart = roll(flat('ice'), 12);
    expect(cart).toMatchObject({ x: TRACK_END, v: 0, stopped: true, bale: true });
    expect(roll(flat('grass'), 12).bale).toBe(false);
  });

  it('gives the same roll every time', () => {
    expect(roll(flat('sand'), 7)).toEqual(roll(flat('sand'), 7));
  });

  it('rolls for a few seconds onto any pad', () => {
    for (const { name, pad } of allPads) {
      for (const clicks of solvingClicks(pad)) {
        const { t } = roll(pad.track, clicks, pad.mass);
        expect(t, name).toBeGreaterThan(1.2);
        expect(t, name).toBeLessThan(4.5);
      }
    }
  });
});

describe('push and roll pads', () => {
  it('can each be reached by one or two clicks, and by no other', () => {
    for (const { name, pad } of allPads) {
      const right = solvingClicks(pad);
      expect(right.length, name).toBeGreaterThanOrEqual(1);
      expect(right.length, name).toBeLessThanOrEqual(2);
      for (let clicks = 1; clicks <= CLICKS; clicks++) {
        expect(onPad(pad, roll(pad.track, clicks, pad.mass).x), `${name}, ${clicks} clicks`).toBe(right.includes(clicks));
      }
    }
  });

  it('lie on the track, clear of the sand strip', () => {
    for (const { name, pad } of allPads) {
      expect(pad.distance, name).toBeLessThan(TRACK_END - 0.5);
      const sandEnds = pad.track.zones.length > 1 ? pad.track.zones[2].from : 0;
      expect(pad.distance - 0.5, name).toBeGreaterThan(sandEnds);
    }
  });

  it('need a bigger push with a load for about the same distance', () => {
    const [empty, loaded] = pickPads(PUSHROLL_LEVELS['push-roll:3'], () => 0);
    expect(Math.abs(loaded.distance - empty.distance)).toBeLessThan(1);
    expect(solvingClicks(loaded)[0]).toBeGreaterThanOrEqual(1.5 * solvingClicks(empty)[0]);
  });
});

describe('push and roll levels and stars', () => {
  it('has a level, a line to say and a skill for each entry in the catalogue', () => {
    const keys = gameById('push-roll').levels.map((l) => l.key);
    expect(Object.keys(PUSHROLL_LEVELS)).toEqual(keys);
    expect(Object.keys(START_LINES)).toEqual(keys);
    for (const level of Object.values(PUSHROLL_LEVELS)) expect(skillById(level.skillId).games).toContain('push-roll');
  });

  it('writes metres only from level 4', () => {
    expect(Object.values(PUSHROLL_LEVELS).map((l) => l.metres)).toEqual([false, false, false, true, true]);
  });

  it('gives a pad 3 stars first time, 2 within three tries, 1 after that', () => {
    expect([1, 2, 3, 4, 20].map(padStars)).toEqual([3, 2, 2, 1, 1]);
  });

  it('gives a level the middle one of its three pads', () => {
    expect(levelStars([3, 3, 1])).toBe(3);
    expect(levelStars([1, 3, 2])).toBe(2);
    expect(levelStars([1, 1, 3])).toBe(1);
  });
});
