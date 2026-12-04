import type { Pet } from './petCatalog';
import type { PetRallyEvent } from './petRallyMood';
import { PetSprite } from './PetSprite';

export function PetRallyCompanion({ pet, event }: { pet: Pet; event: PetRallyEvent | null }) {
  const mood = event?.mood;
  const celebrates = mood === 'point' || mood === 'win';
  const isSad = mood === 'miss' || mood === 'loss';
  return <div className="pet-rally" data-mood={mood || 'idle'} aria-label={pet.name+'在場邊陪伴'}>
    <span key={'pose-' + (event?.id ?? 'idle')} className="pet-rally__pose">
      <PetSprite pet={pet} action={celebrates ? 'jump' : isSad ? 'sleep' : 'idle'} once={celebrates} frame={isSad ? 1 : undefined} actionLabel={celebrates ? '歡呼' : isSad ? '沮喪' : undefined} />
    </span>

  </div>;
}
