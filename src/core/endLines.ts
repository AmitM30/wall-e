import { badgeNews, type Badge } from './badges';
import type { BUILDINGS } from './stars';
import type { Line } from './voice';

/** What is said when a level ends: the same in every game that has a stars screen. */

export type Building = (typeof BUILDINGS)[number];

/** What a finished level brought. */
export interface LevelEnd {
  stars: number;
  badges: Badge[];
  rankUp: string | null;
  opened: Building | undefined;
  /** Whether a family treat waits at the building that opened. */
  treat: boolean;
}

/** A group of lines in the list of all there is to record. */
export interface LineGroup {
  title: string;
  lines: Line[];
}

export const TREAT: Line = { key: 'treat-waiting', text: 'A family treat is waiting there!' };

export const starsLine = (n: number): Line => ({ key: `stars-${n}`, text: `You earned ${n} ${n === 1 ? 'star' : 'stars'}!` });

export function rankLine(name: string): Line {
  const article = /^[AEIOU]/.test(name) ? 'an' : 'a';
  return { key: `rank-${name.toLowerCase().replaceAll(' ', '-')}`, text: `You are now ${article} ${name}!` };
}

export const buildingLine = (b: Building): Line => ({
  key: `building-${b.id}`,
  text: `And the Moon Base has a new ${b.name}!`,
});

export function endLines({ stars, badges, rankUp, opened, treat }: LevelEnd): Line[] {
  return [
    starsLine(stars),
    ...(badges.length > 0 ? badgeNews(badges) : []),
    ...(rankUp ? [rankLine(rankUp)] : []),
    ...(opened ? [buildingLine(opened)] : []),
    ...(treat ? [TREAT] : []),
  ];
}
