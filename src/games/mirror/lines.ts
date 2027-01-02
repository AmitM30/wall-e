import type { LineGroup } from '../../core/endLines';
import type { Line } from '../../core/voice';
import { PICTURES } from './pictures';

/** Everything Mirror Blocks says itself. */

export const ASK: Line = { key: 'mirror-same-side', text: 'Make the other side the same.' };
/** With two mirrors there is more than one other side. */
export const ASK_ALL: Line = { key: 'mirror-all-sides', text: 'Make all the sides the same.' };
export const FOLD: Line = { key: 'mirror-fold', text: 'Fold it!' };
export const NO_MATCH: Line = { key: 'mirror-no-match', text: 'Something does not match.' };

/** The one new idea of each level, said as it starts. */
export const IDEA_LINES: Record<string, Line> = {
  'mirror-blocks:1': { key: 'mirror-idea-mirror', text: 'This is a mirror.' },
  'mirror-blocks:2': { key: 'mirror-idea-twin', text: 'Each block has a twin on the other side.' },
  'mirror-blocks:3': { key: 'mirror-idea-colour', text: 'The colours are the same too.' },
  'mirror-blocks:4': { key: 'mirror-idea-flat', text: 'Now the mirror lies flat.' },
  'mirror-blocks:5': { key: 'mirror-idea-two', text: 'Two mirrors!' },
};

/** "An owl!", when a picture is whole. Two pictures of the same thing share a line. */
export function nameLine(name: string): Line {
  return { key: `mirror-is-${name.toLowerCase().replace(/^(a|an|the) /, '').replaceAll(/[^a-z]+/g, '-').replace(/-$/, '')}`, text: name };
}

export function mirrorLines(): LineGroup {
  const names = new Map(PICTURES.map((pic) => nameLine(pic.name)).map((line) => [line.key, line]));
  return { title: 'Mirror Blocks', lines: [...Object.values(IDEA_LINES), ASK, ASK_ALL, FOLD, NO_MATCH, ...names.values()] };
}
