export type RallySide = 'player' | 'cpu';
export type PetRallyMood = 'point' | 'miss' | 'win' | 'loss';
export type PetRallyEvent = { id: number; mood: PetRallyMood };
export const PET_POINT_REACTION_MS = 1150;
export function petMoodForScore(side: RallySide, playerScore: number, cpuScore: number, pointsToWin: number): PetRallyMood {
  if (side === 'player') return playerScore >= pointsToWin ? 'win' : 'point';
  return cpuScore >= pointsToWin ? 'loss' : 'miss';
}
