/**
 * The rule of newGames.ts, fed with what this device has stored, for a child. The hub, the end
 * of a level and the parent page all ask here. What it remembers stays on this device.
 */
import { CATALOG } from './catalog';
import { dayOf, gameGate, type Gate, type Kept } from './newGames';
import { MIN_AGE, currentId, listProfiles } from './profiles';
import { SKILLS } from './skills';
import { getStars } from './stars';
import { GAMES_PREFIX, store } from './store';

/** The last day each game was practised, here or on another device: a skill's `lastSeen` syncs. */
async function lastPractised(childId: string): Promise<Record<string, string>> {
  const days: Record<string, string> = {};
  for (const skill of await store.allSkills()) {
    if (skill.childId !== childId || !skill.lastSeen) continue;
    const day = dayOf(skill.lastSeen);
    for (const game of SKILLS.find((s) => s.id === skill.skillId)?.games ?? []) {
      if (!days[game] || day > days[game]) days[game] = day;
    }
  }
  return days;
}

/** Which of the games are open to a child today. `justPlayed` is the game whose level has this moment ended. */
export function gamesFor(childId: string, justPlayed?: string): Promise<Gate> {
  return store.atomic(async () => {
    const id = await currentId(childId);
    const age = (await listProfiles()).find((p) => p.id === id)?.age ?? MIN_AGE;
    const today = dayOf(Date.now());
    const practised = await lastPractised(id);
    // Its skills may not be written yet, and it is being played today either way.
    if (justPlayed) practised[justPlayed] = today;
    const before = await store.get<Kept>(GAMES_PREFIX + id, {});
    const gate = gameGate({ games: CATALOG, age, stars: await getStars(id), practised, kept: before, today });
    if (JSON.stringify(gate.kept) !== JSON.stringify(before)) await store.set(GAMES_PREFIX + id, gate.kept);
    return gate;
  });
}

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
