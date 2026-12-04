import manifest from './petRoomFrames.json';
import { PET_ACTION_LABELS, type PetAction, type PetId } from './petCatalog';

export type PetFacing = 'left' | 'right' | 'front';
export function usePetArtVersion(_id: PetId | null) { return 'base'; }
const ids = {
  'orange-cat': 'orange_cat', shiba: 'shiba', 'little-chick': 'chick', bunny: 'bunny',
  'red-fox': 'red_fox', 'frost-penguin': 'ice_penguin', 'kung-fu-panda': 'kungfu_panda',
  'ghost-orb': 'ghost_orb', 'inferno-dragon': 'inferno_dragon', 'thunder-spirit': 'thunder_spirit',
  'aegis-turtle': 'aegis_turtle', 'moonshadow-fox': 'moon_fox', 'celestial-griffin': 'holy_griffin',
  'azure-dragon': 'azure_dragon', 'netherflame-wolf': 'nether_wolf', 'forest-spirit-deer': 'forest_deer',
} satisfies Record<PetId, string>;
const cast = new Map(manifest.characters.map(p => [p.id, p]));
export const frameWidth = manifest.frameWidth;
export const frameHeight = manifest.frameHeight;
export function getPetSprite(id: PetId, action: PetAction) {
  const pet = cast.get(ids[id])!;
  const row = manifest.actions.indexOf(action);
  const frames = manifest.baseFrames;
  return {
    icon: 'room-v2/' + pet.id + '-base-still-v3.webp',
    sheet: 'room-v2/' + pet.id + '-base-v3.webp',
    nativeFacing: (pet.face < 0 ? 'left' : 'right') as PetFacing,
    label: PET_ACTION_LABELS[action], row, frames,
    exposures: pet.exposure[row], frameMs: pet.pace[row] / frames,
    duration: pet.pace[row], atlasFrames: manifest.frames, loop: action !== 'jump',
  };
}
