/** The worlds a mission can be flown on: their pull and their colours. From the weakest pull up. */
export interface World {
  name: string;
  /** Surface gravity in m/s^2. */
  g: number;
  ground: number;
  groundDark: number;
  /** Null where there is no air, and the stars show. */
  sky: number | null;
}

export const WORLDS: World[] = [
  { name: 'Moon', g: 1.62, ground: 0x4a5078, groundDark: 0x343a5c, sky: null },
  { name: 'Mars', g: 3.71, ground: 0x9c4a2f, groundDark: 0x7a3722, sky: 0x3b1f2e },
  { name: 'Earth', g: 9.81, ground: 0x3f7d4a, groundDark: 0x2f5f38, sky: 0x174a73 },
];

export function worldOf(name: string): World {
  const world = WORLDS.find((w) => w.name === name);
  if (!world) throw new Error(`Unknown world: ${name}`);
  return world;
}
