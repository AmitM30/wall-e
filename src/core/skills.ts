/**
 * The skill graph. One node per teachable skill; games reference nodes by id.
 * Add nodes here as new games arrive. `ncert` is an approximate placement:
 * check it against the child's actual textbook.
 */

/** Ages 5-6, 7-10 and 10-12. */
export type Band = 'junior' | 'middle' | 'senior';

export interface Skill {
  id: string;
  band: Band;
  name: string;
  prereqs: string[];
  ncert: string;
  games: string[];
  startTheta: number;
  masteryTheta: number;
}

export const SKILLS: Skill[] = [
  {
    id: 'bonds-5',
    band: 'junior',
    name: 'Making 5',
    prereqs: [],
    ncert: 'Class 1, Joyful Mathematics',
    games: ['make10'],
    startTheta: 900,
    masteryTheta: 960,
  },
  {
    id: 'bonds-6-9',
    band: 'junior',
    name: 'Making 6 to 9',
    prereqs: ['bonds-5'],
    ncert: 'Class 1, Joyful Mathematics',
    games: ['make10'],
    startTheta: 925,
    masteryTheta: 1030,
  },
  {
    id: 'bonds-10',
    band: 'junior',
    name: 'Making 10',
    prereqs: ['bonds-5'],
    ncert: 'Class 1, Joyful Mathematics: Making 10',
    games: ['make10'],
    startTheta: 950,
    masteryTheta: 1100,
  },
  {
    id: 'take-away-10',
    band: 'junior',
    name: 'Take away within 10',
    prereqs: ['bonds-10'],
    ncert: 'Class 1, Joyful Mathematics',
    games: ['make10'],
    startTheta: 950,
    masteryTheta: 1060,
  },
  {
    id: 'bonds-20',
    band: 'junior',
    name: 'Making 20',
    prereqs: ['bonds-10'],
    ncert: 'Class 1, Joyful Mathematics',
    games: ['make10'],
    startTheta: 1000,
    masteryTheta: 1150,
  },
  {
    id: 'patterns-two',
    band: 'junior',
    name: 'Patterns of two taking turns',
    prereqs: [],
    ncert: 'Class 1, Joyful Mathematics: patterns',
    games: ['pattern-path'],
    startTheta: 900,
    masteryTheta: 960,
  },
  {
    id: 'patterns-twice',
    band: 'junior',
    name: 'Patterns where one comes twice',
    prereqs: ['patterns-two'],
    ncert: 'Class 1, Joyful Mathematics: patterns',
    games: ['pattern-path'],
    startTheta: 900,
    masteryTheta: 960,
  },
  {
    id: 'patterns-three',
    band: 'junior',
    name: 'Patterns of three taking turns',
    prereqs: ['patterns-two'],
    ncert: 'Class 1, Joyful Mathematics: patterns',
    games: ['pattern-path'],
    startTheta: 920,
    masteryTheta: 990,
  },
  {
    id: 'patterns-gap',
    band: 'junior',
    name: 'What is missing from a pattern',
    prereqs: ['patterns-two'],
    ncert: 'Class 1, Joyful Mathematics: patterns',
    games: ['pattern-path'],
    startTheta: 920,
    masteryTheta: 990,
  },
  {
    id: 'patterns-grow',
    band: 'junior',
    name: 'Patterns that grow',
    prereqs: ['patterns-two'],
    ncert: 'Class 1, Joyful Mathematics: patterns',
    games: ['pattern-path'],
    startTheta: 920,
    masteryTheta: 990,
  },
  {
    id: 'push-distance',
    band: 'middle',
    name: 'A bigger push goes farther',
    prereqs: [],
    ncert: 'Classes 2 to 5 (approximate): pushing and pulling',
    games: ['push-roll'],
    startTheta: 950,
    masteryTheta: 1050,
  },
  {
    id: 'friction',
    band: 'middle',
    name: 'Friction: rough ground slows sooner',
    prereqs: ['push-distance'],
    ncert: 'Classes 2 to 5 (approximate): forces around us',
    games: ['push-roll'],
    startTheta: 950,
    masteryTheta: 1050,
  },
  {
    id: 'heavy-light',
    band: 'middle',
    name: 'Heavy things need a bigger push',
    prereqs: ['push-distance'],
    ncert: 'Classes 2 to 5 (approximate): heavy and light',
    games: ['push-roll'],
    startTheta: 950,
    masteryTheta: 1050,
  },
  {
    id: 'slope-speed',
    band: 'middle',
    name: 'A higher start rolls faster',
    prereqs: ['friction'],
    ncert: 'Classes 2 to 5 (approximate): slopes and speed',
    games: ['push-roll'],
    startTheta: 950,
    masteryTheta: 1050,
  },
  {
    id: 'forces-thrust',
    band: 'senior',
    name: 'Forces: thrust against weight',
    prereqs: [],
    ncert: 'Class 8 science (forces); enrichment for Classes 5-7',
    games: ['lander'],
    startTheta: 950,
    masteryTheta: 1150,
  },
  {
    id: 'gravity',
    band: 'senior',
    name: 'Gravity: some worlds pull harder',
    prereqs: [],
    ncert: 'Class 8 science (forces); enrichment for Classes 5-7',
    games: ['lander'],
    startTheta: 950,
    masteryTheta: 1100,
  },
  {
    id: 'fractions-fuel',
    band: 'senior',
    name: 'Fractions of a whole (fuel budgets)',
    prereqs: [],
    ncert: 'Class 6, Ganita Prakash: Fractions',
    games: ['lander'],
    startTheta: 950,
    masteryTheta: 1150,
  },
];

export function skillById(id: string): Skill {
  const s = SKILLS.find((k) => k.id === id);
  if (!s) throw new Error(`Unknown skill: ${id}`);
  return s;
}
