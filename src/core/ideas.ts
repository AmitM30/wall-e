/**
 * The ideas the games teach, in the order each path teaches them, for the lists a
 * parent reads. Like a badge, where a child stands with an idea is worked out from
 * the stars, and never stored or sent.
 */
import { PATHS, type PathId } from './catalog';
import type { StarMap } from './stars';

export interface Idea {
  name: string;
  path: PathId;
  /** The levels that teach it, in the order they are played. */
  levels: string[];
}

const idea = (path: PathId, name: string, ...levels: string[]): Idea => ({ name, path, levels });

/** In teaching order within each path. */
export const IDEAS: Idea[] = [
  idea('numbers', 'Making 5', 'make10:1'),
  idea('numbers', 'Making 6 to 9', 'make10:6', 'make10:7'),
  idea('numbers', 'Making 10', 'make10:2', 'make10:3', 'make10:4', 'make10:5'),
  idea('numbers', 'Take away', 'make10:8'),
  idea('numbers', 'Making 20', 'make10:9'),
  idea('numbers', 'Two taking turns', 'pattern-path:1'),
  idea('numbers', 'One comes twice', 'pattern-path:2'),
  idea('numbers', 'Three taking turns', 'pattern-path:3'),
  idea('numbers', 'What is missing', 'pattern-path:4'),
  idea('numbers', 'Patterns that grow', 'pattern-path:5'),
  idea('physics', 'Push', 'push-roll:1'),
  idea('physics', 'Friction', 'push-roll:2'),
  idea('physics', 'Heavy and light', 'push-roll:3'),
  idea('physics', 'Slope and speed', 'push-roll:4', 'push-roll:5'),
  idea('physics', 'Gravity', 'lander:6', 'lander:7'),
  idea('physics', 'Force', 'lander:8', 'lander:9'),
  idea('physics', 'Newtons', 'lander:4'),
  idea('physics', 'Net force and mass', 'lander:5'),
];

/** Levels that are in no idea on purpose: the first three missions are about speed and fuel. */
export const NOT_AN_IDEA = ['lander:1', 'lander:2', 'lander:3'];

export type IdeaState = 'not met' | 'practising' | 'learned';

/**
 * Learned with two stars on the last of its levels: the first alone does not show
 * the whole idea. Not met with no star on any of them.
 */
export function ideaState(idea: Idea, stars: StarMap): IdeaState {
  if ((stars[idea.levels[idea.levels.length - 1]] ?? 0) >= 2) return 'learned';
  return idea.levels.some((key) => (stars[key] ?? 0) > 0) ? 'practising' : 'not met';
}

/** The paths that have ideas, each with its own, in order. */
export const ideaPaths = (): { name: string; ideas: Idea[] }[] =>
  PATHS.map((p) => ({ name: p.name, ideas: IDEAS.filter((i) => i.path === p.id) })).filter((p) => p.ideas.length > 0);
