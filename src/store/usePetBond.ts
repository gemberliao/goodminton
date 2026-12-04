import {create} from 'zustand';
import {getSupabaseConfig,supabase} from '../lib/supabase';
import type {PetId} from '../components/pets/petCatalog';

export type BondProgress = { points:number; awakened:boolean; showAwakened:boolean };
export type BondKind = 'match'|'feed'|'catch';
export type BondSlot = 1|2|3;
type BondDecor = 'none'|'banner'|'shuttle'|'trophy';
type BondCommand = 'feed'|'catch'|'awaken'|'original'|'awakened'|'room_put'|'room_remove'|'room_decor';
type BondData = {
  pets: Partial<Record<PetId,BondProgress>>;
  today: Partial<Record<BondKind,PetId>>;
  room: Partial<Record<BondSlot,PetId>>;
  wins: number;
  decor: BondDecor;
};
type Receipt = { state:BondData; earned:number };
const empty = (): BondData => ({pets:{},today:{},room:{},wins:0,decor:'none'});
export const initialProgress: BondProgress = {points:0,awakened:false,showAwakened:false};
interface Store extends BondData {
  owner:string|null;
  ready:boolean;
  busy:boolean;
  message:string;
  setOwner:(owner:string|null)=>void;
  refresh:()=>Promise<boolean>;
  change:(pet:PetId|BondDecor|null, command:BondCommand, slot?:BondSlot)=>Promise<Receipt|null>;
}
let revision=0;
export const usePetBond = create<Store>((set,get)=>({
  ...empty(),owner:null,ready:false,busy:false,message:'',
  setOwner:(owner)=>{
    if(owner===get().owner)return;
    revision+=1;
    set({...empty(),owner,ready:false,busy:false,message:''});
  },
  refresh:async ()=>{
    const {owner,busy}=get();
    if(!owner||busy||!getSupabaseConfig().isConfigured)return false;
    const v=++revision;
    try {
      const {data,error}=await supabase.rpc('goodminton_get_pet_bond');
      if(v!==revision||owner!==get().owner)return false;
      if(error||!data){set({message:error?.code==='PGRST202'?'養成資料庫尚未啟用。':'無法載入親密度，請再試一次。'});return false;}
      set({...data as BondData,ready:true,message:''});
      return true;
    } catch {
      if(v===revision&&owner===get().owner)set({message:'無法載入親密度，請再試一次。'});
      return false;
    }
  },
  change:async (pet,command,slot)=>{
    const {owner,busy,ready}=get();
    if(!owner||busy||!ready)return null;
    const v=++revision;
    set({busy:true,message:''});
    try {
      const {data,error}=await supabase.rpc('goodminton_change_pet_bond',{target_pet:pet,command,room_slot:slot??null});
      if(v!==revision||owner!==get().owner)return null;
      if(error||!data) throw error;
      const receipt=data as Receipt;
      set({...receipt.state,ready:true,
        message:command==='feed'||command==='catch'
          ? receipt.earned ? `親密度 +${receipt.earned}` : '今天這項親密度已領取。'
          : command==='awaken'?'覺醒成功！可隨時切回原造型。':''});
      return receipt;
    } catch (error) {
      if(v===revision&&owner===get().owner)set({message:(error as {message?:string}|null)?.message?.includes('PET_NOT_COMPANION')
        ? '只有目前的陪伴寵物能增加親密度。' : '這次沒有確認成功，請再試一次。'});
      return null;
    } finally {
      if(v===revision&&owner===get().owner)set({busy:false});
    }
  },
}));
