import { BADGES, badgeLine, badgeNews, howLine, type Badge } from '../../core/badges';
import { BUILDINGS, PLACES, RANKS, placeOf, type Building } from '../../core/stars';
import type { Line } from '../../core/voice';
import { possibleOptions, type BondItem } from './items';
import { MAKE10_LEVELS, levelItems } from './levels';

/**
 * Everything Make 10 says, as lines a parent can record one at a time.
 * A key never has two texts, and every line is in `lineGroups` below.
 */

const FILL: Line = { key: 'fill-rocket', text: 'Fill the rocket.' };
const TOO_MANY: Line = { key: 'too-many', text: 'Too many!' };
const NOT_FULL: Line = { key: 'not-full', text: 'Not full yet.' };
const COUNT: Line = { key: 'count-spaces', text: 'Count the empty spaces.' };
const TREAT: Line = { key: 'treat-waiting', text: 'A family treat is waiting there!' };

const have = (n: number): Line => ({ key: `have-${n}`, text: `We have ${n}.` });
const number = (n: number): Line => ({ key: `number-${n}`, text: `${n}.` });
const howMany = (target: number): Line => ({ key: `how-many-${target}`, text: `How many more to make ${target}?` });
const starsLine = (n: number): Line => ({ key: `stars-${n}`, text: `You earned ${n} ${n === 1 ? 'star' : 'stars'}!` });

function rankLine(name: string): Line {
  // No U: "a Universe Legend".
  const article = /^[AEIO]/.test(name) ? 'an' : 'a';
  return { key: `rank-${name.toLowerCase().replaceAll(' ', '-')}`, text: `You are now ${article} ${name}!` };
}

function buildingLine(b: Building): Line {
  const place = placeOf(b.id);
  // The Moon Base lines keep their first wording, so that a recording of one stays right.
  const name = place === PLACES[0] ? b.name : b.name.toLowerCase();
  return { key: `building-${b.id}`, text: `And ${place.called} has a new ${name}!` };
}

/** When a rocket arrives; the first of a level also says what to do. */
export function roundLines(item: BondItem, first: boolean): Line[] {
  return first ? [FILL, have(item.have), howMany(item.target)] : [number(item.have), howMany(item.target)];
}

/** One text, right or wrong: "4 and 3 make 7." fills one rocket and is too many for another. */
function sum(item: BondItem, n: number): Line {
  const total = item.have + n;
  return { key: `make-${item.have}-${n}-${total}`, text: `${item.have} and ${n} make ${total}.` };
}

/**
 * When a stack of `n` is in the tank: the number sentence, and what is wrong with it if it
 * does not fit. If it fits, the chime says so.
 */
export function sumLines(item: BondItem, n: number): Line[] {
  if (n === item.need) return [sum(item, n)];
  return [sum(item, n), n > item.need ? TOO_MANY : NOT_FULL];
}

/** The worked example after two misses. */
export function countLines(need: number): Line[] {
  return [COUNT, ...Array.from({ length: need }, (_, i) => number(i + 1))];
}

/**
 * About how long the voice takes over `countLines`: the sentence, then each number. An estimate,
 * to limit the wait for the voice: Safari does not reliably say when it has finished speaking.
 */
export const countSpeechMs = (need: number): number => 1800 + need * 600;

/** What a finished level brought. */
export interface LevelEnd {
  stars: number;
  badges: Badge[];
  rankUp: string | null;
  opened: Building | undefined;
  /** Whether a family treat waits at the building that opened. */
  treat: boolean;
}

export function endLines({ stars, badges, rankUp, opened, treat }: LevelEnd): Line[] {
  return [
    starsLine(stars),
    ...(badges.length > 0 ? badgeNews(badges) : []),
    ...(rankUp ? [rankLine(rankUp)] : []),
    ...(opened ? [buildingLine(opened)] : []),
    ...(treat ? [TREAT] : []),
  ];
}

export interface LineGroup {
  title: string;
  lines: Line[];
}

/**
 * Every line there is to record, in the order worth recording: most often heard first.
 * The groups follow the moments of a game, so that after any of them one voice says all
 * of a moment. (A wrong stack comes last: most of its sums are right for another rocket,
 * and so are in the groups before it.)
 */
export function lineGroups(): LineGroup[] {
  const oneToNine = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const sixToNine = [6, 7, 8, 9];
  const fillable = [5, ...sixToNine, 10];
  // The rockets the levels have, once each though two levels share some. From 1 in the tank upwards.
  const played = new Map(Object.values(MAKE10_LEVELS).flatMap(levelItems).map((i) => [i.key, i]));
  const items = (target: number) => [...played.values()].filter((i) => i.target === target).sort((a, b) => a.have - b.have);
  const right = (target: number) => items(target).map((i) => sum(i, i.need));
  const everySum = fillable.flatMap(items).flatMap((i) => possibleOptions(i).sort((a, b) => a - b).map((n) => sum(i, n)));
  const fillsOne = new Set(fillable.flatMap(right).map((l) => l.key));
  // By key, because two rockets can have the same wrong sum.
  const fillsNone = new Map(everySum.filter((l) => !fillsOne.has(l.key)).map((l) => [l.key, l]));
  const fromMake10 = BADGES.filter((b) => b.levels.some((key) => key.startsWith('make10:')));
  const fromLander = BADGES.filter((b) => !fromMake10.includes(b));
  return [
    { title: 'When a rocket arrives', lines: [FILL, ...fillable.map(howMany), ...oneToNine.map(have), ...oneToNine.map(number)] },
    { title: 'When the stack is right, making 5', lines: right(5) },
    { title: 'When the stack is right, making 6 to 9', lines: sixToNine.flatMap(right) },
    { title: 'When the stack is right, making 10', lines: right(10) },
    {
      title: 'When a level ends',
      lines: [
        ...[1, 2, 3].map(starsLine),
        ...badgeNews(fromMake10),
        // Nobody becomes a Cadet: it is where every player starts.
        ...RANKS.slice(1).map((r) => rankLine(r.name)),
        ...BUILDINGS.map(buildingLine),
        TREAT,
      ],
    },
    { title: 'When the stack is wrong', lines: [TOO_MANY, NOT_FULL, COUNT, ...fillsNone.values()] },
    {
      title: "Lunar Lander's badges, and how to earn each badge",
      lines: [...fromLander.map(badgeLine), ...BADGES.map(howLine)],
    },
  ];
}
