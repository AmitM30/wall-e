import { AVATARS } from './avatars';
import { joinedPlayers, olderFirst } from './join';
import { store } from './store';

/**
 * Player profiles. A profile is a tag, an age and a character: no
 * password, no email, nothing personal. Progress hangs off the profile id.
 */

export interface Profile {
  id: string;
  tag: string;
  age: number;
  avatar: number;
  createdAt: number;
  /** The older player this one was joined into. Players made before joining existed have none. */
  mergedInto?: string | null;
}

export const MIN_AGE = 4;
export const MAX_AGE = 14;
export const MAX_PROFILES = 6;

const ACTIVE_KEY = 'wall-e.activeProfile';
let active: Profile | null = null;

/** Letters, digits, spaces, - and _ only; at most 12 characters. */
export function cleanTag(raw: string): string {
  return raw
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
}

export function clampAge(age: number): number {
  if (!Number.isFinite(age)) return MIN_AGE;
  return Math.max(MIN_AGE, Math.min(MAX_AGE, Math.round(age)));
}

/** The stored list, with the players who were joined into another. Whoever writes the list keeps those. */
const allProfiles = (): Promise<Profile[]> => store.get<Profile[]>('profiles', []);

/** The players people see. Ones joined into another player are left out. */
export async function listProfiles(): Promise<Profile[]> {
  return (await allProfiles()).filter((p) => !p.mergedInto);
}

/**
 * Who a player is now: themselves, or whoever they were joined into. A game can
 * still be running as a joined player, and must go on with the child's progress.
 */
export async function currentId(id: string): Promise<string> {
  return joinedPlayers(await allProfiles()).get(id) ?? id;
}

/** Makes two players one: the newer joins the older, who gets everything both have earned. */
export async function joinPlayers(one: string, other: string): Promise<void> {
  await store.atomic(async () => {
    // A sync may have joined either of them since the parent picked them.
    const ids = [await currentId(one), await currentId(other)];
    const profiles = await allProfiles();
    const [stays, goes] = profiles.filter((p) => ids.includes(p.id)).sort(olderFirst);
    if (!goes) return;
    await store.set(
      'profiles',
      profiles.map((p) => (p === goes ? { ...p, mergedInto: stays.id } : p)),
    );
    await store.sendPlayer(goes.id);
    await store.foldJoined();
  });
}

/** What a parent or child chooses for a player, within the limits. */
const chosen = (tag: string, age: number, avatar: number) => ({
  tag: cleanTag(tag),
  age: clampAge(age),
  avatar: avatar % AVATARS.length,
});

export async function addProfile(tag: string, age: number, avatar: number): Promise<Profile> {
  const profile: Profile = {
    id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    ...chosen(tag, age, avatar),
    createdAt: Date.now(),
    mergedInto: null,
  };
  // In one go, so that players a sync brings at this moment are not written over.
  await store.atomic(async () => {
    await store.set('profiles', [...(await allProfiles()), profile]);
    await store.sendPlayer(profile.id);
  });
  return profile;
}

/** Changes a player's tag, age and character. Everything else, and all they have earned, stays. */
export async function editProfile(id: string, tag: string, age: number, avatar: number): Promise<void> {
  await store.atomic(async () => {
    // A sync may have joined this player into another since the parent opened the form.
    const now = await currentId(id);
    const profiles = await allProfiles();
    const old = profiles.find((p) => p.id === now);
    if (!old) return;
    const edited = { ...old, ...chosen(tag, age, avatar) };
    // "Save" with nothing changed is no edit: it must not undo one made on another device.
    if (edited.tag === old.tag && edited.age === old.age && edited.avatar === old.avatar) return;
    await store.set(
      'profiles',
      profiles.map((p) => (p === old ? edited : p)),
    );
    await store.sendPlayer(now);
  });
}

export function setActive(profile: Profile): void {
  active = profile;
  try {
    localStorage.setItem(ACTIVE_KEY, profile.id);
  } catch {
    // The choice still holds for this session.
  }
}

/** The player chosen on this device, restored after a reload if possible. */
export async function loadActive(): Promise<Profile | null> {
  let id = active?.id ?? null;
  try {
    id ??= localStorage.getItem(ACTIVE_KEY);
  } catch {
    // No stored choice to restore.
  }
  if (!id) return null;
  // Always from the store: the player may have been erased, updated by a sync, or joined into another.
  const now = await currentId(id);
  active = (await listProfiles()).find((p) => p.id === now) ?? null;
  if (active && now !== id) setActive(active);
  return active;
}

/** For game scenes, which only ever start after a player has been chosen. */
export function currentProfile(): Profile {
  if (!active) throw new Error('No active profile');
  return active;
}

export function clearActive(): void {
  active = null;
}
