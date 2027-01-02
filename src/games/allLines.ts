import { BADGES, badgeLine, badgeNews, howLine } from '../core/badges';
import { GAME_MORE_STARS, GAME_OPEN, GAME_TOMORROW, TREAT, buildingLine, rankLine, starsLine, type LineGroup } from '../core/endLines';
import { BUILDINGS, RANKS } from '../core/stars';
import { make10Lines } from './make10/lines';
import { plotterLines } from './plotter/lines';
import { pushRollLines } from './pushroll/lines';

/**
 * Every line there is to record, in the order worth recording: most often heard first.
 * Each game's own lines are in its folder; what several games share is put together here.
 */
export function lineGroups(): LineGroup[] {
  const make10 = make10Lines();
  const fromMake10 = BADGES.filter((b) => b.levels.some((key) => key.startsWith('make10:')));
  const badgesOf = (game: string) => BADGES.filter((b) => b.levels.some((key) => key.startsWith(`${game}:`)));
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
    { title: 'When a new game opens', lines: [GAME_TOMORROW, GAME_OPEN, GAME_MORE_STARS] },
    ...make10.wrong,
    plotterLines(),
    pushRollLines(),
    {
      title: 'The badges of the other games, and how to earn each badge',
      lines: [...badgesOf('pixel-plotter'), ...badgesOf('push-roll'), ...badgesOf('lander')].map(badgeLine).concat(BADGES.map(howLine)),
    },
  ];
}
