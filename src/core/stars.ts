import { currentId, listProfiles } from './profiles';
import { store } from './store';

/**
 * Stars, rank and the shared Moon Base.
 *
 * Stars are the one progress number a child sees. Each level holds 0 to 3,
 * the best result is kept, and they are never lost or spent. A child's rank
 * comes from their own total; the Moon Base grows with the family's total,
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
 * Moon Base buildings, each opened by the family's combined stars.
 * The steps are steep on purpose: a building can carry a family treat, and a
 * treat should take real progress. Later ones wait for levels still to come.
 */
export const BUILDINGS = [
  { id: 'rocket-pad', name: 'Rocket pad', stars: 8 },
  { id: 'fuel-depot', name: 'Fuel depot', stars: 16 },
  { id: 'landing-dock', name: 'Landing dock', stars: 26 },
  { id: 'mars-hangar', name: 'Mars hangar', stars: 38 },
  { id: 'cargo-bay', name: 'Cargo bay', stars: 52 },
];

export async function familyStars(): Promise<number> {
  let sum = 0;
  for (const p of await listProfiles()) sum += totalStars(await getStars(p.id));
  return sum;
}

/** Names of buildings opened when the family total moves from `before` to `after`. */
export function buildingsOpened(before: number, after: number): string[] {
  return BUILDINGS.filter((b) => before < b.stars && after >= b.stars).map((b) => b.name);
}

export function buildingByName(name: string): (typeof BUILDINGS)[number] | undefined {
  return BUILDINGS.find((b) => b.name === name);
}

export function nextBuildingAt(total: number): number | null {
  return BUILDINGS.find((b) => total < b.stars)?.stars ?? null;
}
