import { badgeNews, type Badge } from './badges';
import { PLACES, placeOf, type Building } from './stars';
import type { Line } from './voice';

/** What is said when a level ends: the same in every game that has a stars screen. */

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
  // No U: "a Universe Legend".
  const article = /^[AEIO]/.test(name) ? 'an' : 'a';
  return { key: `rank-${name.toLowerCase().replaceAll(' ', '-')}`, text: `You are now ${article} ${name}!` };
}

export function buildingLine(b: Building): Line {
  const place = placeOf(b.id);
  // The Moon Base lines keep their first wording, so that a recording of one stays right.
  const name = place === PLACES[0] ? b.name : b.name.toLowerCase();
  return { key: `building-${b.id}`, text: `And ${place.called} has a new ${name}!` };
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
