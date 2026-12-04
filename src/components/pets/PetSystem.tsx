import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuthSession } from '../../auth/AuthSessionProvider';
import { useAppStore } from '../../store/useAppStore';
import { usePetStore } from '../../store/usePetStore';
import { PetCompanion } from './PetCompanion';
import { usePetBond } from '../../store/usePetBond';
import { PET_BOND_MATCH } from './petBond';
import { PetSprite } from './PetSprite';
import { findPet } from './petCatalog';

const PetPanel = lazy(() => import('./PetPanel'));

export function PetSystem() {
  const { status } = useAuthSession();
  const profileId = useAppStore((state) => state.currentUser.id);
  const [celebration,setCelebration]=useState<{petId:string;win:boolean;points:number}|null>(null);
  const userId = status === 'authenticated' ? profileId : null;
  const owner = usePetStore((state) => state.owner);
  const panel = usePetStore((state) => state.panel);
  const preferences = usePetStore((state) => state.preferences);
  const progress = usePetBond((state)=>state.pets);
  const pet = owner === userId && preferences.visible ? findPet(preferences.equipped_pet_id) : undefined;

  useEffect(() => {
    const { refresh, setOwner } = usePetStore.getState();
    setOwner(userId || null);
    const bond = usePetBond.getState();
    bond.setOwner(userId || null);
    setCelebration(null);
    if (!userId) return;
    const visibility = () => {
      document.documentElement.toggleAttribute('data-pet-background', document.hidden);
      if (!document.hidden) { void refresh(); void bond.refresh(); }
    };
    const match = async (event:Event) => {
      const result=(event as CustomEvent<{win:boolean;owner:string}>).detail;
      if(result?.owner!==userId)return;
      const before=usePetBond.getState();
      const isFirst=!before.today.match;
      const equipped=usePetStore.getState().preferences;
      if(!equipped.visible||!equipped.equipped_pet_id)return;
      const petId=equipped.equipped_pet_id;
      if(!(await bond.refresh())||usePetBond.getState().owner!==userId)return;
      const now=usePetBond.getState();
      const points=now.pets[petId]?.points??0;
      if (points>=50 || (isFirst&&now.today.match===petId)) setCelebration({petId,win:result.win,points});
    };
    const dayKey = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    let day = dayKey();
    const daily = window.setInterval(()=>{
      const next=dayKey();
      if(next!==day&&!document.hidden) {
        day=next;
        void bond.refresh();
      }
    },60_000);
    window.addEventListener(PET_BOND_MATCH,match);
    visibility();
    document.addEventListener('visibilitychange', visibility);
    useEffect(()=>{
    if(!celebration)return;
    const timer=window.setTimeout(()=>setCelebration(null),3500);
    return ()=>window.clearTimeout(timer);
  },[celebration]);
  const cheeringPet=celebration?findPet(celebration.petId):undefined;
  return () => {
      document.removeEventListener('visibilitychange', visibility);
      document.documentElement.removeAttribute('data-pet-background');
      setOwner(null);
      bond.setOwner(null);
      window.removeEventListener(PET_BOND_MATCH,match);
      window.clearInterval(daily);
    };
  }, [userId]);

  useEffect(()=>{
    if(!celebration)return;
    const timer=window.setTimeout(()=>setCelebration(null),3500);
    return ()=>window.clearTimeout(timer);
  },[celebration]);
  const cheeringPet=celebration?findPet(celebration.petId):undefined;
  return (
    <>
      {pet && <PetCompanion key={pet.id} pet={pet} awakened={progress[pet.id]?.showAwakened} bond={progress[pet.id]?.points}/>}
      {userId&&owner===userId&&celebration&&cheeringPet&&<aside className="pet-match-cheer" role="status">
        <PetSprite pet={cheeringPet} action={celebration.win?'jump':'idle'} awakened={progress[cheeringPet.id]?.showAwakened} once={celebration.win}/>
        <span>{celebration.points>=100
          ? celebration.win?`${cheeringPet.name} 跳起來為你歡呼！`:`${cheeringPet.name} 靠了過來：下場一起加油。`
          : celebration.points>=50?`${cheeringPet.name} 跟你擊掌！`:`${cheeringPet.name} 已完成今天的陪伴對戰。`}</span>
      </aside>}
      {userId && owner === userId && panel && <Suspense fallback={null}><PetPanel /></Suspense>}
    </>
  );
}
