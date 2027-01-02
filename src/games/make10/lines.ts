import { BADGES, badgeLine, badgeNews, howLine, type Badge } from '../../core/badges';
import { BUILDINGS, PLACES, RANKS, placeOf, type Building } from '../../core/stars';
import type { Line } from '../../core/voice';
import { bondItems, possibleOptions, type BondItem } from './items';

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

function sum(item: BondItem, n: number): Line {
  const total = item.have + n;
  return {
    key: `make-${item.have}-${n}-${total}`,
    text: `${item.have} and ${n} make ${total}${n === item.need ? '!' : '.'}`,
  };
}

/** When a stack of `n` is in the tank: the number sentence, and what is wrong with it if it does not fit. */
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
 * of a moment. (A wrong stack takes two: the first is all that level 1 needs.)
 */
export function lineGroups(): LineGroup[] {
  const oneToNine = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  // From 1 in the tank upwards.
  const fives = bondItems(5).reverse();
  const tens = bondItems(10).reverse();
  const right = (items: BondItem[]) => items.map((i) => sum(i, i.need));
  const wrong = (items: BondItem[]) =>
    items.flatMap((i) => possibleOptions(i).filter((n) => n !== i.need).sort((a, b) => a - b).map((n) => sum(i, n)));
  const fromMake10 = BADGES.filter((b) => b.levels.some((key) => key.startsWith('make10:')));
  const fromLander = BADGES.filter((b) => !fromMake10.includes(b));
  return [
    { title: 'When a rocket arrives', lines: [FILL, howMany(5), howMany(10), ...oneToNine.map(have), ...oneToNine.map(number)] },
    { title: 'When the stack is right', lines: [...right(fives), ...right(tens)] },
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
    { title: 'When the stack is wrong, making 5', lines: [TOO_MANY, NOT_FULL, COUNT, ...wrong(fives)] },
    { title: 'When the stack is wrong, making 10', lines: wrong(tens) },
    {
      title: "Lunar Lander's badges, and how to earn each badge",
      lines: [...fromLander.map(badgeLine), ...BADGES.map(howLine)],
    },
  ];
}
