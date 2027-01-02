import { BADGES, badgeLine, badgeNews, howLine } from '../core/badges';
import { TREAT, buildingLine, rankLine, starsLine, type LineGroup } from '../core/endLines';
import { BUILDINGS, RANKS } from '../core/stars';
import { make10Lines } from './make10/lines';
import { moonHopperLines } from './moonhopper/lines';
import { pushRollLines } from './pushroll/lines';

/**
 * Every line there is to record, in the order worth recording: most often heard first.
 * Each game's own lines are in its folder; what several games share is put together here.
 */
export function lineGroups(): LineGroup[] {
  const make10 = make10Lines();
  const fromMake10 = BADGES.filter((b) => b.levels.some((key) => key.startsWith('make10:')));
  const badgesOf = (game: string) => BADGES.filter((b) => b.levels.some((key) => key.startsWith(`${game}:`)));
  // Moon Hopper shares its numbers and many of its sums with Make 10: each is listed once.
  const listed = new Set(make10.play.concat(make10.wrong).flatMap((g) => g.lines.map((l) => l.key)));
  const moonHopper = moonHopperLines().map((g) => ({ ...g, lines: g.lines.filter((l) => !listed.has(l.key)) }));
  return [
    ...make10.play,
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
    ...make10.wrong,
    ...moonHopper,
    pushRollLines(),
    {
      title: 'The badges of the other games, and how to earn each badge',
      lines: [...badgesOf('moon-hopper'), ...badgesOf('push-roll'), ...badgesOf('lander')].map(badgeLine).concat(BADGES.map(howLine)),
    },
  ];
}
