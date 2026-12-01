import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOSS_AWAKENING_MS, INFERNO_CHARGE_MS, beginBossAwakening, blockGuardianSmash,
  chooseBossDefense, chooseControlReturn, completeBossAwakening, createBossDraw, getBossDefenseTuning, getBossFlightDuration,
  getBossTimingEffects, guardianCanBlockSmash, hasThunderReturnProtection, registerInfernoReturn, startBossMatch,
  type BossOpponent,
} from '../src/components/common/shuttleBoss';
import { getGameRules } from '../src/components/common/shuttleGameRules';

const match = (opponent: BossOpponent) => ({ ...startBossMatch(opponent), controlLane: 0 });

test('opponents repeat only after all three have appeared, with no back-to-back repeats', () => {
  const rolls = [0, 0, 0.9, 0, 0, 0.9, 0.9, 0.9, 0];
  let index = 0;
  const draw = createBossDraw(() => rolls[index++ % rolls.length]);
  const opponents = Array.from({ length: 12 }, draw);
  for (let start = 0; start < opponents.length; start += 3) {
    assert.deepEqual(new Set(opponents.slice(start, start + 3)), new Set(['power', 'control', 'defense']));
  }
  assert.ok(opponents.slice(1).every((opponent, i) => opponent !== opponents[i]));
});

test('boss matches are first to five and award five coins', () => {
  assert.equal(getGameRules('boss').pointsToWin, 5);
  assert.equal(getGameRules('boss').winCoins, 5);
  assert.equal(getGameRules('hard').pointsToWin, 3);
  assert.equal(getGameRules('easy').winCoins, 1);
});

test('Inferno and Guardian use faster basic returns, and Thunder awakens at 1.3 times its opening speed', () => {
  assert.equal(getBossFlightDuration(360, match('power')), 360 / 1.15);
  assert.equal(getBossFlightDuration(360, match('power'), 'fireball'), 360 / 1.45);
  assert.equal(getBossFlightDuration(360, match('defense'), 'guardian-smash'), 450);
  const control = match('control');
  const openingDuration = getBossFlightDuration(900, control, 'thunder-drive');
  assert.equal(openingDuration, 900 / 1.10);
  control.awakened = true;
  assert.ok(Math.abs(getBossFlightDuration(900, control, 'thunder-drive') - openingDuration / 1.30) < 1e-10);
  assert.equal(getBossFlightDuration(900, match('defense')), 900 / 1.15);
  assert.equal(getBossFlightDuration(900, match('defense'), 'blue-white'), 900 / 1.15);
  assert.equal(getBossFlightDuration(900, null), 900);
});

test('the control opponent uses four flat-drive lanes before targeting the actual player position', () => {
  const control = match('control');
  assert.deepEqual(Array.from({ length: 4 }, () => chooseControlReturn(control, 0.8, 0.4)), [
    { targetDepth: 0.16, targetY: 0.22 }, { targetDepth: 0.86, targetY: 0.78 },
    { targetDepth: 0.16, targetY: 0.78 }, { targetDepth: 0.86, targetY: 0.22 },
  ]);
  control.awakened = true;
  assert.deepEqual(chooseControlReturn(control, 0.2, 0.4), { targetDepth: 0.86, targetY: 0.84 });
  assert.deepEqual(chooseControlReturn(control, 0.8, 0.09), { targetDepth: 0.16, targetY: 0.16 });
});

test('Thunder protects only the first five returns of each awakened rally', () => {
  const thunder = match('control');
  assert.equal(hasThunderReturnProtection(thunder, 0), false);
  assert.ok(beginBossAwakening(thunder, 3, 0));
  assert.ok(completeBossAwakening(thunder, BOSS_AWAKENING_MS));
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((returns) => hasThunderReturnProtection(thunder, returns)),
    [true, true, true, true, true, false, false]);
  assert.equal(hasThunderReturnProtection(thunder, 0), true);
  assert.equal(hasThunderReturnProtection({ ...thunder, opponent: 'power' }, 0), false);
  assert.equal(hasThunderReturnProtection(null, 0), false);
});

test('Thunder and Inferno both get faster movement and fewer random defensive misses', () => {
  const standard = getBossDefenseTuning(null);
  for (const opponent of ['power', 'control'] as const) {
    const tuning = getBossDefenseTuning(match(opponent));
    assert.ok(tuning.movementScale > standard.movementScale);
    assert.ok(tuning.missScale < standard.missScale);
  }
});

test('the guardian is easier to beat before awakening and retains its shield and post-break tuning', () => {
  const guardian = match('defense');
  assert.deepEqual(getBossDefenseTuning(guardian), { movementScale: 1.02, missScale: 1.05, attackMissScale: 0.80 });
  assert.ok(beginBossAwakening(guardian, 3, 0));
  assert.ok(completeBossAwakening(guardian, BOSS_AWAKENING_MS));
  assert.deepEqual(getBossDefenseTuning(guardian), { movementScale: 1.18, missScale: 0.85, attackMissScale: 0.38 });
  for (let i = 0; i < 3; i += 1) blockGuardianSmash(guardian, true);
  assert.deepEqual(getBossDefenseTuning(guardian), { movementScale: 1.18, missScale: 0.85, attackMissScale: 1 });
});

test('the defender rolls 30%, 50%, then 30% for blue-white and chooses other shots by situation', () => {
  const guardian = match('defense');
  const ordinary = { canSmash: false, underPressure: false };
  const underPressure = { canSmash: false, underPressure: true };
  const canSmash = { canSmash: true, underPressure: false };
  const blueCount = () => Array.from({ length: 100 }, (_, i) => i / 100)
    .filter((roll) => chooseBossDefense(guardian, 'mid', underPressure, roll).effect === 'blue-white').length;
  assert.equal(blueCount(), 30);
  assert.deepEqual(chooseBossDefense(guardian, 'mid', ordinary, 0.29), { shot: 'block', effect: 'blue-white' });
  assert.deepEqual(chooseBossDefense(guardian, 'mid', ordinary, 0.30), { shot: 'drive', effect: undefined });
  assert.deepEqual(chooseBossDefense(guardian, 'front', underPressure, 0.65), { shot: 'lift', effect: 'green' });
  assert.deepEqual(chooseBossDefense(guardian, 'front', canSmash, 0.65), { shot: 'smash', effect: 'guardian-smash' });
  assert.ok(beginBossAwakening(guardian, 3, 0));
  assert.ok(completeBossAwakening(guardian, BOSS_AWAKENING_MS));
  assert.equal(blueCount(), 50);
  for (let i = 0; i < 3; i += 1) blockGuardianSmash(guardian, true);
  assert.equal(blueCount(), 30);
  assert.deepEqual(getBossTimingEffects('blue-white', false), { defensive: true, allowsPower: false });
  assert.deepEqual(getBossTimingEffects('green', false), { defensive: false, allowsPower: false });
  assert.deepEqual(getBossTimingEffects('fireball', true), { defensive: true, allowsPower: false });
  assert.deepEqual(getBossTimingEffects('guardian-smash', false), { defensive: false, allowsPower: true });
  assert.deepEqual(getBossTimingEffects(null, false), { defensive: false, allowsPower: true });
});

test('only the player’s third point triggers the 2.2s awakening, once per match', () => {
  for (const opponent of ['power', 'control', 'defense'] as const) {
    const boss = match(opponent);
    assert.equal(beginBossAwakening(boss, 2, 0), false);
    assert.equal(beginBossAwakening(boss, 3, 0), true);
    assert.equal(beginBossAwakening(boss, 3, 100), false);
    assert.equal(completeBossAwakening(boss, BOSS_AWAKENING_MS - 1), false);
    assert.equal(boss.awakened, false);
    assert.equal(completeBossAwakening(boss, BOSS_AWAKENING_MS), true);
    assert.equal(boss.awakened, true);
    assert.equal(beginBossAwakening(boss, 3, 4000), false);
    assert.equal(match(opponent).awakeningStartedAt, null);
  }
});

test('Inferno rerolls 2–4 returns before awakening and 1–3 with half the charge afterward', () => {
  const boss = startBossMatch('power', () => 0);
  const playReturns = (count: number, nextRoll: number) =>
    Array.from({ length: count }, () => registerInfernoReturn(boss, () => nextRoll));
  assert.equal(INFERNO_CHARGE_MS.opening, 680);
  assert.equal(INFERNO_CHARGE_MS.awakened, INFERNO_CHARGE_MS.opening / 2);
  assert.deepEqual(playReturns(2, 0.5), [false, true]);
  assert.deepEqual(playReturns(3, 0.99), [false, false, true]);
  assert.deepEqual(playReturns(4, 0.99), [false, false, false, true]);
  assert.equal(boss.infernoReturnsUntilFireball, 4);
  assert.ok(beginBossAwakening(boss, 3, 0));
  assert.ok(completeBossAwakening(boss, BOSS_AWAKENING_MS, () => 0.99));
  assert.equal(boss.infernoReturnsUntilFireball, 3);
  assert.deepEqual(playReturns(3, 0), [false, false, true]);
  assert.deepEqual(playReturns(1, 0.5), [true]);
  assert.deepEqual(playReturns(2, 0), [false, true]);
});

test('Absolute Defense blocks three smashes and stays broken, ignoring other shots', () => {
  const boss = match('defense');
  assert.equal(blockGuardianSmash(boss, true), null);
  assert.ok(beginBossAwakening(boss, 3, 0));
  assert.ok(completeBossAwakening(boss, BOSS_AWAKENING_MS));
  assert.equal(boss.shieldLayers, 3);
  assert.equal(blockGuardianSmash(boss, false), null);
  assert.equal(blockGuardianSmash(boss, true), 'absorb');
  assert.equal(boss.shieldLayers, 2);
  assert.equal(blockGuardianSmash(boss, true), 'absorb');
  assert.ok(guardianCanBlockSmash(boss, true));
  assert.equal(blockGuardianSmash(boss, true), 'shield-break');
  assert.equal(boss.shieldLayers, 0);
  assert.equal(blockGuardianSmash(boss, true), null);
  assert.equal(match('defense').shieldLayers, 0);
});
