import pack from './petPack.json';
import authored from './petAnimations.json';
import { PET_ACTION_LABELS, type PetAction, type PetId } from './petCatalog';

export type PetFacing = 'left' | 'right' | 'front';

export function getPetSprite(petId: PetId, action: PetAction) {
  const pet = pack.pets[petId];
  const motion = authored.pets[petId];
  const clip = motion.animations[action];
  return {
    icon: pet.icon, sheet: motion.sheetPng, columns: authored.columns, rows: authored.rows,
    nativeFacing: pet.nativeFacing as PetFacing, label: PET_ACTION_LABELS[action], row: clip.row,
    frames: clip.frameCount, frameMs: clip.frameDurationMs, loop: clip.loop,
  };
}
