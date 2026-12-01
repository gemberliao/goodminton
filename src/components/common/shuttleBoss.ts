import type { BossOpponent } from '../../types';

export type { BossOpponent } from '../../types';

export const BOSS_OPPONENTS = {
  power: { label: '重砲型', title: 'INFERNO BURST' },
  control: { label: '控場型', title: 'THUNDER DOMAIN' },
  defense: { label: '防守型', title: 'ETERNAL GUARDIAN' },
} as const satisfies Record<BossOpponent, { label: string; title: string }>;

export const BOSS_AWAKENING_MS = 2200;
export const INFERNO_CHARGE_MS = { opening: 680, awakened: 340 } as const;
export const GUARDIAN_SHIELD_MAX = 3;
const GUARDIAN_AWAKENED_DEFENSE = { movementScale: 1.18, missScale: 0.85 };
const DEFENSE_TUNING = {
  standard: { movementScale: 1, missScale: 1 },
  power: { movementScale: 1.20, missScale: 0.58 },
  control: { movementScale: 1.25, missScale: 0.55 },
  guardianOpening: { movementScale: 1.02, missScale: 1.05, attackMissScale: 0.80 },
  guardianAwakened: { ...GUARDIAN_AWAKENED_DEFENSE, attackMissScale: 0.38 },
  guardianShieldBroken: { ...GUARDIAN_AWAKENED_DEFENSE, attackMissScale: 1 },
} as const;
const FIREBALL_SPEED = 1.45;
const INFERNO_BASE_SPEED = 1.15;
const THUNDER_OPENING_SPEED = 1.10;
const THUNDER_AWAKENING_MULTIPLIER = 1.30;
const THUNDER_PROTECTED_RETURNS = 5;
const GUARDIAN_BASE_SPEED = 1.15;
const GUARDIAN_SMASH_SPEED = 0.80;
export type BossShotEffect = 'fireball' | 'thunder-drive' | 'blue-white' | 'green' | 'guardian-smash';
type CourtZone = 'front' | 'mid' | 'back';

export interface BossMatch {
  opponent: BossOpponent;
  controlLane: number;
  awakeningStartedAt: number | null;
  awakened: boolean;
  shieldLayers: number;
  infernoReturnsUntilFireball: number;
}

export function getBossDefenseTuning(boss: BossMatch | null): {
  movementScale: number;
  missScale: number;
  attackMissScale?: number;
} {
  if (!boss) return DEFENSE_TUNING.standard;
  if (boss.opponent !== 'defense') return DEFENSE_TUNING[boss.opponent];
  if (!boss.awakened) return DEFENSE_TUNING.guardianOpening;
  return boss.shieldLayers > 0 ? DEFENSE_TUNING.guardianAwakened : DEFENSE_TUNING.guardianShieldBroken;
}

export function createBossDraw(random = Math.random) {
  let remaining: BossOpponent[] = [];
  let lastOpponent: BossOpponent | undefined;
  return () => {
    if (remaining.length === 0) {
      remaining = Object.keys(BOSS_OPPONENTS) as BossOpponent[];
      for (let index = remaining.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(random() * (index + 1));
        [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
      }
      if (remaining[0] === lastOpponent) {
        const swapIndex = 1 + Math.floor(random() * (remaining.length - 1));
        [remaining[0], remaining[swapIndex]] = [remaining[swapIndex], remaining[0]];
      }
    }
    const opponent = remaining.shift()!;
    lastOpponent = opponent;
    return opponent;
  };
}

const drawOpponent = createBossDraw();

function rollInfernoInterval(awakened: boolean, random: () => number) {
  return (awakened ? 1 : 2) + Math.floor(random() * 3);
}

export function startBossMatch(opponent = drawOpponent(), random = Math.random): BossMatch {
  return {
    opponent,
    controlLane: Math.floor(random() * 4),
    awakeningStartedAt: null,
    awakened: false,
    shieldLayers: 0,
    infernoReturnsUntilFireball: opponent === 'power' ? rollInfernoInterval(false, random) : 0,
  };
}

export function beginBossAwakening(boss: BossMatch, playerScore: number, now: number) {
  if (boss.awakened || boss.awakeningStartedAt !== null || playerScore !== 3) return false;
  boss.awakeningStartedAt = now;
  return true;
}

export function completeBossAwakening(boss: BossMatch, now: number, random = Math.random) {
  if (boss.awakeningStartedAt === null || now - boss.awakeningStartedAt < BOSS_AWAKENING_MS) return false;
  boss.awakeningStartedAt = null;
  boss.awakened = true;
  if (boss.opponent === 'defense') boss.shieldLayers = GUARDIAN_SHIELD_MAX;
  if (boss.opponent === 'power') boss.infernoReturnsUntilFireball = rollInfernoInterval(true, random);
  return true;
}

export function hasThunderReturnProtection(boss: BossMatch | null, completedReturns: number) {
  return boss?.opponent === 'control' && boss.awakened && completedReturns < THUNDER_PROTECTED_RETURNS;
}

export function guardianCanBlockSmash(boss: BossMatch | null, playerSmash: boolean) {
  return boss?.opponent === 'defense' && boss.shieldLayers > 0 && playerSmash;
}

export function blockGuardianSmash(boss: BossMatch | null, playerSmash: boolean) {
  if (!boss || !guardianCanBlockSmash(boss, playerSmash)) return null;
  boss.shieldLayers -= 1;
  return boss.shieldLayers === 0 ? 'shield-break' : 'absorb';
}

export function registerInfernoReturn(boss: BossMatch, random = Math.random) {
  boss.infernoReturnsUntilFireball -= 1;
  if (boss.infernoReturnsUntilFireball > 0) return false;
  boss.infernoReturnsUntilFireball = rollInfernoInterval(boss.awakened, random);
  return true;
}

export function getBossFlightDuration(duration: number, boss: BossMatch | null, effect?: BossShotEffect) {
  if (effect === 'fireball') return duration / FIREBALL_SPEED;
  if (effect === 'guardian-smash') return duration / GUARDIAN_SMASH_SPEED;
  if (boss?.opponent === 'control') {
    return duration / (THUNDER_OPENING_SPEED * (boss.awakened ? THUNDER_AWAKENING_MULTIPLIER : 1));
  }
  if (boss?.opponent === 'power') return duration / INFERNO_BASE_SPEED;
  if (boss?.opponent === 'defense') return duration / GUARDIAN_BASE_SPEED;
  return duration;
}

export function getBossTimingEffects(effect: BossShotEffect | null, powerTiming: boolean) {
  return {
    defensive: powerTiming || effect === 'blue-white',
    allowsPower: !powerTiming && effect !== 'blue-white' && effect !== 'green',
  };
}

export function chooseBossDefense(
  boss: BossMatch,
  zone: CourtZone,
  { canSmash, underPressure }: { canSmash: boolean; underPressure: boolean },
  roll: number,
) {
  const blueChance = boss.awakened && boss.shieldLayers > 0 ? 0.50 : 0.30;
  if (roll < blueChance) {
    return { shot: zone === 'front' ? 'net-shot' : 'block', effect: 'blue-white' } as const;
  }
  if (canSmash) return { shot: 'smash', effect: 'guardian-smash' } as const;
  if (underPressure) return { shot: zone === 'front' ? 'lift' : 'clear', effect: 'green' } as const;
  return { shot: zone === 'front' ? 'net-shot' : zone === 'mid' ? 'drive' : 'drop', effect: undefined } as const;
}

export function chooseControlReturn(boss: BossMatch, playerY: number, playerX: number) {
  const lane = boss.controlLane;
  boss.controlLane = (lane + 1) % 4;
  // Internal court X increases toward the net on the player's half.
  const farFromNeutral = Math.abs(playerX - 0.25) > 0.045;
  const short = boss.awakened && farFromNeutral ? playerX < 0.25 : lane % 2 === 0;
  const rightSide = boss.awakened ? playerY < 0.5 : lane === 1 || lane === 2;
  const [left, right] = boss.awakened ? [0.16, 0.84] : [0.22, 0.78];
  return { targetDepth: short ? 0.16 : 0.86, targetY: rightSide ? right : left };
}
