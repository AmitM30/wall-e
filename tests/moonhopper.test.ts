import { describe, expect, it } from 'vitest';
import { sentenceLine, moonHopperLines, taskLines } from '../src/games/moonhopper/lines';
import {
  DUSTY,
  LEVELS,
  TURNS,
  crossesTen,
  dustTiles,
  isFirstTry,
  nextQuestion,
  questions,
  turnPlan,
  type Question,
} from '../src/games/moonhopper/questions';
import { starsForTurns } from '../src/core/levelEnd';
import { makeRoad, pressedTile, slidTile, tileX, TILE_TOP } from '../src/games/moonhopper/road';

const KEYS = Object.keys(LEVELS);

/** Seeded, so that a run that fails fails again. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Turn {
  q: Question;
  at: number;
  dust: number[];
}

/** A level as the scene plays it when every turn is won. */
function play(level: string, rng: () => number, theta = 950, isNew = false): Turn[] {
  const asked: Question[] = [];
  let at = 0;
  return turnPlan(level, isNew, rng).map((slot) => {
    const q = nextQuestion(level, slot, asked, at, theta, isNew, rng);
    asked.push(q);
    if (q.hops > 0) at = q.from;
    const turn = { q, at, dust: level === 'moon-hopper:2' ? dustTiles(q, at, rng) : [] };
    at = q.answer;
    return turn;
  });
}

const plays = (level: string, times = 500, theta?: number): Turn[][] => {
  const rng = random(level.length * 97 + Number(level.at(-1)));
  return Array.from({ length: times }, () => play(level, rng, theta));
};

describe('the questions', () => {
  it.each(KEYS)('%s: each has one right tile, on its road, that the words name', (level) => {
    const { last, skillId } = LEVELS[level];
    const all = questions(level);
    expect(new Set(all.map((q) => q.key)).size).toBe(all.length);
    for (const q of all) {
      expect(q.skillId).toBe(skillId);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThanOrEqual(last);
      if (q.kind === 'to') expect(q.answer).toBe(q.from);
      if (q.kind === 'after') expect(q.answer).toBe(q.from + 1);
      if (q.kind === 'before') expect(q.answer).toBe(q.from - 1);
      if (q.kind === 'on') expect(q.answer).toBe(q.from + q.hops);
      if (q.kind === 'back') expect(q.answer).toBe(q.from - q.hops);
    }
  });

  it('asks on the road to 20 only for moves that reach past 10', () => {
    expect(questions('moon-hopper:5').every((q) => Math.max(q.from, q.answer) > 10)).toBe(true);
  });

  it.each(KEYS)('%s: six turns, never the same question or answer twice in a row', (level) => {
    for (const turns of plays(level, 200)) {
      expect(turns).toHaveLength(TURNS);
      expect(new Set(turns.map((t) => t.q.key)).size).toBe(TURNS);
      turns.slice(1).forEach((t, i) => expect(t.q.answer).not.toBe(turns[i].q.answer));
      turns.forEach((t) => expect(t.q.answer).not.toBe(t.at));
    }
  });

  it('never asks for the tile beside the astronaut by name', () => {
    for (const level of ['moon-hopper:1', 'moon-hopper:2']) {
      for (const turns of plays(level)) {
        for (const t of turns) expect(Math.abs(t.q.answer - t.at)).toBeGreaterThan(1);
      }
    }
  });

  it.each([
    ['moon-hopper:1', 850],
    ['moon-hopper:1', 1100],
    ['moon-hopper:2', 900],
    ['moon-hopper:2', 1100],
    ['moon-hopper:3', 950],
    ['moon-hopper:4', 1000],
    ['moon-hopper:5', 1000],
    ['moon-hopper:5', 1150],
  ])('%s at %i brings every size of hop and every number in a fair share of levels', (level, theta) => {
    const levels = plays(level, 1000, theta);
    const share = (has: (q: Question) => boolean) => levels.filter((turns) => turns.some((t) => has(t.q))).length / levels.length;
    for (const kind of new Set(LEVELS[level].kinds)) expect(share((q) => q.kind === kind)).toBe(1);
    const all = questions(level);
    for (const answer of new Set(all.map((q) => q.answer))) expect(share((q) => q.answer === answer)).toBeGreaterThan(0.025);
    for (const hops of new Set(all.map((q) => q.hops))) expect(share((q) => q.hops === hops)).toBeGreaterThan(0.2);
  });

  it('crosses 10 in at least half the turns to 20, going on and going back', () => {
    for (const turns of plays('moon-hopper:5')) {
      const crossing = turns.filter((t) => crossesTen(t.q));
      expect(crossing.filter((t) => t.q.kind === 'on')).toHaveLength(2);
      expect(crossing.filter((t) => t.q.kind === 'back')).toHaveLength(2);
    }
  });

  it('starts a child new to the skill with the easiest of the first kind', () => {
    const rng = random(5);
    for (let i = 0; i < 100; i++) {
      for (const level of KEYS) {
        const [{ q }] = play(level, rng, 900, true);
        expect(q.kind).toBe(LEVELS[level].first);
        expect(crossesTen(q)).toBe(false);
        const alike = questions(level).filter((o) => o.kind === q.kind && (level !== 'moon-hopper:5' || !crossesTen(o)));
        if (level === 'moon-hopper:3' || level === 'moon-hopper:4') {
          expect(q.difficulty).toBe(Math.min(...alike.map((o) => o.difficulty)));
        }
      }
    }
  });
});

describe('no trick wins', () => {
  type Trick = (t: Turn, previous: Turn | undefined) => number | undefined;
  const steps = Array.from({ length: 41 }, (_, i) => i - 20);
  const tricks: [string, Trick][] = [
    ...steps.map((k): [string, Trick] => [`so many tiles from the astronaut: ${k}`, (t) => t.at + k]),
    ...steps.filter((k) => k >= 0).map((k): [string, Trick] => [`always tile ${k}`, () => k]),
    ...steps.map((k): [string, Trick] => [`so many from the last answer: ${k}`, (_, p) => (p ? p.q.answer + k : undefined)]),
    ['the number that is said', (t) => t.q.from],
    ['the count that is said', (t) => t.q.hops],
    ['the first dusty tile', (t) => t.dust[0]],
    ['the last dusty tile', (t) => t.dust.at(-1)],
  ];

  it('two taps on the own tile and then the tile that lights wins only the star for finishing', () => {
    // The trick: never think. Every turn is shown the way, and every tile hopped to is the right one.
    const firstTries = Array.from({ length: TURNS }, () => isFirstTry(1, true)).filter(Boolean).length;
    expect(starsForTurns(firstTries, TURNS)).toBe(1);
    // One turn shown by accident costs no more than one miss; a turn never shown costs nothing.
    expect(starsForTurns(TURNS - 1, TURNS)).toBe(2);
    expect(isFirstTry(1, false)).toBe(true);
  });

  it.each(KEYS)('%s: no fixed move gets much further than chance', (level) => {
    const turns = plays(level).flat();
    for (const [name, trick] of tricks) {
      // On a level that only names a number, naming it is the level.
      if (name === 'the number that is said' && level === 'moon-hopper:1') continue;
      const right = turns.filter((t, i) => trick(t, i % TURNS ? turns[i - 1] : undefined) === t.q.answer).length;
      // Level 2 names the number for a third of its turns.
      const most = name === 'the number that is said' && level === 'moon-hopper:2' ? 0.4 : 0.3;
      expect(right / turns.length, name).toBeLessThan(most);
    }
  });
});

describe('the dust of level 2', () => {
  it('hides four numbers, leaves what a child counts from, and never closes round the right tile', () => {
    let hiddenAnswers = 0;
    let named = 0;
    for (const { q, at, dust } of plays('moon-hopper:2').flat()) {
      expect(dust).toHaveLength(DUSTY);
      expect(new Set(dust).size).toBe(DUSTY);
      for (const clear of [0, 10, at]) expect(dust).not.toContain(clear);
      expect(dust.includes(q.answer - 1) && dust.includes(q.answer + 1)).toBe(false);
      expect(dust.some((n) => dust.includes(n + 1) && dust.includes(n + 2))).toBe(false);
      if (q.kind === 'to') expect(dust).toContain(q.answer);
      else {
        expect(dust).not.toContain(q.from);
        named += 1;
        if (dust.includes(q.answer)) hiddenAnswers += 1;
      }
    }
    // Under dust or not: neither tells which tile is meant.
    expect(hiddenAnswers / named).toBeGreaterThan(0.3);
    expect(hiddenAnswers / named).toBeLessThan(0.6);
  });
});

describe('the road under a finger', () => {
  it.each([10, 20])('to %i: every tile is wide enough, and a press means it', (last) => {
    const road = makeRoad(last);
    expect(road.tileW).toBeGreaterThanOrEqual(44);
    for (let n = 0; n <= last; n++) expect(pressedTile(road, tileX(road, n), TILE_TOP + 40)).toBe(n);
    expect(tileX(road, 0)).toBeLessThan(tileX(road, last));
  });

  it('takes a near miss for the nearest tile, and nothing far from the road', () => {
    const road = makeRoad(10);
    expect(pressedTile(road, 10, TILE_TOP - 20)).toBe(0);
    expect(pressedTile(road, 1014, 700)).toBe(10);
    expect(pressedTile(road, 500, 300)).toBeNull();
    expect(pressedTile(road, 500, 750)).toBeNull();
    expect(pressedTile(road, 1023, 600)).toBeNull();
  });

  it('keeps the choice while a finger wobbles on an edge, and drops it off the road', () => {
    const road = makeRoad(20);
    const edge = tileX(road, 4) + road.tileW / 2;
    expect(slidTile(road, 4, edge + 3, 550)).toBe(4);
    expect(slidTile(road, 4, edge + 9, 550)).toBe(5);
    expect(slidTile(road, 4, edge, 300)).toBeNull();
    // A finger that went off may come back.
    expect(slidTile(road, null, edge + 3, 550)).toBe(5);
    expect(slidTile(road, 4, 2000, 550)).toBe(20);
  });
});

describe('what Moon Hopper says', () => {
  const groups = moonHopperLines();
  const listed = new Map(groups.flatMap((g) => g.lines).map((l) => [l.key, l.text]));

  it('lists every task and number sentence, each key with one text', () => {
    const lines = groups.flatMap((g) => g.lines);
    expect(listed.size).toBe(lines.length);
    for (const q of KEYS.flatMap(questions)) {
      for (const line of [...taskLines(q), ...[sentenceLine(q)].filter((l) => l !== null)]) {
        expect(listed.get(line.key)).toBe(line.text);
      }
    }
    for (let n = 0; n <= 20; n++) expect(listed.get(`number-${n}`)).toBe(`${n}.`);
  });
});
