import { describe, expect, it } from 'vitest';
import { expected, kFor, masteryPct, pickItem, updateTheta } from '../src/core/elo';
import { applyAttempt, newSkillState, REVIEW_DAYS } from '../src/core/progress';
import { MAKE10_LEVELS, levelItems } from '../src/games/make10/levels';

describe('elo', () => {
  it('gives 50% when rating equals difficulty', () => {
    expect(expected(1000, 1000)).toBeCloseTo(0.5);
  });

  it('gives about 91% when the child is 400 points above the item', () => {
    expect(expected(1400, 1000)).toBeCloseTo(10 / 11);
  });

  it('moves the rating up on a win and down on a miss', () => {
    expect(updateTheta(1000, 1000, true, 32)).toBeCloseTo(1016);
    expect(updateTheta(1000, 1000, false, 32)).toBeCloseTo(984);
  });

  it('learns fast at first, then slows', () => {
    expect(kFor(0)).toBe(32);
    expect(kFor(25)).toBe(16);
  });

  it('maps ratings onto a clamped 0-100 meter', () => {
    expect(masteryPct(900, 900, 1000)).toBe(0);
    expect(masteryPct(950, 900, 1000)).toBe(50);
    expect(masteryPct(2000, 900, 1000)).toBe(100);
    expect(masteryPct(100, 900, 1000)).toBe(0);
  });

  it('picks the item nearest an 80% success chance and avoids repeats', () => {
    const items = [
      { key: 'easy', difficulty: 600 },
      { key: 'right', difficulty: 760 },
      { key: 'hard', difficulty: 1300 },
    ];
    expect(pickItem(1000, items, [], () => 0).key).toBe('right');
    expect(pickItem(1000, items, ['right'], () => 0).key).toBe('easy');
  });
});

describe('mastery', () => {
  const now = 1_000_000;

  it('needs enough recent first tries before it can be mastered', () => {
    let s = newSkillState('kid', 'bonds-5');
    for (let i = 0; i < 5; i++) s = applyAttempt(s, 900, true, now).next;
    expect(s.state).toBe('practising');
  });

  /** Level 1 played as the game plays it, with the launches in `missed` wrong at the first try. */
  const playLevel1 = (launches: number, missed: number[] = []) => {
    const pool = levelItems(MAKE10_LEVELS['make10:1']);
    let s = newSkillState('kid', 'bonds-5');
    let recent: string[] = [];
    for (let i = 0; i < launches; i++) {
      const item = pickItem(s.theta, pool, recent, () => 0.5);
      recent = [...recent, item.key].slice(-2);
      s = applyAttempt(s, item.difficulty, !missed.includes(i), now).next;
    }
    return s.state;
  };

  it('masters making 5 in one clean level of six launches, which is three stars', () => {
    expect(playLevel1(6)).toBe('mastered');
  });

  it('takes a little longer after a miss', () => {
    expect(playLevel1(6, [0])).toBe('practising');
    expect(playLevel1(8, [0])).toBe('mastered');
  });

  it('masters a skill after a run of correct first tries', () => {
    let s = newSkillState('kid', 'bonds-5');
    let flagged = 0;
    for (let i = 0; i < 12; i++) {
      const r = applyAttempt(s, 880, true, now);
      s = r.next;
      if (r.newlyMastered) flagged += 1;
    }
    expect(s.state).toBe('mastered');
    expect(flagged).toBe(1);
    expect(s.nextReview).toBe(now + REVIEW_DAYS[0] * 86_400_000);
  });

  it('does not master on coin-flip accuracy', () => {
    let s = newSkillState('kid', 'bonds-10');
    for (let i = 0; i < 40; i++) s = applyAttempt(s, 1050, i % 2 === 0, now).next;
    expect(s.state).toBe('practising');
  });

  it('stretches the review gap only when a due review is answered right', () => {
    let s = newSkillState('kid', 'bonds-5');
    for (let i = 0; i < 12; i++) s = applyAttempt(s, 880, true, now).next;
    const masteredAt = s.nextReview! - REVIEW_DAYS[0] * 86_400_000;

    const sameDay = applyAttempt(s, 880, true, masteredAt + 1000).next;
    expect(sameDay.reviewStep).toBe(0);
    expect(sameDay.nextReview).toBe(s.nextReview);

    const due = s.nextReview!;
    const ok = applyAttempt(s, 880, true, due).next;
    expect(ok.reviewStep).toBe(1);
    expect(ok.nextReview).toBe(due + REVIEW_DAYS[1] * 86_400_000);

    const miss = applyAttempt(ok, 880, false, due + 5).next;
    expect(miss.reviewStep).toBe(0);
    expect(miss.state).toBe('mastered');
  });
});
