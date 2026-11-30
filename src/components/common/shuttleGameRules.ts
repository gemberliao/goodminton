import type { ShuttleGameDifficulty } from '../../types';

export const GAME_DIFFICULTIES = [
  { value: 'easy', label: '簡單', pointsToWin: 3, winCoins: 1 },
  { value: 'hard', label: '困難', pointsToWin: 3, winCoins: 3 },
  { value: 'boss', label: '魔王', pointsToWin: 5, winCoins: 5 },
] as const satisfies readonly { value: ShuttleGameDifficulty; label: string; pointsToWin: number; winCoins: number }[];

export const getGameRules = (difficulty: ShuttleGameDifficulty) =>
  GAME_DIFFICULTIES.find((rules) => rules.value === difficulty) ?? GAME_DIFFICULTIES[0];
