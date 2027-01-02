import { PLACES, placeAt } from './stars';
import { TREATS, TREATS_AT, store } from './store';
import { cleanTreat } from './syncContract';

export { TREAT_MAX, cleanTreat } from './syncContract';

/**
 * Family treats. A parent writes one treat per building ("pizza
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

/** Where a building's treat stands, given the family's stars. */
export function treatState(treat: Treat | undefined, buildingStars: number, familyStars: number): TreatState {
  if (!treat || treat.text === '') return 'none';
  if (familyStars < buildingStars) return 'wrapped';
  return treat.given ? 'given' : 'ready';
}

/**
 * Which place the hub shows first, as an index into PLACES: the earliest one with
 * a treat ready to open, so that it is not missed, or else the one being built.
 */
export function placeToShow(treats: Treats, familyStars: number): number {
  const ready = PLACES.findIndex((p) => p.buildings.some((b) => treatState(treats[b.id], b.stars, familyStars) === 'ready'));
  return ready < 0 ? placeAt(familyStars) : ready;
}

export async function getTreats(): Promise<Treats> {
  return store.get<Treats>(TREATS, {});
}

/**
 * Saves an edit and when it was made, because between devices the newest write
 * wins. An edit that changes nothing returns what it was given and is not
 * stamped: it must not beat a real change made on another device.
 */
function change(edit: (treats: Treats) => Treats): Promise<Treats> {
  return store.atomic(async () => {
    const before = await getTreats();
    const after = edit(before);
    if (after === before) return before;
    // Later than the version it edits, even if this device's clock runs behind the one that wrote that.
    const at = Math.max(Date.now(), (await store.get(TREATS_AT, 0)) + 1);
    await store.set(TREATS, after);
    await store.set(TREATS_AT, at);
    return after;
  });
}

/** Set or clear a building's treat. Changing the text makes it "not given" again. */
export async function setTreat(buildingId: string, raw: string): Promise<Treats> {
  const text = cleanTreat(raw);
  return change((treats) => {
    if ((treats[buildingId]?.text ?? '') === text) return treats;
    const next = { ...treats };
    if (text === '') delete next[buildingId];
    else next[buildingId] = { text, given: false };
    return next;
  });
}

export async function markGiven(buildingId: string, given: boolean): Promise<Treats> {
  return change((treats) => {
    const treat = treats[buildingId];
    if (!treat || treat.given === given) return treats;
    return { ...treats, [buildingId]: { ...treat, given } };
  });
}
