import { CLICKS, roll, type Ground, type Track, type Zone } from './physics';

/**
 * Push and Roll's levels: three pads each, one after the other. Each pad's distance comes from
 * a small set, so that a level played again is not the same. Their names and order live in
 * core/catalog.ts.
 */

/** A pad reaches this far to each side of its middle, in posts: room for one click, or two. */
export const PAD_HALF = 0.5;

interface PadChoice {
  distances: number[];
  /** 2 is the loaded cart. */
  mass?: number;
  zones?: Zone[];
}

export interface PushRollLevel {
  start: Track['start'];
  /** Whether distances are written, in metres. Not before the child has met them by feel. */
  metres: boolean;
  /** One new idea each, the level's own skill. */
  skillId: string;
  difficulty: number;
  pads: [PadChoice, PadChoice, PadChoice];
}

export interface Pad {
  track: Track;
  mass: number;
  distance: number;
}

const on = (ground: Ground): Zone[] => [{ from: 0, ground }];
/** A strip of sand across the grass. */
const strip = (from: number, length: number): Zone[] => [
  { from: 0, ground: 'grass' },
  { from, ground: 'sand' },
  { from: from + length, ground: 'grass' },
];

/** By the key a level has in the catalogue. */
export const PUSHROLL_LEVELS: Record<string, PushRollLevel> = {
  // A bigger push goes farther.
  'push-roll:1': {
    start: 'launcher',
    metres: false,
    skillId: 'push-distance',
    difficulty: 950,
    pads: [{ distances: [3, 4] }, { distances: [6, 7] }, { distances: [9, 10, 11] }],
  },
  // Rough ground slows you sooner.
  'push-roll:2': {
    start: 'launcher',
    metres: false,
    skillId: 'friction',
    difficulty: 1000,
    pads: [
      { distances: [8, 10, 12], zones: on('ice') },
      { distances: [5, 6, 7] },
      { distances: [3.25, 4.25, 5.25], zones: on('sand') },
    ],
  },
  // A heavy cart needs a bigger push: the second pad is about as far as the first, with a load.
  'push-roll:3': {
    start: 'launcher',
    metres: false,
    skillId: 'heavy-light',
    difficulty: 1025,
    pads: [
      { distances: [5, 6] },
      { distances: [4.25, 5.25], mass: 2 },
      { distances: [2.25, 3.25], mass: 2 },
    ],
  },
  // A higher start rolls faster.
  'push-roll:4': {
    start: 'ramp',
    metres: true,
    skillId: 'slope-speed',
    difficulty: 1000,
    pads: [{ distances: [3, 4] }, { distances: [9, 10, 11] }, { distances: [6, 7] }],
  },
  // Down the slope, over the sand, onto the pad.
  'push-roll:5': {
    start: 'ramp',
    metres: true,
    skillId: 'slope-speed',
    difficulty: 1100,
    pads: [
      { distances: [5, 6], zones: strip(2, 1) },
      { distances: [7, 8], zones: strip(2, 2) },
      { distances: [7, 8, 9], zones: strip(2, 3) },
    ],
  },
};

/** Each pad of a level at each of its distances. */
export function padChoices(level: PushRollLevel): Pad[][] {
  return level.pads.map(({ distances, mass = 1, zones = on('grass') }) =>
    distances.map((distance) => ({ track: { start: level.start, zones }, mass, distance })),
  );
}

/**
 * Every way to draw a level's three pads in which no one pull lands two of them. Without this,
 * a child could win a level by repeating the pull that worked, and the pull that lands the
 * empty cart could land a loaded one.
 */
export function fairDraws(level: PushRollLevel): Pad[][] {
  type Draw = { pads: Pad[]; used: number[] };
  let draws: Draw[] = [{ pads: [], used: [] }];
  for (const choices of padChoices(level)) {
    const solved = choices.map((pad) => ({ pad, clicks: solvingClicks(pad) }));
    draws = draws.flatMap(({ pads, used }) =>
      solved
        .filter(({ clicks }) => !clicks.some((c) => used.includes(c)))
        .map(({ pad, clicks }) => ({ pads: [...pads, pad], used: [...used, ...clicks] })),
    );
  }
  return draws.map((d) => d.pads);
}

/** One of the fair draws, each as likely as the next: the same as drawing again until it is fair. */
export function pickPads(level: PushRollLevel, rng: () => number = Math.random): Pad[] {
  const draws = fairDraws(level);
  return draws[Math.floor(rng() * draws.length)];
}

export const onPad = (pad: Pad, x: number): boolean => Math.abs(x - pad.distance) <= PAD_HALF + 1e-9;

/** The clicks that land on this pad. */
export const solvingClicks = (pad: Pad): number[] =>
  Array.from({ length: CLICKS }, (_, i) => i + 1).filter((clicks) => onPad(pad, roll(pad.track, clicks, pad.mass).x));

/** How far the finger must be from the click it is on, in clicks, before the click changes. */
const STICKY = 0.7;

/**
 * The click a pull is on, when the finger is `at` clicks from where the cart waits. It holds on
 * to the click it has, so that a finger that slips as it lifts does not change the push.
 */
export function nextClicks(current: number, at: number): number {
  const pulled = Math.min(CLICKS, Math.max(0, at));
  return Math.abs(pulled - current) < STICKY ? current : Math.round(pulled);
}

/**
 * Whether a try moves the rating. A first miss on a pad is finding out, as the star rule says:
 * the first try counts only if it lands. If it misses, the second try is the one that counts,
 * right or wrong. So a child who lands every pad on the second try is never flagged as needing help.
 */
export const isRated = (tries: number, landed: boolean): boolean => (tries === 1 ? landed : tries === 2);

/** For one pad: 3 right first time, 2 within three tries, 1 after that. There is no fail. */
export const padStars = (tries: number): number => (tries <= 1 ? 3 : tries <= 3 ? 2 : 1);

/**
 * A level gets the middle one of its three pads: one surprise on new ground costs nothing,
 * and what was learned on the first pad counts.
 */
export const levelStars = (pads: number[]): number => [...pads].sort((a, b) => a - b)[1];
