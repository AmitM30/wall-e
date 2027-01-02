import { newBadges } from './badges';
import type { LevelEnd } from './endLines';
import { awardStars, buildingByName, buildingsOpened, familyStars, rankFor, type StarMap } from './stars';
import { getTreats } from './treats';

/**
 * Stars for a level of turns. Finishing always earns one: there is no fail state at this
 * age. Two allows one miss, a turn whose first try was wrong. Three needs every turn right
 * first time.
 */
export function starsForTurns(firstTryRight: number, turns: number): number {
  if (turns <= 0) return 0;
  const misses = turns - firstTryRight;
  if (misses <= 0) return 3;
  return misses === 1 ? 2 : 1;
}

/** Saves the stars of a finished level, and works out what they brought. The caller syncs. */
export async function bankStars(childId: string, levelKey: string, stars: number): Promise<LevelEnd & { map: StarMap }> {
  const familyBefore = await familyStars();
  const award = await awardStars(childId, levelKey, stars);
  const before = rankFor(award.total - award.gained);
  const after = rankFor(award.total);
  const opened = buildingByName(buildingsOpened(familyBefore, familyBefore + award.gained)[0]);
  const treats = await getTreats();
  return {
    stars,
    map: award.map,
    badges: newBadges(award.before, award.map),
    rankUp: after.index > before.index ? after.name : null,
    opened,
    treat: Boolean(opened && treats[opened.id]?.text),
  };
}
