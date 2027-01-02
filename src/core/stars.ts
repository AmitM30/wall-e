import { currentId, listProfiles } from './profiles';
import { store } from './store';

/**
 * Stars, rank and the places the family builds.
 *
 * Stars are the one progress number a child sees. Each level holds 0 to 3,
 * the best result is kept, and they are never lost or spent. A child's rank
 * comes from their own total; the places grow with the family's total,
 * so siblings build it together rather than race.
 */

export type StarMap = Record<string, number>;

export const totalStars = (m: StarMap): number => Object.values(m).reduce((a, b) => a + b, 0);

export async function getStars(childId: string): Promise<StarMap> {
  return store.get<StarMap>(`stars.${await currentId(childId)}`, {});
}

/** Keep the better of the old and new result for a level. */
export function mergeStars(map: StarMap, levelKey: string, stars: number): StarMap {
  const clamped = Math.max(0, Math.min(3, Math.round(stars)));
  return { ...map, [levelKey]: Math.max(map[levelKey] ?? 0, clamped) };
}

export interface Award {
  /** The stars before this result. */
  before: StarMap;
  map: StarMap;
  /** Stars added to the child's total by this result (0 if not a new best). */
  gained: number;
  total: number;
}

export function awardStars(childId: string, levelKey: string, stars: number): Promise<Award> {
  // In one go, so that a sync or a join cannot land between the reading and the writing.
  return store.atomic(async () => {
    const before = await getStars(childId);
    const map = mergeStars(before, levelKey, stars);
    await store.set(`stars.${await currentId(childId)}`, map);
    const total = totalStars(map);
    return { before, map, gained: total - totalStars(before), total };
  });
}

export interface Rank {
  index: number;
  name: string;
  /** Stars needed for the next rank, or null at the top. */
  nextAt: number | null;
  nextName: string | null;
  /** 0 to 1 progress from this rank to the next. */
  progress: number;
}

export const RANKS = [
  { name: 'Cadet', stars: 0 },
  { name: 'Explorer', stars: 3 },
  { name: 'Pilot', stars: 7 },
  { name: 'Captain', stars: 11 },
  { name: 'Commander', stars: 15 },
  { name: 'Star Legend', stars: 24 },
  { name: 'Nova Pilot', stars: 36 },
  { name: 'Galaxy Captain', stars: 50 },
  { name: 'Cosmic Commander', stars: 68 },
  { name: 'Universe Legend', stars: 90 },
];

export function rankFor(total: number): Rank {
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) if (total >= RANKS[i].stars) index = i;
  const next = RANKS[index + 1];
  const here = RANKS[index].stars;
  return {
    index,
    name: RANKS[index].name,
    nextAt: next ? next.stars : null,
    nextName: next ? next.name : null,
    progress: next ? (total - here) / (next.stars - here) : 1,
  };
}

/**
 * The places the family builds, in order, each of five buildings opened by the
 * family's combined stars. A place starts when the one before it is complete.
 * The steps are steep on purpose: a building can carry a family treat, and a
 * treat should take real progress. Later ones wait for levels still to come.
 * `called` is the name as it stands in a sentence. A building's id is the key
 * of its saved treat, so an id never changes.
 */
export const PLACES = [
  {
    id: 'moon-base',
    name: 'Moon Base',
    called: 'the Moon Base',
    buildings: [
      { id: 'rocket-pad', name: 'Rocket pad', stars: 8 },
      { id: 'fuel-depot', name: 'Fuel depot', stars: 16 },
      { id: 'landing-dock', name: 'Landing dock', stars: 26 },
      { id: 'mars-hangar', name: 'Mars hangar', stars: 38 },
      { id: 'cargo-bay', name: 'Cargo bay', stars: 52 },
    ],
  },
  {
    id: 'mars-camp',
    name: 'Mars Camp',
    called: 'Mars Camp',
    buildings: [
      { id: 'habitat-dome', name: 'Habitat dome', stars: 70 },
      { id: 'rover-garage', name: 'Rover garage', stars: 88 },
      { id: 'greenhouse', name: 'Greenhouse', stars: 106 },
      { id: 'water-tower', name: 'Water tower', stars: 124 },
      { id: 'radio-mast', name: 'Radio mast', stars: 142 },
    ],
  },
  {
    id: 'ring-station',
    name: 'Ring Station',
    called: 'the Ring Station',
    buildings: [
      { id: 'docking-arm', name: 'Docking arm', stars: 162 },
      { id: 'solar-wing', name: 'Solar wing', stars: 182 },
      { id: 'star-window', name: 'Star window', stars: 202 },
      { id: 'garden-pod', name: 'Garden pod', stars: 222 },
      { id: 'robot-workshop', name: 'Robot workshop', stars: 242 },
    ],
  },
];

export type Place = (typeof PLACES)[number];
export type Building = Place['buildings'][number];

/** Every building of every place, cheapest first. */
export const BUILDINGS: Building[] = PLACES.flatMap((p) => p.buildings);

export async function familyStars(): Promise<number> {
  let sum = 0;
  for (const p of await listProfiles()) sum += totalStars(await getStars(p.id));
  return sum;
}

/** Names of buildings opened when the family total moves from `before` to `after`. */
export function buildingsOpened(before: number, after: number): string[] {
  return BUILDINGS.filter((b) => before < b.stars && after >= b.stars).map((b) => b.name);
}

export function buildingByName(name: string): Building | undefined {
  return BUILDINGS.find((b) => b.name === name);
}

export function nextBuildingAt(total: number): number | null {
  return BUILDINGS.find((b) => total < b.stars)?.stars ?? null;
}

export function placeOf(buildingId: string): Place {
  return PLACES.find((p) => p.buildings.some((b) => b.id === buildingId)) as Place;
}

/** Which place the family is building now, as an index into PLACES: the last one once all are complete. */
export function placeAt(total: number): number {
  const i = PLACES.findIndex((p) => p.buildings.some((b) => total < b.stars));
  return i < 0 ? PLACES.length - 1 : i;
}

/**
 * Which place the hub shows, given the one being built (`building`), the one last
 * shown as being built (`seen`, null if never) and the one on show before a redraw
 * (`onShow`, null on a new visit). A place just completed is shown once more, so
 * that the child sees its last building, and a redraw never swaps places in front
 * of them. `justDone` says that the way on is news; `seen` is what to remember.
 */
export function hubPlace(building: number, seen: number | null, onShow: number | null) {
  const last = seen ?? building;
  const show = Math.min(onShow ?? last, building);
  // A child who has gone further back has not seen the completed place yet.
  const saw = show >= Math.min(last, building);
  return { show, justDone: saw && show < building, seen: saw ? building : last };
}
