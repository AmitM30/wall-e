/**
 * The rule of newGames.ts, fed with what this device has stored, for a child. The hub, the end
 * of a level and the parent page all ask here. What it remembers stays on this device.
 */
import { CATALOG } from './catalog';
import { joinedPlayers } from './join';
import { dayOf, gameGate, type Gate, type Kept } from './newGames';
import { MIN_AGE, currentId, type Profile } from './profiles';
import { SKILLS } from './skills';
import type { StarMap } from './stars';
import { GAMES_PREFIX, STARS_PREFIX, store, type SkillState } from './store';

/** The last day each game was practised, here or on another device: a skill's `lastSeen` syncs. */
function lastPractised(skills: SkillState[], childId: string): Record<string, string> {
  const days: Record<string, string> = {};
  for (const skill of skills) {
    if (skill.childId !== childId || !skill.lastSeen) continue;
    const day = dayOf(skill.lastSeen);
    for (const game of SKILLS.find((s) => s.id === skill.skillId)?.games ?? []) {
      if (!days[game] || day > days[game]) days[game] = day;
    }
  }
  return days;
}

/**
 * Which of the games are open to each of these children today. All in one transaction, and what can
 * be read at once is: while the game is drawing, every read on its own can take as long as a frame.
 * `justPlayed` is the game whose level has this moment ended.
 */
export function gamesForEach(childIds: string[], justPlayed?: string): Promise<Gate[]> {
  return store.atomic(async () => {
    const [profiles, skills] = await Promise.all([store.get<Profile[]>('profiles', []), store.allSkills()]);
    // A game may go on as a player who was joined into another.
    const joined = joinedPlayers(profiles);
    const today = dayOf(Date.now());
    return Promise.all(
      childIds.map(async (childId) => {
        const id = joined.get(childId) ?? childId;
        const age = profiles.find((p) => p.id === id)?.age ?? MIN_AGE;
        const [stars, before] = await Promise.all([
          store.get<StarMap>(STARS_PREFIX + id, {}),
          store.get<Kept>(GAMES_PREFIX + id, {}),
        ]);
        const practised = lastPractised(skills, id);
        // Its skills may not be written yet, and it is being played today either way.
        if (justPlayed) practised[justPlayed] = today;
        const gate = gameGate({ games: CATALOG, age, stars, practised, kept: before, today });
        if (JSON.stringify(gate.kept) !== JSON.stringify(before)) await store.set(GAMES_PREFIX + id, gate.kept);
        return gate;
      }),
    );
  });
}

export const gamesFor = async (childId: string, justPlayed?: string): Promise<Gate> =>
  (await gamesForEach([childId], justPlayed))[0];

function change(childId: string, edit: (kept: Kept) => Kept): Promise<void> {
  return store.atomic(async () => {
    const key = GAMES_PREFIX + (await currentId(childId));
    await store.set(key, edit(await store.get<Kept>(key, {})));
  });
}

/** These games have unwrapped on the hub, in front of the child: they do not do it again. */
export const markUnwrapped = (childId: string, gameIds: string[]): Promise<void> =>
  change(childId, (kept) => ({ ...kept, wrapped: (kept.wrapped ?? []).filter((id) => !gameIds.includes(id)) }));

/** A parent's "Open now". */
export const openNow = (childId: string, gameId: string): Promise<void> =>
  change(childId, (kept) => ({ ...kept, open: [...new Set([...(kept.open ?? []), gameId])] }));
