import { store } from './store';

/**
 * Player profiles. A profile is a tag, an age and an avatar colour: no
 * password, no email, nothing personal. Progress hangs off the profile id.
 */

export interface Profile {
  id: string;
  tag: string;
  age: number;
  avatar: number;
  createdAt: number;
}

export const MIN_AGE = 4;
export const MAX_AGE = 14;
export const MAX_PROFILES = 6;
export const AVATAR_COLORS = [0x4fd1a5, 0xff7a59, 0x6cc3ff, 0xf2a93b, 0xc59bff, 0xff8fb8];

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

export async function listProfiles(): Promise<Profile[]> {
  return store.get<Profile[]>('profiles', []);
}

export async function addProfile(tag: string, age: number, avatar: number): Promise<Profile> {
  const profiles = await listProfiles();
  const profile: Profile = {
    id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    tag: cleanTag(tag),
    age: clampAge(age),
    avatar: avatar % AVATAR_COLORS.length,
    createdAt: Date.now(),
  };
  await store.set('profiles', [...profiles, profile]);
  return profile;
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
  if (active) return active;
  let id: string | null = null;
  try {
    id = localStorage.getItem(ACTIVE_KEY);
  } catch {
    id = null;
  }
  if (!id) return null;
  active = (await listProfiles()).find((p) => p.id === id) ?? null;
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
