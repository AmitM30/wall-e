import type { WireProfile, WireSkill, WireStars } from './syncContract';

/**
 * Two players who turned out to be the same child. The newer one is joined into
 * the older one, and stays in the list only to point there, so that every device
 * and the sync service learn of it. Pure: no storage, no clock.
 */

/** A player as a device may have stored them: from before joining existed, there is no mergedInto. */
type Player = Pick<WireProfile, 'id' | 'createdAt'> & { mergedInto?: string | null };

/**
 * For sorting. A join always goes from the newer player to the older one, so
 * joins made on two devices at once can never form a circle. MERGE_JOINS in
 * worker/src/db.ts holds everyone to the same rule.
 */
export function olderFirst(a: Player, b: Player): number {
  return a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);
}

/** Who each joined player is now: with C joined into B, and B into A, both are A. */
export function joinedPlayers(players: Player[]): Map<string, string> {
  const now = new Map<string, string>();
  // Oldest first, so that whoever a player was joined into is settled before they are.
  for (const p of [...players].sort(olderFirst)) {
    if (p.mergedInto) now.set(p.id, now.get(p.mergedInto) ?? p.mergedInto);
  }
  return now;
}

interface Progress {
  stars: WireStars;
  skills: WireSkill[];
}

/**
 * Moves what is under joined players to who they are now: the higher stars per
 * level and the most recently practised skill win. Hands back the very same
 * object when there is nothing to move.
 */
export function foldJoined<T extends Progress>(progress: T, joined: Map<string, string>): T {
  const isLeft = (childId: string) => joined.has(childId);
  if (!Object.keys(progress.stars).some(isLeft) && !progress.skills.some((s) => isLeft(s.childId))) return progress;

  const stars: WireStars = {};
  for (const [id, levels] of Object.entries(progress.stars)) {
    const childId = joined.get(id) ?? id;
    stars[childId] = { ...stars[childId] };
    for (const [level, count] of Object.entries(levels)) {
      stars[childId][level] = Math.max(stars[childId][level] ?? 0, count);
    }
  }

  const skills = new Map<string, WireSkill>();
  for (const s of progress.skills) {
    const childId = joined.get(s.childId) ?? s.childId;
    const key = `${childId}/${s.skillId}`;
    const other = skills.get(key);
    if (!other || s.lastSeen > other.lastSeen) skills.set(key, { ...s, childId });
  }

  return { ...progress, stars, skills: [...skills.values()] };
}

/** The first players who share a tag, oldest first: most likely one child, made on two devices. */
export function sameTag<T extends Player & { tag: string }>(players: T[]): T[] {
  const byTag = new Map<string, T[]>();
  for (const p of [...players].sort(olderFirst)) {
    const tag = p.tag.toLowerCase();
    byTag.set(tag, [...(byTag.get(tag) ?? []), p]);
  }
  return [...byTag.values()].find((group) => group.length > 1) ?? [];
}
