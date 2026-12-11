import { useEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { changePetForm, canAnimateEvolution, EVOLUTION_BOND, hasEvolutionBond, setEvolutionPhase, usePetArtVersion } from './petForms';
import type { Pet } from './petCatalog';
import { preloadEvolvedPet } from './PetSprite';

export type PetRoomEvolutionProps = { pet: Pet; bond: number | null };

export function PetRoomEvolution({pet, bond}: PetRoomEvolutionProps) {
  const evolved = usePetArtVersion(pet.id) === 'evolved';
  const locked = !hasEvolutionBond(bond);
  const hint = 'pet-evolution-requirement';
  const attempt = useRef<AbortController | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    setBusy(false);
    setError(false);
    if (!locked) void preloadEvolvedPet(pet).catch(() => {});
    return () => {
      attempt.current?.abort();
      attempt.current = null;
      window.clearTimeout(timer.current);
      setEvolutionPhase(pet.id);
    };
    // A locked or unmounted pet never keeps a pending form change.
  }, [pet, locked]);
  async function evolve() {
    if (attempt.current || locked || evolved || !canAnimateEvolution(pet.id)) return;
    const controller = new AbortController();
    attempt.current = controller;
    setBusy(true);
    setError(false);
    function finish() {
      setEvolutionPhase(pet.id);
      attempt.current = null;
      setBusy(false);
    }
    try {
      await preloadEvolvedPet(pet);
      if (controller.signal.aborted) return;
      if (!canAnimateEvolution(pet.id)) { finish(); return; }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        changePetForm(pet.id, 'evolved');
        finish();
        return;
      }
      setEvolutionPhase(pet.id, 'gather');
      timer.current = window.setTimeout(() => {
        if (controller.signal.aborted) return;
        if (!canAnimateEvolution(pet.id) || !changePetForm(pet.id, 'evolved')) { finish(); return; }
        setEvolutionPhase(pet.id, 'reveal');
        timer.current = window.setTimeout(finish, 780);
      }, 850);
    } catch {
      if (!controller.signal.aborted) {
        finish();
        setError(true);
      }
    }
  }
  return <div className="pet-room-forms" role="group" aria-label={pet.name+'的造型'} aria-busy={busy}>
    <button type="button" aria-pressed={!evolved} disabled={busy} onClick={() => changePetForm(pet.id, 'base')}>
      原型
    </button>
    <button type="button" aria-pressed={evolved} disabled={locked || busy} aria-describedby={locked ? hint : undefined} onClick={() => void evolve()}>
      {locked && <LockKeyhole size={14} aria-hidden="true" />}進化
    </button>
    {locked && <span id={hint} className="pet-room-form-note">親密度 {EVOLUTION_BOND} 解鎖</span>}
    {error && <span role="status" className="pet-room-evolution-error">造型載入失敗，請再試一次。</span>}
  </div>;
}
