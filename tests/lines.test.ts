import { describe, expect, it } from 'vitest';
import { BADGES, badgeLine, badgeNews, howLine } from '../src/core/badges';
import { endLines, type LevelEnd } from '../src/core/endLines';
import { BUILDINGS, RANKS } from '../src/core/stars';
import type { Line } from '../src/core/voice';
import { bondItems, possibleOptions, type BondItem } from '../src/games/make10/items';
import { MAKE10_LEVELS, TAKE_LEVELS, levelItems, levelPlan } from '../src/games/make10/levels';
import { lineGroups } from '../src/games/allLines';
import { countGoneLines, countLines, heavyLines, roundLines, sumLines, takeLines } from '../src/games/make10/lines';
import { sentenceLine, taskLines, COUNT as HOP_COUNT, number as hopNumber } from '../src/games/moonhopper/lines';
import { LEVELS, questions } from '../src/games/moonhopper/questions';
import { START_LINES } from '../src/games/pushroll/lines';

const words = (lines: Line[]) => lines.map((l) => l.text).join(' ');
const bond = (have: number, target: number) => bondItems(target).find((i) => i.have === have) as BondItem;
const plainEnd: LevelEnd = { stars: 1, badges: [], rankUp: null, opened: undefined, treat: false };

describe('what Make 10 says', () => {
  it('asks for blocks when a rocket arrives, and says what to do for the first', () => {
    expect(words(roundLines(bond(3, 10), true))).toBe('Fill the rocket. We have 3. How many more to make 10?');
    expect(words(roundLines(bond(3, 10), false))).toBe('3. How many more to make 10?');
    expect(words(roundLines(bond(2, 5), false))).toBe('2. How many more to make 5?');
    expect(words(roundLines(bond(4, 7), true))).toBe('Fill the rocket. We have 4. How many more to make 7?');
  });

  it('says the number sentence of every stack, and why a wrong one does not fit', () => {
    expect(words(sumLines(bond(6, 10), 4))).toBe('6 and 4 make 10.');
    expect(words(sumLines(bond(6, 10), 3))).toBe('6 and 3 make 9. Not full yet.');
    expect(words(sumLines(bond(6, 10), 5))).toBe('6 and 5 make 11. Too many!');
  });

  it('says a sum in the same words whether it fills the rocket or not', () => {
    expect(words(sumLines(bond(4, 7), 3))).toBe('4 and 3 make 7.');
    expect(words(sumLines(bond(4, 6), 3))).toBe('4 and 3 make 7. Too many!');
    expect(words(sumLines(bond(4, 8), 3))).toBe('4 and 3 make 7. Not full yet.');
  });

  it('counts the empty spaces after two misses', () => {
    expect(words(countLines(4))).toBe('Count the empty spaces. 1. 2. 3. 4.');
  });

  it('ends a level with its stars, and no goodbye: the child may go straight on', () => {
    expect(words(endLines(plainEnd))).toBe('You earned 1 star!');
  });

  it('names the place a new building stands in', () => {
    const said = (id: string) => words(endLines({ ...plainEnd, opened: BUILDINGS.find((b) => b.id === id) }));
    expect(said('cargo-bay')).toContain('And the Moon Base has a new Cargo bay!');
    expect(said('greenhouse')).toContain('And Mars Camp has a new greenhouse!');
    expect(said('robot-workshop')).toContain('And the Ring Station has a new robot workshop!');
  });

  it('ends a level with all its news, in order', () => {
    const end = {
      stars: 3,
      badges: BADGES.filter((b) => ['making-5', 'perfect-ten'].includes(b.id)),
      rankUp: 'Explorer',
      opened: BUILDINGS[0],
      treat: true,
    };
    expect(words(endLines(end))).toBe(
      'You earned 3 stars! New badge! Making 5. Perfect ten. You are now an Explorer! ' +
        'And the Moon Base has a new Rocket pad! A family treat is waiting there!',
    );
    expect(words(endLines({ ...plainEnd, rankUp: 'Pilot' }))).toContain('You are now a Pilot!');
    expect(words(endLines({ ...plainEnd, rankUp: 'Universe Legend' }))).toContain('You are now a Universe Legend!');
  });
});

describe('the list of lines to record', () => {
  const listed = lineGroups().flatMap((g) => g.lines);

  /** Everything the games can say: every round of every level, every end of one, and the sash. */
  const said: Line[] = [
    ...Object.values(MAKE10_LEVELS).flatMap(levelItems).flatMap((item) => [
      ...roundLines(item, true),
      ...roundLines(item, false),
      ...possibleOptions(item).flatMap((n) => sumLines(item, n)),
      ...countLines(item.need),
    ]),
    ...Object.keys(TAKE_LEVELS).flatMap((key) => levelPlan(key).items).flatMap((item) => [
      ...heavyLines(item, true),
      ...heavyLines(item, false),
      ...possibleOptions(item).flatMap((n) => takeLines(item, n)),
      ...countGoneLines(item.need),
    ]),
    ...Object.keys(LEVELS).flatMap(questions).flatMap((q) => [...taskLines(q), ...[sentenceLine(q) ?? []].flat()]),
    // The counting: hops from 1, and the numbers of the tiles passed.
    ...Array.from({ length: 21 }, (_, n) => hopNumber(n)),
    HOP_COUNT,
    ...Object.values(START_LINES),
    ...[1, 2, 3].flatMap((stars) => endLines({ ...plainEnd, stars })),
    ...RANKS.slice(1).flatMap((r) => endLines({ ...plainEnd, rankUp: r.name })),
    ...BUILDINGS.flatMap((opened) => endLines({ ...plainEnd, opened, treat: true })),
    ...badgeNews(BADGES),
    ...BADGES.flatMap((b) => [badgeLine(b), howLine(b)]),
  ];

  it('has every line the games can say, and no others', () => {
    const keys = (lines: Line[]) => [...new Set(lines.map((l) => l.key))].sort();
    expect(keys(listed)).toEqual(keys(said));
  });

  it('has each line once', () => {
    expect(new Set(listed.map((l) => l.key)).size).toBe(listed.length);
    expect(new Set(listed.map((l) => l.text)).size).toBe(listed.length);
  });

  it('never uses one key for two texts', () => {
    const texts = new Map(listed.map((l) => [l.key, l.text]));
    for (const line of said) expect(line.text, line.key).toBe(texts.get(line.key));
  });

  it('has keys that are good file names', () => {
    for (const { key } of listed) expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});
