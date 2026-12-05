import { LockKeyhole } from 'lucide-react';
import { changePetForm, EVOLUTION_BOND, hasEvolutionBond, usePetArtVersion } from './petForms';
import type { Pet } from './petCatalog';

export type PetRoomEvolutionProps = { pet: Pet; bond: number | null };

export function PetRoomEvolution({ pet, bond }: PetRoomEvolutionProps) {
  const evolved = usePetArtVersion(pet.id) === 'evolved';
  const locked = !hasEvolutionBond(bond);
  const hint = 'pet-evolution-requirement';
  return <div className="pet-room-forms" role="group" aria-label={pet.name+'的造型'}>
    <button type="button" aria-pressed={!evolved} onClick={() => changePetForm(pet.id, 'base')}>原型</button>
    <button type="button" disabled={locked} aria-pressed={evolved} aria-describedby={locked ? hint : undefined}
      onClick={() => changePetForm(pet.id, 'evolved')}>
      {locked && <LockKeyhole size={14} aria-hidden="true" />}進化
    </button>
    {locked && <span id={hint} className="pet-room-form-note">親密度 {EVOLUTION_BOND} 解鎖</span>}
  </div>;
}
