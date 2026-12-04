import { getPetSprite, type PetFacing } from './petAssets';
import type { Pet, PetAction, PetId } from './petCatalog';

export const PET_SLEEP_AFTER_MS = 45_000;

type Gait = 'steps' | 'hop' | 'slide' | 'heavy' | 'drift' | 'serpent' | 'burst';
type Behavior = {
  pace: readonly [walk: number, run: number];
  chance: readonly [idle: number, walk: number, run: number, jump: number];
  idleMs: number;
  gait: Gait;
};

const PET_BEHAVIOR = {
  'orange-cat': { pace: [20, 63], chance: [.44, .33, .13, .00], idleMs: 4400, gait: 'steps' },
  shiba: { pace: [26, 89], chance: [.18, .45, .33, .00], idleMs: 1800, gait: 'burst' },
  'little-chick': { pace: [19, 54], chance: [.20, .45, .19, .12], idleMs: 1650, gait: 'steps' },
  bunny: { pace: [25, 76], chance: [.18, .45, .19, .14], idleMs: 1600, gait: 'hop' },
  'red-fox': { pace: [29, 92], chance: [.21, .41, .34, .00], idleMs: 2300, gait: 'burst' },
  'frost-penguin': { pace: [16, 69], chance: [.33, .39, .23, .00], idleMs: 2800, gait: 'slide' },
  'kung-fu-panda': { pace: [13, 37], chance: [.39, .35, .14, .00], idleMs: 3440, gait: 'heavy' },
  'ghost-orb': { pace: [23, 59], chance: [.31, .47, .16, .00], idleMs: 3200, gait: 'drift' },
  'inferno-dragon': { pace: [24, 74], chance: [.30, .34, .31, .00], idleMs: 2440, gait: 'heavy' },
  'thunder-spirit': { pace: [35, 104], chance: [.15, .38, .42, .00], idleMs: 1510, gait: 'burst' },
  'aegis-turtle': { pace: [10, 29], chance: [.46, .36, .07, .00], idleMs: 4900, gait: 'heavy' },
  'moonshadow-fox': { pace: [24, 76], chance: [.30, .43, .22, .00], idleMs: 3200, gait: 'drift' },
  'celestial-griffin': { pace: [22, 80], chance: [.31, .40, .25, .00], idleMs: 3650, gait: 'steps' },
  'azure-dragon': { pace: [26, 66], chance: [.34, .43, .19, .00], idleMs: 3770, gait: 'serpent' },
  'netherflame-wolf': { pace: [27, 111], chance: [.20, .39, .38, .00], idleMs: 2070, gait: 'burst' },
  'forest-spirit-deer': { pace: [24, 82], chance: [.27, .47, .21, .00], idleMs: 3060, gait: 'steps' },
} satisfies Record<PetId, Behavior>;

export function choosePetAction(pet: Pet, awayMs: number, previous: PetAction, roll: number): PetAction {
  if (awayMs >= PET_SLEEP_AFTER_MS) return 'sleep';
  if (previous === 'sleep' || previous === 'jump') return 'idle';
  const [idle, walk, run, jump] = PET_BEHAVIOR[pet.id].chance;
  if (roll < idle) return 'idle';
  if (roll < idle + walk) return 'walk';
  if (roll < idle + walk + run) return 'run';
  if (roll < idle + walk + run + jump) return 'jump';
  return 'sleep';
}

export function petActionDuration(pet: Pet, action: PetAction, roll: number) {
  switch (action) {
    case 'idle': return PET_BEHAVIOR[pet.id].idleMs * (0.8 + roll * 0.8);
    case 'walk': return 3000 + roll * 7000;
    case 'run': return 1000 + roll * 2000;
    case 'jump': {
      const { frames, frameMs } = getPetSprite(pet.id, 'jump');
      return frames * frameMs;
    }
    case 'sleep': return 10_000 + roll * 20_000;
  }
}

export function petMovementSpeed(pet: Pet, action: PetAction, elapsedMs: number, cycleMs: number) {
  if (action !== 'walk' && action !== 'run') return 0;
  const { pace, gait } = PET_BEHAVIOR[pet.id];
  const speed = pace[action === 'walk' ? 0 : 1];
  const phase = Math.PI * 2 * (elapsedMs / cycleMs % 1);
  switch (gait) {
    case 'hop': return speed * (.35 + 1.36 * Math.max(0, Math.sin(phase - .5)));
    case 'slide': return speed * (action === 'run' ? 1.15 - .45 * (phase / (2 * Math.PI)) : .78 + .38 * Math.abs(Math.sin(phase)));
    case 'heavy': return speed * (.60 + .55 * Math.abs(Math.sin(2 * phase - .6)));
    case 'drift': return speed * (.94 + .14 * Math.sin(phase));
    case 'serpent': return speed * (.91 + .25 * Math.sin(phase - .4));
    case 'burst': return speed * (.62 + .63 * Math.pow(Math.sin(phase - .5), 2));
    case 'steps': return speed * (.80 + .36 * Math.abs(Math.sin(2 * phase)));
  }
}

export function petFacingScale(facing: PetFacing, direction: number) {
  if (facing === 'front') return 1;
  return facing === 'left' ? -direction : direction;
}

// The front / three-quarter art is asymmetric. Facing left is the neutral
// source pose for these five sheets (e.g. the cat's tail trails to the right).
export function companionFacingScale(facing: PetFacing, direction: number) {
  return petFacingScale(facing === 'front' ? 'left' : facing, direction);
}

export function directionToward(current: number, dx: number, deadZone = 2) {
  return Math.abs(dx) < deadZone ? current : dx < 0 ? -1 : 1;
}

export function movePet(x: number, direction: number, speed: number, seconds: number, min: number, max: number) {
  const next = x + direction * speed * seconds;
  if (next < min) return { x: min, direction: 1 };
  if (next > max) return { x: max, direction: -1 };
  return { x: next, direction };
}
