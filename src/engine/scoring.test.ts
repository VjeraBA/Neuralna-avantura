import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialProgress,
  recordLevelCompletion,
  recordFinalMission,
  calculateTotalScore,
  isLevelUnlocked,
} from './scoring';

test('level unlocking follows progressive order', () => {
  let p = createInitialProgress();
  assert.equal(isLevelUnlocked(p, 1), true);
  assert.equal(isLevelUnlocked(p, 2), false);
  assert.equal(isLevelUnlocked(p, 3), false);
  assert.equal(isLevelUnlocked(p, 'final'), false);

  p = recordLevelCompletion(p, 1, {
    activityScore: 150,
    bonusScore: 50,
    quizScore: 100,
    quizCorrect: 4,
  }).next;

  assert.equal(isLevelUnlocked(p, 2), true);
  assert.equal(isLevelUnlocked(p, 3), false);
  assert.ok(p.earnedBadges.includes('neuronski-pocetnik'));
  assert.ok(p.earnedBadges.includes('brzi-ucenik'));
});

test('replay never reduces best total score', () => {
  let p = createInitialProgress();
  p = recordLevelCompletion(p, 1, {
    activityScore: 200,
    bonusScore: 60,
    quizScore: 120,
    quizCorrect: 5,
  }).next;
  assert.equal(calculateTotalScore(p), 380);

  p = recordLevelCompletion(p, 1, {
    activityScore: 100,
    bonusScore: 0,
    quizScore: 40,
    quizCorrect: 2,
  }).next;
  assert.equal(calculateTotalScore(p), 380);
});

test('completing all levels unlocks final mission and all core badges', () => {
  let p = createInitialProgress();
  p = recordLevelCompletion(p, 1, {
    activityScore: 150,
    bonusScore: 60,
    quizScore: 100,
    quizCorrect: 4,
  }).next;
  p = recordLevelCompletion(p, 2, {
    activityScore: 180,
    bonusScore: 60,
    quizScore: 100,
    quizCorrect: 4,
  }).next;
  p = recordLevelCompletion(p, 3, {
    activityScore: 220,
    bonusScore: 60,
    quizScore: 120,
    quizCorrect: 5,
  }).next;

  assert.equal(isLevelUnlocked(p, 'final'), true);
  assert.ok(p.earnedBadges.includes('eksperimentator'));
  assert.ok(p.earnedBadges.includes('ai-istrazivac'));
  assert.ok(p.earnedBadges.includes('majstor-neuronskih-mreza'));

  const finalRes = recordFinalMission(p, 300);
  assert.ok(finalRes.next.earnedBadges.includes('ai-strucnjak'));
  assert.ok(finalRes.newlyEarnedBadges.includes('ai-strucnjak'));
});
