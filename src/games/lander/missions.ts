import type { Mission } from './physics';

/**
 * The missions, in the order they are played, which is the order in core/catalog.ts. Each one
 * changes exactly one thing, so the player can feel what that one quantity does: start speed,
 * fuel budget, gravity, mass. A mission's number `id` is the one in its key, which never changes;
 * the number a child sees is its place in the catalogue.
 * Goals, hints and paper questions keep to the words of the mission's stage:
 * tests/landerWords.test.ts checks them.
 * tests/lander.test.ts proves each is solvable.
 */
/** The key a mission's stars are kept by. */
export const missionKey = (m: Mission): string => `lander:${m.id}`;

export function missionByKey(key: string): Mission {
  const mission = MISSIONS.find((m) => missionKey(m) === key);
  if (!mission) throw new Error(`Unknown mission: ${key}`);
  return mission;
}

export const MISSIONS: Mission[] = [
  {
    id: 1,
    name: 'First landing',
    stage: 1,
    body: 'Moon',
    g: 1.62,
    mass: 1000,
    thrust: 4000,
    h0: 30,
    v0: 0,
    tank: 12,
    safeSpeed: 2,
    par: 3 / 8,
    goal: 'Land softly.',
    hint: 'The engine slows your fall. Start it before it is too late.',
    skillId: 'forces-thrust',
    difficulty: 950,
  },
  {
    id: 2,
    name: 'Coming in hot',
    stage: 1,
    body: 'Moon',
    g: 1.62,
    mass: 1000,
    thrust: 4000,
    h0: 60,
    v0: -6,
    tank: 12,
    safeSpeed: 2,
    par: 1 / 2,
    goal: 'You start already falling. Land softly.',
    hint: 'The faster you fall, the longer the engine has to burn.',
    skillId: 'forces-thrust',
    difficulty: 1050,
  },
  {
    id: 3,
    name: 'Half a tank',
    stage: 1,
    body: 'Moon',
    g: 1.62,
    mass: 1000,
    thrust: 4000,
    h0: 40,
    v0: 0,
    tank: 10,
    safeSpeed: 2,
    par: 3 / 8,
    fuelLimit: 1 / 2,
    goal: 'Land softly, and keep 1/2 of the fuel.',
    hint: 'One late burn uses less fuel than many early ones.',
    paper: {
      q: 'The tank holds 10 seconds of burn. You burned for 4 seconds. What fraction is left?',
      a: '6/10 = 3/5 left.',
    },
    skillId: 'fractions-fuel',
    difficulty: 1150,
  },
  // Stage 2. The engine is about twice the pull, and the legs take more on a world that pulls
  // harder, so that a late start is forgiven as it is on the Moon.
  {
    id: 6,
    name: 'Mars pulls harder',
    stage: 2,
    body: 'Mars',
    g: 3.71,
    mass: 1000,
    thrust: 7500,
    h0: 40,
    v0: 0,
    tank: 16,
    safeSpeed: 3,
    par: 3 / 8,
    goal: 'Gravity pulls you down. Mars pulls harder than the Moon.',
    hint: '',
    skillId: 'gravity',
    difficulty: 1160,
  },
  {
    id: 7,
    name: 'Earth pulls hardest',
    stage: 2,
    body: 'Earth',
    g: 9.81,
    mass: 1000,
    thrust: 20000,
    h0: 60,
    v0: 0,
    tank: 12,
    safeSpeed: 7,
    par: 3 / 8,
    goal: 'Gravity pulls you down. Earth pulls hardest of the three.',
    hint: '',
    skillId: 'gravity',
    difficulty: 1170,
  },
  {
    id: 4,
    name: 'Mars',
    stage: 4,
    body: 'Mars',
    g: 3.71,
    mass: 1000,
    thrust: 6000,
    h0: 40,
    v0: 0,
    tank: 10,
    safeSpeed: 2,
    par: 1 / 2,
    goal: 'Mars pulls more than twice as hard as the Moon. Land slower than 2 metres per second (2 m/s).',
    hint: 'You speed up faster here. Start the engine sooner.',
    paper: {
      q: 'Mars pulls this lander with 3710 N. The Moon pulls it with 1620 N. How much harder does Mars pull?',
      a: '3710 - 1620 = 2090 N harder.',
    },
    skillId: 'forces-thrust',
    difficulty: 1200,
  },
  {
    id: 5,
    name: 'Heavy cargo',
    stage: 5,
    body: 'Moon',
    g: 1.62,
    mass: 1600,
    thrust: 4000,
    h0: 40,
    v0: 0,
    tank: 14,
    safeSpeed: 2,
    par: 5 / 8,
    fuelLimit: 3 / 4,
    goal: 'The lander is 600 kg heavier. Land slower than 2 m/s using no more than 3/4 of the fuel.',
    hint: 'Same engine, more mass: it slows down gently. Start early.',
    paper: {
      q: 'Weight is 1600 x 1.62 = 2592 N and thrust is 4000 N. What is the acceleration while burning?',
      a: '(4000 - 2592) / 1600 = 0.88 m/s^2, upward.',
    },
    skillId: 'fractions-fuel',
    difficulty: 1250,
  },
];
