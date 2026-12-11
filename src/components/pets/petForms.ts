import { useSyncExternalStore } from 'react';
import { usePetBondStore } from '../../store/usePetBondStore';
import { usePetStore } from '../../store/usePetStore';
import type { PetId } from './petCatalog';

export const EVOLUTION_BOND = 180;
export type PetForm = 'base' | 'evolved';
export const hasEvolutionBond = (points: number | null | undefined) =>
  typeof points === 'number' && Number.isFinite(points) && points >= EVOLUTION_BOND;

const prefix = 'goodminton-pet-form-v1:';
const keyFor = (owner: string, pet: PetId) => prefix + owner + ':' + pet;
const memory = new Map<string, PetForm>();
const listeners = new Set<() => void>();
const subscribe = (callback: () => void) => {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
};
function emit() { listeners.forEach(callback => callback()); }

if (typeof window !== 'undefined') window.addEventListener('storage', (event) => {
  if (event.key === null) { memory.clear(); emit(); }
  else if (event.key.startsWith(prefix)) { memory.delete(event.key); emit(); }
});

function getForm(owner: string | null, pet: PetId): PetForm {
  if (!owner) return 'base';
  const key = keyFor(owner, pet);
  if (memory.has(key)) return memory.get(key)!;
  try { return localStorage.getItem(key) === 'evolved' ? 'evolved' : 'base'; }
  catch { return 'base'; }
}

function eligibleOwner(pet: PetId): string | null {
  const pets = usePetStore.getState();
  const bond = usePetBondStore.getState();
  return pets.owner && pets.owner === bond.owner && pets.inventory.some(item => item.pet_id === pet) &&
    hasEvolutionBond(bond.snapshot?.points[pet]) ? pets.owner : null;
}

export function getPetForm(pet: PetId): PetForm {
  return getForm(eligibleOwner(pet), pet);
}

export function usePetArtVersion(pet: PetId | null): PetForm {
  // Subscribe to eligibility changes as well as the account-scoped display preference.
  const owner = usePetStore(s => pet && s.inventory.some(item => item.pet_id === pet) ? s.owner : null);
  const allowedOwner = usePetBondStore(s =>
    pet && s.owner === owner && hasEvolutionBond(s.snapshot?.points[pet]) ? owner : null);
  return useSyncExternalStore(subscribe, () => pet ? getForm(allowedOwner, pet) : 'base', () => 'base');
}

export function changePetForm(pet: PetId, form: PetForm): boolean {
  const owner = eligibleOwner(pet);
  if (!owner) return false;
  const key = keyFor(owner, pet);
  try { localStorage.setItem(key, form); } catch { /* Keep the choice for the current session. */ }
  memory.set(key, form);
  emit();
  return true;
}

// Recheck the selected pet and authoritative eligibility before committing a delayed swap.
export function canAnimateEvolution(pet: PetId) {
  return usePetStore.getState().preferences.equipped_pet_id === pet && Boolean(eligibleOwner(pet));
}
// The room and controls read the same sequence, without saving temporary phases.
type EvolutionPhase = 'gather' | 'reveal';
let evolution: { pet: PetId; phase: EvolutionPhase } | undefined;
export function getEvolutionPhase(pet: PetId | null) {
  return evolution && evolution.pet === pet ? evolution.phase : undefined;
}
export const useEvolutionPhase = (pet: PetId | null) => useSyncExternalStore(subscribe, () => getEvolutionPhase(pet));
export function setEvolutionPhase(pet: PetId, phase?: EvolutionPhase) {
  if (!phase && evolution?.pet !== pet) return;
  evolution = phase ? {pet, phase} : undefined;
  emit();
}
