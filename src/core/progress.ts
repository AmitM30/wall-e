import { kFor, updateTheta } from './elo';
import { currentId } from './profiles';
import { skillById } from './skills';
import { store, type SkillState } from './store';

const DAY = 24 * 60 * 60 * 1000;
/** Spaced review after mastery: 1, 3, 7, 14, 30 days. */
export const REVIEW_DAYS = [1, 3, 7, 14, 30];
/** Mastery needs at least this many recent first tries, which is one level of Make 10, and 80% of them right. */
export const MIN_RECENT = 6;
export const MASTERY_ACCURACY = 0.8;

export function newSkillState(childId: string, skillId: string): SkillState {
  return {
    childId,
    skillId,
    theta: skillById(skillId).startTheta,
    attempts: 0,
    lastSeen: 0,
    nextReview: null,
    reviewStep: 0,
    state: 'new',
    recent: [],
  };
}

export function recentAccuracy(s: SkillState): number {
  if (s.recent.length === 0) return 0;
  return s.recent.reduce((a, b) => a + b, 0) / s.recent.length;
}

/** The state in a parent's words: the stored one, or a flag when most first tries go wrong. */
export function stateLabel(s: SkillState): string {
  return s.recent.length >= 6 && recentAccuracy(s) < 0.5 ? 'needs help' : s.state;
}

/**
 * Fold one first-try result into a skill state. Pure: no storage, no clock.
 * Mastery is sticky; after it, correct reviews step the schedule forward and
 * a miss restarts it.
 */
export function applyAttempt(
  s: SkillState,
  difficulty: number,
  correct: boolean,
  now: number,
): { next: SkillState; newlyMastered: boolean } {
  const skill = skillById(s.skillId);
  const theta = updateTheta(s.theta, difficulty, correct, kFor(s.attempts));
  const recent = [...s.recent, correct ? 1 : 0].slice(-10);
  const next: SkillState = { ...s, theta, recent, attempts: s.attempts + 1, lastSeen: now };

  if (s.state === 'mastered') {
    const due = s.nextReview !== null && now >= s.nextReview;
    if (!correct) {
      // A miss restarts the schedule: see it again tomorrow.
      next.reviewStep = 0;
      next.nextReview = now + REVIEW_DAYS[0] * DAY;
    } else if (due) {
      // Only a review that was actually due stretches the gap.
      next.reviewStep = Math.min(s.reviewStep + 1, REVIEW_DAYS.length - 1);
      next.nextReview = now + REVIEW_DAYS[next.reviewStep] * DAY;
    }
    return { next, newlyMastered: false };
  }

  const accuracy = recent.reduce((a, b) => a + b, 0) / recent.length;
  const mastered =
    recent.length >= MIN_RECENT && accuracy >= MASTERY_ACCURACY && theta >= skill.masteryTheta;
  next.state = mastered ? 'mastered' : 'practising';
  if (mastered) {
    next.reviewStep = 0;
    next.nextReview = now + REVIEW_DAYS[0] * DAY;
  }
  return { next, newlyMastered: mastered };
}

export async function getSkillState(childId: string, skillId: string): Promise<SkillState> {
  const id = await currentId(childId);
  return (await store.getSkill(id, skillId)) ?? newSkillState(id, skillId);
}

export interface AttemptInput {
  childId: string;
  skillId: string;
  itemKey: string;
  difficulty: number;
  correct: boolean;
  /** Only first tries move the rating, so guessing cannot farm mastery. */
  firstTry: boolean;
  responseMs: number;
  gameId: string;
}

export function recordAttempt(
  a: AttemptInput,
): Promise<{ state: SkillState; newlyMastered: boolean }> {
  const now = Date.now();
  // In one go: if a join landed in between, the skill would start from nothing, and this try would be lost in the fold.
  return store.atomic(async () => {
    await store.addAttempt({
      childId: await currentId(a.childId),
      skillId: a.skillId,
      itemKey: a.itemKey,
      correct: a.correct,
      firstTry: a.firstTry,
      responseMs: Math.round(a.responseMs),
      gameId: a.gameId,
      ts: now,
    });
    const current = await getSkillState(a.childId, a.skillId);
    if (!a.firstTry) return { state: current, newlyMastered: false };
    const { next, newlyMastered } = applyAttempt(current, a.difficulty, a.correct, now);
    await store.putSkill(next);
    return { state: next, newlyMastered };
  });
}
