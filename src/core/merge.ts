import { foldJoined, joinedPlayers, richerSkill } from './join';
import type { SyncResponse, WireProfile, WireSkill } from './syncContract';

/** Whether two copies of a player say the same, in any field order. */
const samePlayer = (a: WireProfile, b: WireProfile): boolean =>
  (Object.keys(a) as (keyof WireProfile)[]).every((k) => a[k] === b[k]);

/**
 * Which players a device still has to send, once a sync that sent `sent` is
 * answered. One that arrived, and has not changed here since, waits no longer.
 * One the answer does not have, or whose join it does not have, waits: the
 * service never heard of it, or its online copy was started afresh. `more` is
 * true if one of those was not in the request as it is now, so another one can
 * help. Pure.
 */
export function stillToSend(
  waiting: string[],
  sent: WireProfile[],
  here: WireProfile[],
  answer: WireProfile[],
): { waiting: string[]; more: boolean } {
  const now = new Map(here.map((p) => [p.id, p]));
  const theirs = new Map(answer.map((p) => [p.id, p]));
  const arrived = new Set(sent.filter((p) => now.has(p.id) && samePlayer(p, now.get(p.id)!)).map((p) => p.id));
  const missing = here
    .filter((p) => !theirs.has(p.id) || (p.mergedInto && !theirs.get(p.id)!.mergedInto))
    .map((p) => p.id);
  return {
    waiting: [...new Set([...waiting.filter((id) => !arrived.has(id)), ...missing])],
    more: missing.some((id) => !arrived.has(id)),
  };
}

/**
 * Folds the family's state from the sync service into what this device has.
 * What a child earned is added and raised, never replaced: they may have earned
 * something here while the request was on its way. A player in `waiting` was
 * changed here and is still to be sent, so the tag, age and character here win
 * over the answer's. Pure: no storage, no clock.
 */
export function mergeFamily(
  local: SyncResponse,
  server: SyncResponse,
  waiting: ReadonlySet<string> = new Set(),
): { merged: SyncResponse; changed: boolean } {
  let changed = false;

  const profiles = new Map(local.profiles.map((p) => [p.id, p]));
  for (const sent of server.profiles) {
    const mine = profiles.get(sent.id);
    // A join is never undone: the service may not have heard yet of one made here.
    const p: WireProfile = { ...sent, mergedInto: sent.mergedInto ?? mine?.mergedInto ?? null };
    if (mine && waiting.has(p.id)) Object.assign(p, { tag: mine.tag, age: mine.age, avatar: mine.avatar });
    if (mine && samePlayer(p, mine)) continue;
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
