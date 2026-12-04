import { LockKeyhole } from 'lucide-react';
import type { Pet } from './petCatalog';

export type PetRoomEvolutionProps = { pet: Pet; bond: number | null };

export function PetRoomEvolution({ pet }: PetRoomEvolutionProps) {
  return <div className="pet-room-forms" role="group" aria-label={pet.name+'的造型'}>
    <button type="button" aria-pressed="true">原型</button>
    <button type="button" disabled aria-pressed="false"><LockKeyhole size={14} aria-hidden="true" />進化</button>
  </div>;
}
