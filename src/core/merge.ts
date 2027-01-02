import { foldJoined, joinedPlayers, richerSkill } from './join';
import type { SyncResponse, WireProfile, WireSkill } from './syncContract';

/**
 * Folds the family's state from the sync service into what this device has.
 * What a child earned is added and raised, never replaced: they may have earned
 * something here while the request was on its way. Pure: no storage, no clock.
 */
export function mergeFamily(
  local: SyncResponse,
  server: SyncResponse,
): { merged: SyncResponse; changed: boolean } {
  let changed = false;

  const profiles = new Map(local.profiles.map((p) => [p.id, p]));
  for (const sent of server.profiles) {
    const mine = profiles.get(sent.id);
    // A join is never undone: the service may not have heard yet of one made here.
    const p: WireProfile = { ...sent, mergedInto: sent.mergedInto ?? mine?.mergedInto ?? null };
    if (mine && (Object.keys(p) as (keyof WireProfile)[]).every((k) => p[k] === mine[k])) continue;
    profiles.set(p.id, p);
    changed = true;
  }

  // Either side may still have something under a player who has become another.
  const joined = joinedPlayers([...profiles.values()]);
  const mine = foldJoined(local, joined);
  const theirs = foldJoined(server, joined);
  if (mine !== local) changed = true;

  const stars = { ...mine.stars };
  for (const [childId, levels] of Object.entries(theirs.stars)) {
    for (const [level, count] of Object.entries(levels)) {
      if (count <= (stars[childId]?.[level] ?? 0)) continue;
      stars[childId] = { ...stars[childId], [level]: count };
      changed = true;
    }
  }

  const id = (s: WireSkill) => `${s.childId}/${s.skillId}`;
  const skills = new Map(mine.skills.map((s) => [id(s), s]));
  for (const s of theirs.skills) {
    const here = skills.get(id(s));
    if (here && richerSkill(here, s) === here) continue;
    skills.set(id(s), s);
    changed = true;
  }

  // The treats are one record that parents write, so the newest write wins whole.
  let treats = local.treats;
  if (server.treats && server.treats.updatedAt > (treats?.updatedAt ?? 0)) {
    treats = server.treats;
    changed = true;
  }

  return { merged: { profiles: [...profiles.values()], stars, skills: [...skills.values()], treats }, changed };
}
