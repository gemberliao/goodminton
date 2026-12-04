import { lazy, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuthSession } from '../../auth/AuthSessionProvider';
import { useAppStore } from '../../store/useAppStore';
import { usePetBondStore } from '../../store/usePetBondStore';
import { usePetStore } from '../../store/usePetStore';
import { PetCompanion } from './PetCompanion';
import { findPet } from './petCatalog';

const PetPanel = lazy(() => import('./PetPanel'));

export function PetSystem() {
  const { status } = useAuthSession();
  const { pathname } = useLocation();
  const profileId = useAppStore((state) => state.currentUser.id);
  const userId = status === 'authenticated' ? profileId : null;
  const owner = usePetStore((state) => state.owner);
  const panel = usePetStore((state) => state.panel);
  const preferences = usePetStore((state) => state.preferences);
  const pet = owner === userId && preferences.visible ? findPet(preferences.equipped_pet_id) : undefined;

  useEffect(() => {
    const { refresh, setOwner } = usePetStore.getState();
    setOwner(userId || null);
    usePetBondStore.getState().setOwner(userId || null);
    if (!userId) return;
    const visibility = () => {
      document.documentElement.toggleAttribute('data-pet-background', document.hidden);
      if (!document.hidden) { void refresh(); void usePetBondStore.getState().refresh(); }
    };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      document.documentElement.removeAttribute('data-pet-background');
      setOwner(null);
      usePetBondStore.getState().setOwner(null);
    };
  }, [userId]);

  return (
    <>
      {pet && pathname !== '/member/pets' && <PetCompanion key={pet.id} pet={pet} />}
      {userId && owner === userId && panel && <Suspense fallback={null}><PetPanel /></Suspense>}
    </>
  );
}
