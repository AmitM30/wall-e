import { newBadges } from './badges';
import { gameById, hasEnoughStars } from './catalog';
import type { LevelEnd } from './endLines';
import { gamesFor } from './gameGate';
import { awardStars, buildingByName, buildingsOpened, familyStars, rankFor, type StarMap } from './stars';
import { getTreats } from './treats';

/** Saves the stars of a finished level, and works out what they brought. The caller syncs. */
export async function bankStars(childId: string, levelKey: string, stars: number): Promise<LevelEnd & { map: StarMap }> {
  const familyBefore = await familyStars();
  const award = await awardStars(childId, levelKey, stars);
  const before = rankFor(award.total - award.gained);
  const after = rankFor(award.total);
  const opened = buildingByName(buildingsOpened(familyBefore, familyBefore + award.gained)[0]);
  const treats = await getTreats();
  // Said once: by the level that takes its game to two thirds, if the next game was waiting for that.
  const game = gameById(levelKey.split(':')[0]);
  let newGame = false;
  if (hasEnoughStars(game, award.map) && !hasEnoughStars(game, award.before)) {
    const gate = await gamesFor(childId, game.id);
    newGame = gate.tomorrow && gate.after.includes(game.id);
  }
  return {
    newGame,
    stars,
    map: award.map,
    badges: newBadges(award.before, award.map),
    rankUp: after.index > before.index ? after.name : null,
    opened,
    treat: Boolean(opened && treats[opened.id]?.text),
  };
}
