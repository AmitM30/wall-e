import { describe, expect, it } from 'vitest';
import { glowsAfter } from '../src/core/glow';
import { currentProfile, addProfile, setActive } from '../src/core/profiles';
import { recordAttempt } from '../src/core/progress';

describe('the glow on the right answer', () => {
  it('never shows after a first miss, and does from the second', () => {
    expect([0, 1, 2, 3, 7].map(glowsAfter)).toEqual([false, false, true, true, true]);
  });

  it('leaves the skill rating where the first try put it', async () => {
    setActive(await addProfile('Comet', 5, 0));
    const attempt = (correct: boolean, firstTry: boolean) =>
      recordAttempt({
        childId: currentProfile().id,
        skillId: 'bonds-5',
        itemKey: 'make5:have3',
        difficulty: 850,
        correct,
        firstTry,
        responseMs: 900,
        gameId: 'make10',
      });
    const { state: afterFirst } = await attempt(false, true);
    await attempt(false, false);
    // The right stack, dragged once it glows.
    const { state } = await attempt(true, false);
    expect(state).toEqual(afterFirst);
  });
});
