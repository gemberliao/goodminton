import manifest from './petRoomFrames.json';
import { PET_ACTION_LABELS, type PetAction, type PetId } from './petCatalog';

import { getPetForm, type PetForm } from './petForms';
export { usePetArtVersion } from './petForms';

const flightLabels: Partial<Record<PetId,string>> = {
  'little-chick': '飛行', 'inferno-dragon': '飛行', 'celestial-griffin': '滑翔', 'azure-dragon': '游空',
};

export type PetFacing = 'left' | 'right' | 'front';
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
export function getPetSprite(id: PetId, action: PetAction, form: PetForm = getPetForm(id)) {
  const pet = cast.get(ids[id])!;
  const row = manifest.actions.indexOf(action);
  const evolved = form === 'evolved';
  const frames = evolved ? manifest.frames : manifest.baseFrames;
  const asset = 'room-v2/' + pet.id;
  return {
    atlasId: pet.id,
    evolved,
    icon: asset + (evolved ? '-evo-still-v3.webp' : '-base-still-v3.webp'),
    sheet: asset + (evolved ? '-evo-v7.webp' : '-base-v3.webp'),
    matte: evolved ? asset + '-halo-matte-v13.webp' : null,
    // Only the original fire dragon sheet faces right. Its evolved art faces left.
    nativeFacing: (evolved || pet.face < 0 ? 'left' : 'right') as PetFacing,
    label: (evolved && action === 'run' ? flightLabels[id] : undefined) ?? PET_ACTION_LABELS[action], row, frames,
    exposures: pet.exposure[row], frameMs: pet.pace[row] / frames,
    duration: pet.pace[row], atlasFrames: manifest.frames, loop: action !== 'jump',
  };
}
