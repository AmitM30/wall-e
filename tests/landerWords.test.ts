import { describe, expect, it } from 'vitest';
import { BADGES } from '../src/core/badges';
import { levelNumber } from '../src/core/catalog';
import { BUILDINGS, RANKS } from '../src/core/stars';
import { MISSIONS, missionKey } from '../src/games/lander/missions';
import { initialState, judge, starsForFlight, step, type Mission } from '../src/games/lander/physics';
import { shownAt, type Stage } from '../src/games/lander/stages';
import { briefWords, closerWords, endWords, flightWords, readings, type Flight, type News } from '../src/games/lander/words';

const noNews: News = { badges: [], rankUp: null, opened: null, treat: false };
const allNews: News[] = [
  noNews,
  ...RANKS.map((r) => ({ ...noNews, rankUp: r.name })),
  ...BUILDINGS.flatMap((b) => [false, true].map((treat) => ({ badges: BADGES, rankUp: 'Pilot', opened: b.name, treat }))),
];

const flightOf = (mission: Mission, speed: number, used: number): Flight => {
  const outcome = judge(mission, speed, used);
  return { mission, outcome, speed, used, stars: starsForFlight(mission, outcome, speed, used) };
};
/** The mission with this number in its key. */
const mission = (id: number) => MISSIONS.find((m) => m.id === id)!;
/** Every way a flight can end: gentle, bumpy or too fast, with any amount of fuel used. */
const flightsOf = (m: Mission) =>
  [0.4, 1, 1.04, 1.9, 2, 2.04, 9.8].flatMap((speed) => [0, 0.01, 0.3, 0.52, 0.7, 0.76, 0.99, 1].flatMap((used) => [false, true].map((hung) => ({ ...flightOf(m, speed, used), hung }))));

/** The end card's three lines. */
const lines = (...of: Parameters<typeof endWords>) => {
  const { title, speed, next } = endWords(...of);
  return [title, speed, next];
};

/** Every text in what a function of words.ts returns. */
const texts = (o: unknown): string[] =>
  typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(texts) : [];

const inFlight = (m: Mission) => {
  const all = texts(flightWords(m));
  let s = initialState(m);
  for (let i = 0; !s.landed; i++) {
    all.push(...texts(readings(m, s)));
    s = step(s, i % 300 < 100 ? 1 : 0, m);
  }
  return all;
};
const atTheEnd = (m: Mission) =>
  flightsOf(m).flatMap((f) => allNews.flatMap((n) => [true, false].flatMap((long) => lines(f, n, long))));
const closer = (m: Mission) =>
  flightsOf(m).flatMap((f) => (m.paper ?? [null]).flatMap((_, turn) => texts(closerWords({ ...f, turn }, 10, 7.25))));
const everything = (m: Mission) => [...new Set([...texts(briefWords(m)), ...inFlight(m), ...atTheEnd(m), ...closer(m)])];

/** The stage that brings each word and unit. */
const FIRST_SEEN: [Stage, RegExp][] = [
  [2, /\b(gravity|pull(s|ed)?)\b/i],
  [3, /\b(forces?|push(es|ed)?)\b/i],
  [4, /\b(newtons?|height|metres?)\b|\bm\/s|\bN\b|\d m\b/],
  [5, /\b(net force|mass|weight|thrust|kg|acceleration)\b/i],
];

describe('one idea at a time', () => {
  it('shows each thing from the stage that teaches it, and ever after', () => {
    const from = (key: keyof ReturnType<typeof shownAt>) => ([1, 2, 3, 4, 5] as Stage[]).filter((s) => shownAt(s)[key]);
    expect(from('pull')).toEqual([2, 3, 4, 5]);
    expect(from('push')).toEqual([3, 4, 5]);
    expect(from('numbers')).toEqual([4, 5]);
    expect(from('newtons')).toEqual([4, 5]);
    expect(from('sums')).toEqual([5]);
  });

  it('has the missions in the order of their stages', () => {
    expect(MISSIONS.map((m) => m.stage)).toEqual([1, 1, 1, 2, 2, 3, 3, 4, 5]);
  });

  it.each(MISSIONS.map((m) => [`mission ${m.id} at stage ${m.stage}`, m] as const))(
    'uses no word or unit before its stage: %s',
    (_name, m) => {
      for (const text of everything(m)) {
        for (const [stage, pattern] of FIRST_SEEN) if (m.stage < stage) expect(text).not.toMatch(pattern);
      }
    },
  );

  it.each(MISSIONS.filter((m) => m.stage < 4).map((m) => [m.id, m] as const))(
    'measures nothing before stage 4: mission %i',
    (_id, m) => {
      // Not counted: a mission's place in the list, the advice to stop, and a fuel limit that is the idea of the mission.
      const plain = [...texts(briefWords(m)), ...inFlight(m), ...atTheEnd(m)]
        .filter((t) => !t.startsWith('15 minutes'))
        .map((t) => t.replace(`Mission ${levelNumber(missionKey(m))}`, ''))
        .map((t) => (m.fuelLimit === undefined ? t : t.replace(/\b\d\/\d\b|^[01]$/, '')));
      for (const text of plain) expect(text).not.toMatch(/\d/);
      for (const text of texts(closerWords(flightOf(m, 0.8, 0.3), 10, 7.25).graph)) expect(text).not.toMatch(/\d/);
    },
  );

  it('never shows a percentage', () => {
    for (const m of MISSIONS) expect(everything(m).filter((t) => t.includes('%'))).toEqual([]);
  });

  it('names the arrows when they come, measures them next, and gives them their proper names last', () => {
    const arrows = (stage: Stage) => {
      const { pull, push } = flightWords({ ...MISSIONS[0], stage });
      return [pull, push];
    };
    expect(arrows(1)).toEqual(['', '']);
    expect(arrows(2)).toEqual(['pull', '']);
    expect(arrows(3)).toEqual(['pull', 'push']);
    expect(arrows(4)).toEqual(['pull 1620 N', 'push 4000 N']);
    expect(arrows(5)).toEqual(['weight 1620 N', 'thrust 4000 N']);
  });

  it('shows the fuel as a fraction only where the mission is about one', () => {
    const fuel = (m: Mission) => [readings(m, initialState(m)).fuel, flightWords(m).keep];
    expect(MISSIONS.map(fuel)).toEqual([
      ['', ''],
      ['', ''],
      ['1', 'keep 1/2'],
      ['', ''],
      ['', ''],
      ['', ''],
      ['', ''],
      ['', ''],
      ['1', 'keep 1/4'],
    ]);
  });
});

describe('the end card', () => {
  const card = (id: number, speed: number, used: number, news = noNews) =>
    lines(flightOf(mission(id), speed, used), news, false);

  it('is never more than 20 words', () => {
    for (const m of MISSIONS) {
      for (const f of flightsOf(m)) {
        for (const n of allNews) {
          for (const long of [true, false]) {
            const words = lines(f, n, long).join(' ').split(/\s+/);
            expect(words.length, words.join(' ')).toBeLessThanOrEqual(20);
          }
        }
      }
    }
  });

  it('says in words how the landing was, before there are numbers', () => {
    expect(card(1, 0.8, 0.3)).toEqual(['Soft landing', 'You landed gently.', 'Three stars. A perfect landing.']);
    expect(card(1, 0.8, 0.6)[2]).toBe('Next star: use less fuel. Start the engine later.');
    expect(card(1, 1.6, 0.3)).toEqual(['Safe landing', 'A bit of a bump.', 'Next star: land more gently.']);
    expect(card(1, 6, 0.3)).toEqual(['Crash', 'Too fast.', 'Start the engine sooner, or keep it on longer.']);
    expect(card(1, 6, 1)[2]).toBe('The tank ran dry. Save some fuel for the end.');
  });

  it('speaks of the push and the pull after a lever flight', () => {
    expect(card(8, 6, 0.3)[2]).toBe('Push more than the pull to slow down. Then match it.');
    expect(card(9, 0.8, 0.9)[2]).toBe('Next star: use less fuel. Come down a bit faster.');
  });

  it('says to push less when the tank ran dry from hanging', () => {
    const after = (id: number, hung: boolean) => lines({ ...flightOf(mission(id), 9, 1), hung }, noNews, false)[2];
    for (const id of [8, 9]) {
      expect(after(id, true)).toBe('You hung still until the fuel ran out. Push less to come down.');
      expect(after(id, false)).toBe('The tank ran dry. Save some fuel for the end.');
    }
    expect(lines({ ...flightOf(mission(8), 9, 0.5), hung: true }, noNews, false)[2]).toContain('Push more than the pull');
  });

  it('says how to come down with a lever', () => {
    for (const id of [8, 9]) expect(briefWords(mission(id)).hint).toMatch(/push less/i);
  });

  it('says it with the number from stage 4', () => {
    expect(card(4, 0.8, 0.6)).toEqual([
      'Soft landing',
      'You landed at 0.8 m/s.',
      'Next star: use no more than 1/2 of the fuel.',
    ]);
    expect(card(4, 1.6, 0.3)[2]).toBe('Next star: land at 1 m/s or slower.');
    expect(card(4, 6.3, 0.3)).toEqual(['Crash', 'Too fast: 6.3 m/s.', 'Safe is 2 m/s or slower. Start the engine sooner.']);
  });

  it('never rounds a landing down onto a limit it broke', () => {
    expect(card(4, 1.04, 0.3)[1]).toBe('You landed at 1.1 m/s.');
    expect(card(4, 2.04, 0.3)[1]).toBe('Too fast: 2.1 m/s.');
    expect(card(4, 1, 0.3)[1]).toBe('You landed at 1.0 m/s.');
  });

  it('rounds the fuel left down, so that it changes with the star and the budget line', () => {
    const m = mission(3);
    const left = (part: number) => readings(m, { ...initialState(m), fuel: m.tank * part }).fuel;
    expect([left(1 - m.par), left(1 - m.par - 1e-6), left(0.5), left(0.5 - 1e-6)]).toEqual(['5/8', '1/2', '1/2', '3/8']);
  });

  it('rounds the speed in flight up too, so that it agrees with its colour', () => {
    const m = mission(4);
    const at = (v: number) => readings(m, { ...initialState(m), v }).speed;
    expect([at(-1), at(-1.04), at(-2), at(-2.04)]).toEqual(['1.0 m/s', '1.1 m/s', '2.0 m/s', '2.1 m/s']);
  });

  it('says so when a fuel limit was broken, and only in fractions', () => {
    expect(card(3, 0.8, 0.52)).toEqual([
      'Too much fuel',
      'You landed gently.',
      'You used more than 1/2 of the fuel. Burn a little later.',
    ]);
    expect(card(3, 0.8, 0.45)[2]).toBe('Next star: use no more than 3/8 of the fuel.');
  });

  it('gives news the place of the next star, and a long session the place of both', () => {
    const f = flightOf(MISSIONS[0], 1.6, 0.3);
    expect(endWords(f, noNews, false).isNews).toBe(false);
    expect(endWords(f, { ...noNews, rankUp: 'Pilot' }, false)).toMatchObject({ next: 'New rank: Pilot', isNews: true });
    const opened: News = { badges: [], rankUp: 'Pilot', opened: 'Rocket pad', treat: true };
    expect(endWords(f, opened, false).next).toBe('New in the Moon Base: Rocket pad. A family treat is waiting!');
    expect(endWords(f, { ...opened, treat: false }, false).next).toBe('New in the Moon Base: Rocket pad');
    expect(endWords(f, { ...opened, opened: 'Greenhouse', treat: false }, false).next).toBe('New in Mars Camp: Greenhouse');
    expect(endWords(f, opened, true)).toMatchObject({ next: expect.stringMatching(/^15 minutes of flying/), isNews: false });
    // A new game tomorrow takes the place of the next star, and stands under any other news.
    const tomorrow = { ...noNews, newGame: true };
    expect(endWords(f, tomorrow, false).next).toBe('A new game opens tomorrow.');
    expect(endWords(f, { ...tomorrow, rankUp: 'Pilot' }, false).next).toBe('New rank: Pilot\nA new game opens tomorrow.');
  });
});

describe('"Look closer"', () => {
  const look = (id: number, used = 0.3) => closerWords(flightOf(mission(id), 0.8, used), 10, 7.25);

  it('has the sums only on the mission that teaches them', () => {
    expect(MISSIONS.map((m) => look(m.id).sums.length)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(look(5).sums).toEqual([
      'Weight = mass \u00d7 gravity = 1600 \u00d7 1.62 = 2592 N',
      'Net force with the engine on = thrust \u2212 weight = 4000 \u2212 2592 = 1408 N up',
    ]);
  });

  it('has a paper question only where the mission has taught enough for one', () => {
    expect(MISSIONS.filter((m) => look(m.id).paper).map((m) => m.id)).toEqual([3, 4, 5]);
  });

  it('takes turns with four questions on the mission with the sums, one for each landing', () => {
    const turn = (n: number) => closerWords({ ...flightOf(mission(5), 0.8, 0.3), turn: n }, 10, 7.25);
    const asked = [0, 1, 2, 3].map((n) => turn(n).paper!.q);
    expect(new Set(asked).size).toBe(4);
    expect(turn(4).paper!.q).toBe(asked[0]);
    expect(asked.filter((q) => q.includes('acceleration')).every((q) => q.includes('how much its speed changes each second'))).toBe(true);
  });

  it('never prints the answer among the sums above its question', () => {
    const m = mission(5);
    for (const [n, paper] of m.paper!.entries()) {
      const { sums } = closerWords({ ...flightOf(m, 0.8, 0.3), turn: n }, 10, 7.25);
      const result = paper.a.match(/= ([\d.]+)/)![1];
      expect(sums.join(' | '), paper.q).not.toContain(`= ${result} `);
    }
  });

  it('marks the graph in words, and in numbers from stage 4', () => {
    expect(look(1).graph).toMatchObject({ top: 'fast', bottom: 'slow', start: 'start', end: 'end' });
    expect(look(4).graph).toMatchObject({ top: '10 m/s', bottom: '0', start: '0 s', end: '7.3 s' });
  });

  it('never calls a broken limit or a missed target exactly met', () => {
    // One step of the engine too many, which is the least there can be.
    for (const [id, part] of [[3, '1/2'], [3, '3/8'], [4, '1/2'], [5, '3/4']] as const) {
      const [n, d] = part.split('/').map(Number);
      const { tank } = mission(id);
      expect(look(id, n / d + 1 / (120 * tank)).fuel).toBe(`You used a little more than ${part} of the fuel.`);
      expect(look(id, n / d).fuel).toBe(`You used ${part} of the fuel.`);
    }
  });

  it('gives the fuel used as a fraction, and says which side it was rounded from', () => {
    const fuel = [0, 0.01, 0.375, 0.4, 0.52, 0.49, 0.97, 1].map((used) => look(1, used).fuel);
    expect(fuel).toEqual([
      'You used none of the fuel.',
      'You used very little of the fuel.',
      'You used 3/8 of the fuel.',
      'You used a little more than 3/8 of the fuel.',
      'You used a little more than 1/2 of the fuel.',
      'You used a little less than 1/2 of the fuel.',
      'You used almost all of the fuel.',
      'You used all of the fuel.',
    ]);
  });
});
