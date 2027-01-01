import { store } from './store';

/**
 * Family treats. A parent writes one treat per Moon Base building ("pizza
 * night"). The children see a wrapped gift until the family's stars open the
 * building; then the gift can be opened, and a parent marks it as given.
 * Treats are earned together and only by learning: never per child, never
 * for time played.
 */

export interface Treat {
  text: string;
  given: boolean;
}

export type Treats = Record<string, Treat>;

export type TreatState = 'none' | 'wrapped' | 'ready' | 'given';

export const TREAT_MAX = 40;

export function cleanTreat(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, TREAT_MAX);
}

/** Where a building's treat stands, given the family's stars. */
export function treatState(treat: Treat | undefined, buildingStars: number, familyStars: number): TreatState {
  if (!treat || treat.text === '') return 'none';
  if (familyStars < buildingStars) return 'wrapped';
  return treat.given ? 'given' : 'ready';
}

export async function getTreats(): Promise<Treats> {
  return store.get<Treats>('treats', {});
}

/** Set or clear a building's treat. Changing the text makes it "not given" again. */
export async function setTreat(buildingId: string, raw: string): Promise<Treats> {
  const treats = { ...(await getTreats()) };
  const text = cleanTreat(raw);
  if (text === '') delete treats[buildingId];
  else if (treats[buildingId]?.text !== text) treats[buildingId] = { text, given: false };
  await store.set('treats', treats);
  return treats;
}

export async function markGiven(buildingId: string, given: boolean): Promise<Treats> {
  const treats = { ...(await getTreats()) };
  if (treats[buildingId]) treats[buildingId] = { ...treats[buildingId], given };
  await store.set('treats', treats);
  return treats;
}
