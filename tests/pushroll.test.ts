import { describe, expect, it } from 'vitest';
import { gameById } from '../src/core/catalog';
import { applyAttempt, newSkillState, stateLabel } from '../src/core/progress';
import { skillById } from '../src/core/skills';
import { START_LINES } from '../src/games/pushroll/lines';
import {
  PUSHROLL_LEVELS,
  fairDraws,
  isRated,
  levelStars,
  nextClicks,
  onPad,
  padChoices,
  padStars,
  pickPads,
  solvingClicks,
  type Pad,
} from '../src/games/pushroll/levels';
import { CLICKS, TRACK_END, groundSpans, roll, type Ground, type Track } from '../src/games/pushroll/physics';

const flat = (ground: Ground, start: Track['start'] = 'launcher'): Track => ({ start, zones: [{ from: 0, ground }] });
const distance = (track: Track, clicks: number, mass = 1) => roll(track, clicks, mass).x;

/** Every pad a level can ask for, not only those of one game. */
const allPads = Object.entries(PUSHROLL_LEVELS).flatMap(([key, level]) =>
  padChoices(level).flatMap((choices, i) => choices.map((pad) => ({ name: `${key}, pad ${i + 1}, ${pad.distance}`, pad }))),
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
    const [[empty], [loaded]] = padChoices(PUSHROLL_LEVELS['push-roll:3']);
    expect(Math.abs(loaded.distance - empty.distance)).toBeLessThan(1);
    expect(solvingClicks(loaded)[0]).toBeGreaterThanOrEqual(1.5 * solvingClicks(empty)[0]);
  });

  it('are never won by one pull twice in a level', () => {
    for (const [key, level] of Object.entries(PUSHROLL_LEVELS)) {
      const draws = fairDraws(level);
      expect(draws.length, key).toBeGreaterThan(0);
      for (const pads of draws) {
        for (let clicks = 1; clicks <= CLICKS; clicks++) {
          const landed = pads.filter((pad: Pad) => onPad(pad, roll(pad.track, clicks, pad.mass).x));
          expect(landed.length, `${key}, ${pads.map((p) => p.distance)}, ${clicks} clicks`).toBeLessThanOrEqual(1);
        }
      }
      // Every distance a level lists can still come up.
      level.pads.forEach((choice, i) => {
        expect(new Set(draws.map((pads) => pads[i].distance)), key).toEqual(new Set(choice.distances));
      });
      // What is picked is always one of these.
      for (let n = 0; n < draws.length; n++) expect(pickPads(level, () => n / draws.length)).toEqual(draws[n]);
    }
  });
});

describe('push and roll pull', () => {
  it('keeps its click until the finger is well on the way to the next', () => {
    expect(nextClicks(6, 5.55)).toBe(6);
    // A slip of two pixels, about an eighth of a click, as the finger lifts.
    expect(nextClicks(6, 5.43)).toBe(6);
    expect(nextClicks(6, 5.31)).toBe(6);
    expect(nextClicks(6, 5.25)).toBe(5);
    expect(nextClicks(5, 5.6)).toBe(5);
    expect(nextClicks(5, 5.75)).toBe(6);
    expect(nextClicks(0, 0.6)).toBe(0);
    expect(nextClicks(1, 0.2)).toBe(0);
  });

  it('stops at both ends of the rail', () => {
    expect(nextClicks(3, -5)).toBe(0);
    expect(nextClicks(11, 40)).toBe(CLICKS);
  });

  it('marks each ground only where it is', () => {
    const track: Track = {
      start: 'ramp',
      zones: [
        { from: 0, ground: 'grass' },
        { from: 2, ground: 'sand' },
        { from: 3, ground: 'grass' },
      ],
    };
    expect(groundSpans(track, -1, 1)).toEqual([{ ground: 'grass', from: 0, to: 1 }]);
    expect(groundSpans(track, 1.9, 2.2)).toEqual([
      { ground: 'grass', from: 1.9, to: 2 },
      { ground: 'sand', from: 2, to: 2.2 },
    ]);
    expect(groundSpans(track, 4, 4)).toEqual([]);
  });
});

describe('push and roll rating', () => {
  it('counts the first try only if it lands, else the second', () => {
    expect([isRated(1, true), isRated(1, false)]).toEqual([true, false]);
    expect([isRated(2, true), isRated(2, false)]).toEqual([true, true]);
    expect([isRated(3, true), isRated(3, false)]).toEqual([false, false]);
  });

  it('does not flag a child who lands every pad on the second try', () => {
    let state = newSkillState('pip', 'friction');
    for (let pad = 0; pad < 9; pad++) {
      [false, true].forEach((landed, i) => {
        if (isRated(i + 1, landed)) state = applyAttempt(state, 1000, landed, pad).next;
      });
    }
    expect(state.attempts).toBe(9);
    expect(stateLabel(state)).not.toBe('needs help');
  });
});

describe('push and roll levels and stars', () => {
  it('has a level, a line to say and a skill for each entry in the catalogue', () => {
    const keys = gameById('push-roll').levels.map((l) => l.key);
    expect(Object.keys(PUSHROLL_LEVELS)).toEqual(keys);
    expect(Object.keys(START_LINES)).toEqual(keys);
    for (const level of Object.values(PUSHROLL_LEVELS)) expect(skillById(level.skillId).games).toContain('push-roll');
  });

  it('says at level 4 what a higher start gives', () => {
    expect(START_LINES['push-roll:4'].text).toBe('From higher up the slope, the cart gets more speed.');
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
